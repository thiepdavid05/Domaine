/* ============================================================================
   DOMANE PROFILE — Domain profile with story ring, tabs, chapters
   ════════════════════════════════════════════════════════════════════════════
   PHASE 7 RESPONSE 2 CHANGES (over Phase 6 Response 2):
     ✓ FIXED: visitor preview now uses VISITOR action branch, not owner branch.
       Previously showed owner controls (Studio link, Share) even in preview,
       which was inaccurate — a real visitor sees Join/Message/Report.
     ✓ FIXED: visitor actions in preview mode are intercepted — clicking Join/
       Message/Mute/Report in preview shows a toast instead of creating a
       self-thread, self-report, or silent-visual-toggle.
     ✓ "Exit preview" button moved into the preview banner (was buried in
       the owner actions row that no longer renders in preview).
     ✓ Banner text now accurately lists exactly what's hidden.
     ✓ All Phase 6 highlight + DGI + audience enforcement preserved.
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { CURRENT_USER_DOMAIN_ID } from '../data/seed.js';
import {
  EXPANSION_STAGES,
  esc,
  formatCompactCount,
  formatRankBadge,
  getParam,
  getPostImages,
  readFileAsResizedDataUrl,
  computeDgiScore,
  RESONANCE_POLICIES,
} from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { icon, renderAvatar, renderVerifiedBadge } from '../components/icons.js';
import { renderPostCard, bindPostCardDelegation } from '../components/postCard.js';
import { renderDgiPillarsHtml } from '../components/charts.js';
import {
  openDomainOptionsModal,
  openEditDomainModal,
  openStoryViewerModal,
} from '../components/modals.js';
import { renderEmptyState } from '../components/emptyState.js';
import {
  renderFileAttachButton,
  renderFileAttachInput,
  bindFileAttach,
} from '../components/fileAttach.js';
import { announce } from '../core/a11y.js';

let activeTab = 'POSTS';
let selectedTerritory = 'All';
let activeHighlightId = null;
let openReactionPostId = null;
let visitorPreview = false;

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */

function renderCoverSvg(domain) {
  if (domain.coverUri) {
    return `<img src="${domain.coverUri}" alt="${esc(domain.displayName)} banner" />`;
  }
  const styleIdx = domain.coverStyleIdx || domain.coverStyleIndex || 0;
  const bg = styleIdx % 2 === 0 ? 'var(--brand-black)' : 'var(--brand-blue)';
  const stroke = 'var(--brand-white)';
  return `
    <svg viewBox="0 0 900 280" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="900" height="280" style="fill:${bg}" />
      <circle cx="720" cy="85" r="110" style="fill:${stroke};fill-opacity:0.09" />
      <circle cx="190" cy="240" r="140" style="fill:${bg};fill-opacity:0.22" />
      <line x1="60" y1="60" x2="840" y2="230" style="stroke:${stroke};stroke-opacity:0.16" stroke-width="2" />
    </svg>
  `;
}

function getDomainStories(domainId) {
  return store.getActiveStories().filter((s) => s.domainId === domainId);
}

function getFirstOpenableStory(domainId) {
  const stories = getDomainStories(domainId);
  if (!stories.length) return null;
  return stories.find((s) => !s.isViewed) || stories[0];
}

function isLegacyHighlight(h) {
  return !Array.isArray(h.postIds) || h.postIds.length === 0;
}

function filterByHighlight(posts, domain, highlightId) {
  if (!highlightId) return posts;
  const hl = (domain.highlights || []).find((h) => h.id === highlightId);
  if (!hl) return posts;
  if (!isLegacyHighlight(hl)) {
    const idSet = new Set(hl.postIds);
    return posts.filter((p) => idSet.has(p.id));
  }
  return posts.filter((p) => p.territory === hl.tag);
}

/* ═══════════════════════════════════════════════════════════════
   RENDER
   ═══════════════════════════════════════════════════════════════ */

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;

  const state = store.getState();
  const targetId = getParam('id', CURRENT_USER_DOMAIN_ID);
  const domain = store.getDomainById(targetId);

  if (!domain) {
    root.innerHTML = `
      <div class="post-detail-shell">
        ${renderEmptyState({
          illustration: 'no-search',
          title: 'Domain not found',
          message: 'This Domain may no longer exist, or the link is incorrect.',
          cta: { label: 'Explore Domains', href: 'explore.html' },
          size: 'lg',
        })}
      </div>
    `;
    return;
  }

  const isOwn = domain.id === CURRENT_USER_DOMAIN_ID;
  const asOwner = isOwn && !visitorPreview;
  const canViewResidentsOnly = asOwner || Boolean(domain.isCurrentUserResident);

  const domainStories = getDomainStories(domain.id);
  const hasActiveStory = domainStories.length > 0;
  const hasUnviewedStory = domainStories.some((s) => !s.isViewed);
  const storiesMuted = store.isStoryMutedByDomain(domain.id);

  const domainPosts = state.posts.filter((p) => {
    if (p.isHiddenByUser || p.domainId !== domain.id) return false;
    if (!store.canViewPost(p)) return false;
    return true;
  });

  if (activeHighlightId && !(domain.highlights || []).some((h) => h.id === activeHighlightId)) {
    activeHighlightId = null;
  }
  const activeHighlight = activeHighlightId
    ? (domain.highlights || []).find((h) => h.id === activeHighlightId)
    : null;

  let filteredPosts = filterByHighlight(domainPosts, domain, activeHighlightId);
  filteredPosts = filteredPosts.filter(
    (p) => selectedTerritory === 'All' || p.territory === selectedTerritory
  );
  filteredPosts.sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    return 0;
  });

  const resonancePosts = domainPosts.filter(
    (p) => p.postType === 'RESONANCE_CARD' || p.resonanceCount > 0
  );

  const showRankBadge =
    Boolean(domain.showRankOnProfile) && asOwner && Number(domain.rankPosition) >= 1;
  const stageIdx = Math.max(
    0,
    EXPANSION_STAGES.findIndex((s) => s.key === domain.expansionStage)
  );
  const dgiScore = computeDgiScore(domain.dgi);
  const nextStage = EXPANSION_STAGES[stageIdx + 1] || null;
  const lineage = (state.resonanceLineage || []).filter(
    (e) =>
      !e.isRevoked &&
      (e.sourceDomainHandle === domain.handle || e.hostDomainHandle === domain.handle)
  );
  const featured = domainPosts.filter((p) => p.isPinned);
  const photoPosts = domainPosts.filter((p) => getPostImages(p).length > 0);
  const policy = RESONANCE_POLICIES.find((x) => x.key === domain.resonancePolicy);

  /* ── Tab content ────────────────────────────────────────── */

  let tabContentHtml = '';
  if (activeTab === 'POSTS') {
    const territories = ['All', ...(domain.territories || [])];
    const feedList = selectedTerritory === 'All' && !activeHighlightId
      ? filteredPosts.filter((p) => !p.isPinned)
      : filteredPosts;
    const showFeatured = selectedTerritory === 'All' && !activeHighlightId && featured.length > 0;

    const featuredHtml = showFeatured
      ? `<section class="profile-featured" aria-label="Featured posts">
          <div class="profile-section-head">
            <h2 class="t-title">Featured</h2>
            <span class="t-micro">${featured.length} pinned</span>
          </div>
          ${featured
            .map((p) => renderPostCard(p, domain, { openReactionPostId }))
            .join('<div class="section-break"></div>')}
        </section>`
      : '';

    let postsEmpty;
    if (activeHighlightId && activeHighlight) {
      const isLegacy = isLegacyHighlight(activeHighlight);
      postsEmpty = renderEmptyState({
        illustration: 'no-posts',
        title: `No posts in "${activeHighlight.title}"`,
        message: isLegacy
          ? 'This Highlight was created before post-level selection — showing all posts in its territory.'
          : 'Add posts to this Highlight from the ⋯ menu on any of your posts.',
        cta: { label: 'Clear Highlight', actionId: 'clear-highlight' },
      });
    } else if (selectedTerritory !== 'All') {
      postsEmpty = renderEmptyState({
        illustration: 'no-results',
        title: `No posts in ${selectedTerritory}`,
        message: 'Try a different territory or view all posts.',
        cta: { label: 'Show all', actionId: 'clear-territory' },
      });
    } else if (isOwn) {
      postsEmpty = renderEmptyState({
        illustration: 'no-posts',
        title: 'Your Domain is a blank canvas',
        message: 'Publish your first dispatch to bring this Domain to life.',
        cta: { label: 'Publish a post', href: 'compose.html' },
      });
    } else {
      postsEmpty = renderEmptyState({
        illustration: 'no-posts',
        title: `@${domain.handle} hasn't posted yet`,
        message: canViewResidentsOnly
          ? "This Domain hasn't posted in this view yet."
          : 'Only Public posts are shown to Visitors. Join the Domain to unlock Residents-only dispatches.',
        cta: { label: 'Explore Domains', href: 'explore.html' },
      });
    }

    const postsHtml = feedList.length
      ? feedList
          .map((p) => renderPostCard(p, domain, { openReactionPostId }))
          .join('<div class="section-break"></div>')
      : postsEmpty;

    tabContentHtml = `
      ${activeHighlightId && activeHighlight ? `
        <div class="profile-section-head" style="padding:12px 16px 6px;">
          <div>
            <div class="t-micro" style="color:var(--brand-blue);font-weight:700;text-transform:uppercase;letter-spacing:.05em;font-size:.65rem;">Highlight</div>
            <h2 class="t-title">${esc(activeHighlight.title)}</h2>
          </div>
          <button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" data-clear-highlight="1">Clear</button>
        </div>
      ` : `
        <div class="filter-strip" style="border-bottom:1px solid var(--hairline);">
          ${territories
            .map(
              (t) =>
                `<button type="button" class="chip-pill ${selectedTerritory === t ? 'is-ink-active' : ''}" data-prof-ter="${esc(t)}">${esc(t)}</button>`
            )
            .join('')}
        </div>
      `}
      <div class="home-feed-list" id="profile-feed-list">${featuredHtml}${
      feedList.length || !showFeatured || activeHighlightId || selectedTerritory !== 'All' ? postsHtml : ''
    }</div>
    `;
  } else if (activeTab === 'PHOTOS') {
    tabContentHtml = photoPosts.length
      ? `<div class="profile-photo-grid">${photoPosts
          .map((p) => {
            const imgs = getPostImages(p);
            const cover = imgs[0];
            if (!cover) return '';
            return `
              <a class="profile-photo-tile" href="post.html?id=${encodeURIComponent(p.id)}" aria-label="Open post">
                <img src="${esc(cover.src)}" alt="${esc(cover.alt || 'Post photo')}" loading="lazy" />
                ${p.isPinned ? '<span class="profile-photo-tile__pin">Pinned</span>' : ''}
              </a>`;
          })
          .join('')}</div>`
      : renderEmptyState({
          illustration: 'no-posts',
          title: 'No photos yet',
          message: asOwner
            ? 'Photo posts you publish appear here as a gallery.'
            : 'This Domain has no visible photo posts.',
          cta: asOwner ? { label: 'Publish a photo', href: 'compose.html' } : null,
        });
  } else if (activeTab === 'ABOUT') {
    tabContentHtml = `
      <div class="passport-stack">
        <div class="passport-card">
          <h2 class="t-title">About this Domain</h2>
          <p class="t-body-sm" style="margin-top:6px;">${esc(domain.bio)}</p>
          <div class="about-rows">
            <div><span>Category</span><b>${esc(domain.category)}</b></div>
            <div><span>Region</span><b>${esc(domain.region || '—')}</b></div>
            <div><span>Joined</span><b>${esc(domain.joinDate || '—')}</b></div>
            <div><span>Publishing</span><b>Owner only</b></div>
          </div>
        </div>
        <div class="passport-card">
          <h2 class="t-title">Resonance Policy</h2>
          <p class="t-label" style="margin-top:6px;">${esc(policy?.label || 'Not set')}</p>
          <p class="t-micro">${esc(policy?.description || 'This Domain has not published a Resonance policy.')}</p>
          ${asOwner ? '<a class="btn-pill btn-pill--outline btn-pill--sm" style="margin-top:10px;" href="studio.html?tab=SETTINGS">Manage in Studio</a>' : ''}
        </div>
        <div class="passport-card">
          <h2 class="t-title">Transparency &amp; Moderation</h2>
          <ul class="about-list">
            <li>Only the Domain owner can publish, edit, pin or delete posts and statuses.</li>
            <li>Residents-only posts are visible solely to current Residents.</li>
            <li>Resonance always preserves original creator attribution.</li>
            <li>Numeric rank is shown only to the owner on their own profile.</li>
          </ul>
        </div>
        <div class="passport-card">
          <h2 class="t-title">Alliances &amp; Events</h2>
          <p class="t-micro" style="margin-top:6px;">No Alliances or hosted Events are published by this Domain yet.</p>
        </div>
      </div>`;
  } else if (activeTab === 'RESONANCE') {
    const resonanceHtml = resonancePosts.length
      ? resonancePosts
          .map((p) => renderPostCard(p, domain, { openReactionPostId }))
          .join('<div class="section-break"></div>')
      : renderEmptyState({
          illustration: 'no-resonance',
          title: 'No Resonance cards yet',
          message: isOwn
            ? 'When other Domains feature your public posts, they appear here with full attribution.'
            : "This Domain hasn't echoed any posts yet.",
          cta: isOwn ? { label: 'Explore Domains', href: 'explore.html' } : null,
        });
    tabContentHtml = `<div class="home-feed-list" id="profile-feed-list">${resonanceHtml}</div>`;
  } else {
    tabContentHtml = `
      <div class="passport-stack">
        <div class="passport-card">
          <h2 class="t-title" style="margin-bottom:10px;">Identity &amp; Interests</h2>
          <div class="profile-chip-row">
            <span class="profile-cat-badge">${esc(domain.category)}</span>
            ${domain.isVerified ? '<span class="profile-cat-badge profile-cat-badge--ok">Verified</span>' : ''}
            ${(domain.territories || [])
              .map((t) => `<span class="chip-pill">${esc(t)}</span>`)
              .join('')}
          </div>
        </div>

        <div class="passport-card">
          <h2 class="t-title" style="margin-bottom:12px;">Evolution</h2>
          <ol class="evo-timeline">
            <li class="is-done"><b>Domain founded</b><span>Joined ${esc(domain.joinDate || '—')}</span></li>
            ${domainPosts.length ? `<li class="is-done"><b>First dispatches published</b><span>${domainPosts.length} visible posts</span></li>` : ''}
            ${domain.residentCount > 0 ? `<li class="is-done"><b>Resident community formed</b><span>${formatCompactCount(domain.residentCount)} Residents</span></li>` : ''}
            ${EXPANSION_STAGES.slice(1, stageIdx + 1)
              .map(
                (st) =>
                  `<li class="is-done"><b>Reached ${esc(st.title)}</b><span>${esc(st.summary)}</span></li>`
              )
              .join('')}
            ${nextStage ? `<li><b>Next: ${esc(nextStage.title)}</b><span>${esc(nextStage.summary)}</span></li>` : ''}
          </ol>
        </div>

        <div class="passport-card">
          <h2 class="t-title" style="margin-bottom:12px;">Footprints</h2>
          <div class="st-mini-grid">
            <div><b>${lineage.length}</b><span>Cross-Domain Resonances</span></div>
            <div><b>${formatCompactCount(lineage.reduce((a, e) => a + (Number(e.qualifiedViewsContributed) || 0), 0))}</b><span>Views contributed</span></div>
          </div>
        </div>

        <div class="passport-card">
          <h2 class="t-title" style="margin-bottom:12px;">Expansion Stages</h2>
          ${nextStage
            ? `<p class="t-micro" style="margin-bottom:10px;">Next stage: <b>${esc(nextStage.title)}</b> · ${stageIdx + 1} of ${EXPANSION_STAGES.length} reached</p>`
            : '<p class="t-micro" style="margin-bottom:10px;">Highest stage reached.</p>'}
          <div style="display:flex;flex-direction:column;gap:12px;">
            ${EXPANSION_STAGES.map((st, idx) => {
              const reached = idx <= stageIdx;
              return `
                <div style="display:flex;align-items:flex-start;gap:10px;">
                  <span class="stage-dot ${reached ? 'is-reached' : ''}"></span>
                  <div style="flex:1;">
                    <div class="t-label" style="color:${reached ? 'var(--ink)' : 'var(--text-muted)'};">${esc(st.title)}</div>
                    <div class="t-micro">${esc(st.summary)}</div>
                  </div>
                  ${idx === stageIdx ? `<span class="audience-pill audience-pill--residents">Current</span>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>

        ${asOwner ? '<a class="btn-pill btn-pill--outline btn-pill--sm" href="expansion.html" style="align-self:flex-start;">Open Expansion &amp; Frontiers</a>' : ''}

        ${asOwner && domain.dgi
          ? `<div class="passport-card">
               <h2 class="t-title" style="margin-bottom:12px;">DGI Pillars</h2>
               ${renderDgiPillarsHtml(domain.dgi)}
             </div>`
          : ''}

        ${domain.lifeChapters?.length
          ? `
          <div class="passport-card">
            <h2 class="t-title" style="margin-bottom:12px;">Life Chapters</h2>
            <div style="display:flex;flex-direction:column;gap:12px;">
              ${domain.lifeChapters
                .map(
                  (ch) => `
                <div class="life-chapter-card">
                  <div class="t-micro" style="color:var(--brand-blue);font-weight:700;">${esc(ch.era)} · ${ch.postCount} posts</div>
                  <div class="t-label" style="margin:3px 0;">${esc(ch.title)}</div>
                  <div class="t-body-sm">${esc(ch.summary)}</div>
                </div>
              `
                )
                .join('')}
            </div>
          </div>
        `
          : ''}
      </div>
    `;
  }

  /* ── Page shell ─────────────────────────────────────────── */

  const avatarRingClass = hasActiveStory
    ? `profile-avatar-ring has-story ${hasUnviewedStory ? 'is-unviewed' : 'is-viewed'} is-clickable`
    : 'profile-avatar-ring';

  /* Phase 7: Actions correctly branch by asOwner only. Preview mode uses
     VISITOR branch — matches what a real visitor sees. */
  const iconBtn = (id, name, label, extra = '') =>
    `<button type="button" class="profile-icon-btn ${extra}" id="${id}" aria-label="${esc(label)}" title="${esc(label)}">${icon(name, 16)}</button>`;

  const moreMenu = (items) => `
    <div class="profile-more">
      <button type="button" class="profile-icon-btn" id="prof-more-btn" aria-label="More actions" aria-haspopup="menu" aria-expanded="false" title="More">${icon('dots', 16)}</button>
      <div class="profile-more__menu" id="prof-more-menu" role="menu" hidden>
        ${items.map((it) => `
          <button type="button" role="menuitem" class="profile-more__item ${it.danger ? 'is-danger' : ''}" id="${it.id}">
            ${icon(it.icon, 15)}<span>${esc(it.label)}</span>
          </button>`).join('')}
      </div>
    </div>`;

  const actionsHtml = asOwner
    ? `
      <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" id="prof-edit-btn">Edit Domain</button>
      <a href="studio.html" class="profile-icon-btn" aria-label="Open Studio" title="Studio">${icon('studio', 16)}</a>
      ${iconBtn('prof-share-btn', 'share', 'Share Domain link')}
      ${moreMenu([{ id: 'prof-visitor-btn', icon: 'hide', label: 'View as visitor' }])}
    `
    : `
      <button type="button" class="btn-pill btn-pill--sm ${domain.isCurrentUserResident ? 'btn-pill--outline' : 'btn-pill--primary'}" id="prof-join-btn">
        ${domain.isCurrentUserResident ? 'Resident ✓' : 'Join Domain'}
      </button>
      ${iconBtn('prof-msg-btn', 'messages', 'Message')}
      ${hasActiveStory ? iconBtn('prof-mute-stories-btn', storiesMuted ? 'mute' : 'story', storiesMuted ? 'Unmute stories' : 'Mute stories', storiesMuted ? 'is-muted' : '') : ''}
      ${moreMenu([{ id: 'prof-report-btn', icon: 'flag', label: 'Report or block', danger: true }])}
    `;

  /* Phase 7: Preview banner now carries the exit action since the actions
     row no longer includes it in preview mode. */
  const previewBannerHtml = visitorPreview
    ? `<div class="profile-preview-banner" role="status" style="margin-top:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span style="flex:1;min-width:200px;">
            ${icon('hide', 13)} Previewing as visitor — Residents-only posts, DGI breakdown, rank badge, and owner controls are hidden.
          </span>
          <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" id="prof-exit-preview-btn">Exit preview</button>
        </div>
      </div>`
    : '';

  const highlightsHtml = (domain.highlights || []).length
    ? `<div class="profile-highlights">
        ${(domain.highlights || [])
          .map((h) => {
            const isActive = activeHighlightId === h.id && activeTab === 'POSTS';
            const isLegacy = isLegacyHighlight(h);
            const count = isLegacy ? (h.itemCount || 0) : h.postIds.length;
            return `
              <button type="button" class="highlight-pill ${isActive ? 'is-active' : ''}"
                data-prof-highlight="${esc(h.id)}"
                aria-pressed="${isActive}"
                title="${esc(h.title)}${isLegacy ? ' · legacy tag-based' : ''}">
                <span>${esc(h.title)}</span>
                <span class="highlight-pill__count">${count}</span>
              </button>
            `;
          })
          .join('')}
        ${asOwner ? `<button type="button" class="highlight-pill" data-new-highlight="1" title="Create new highlight">+ New</button>` : ''}
      </div>`
    : (asOwner
      ? `<div class="profile-highlights">
          <button type="button" class="highlight-pill" data-new-highlight="1" title="Create your first highlight">+ New Highlight</button>
        </div>`
      : '');

  const coverInputId = 'upload-cover-input';
  const avatarInputId = 'upload-avatar-input';

  root.innerHTML = `
    <section class="profile-header-card">
      <div class="profile-cover">
        ${renderCoverSvg(domain)}
        <div class="profile-cover-scrim"></div>
        ${showRankBadge ? `<span class="profile-rank-pill">Domane ${formatRankBadge(domain.rankPosition)}</span>` : ''}
        ${asOwner ? `
          ${renderFileAttachButton({
            id: coverInputId,
            label: 'Change cover image',
            className: 'profile-cover-btn',
            iconName: 'camera',
            iconSize: 13,
            title: 'Change cover photo',
          })}
          ${renderFileAttachInput({ id: coverInputId, accept: 'image/*' })}
        ` : ''}
      </div>

      <div class="profile-avatar-row">
        <div class="profile-avatar-overlap">
          <div class="${avatarRingClass}" id="prof-avatar-ring" ${hasActiveStory ? 'role="button" tabindex="0"' : ''}>
            ${renderAvatar(domain, 74)}
          </div>
          ${asOwner ? `
            ${renderFileAttachButton({
              id: avatarInputId,
              label: 'Upload avatar photo',
              className: 'profile-avatar-cam',
              iconName: 'camera',
              iconSize: 13,
              title: 'Upload avatar photo',
            })}
            ${renderFileAttachInput({ id: avatarInputId, accept: 'image/*' })}
          ` : ''}
        </div>
        <div class="profile-actions">
          ${actionsHtml}
        </div>
      </div>

      <div class="profile-identity">
        <div style="display:flex;align-items:center;gap:6px;">
          <h1 class="t-h1">${esc(domain.displayName)}</h1>
          ${renderVerifiedBadge(domain.isVerified)}
        </div>
        <div class="t-body-sm">@${esc(domain.handle)} <span class="profile-cat-badge">${esc(domain.category)}</span></div>
        <p class="t-body" style="margin-top:8px;">${esc(domain.bio)}</p>

        <div class="profile-meta-row">
          <span class="profile-meta-item">${icon('globe', 14)} ${esc(domain.region || 'Everywhere')}</span>
          <span class="profile-meta-item">${icon('shield', 14)} Stage: ${esc(domain.expansionStage)}</span>
          <span class="profile-meta-item">Joined ${esc(domain.joinDate || '—')}</span>
        </div>

        ${previewBannerHtml}

        <div class="profile-stats-bar">
          <div class="profile-stat-item">
            <div class="t-metric" style="font-size:1.1rem;">${formatCompactCount(domain.residentCount)}</div>
            <div class="t-micro">Residents</div>
          </div>
          <div class="profile-stat-item">
            <div class="t-metric" style="font-size:1.1rem;">${domainPosts.length}</div>
            <div class="t-micro">Visible Posts</div>
          </div>
          <div class="profile-stat-item">
            ${asOwner
              ? `<div class="t-metric" style="font-size:1.1rem;color:var(--brand-blue);">${dgiScore}</div>
                 <div class="t-micro">DGI Score</div>`
              : `<div class="t-metric" style="font-size:1.1rem;color:var(--text-secondary);">${Number(domain.rankPosition) >= 1 && Number(domain.rankPosition) <= 100 ? 'Top 100' : '—'}</div>
                 <div class="t-micro">Ranking</div>`}
          </div>
        </div>

        ${highlightsHtml}
      </div>

      <div class="profile-tabs-wrap">
        <div class="mode-tabs" role="tablist">
          ${[
            { key: 'POSTS', label: 'Posts' },
            { key: 'PHOTOS', label: 'Photos' },
            { key: 'RESONANCE', label: 'Resonance' },
            { key: 'PASSPORT', label: 'Passport' },
            { key: 'ABOUT', label: 'About' },
          ]
            .map(
              (t) => `
            <button type="button" class="mode-tab ${activeTab === t.key ? 'is-active' : ''}" data-prof-tab="${t.key}">
              <span>${t.label}</span>
              <span class="mode-tab__bar"></span>
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    </section>

    ${tabContentHtml}
  `;

  bindFileAttach(root);

  /* ── Handlers ─────────────────────────────────────────── */

  root.querySelectorAll('[data-prof-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.profTab;
      if (activeTab !== 'POSTS') activeHighlightId = null;
      render();
    });
  });

  root.querySelectorAll('[data-prof-ter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedTerritory = btn.dataset.profTer;
      activeHighlightId = null;
      render();
    });
  });

  root.querySelectorAll('[data-prof-highlight]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.profHighlight;
      const wasActive = activeHighlightId === id && activeTab === 'POSTS';
      if (wasActive) {
        activeHighlightId = null;
        announce('Highlight cleared');
      } else {
        activeHighlightId = id;
        selectedTerritory = 'All';
        activeTab = 'POSTS';
        const hl = (domain.highlights || []).find((h) => h.id === id);
        announce(`Filtering by highlight: ${hl?.title || 'Highlight'}`);
      }
      render();
    });
  });

  root.querySelector('[data-clear-highlight]')?.addEventListener('click', () => {
    activeHighlightId = null;
    announce('Highlight cleared');
    render();
  });

  root.querySelector('[data-new-highlight]')?.addEventListener('click', () => {
    openEditDomainModal('TERRITORIES');
  });

  root.querySelector('[data-empty-action="clear-highlight"]')?.addEventListener('click', () => {
    activeHighlightId = null;
    render();
  });
  root.querySelector('[data-empty-action="clear-territory"]')?.addEventListener('click', () => {
    selectedTerritory = 'All';
    render();
  });

  const avatarRing = document.getElementById('prof-avatar-ring');
  if (avatarRing && hasActiveStory) {
    const openStory = () => {
      const target = getFirstOpenableStory(domain.id);
      if (target) openStoryViewerModal(target.id, 0);
    };
    avatarRing.addEventListener('click', openStory);
    avatarRing.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openStory();
      }
    });
  }

  /* Phase 7: Preview-mode interception — visitor actions show a toast
     instead of touching real state. Prevents accidental self-thread,
     self-report, or silent-visual-toggle. */
  const guardPreview = (handler) => {
    return (e) => {
      if (visitorPreview) {
        e.preventDefault();
        e.stopPropagation();
        store.toast('This is a preview — exit preview to interact as yourself');
        return;
      }
      handler(e);
    };
  };

  /* Overflow menu */
  const moreBtn = document.getElementById('prof-more-btn');
  const moreMenuEl = document.getElementById('prof-more-menu');
  const closeMore = () => {
    if (!moreMenuEl || moreMenuEl.hidden) return;
    moreMenuEl.hidden = true;
    moreBtn?.setAttribute('aria-expanded', 'false');
  };
  moreBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = moreMenuEl.hidden;
    moreMenuEl.hidden = !open;
    moreBtn.setAttribute('aria-expanded', String(open));
    if (open) moreMenuEl.querySelector('button')?.focus();
  });
  moreMenuEl?.addEventListener('click', () => closeMore());
  if (!window.__domaneProfileMoreBound) {
    window.__domaneProfileMoreBound = true;
    document.addEventListener('click', (e) => {
      const m = document.getElementById('prof-more-menu');
      if (m && !m.hidden && !e.target.closest('.profile-more')) {
        m.hidden = true;
        document.getElementById('prof-more-btn')?.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const m = document.getElementById('prof-more-menu');
      if (m && !m.hidden) {
        m.hidden = true;
        const b = document.getElementById('prof-more-btn');
        b?.setAttribute('aria-expanded', 'false');
        b?.focus();
      }
    });
  }

  /* Owner-only handlers */
  document.getElementById('prof-edit-btn')?.addEventListener('click', () => {
    openEditDomainModal('IDENTITY');
  });

  document.getElementById('prof-share-btn')?.addEventListener('click', () => {
    const url = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}profile.html?id=${encodeURIComponent(domain.id)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    store.toast(`Copied @${domain.handle} link`);
  });

  document.getElementById('prof-visitor-btn')?.addEventListener('click', () => {
    visitorPreview = true;
    activeTab = 'POSTS';
    activeHighlightId = null;
    announce('Entering visitor preview');
    render();
  });

  document.getElementById('prof-exit-preview-btn')?.addEventListener('click', () => {
    visitorPreview = false;
    activeTab = 'POSTS';
    activeHighlightId = null;
    announce('Exiting visitor preview');
    render();
  });

  /* Visitor-mode handlers (guarded in preview) */
  document.getElementById('prof-join-btn')?.addEventListener('click', guardPreview(() => {
    const btn = document.getElementById('prof-join-btn');
    const wasJoined = btn.textContent.includes('✓');
    btn.textContent = wasJoined ? 'Join Domain' : 'Resident ✓';
    btn.classList.toggle('btn-pill--primary', wasJoined);
    btn.classList.toggle('btn-pill--outline', !wasJoined);
    store.toggleResident(domain.id);
  }));

  document.getElementById('prof-msg-btn')?.addEventListener('click', guardPreview(() => {
    const tid = store.openOrCreateThreadForDomain(domain.id);
    window.location.href = tid
      ? `messages.html?thread=${encodeURIComponent(tid)}`
      : 'messages.html';
  }));

  document.getElementById('prof-mute-stories-btn')?.addEventListener('click', guardPreview(() => {
    if (storiesMuted) {
      store.unmuteStoryDomain(domain.id);
    } else {
      store.muteStoryDomain(domain.id);
    }
  }));

  document.getElementById('prof-report-btn')?.addEventListener('click', guardPreview(() => {
    openDomainOptionsModal(domain.id);
  }));

  /* Owner-only upload handlers */
  document.getElementById('upload-avatar-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsResizedDataUrl(file, 320, 0.84);
      store.updateOwnAvatar(dataUrl);
    } catch {
      store.toast('Could not read avatar photo');
    }
  });

  document.getElementById('upload-cover-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsResizedDataUrl(file, 1080, 0.82);
      store.updateOwnCover(dataUrl);
    } catch {
      store.toast('Could not read cover image');
    }
  });

  const feedEl = document.getElementById('profile-feed-list');
  if (feedEl) {
    bindPostCardDelegation(feedEl, (opts) => {
      openReactionPostId = opts.openReactionPostId ?? null;
      render();
    });
  }
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

const initialDomainId = getParam('id', CURRENT_USER_DOMAIN_ID);
const initialIsOwn = initialDomainId === CURRENT_USER_DOMAIN_ID;
const initialDomain = store.getDomainById(initialDomainId);
const titleOverride = initialDomain?.displayName || 'Domain';

initAppShell({
  onRefresh: render,
  pageContext: {
    isOwnProfile: initialIsOwn,
    domainId: initialDomainId,
    titleOverride,
  },
  onHeaderAction: {
    edit: () => openEditDomainModal('IDENTITY'),
    share: () => {
      const url = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}profile.html?id=${encodeURIComponent(initialDomainId)}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      store.toast('Domain link copied');
    },
    menu: () => openDomainOptionsModal(initialDomainId),
    message: () => {
      const tid = store.openOrCreateThreadForDomain(initialDomainId);
      if (tid) window.location.href = `messages.html?thread=${encodeURIComponent(tid)}`;
      else window.location.href = 'messages.html';
    },
    join: () => store.toggleResident(initialDomainId),
  },
});

render();
store.subscribe(render);