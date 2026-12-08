/* ============================================================================
   DOMANE POST CARD — Discover-style with views restored + modern poll
   ═══════════════════════════════════════════════════════════════════════════
   - 3 action buttons left (heart, comment, share) with generous spacing
   - Views link on the right (icon + count) linking to post detail
   - Poll rows: radio circle + label + percentage with animated fill
   - Everything else preserved (resonance banner, media overlays,
     bookmark, gestures, media loading)
   ═══════════════════════════════════════════════════════════════════════════ */

import {
  esc,
  formatCompactCount,
  getTotalReactions,
  getTotalCommentsCount,
  getPostImages,
  getReactionStack,
  REACTION_TYPES,
  REACTION_META,
} from '../core/utils.js';
import { icon, renderAvatar, renderVerifiedBadge, renderReactionBadge, renderReactionGlyph } from './icons.js';
import { triggerLikeBurst } from './motionHelpers.js';
import { initLongPress, bindCopyLongPress } from './gestures.js';
import { renderRichText, makeDomainResolver } from '../core/richText.js';
import { renderCollageHtml, clampRatio, MIN_RATIO, MAX_RATIO } from './photoCollage.js';
import { store } from '../core/store.js';

let cachedResolver = null;
let cachedDomainsRef = null;
const expandedPosts = new Set();

let currentFeedEl = null;
let activeObserver = null;
let globalResizeListenerInstalled = false;

function installGlobalResize() {
  if (globalResizeListenerInstalled) return;
  globalResizeListenerInstalled = true;
  window.addEventListener('resize', () => {
    if (currentFeedEl && document.contains(currentFeedEl)) {
      refreshClamps(currentFeedEl);
    }
  }, { passive: true });
}

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */

function getResolver(domains) {
  if (cachedDomainsRef !== domains) {
    cachedDomainsRef = domains;
    cachedResolver = makeDomainResolver(domains);
  }
  return cachedResolver;
}

function renderArtworkSvg(spec, postId = '') {
  const kind = Number(spec?.patternKind ?? 0);
  const w = 800;
  const h = Math.round(w / Math.max(1.1, spec?.aspectRatio || 1.45));
  const isDarkCanvas = kind === 1 || kind === 3;
  const bg = isDarkCanvas ? '#0A0A0A' : '#F8F8F8';
  const stroke = isDarkCanvas ? '#F8F8F8' : '#0A0A0A';

  let shapes = '';
  if (kind === 0) {
    shapes = `
      <rect x="44" y="34" width="${w - 88}" height="${h - 68}" fill="none" stroke="${stroke}" stroke-opacity="0.16" stroke-width="2" />
      <line x1="44" y1="${Math.round(h * 0.48)}" x2="${w - 44}" y2="${Math.round(h * 0.48)}" stroke="${stroke}" stroke-opacity="0.14" stroke-width="2" />
      <circle cx="${Math.round(w * 0.7)}" cy="${Math.round(h * 0.42)}" r="${Math.round(h * 0.2)}" fill="#1F5BFF" fill-opacity="0.20" />
      <circle cx="${Math.round(w * 0.7)}" cy="${Math.round(h * 0.42)}" r="${Math.round(h * 0.1)}" fill="#1F5BFF" />
    `;
  } else if (kind === 1) {
    shapes = `
      <rect x="34" y="32" width="${Math.round(w * 0.34)}" height="${h - 64}" fill="#F8F8F8" fill-opacity="0.08" />
      <polygon points="${Math.round(w * 0.42)},0 ${w},0 ${w},${h} ${Math.round(w * 0.62)},${h}" fill="#1F5BFF" fill-opacity="0.28" />
      <line x1="${Math.round(w * 0.38)}" y1="0" x2="${Math.round(w * 0.78)}" y2="${h}" stroke="#1F5BFF" stroke-width="4" />
    `;
  } else if (kind === 2) {
    shapes = `
      <circle cx="${Math.round(w * 0.5)}" cy="${Math.round(h * 0.48)}" r="${Math.round(h * 0.25)}" fill="none" stroke="${stroke}" stroke-opacity="0.24" stroke-width="2" />
      <circle cx="${Math.round(w * 0.5)}" cy="${Math.round(h * 0.48)}" r="${Math.round(h * 0.14)}" fill="#1F5BFF" fill-opacity="0.22" />
      <circle cx="${Math.round(w * 0.5)}" cy="${Math.round(h * 0.48)}" r="26" fill="#1F5BFF" />
      <polygon points="${Math.round(w * 0.5) - 6},${Math.round(h * 0.48) - 10} ${Math.round(w * 0.5) - 6},${Math.round(h * 0.48) + 10} ${Math.round(w * 0.5) + 12},${Math.round(h * 0.48)}" fill="#FFFFFF" />
    `;
  } else {
    const bars = Array.from({ length: 18 })
      .map((_, i) => {
        const x = 68 + i * 38;
        const barH = 38 + ((i * 29) % 130);
        const y = Math.round((h - barH) / 2);
        const isBlue = i % 3 === 0;
        return `<rect x="${x}" y="${y}" width="16" height="${barH}" rx="8" fill="${isBlue ? '#1F5BFF' : stroke}" fill-opacity="${isBlue ? '0.92' : '0.32'}" />`;
      })
      .join('');
    shapes = bars;
  }

  return `
    <div class="post-media" ${postId ? `data-post-media="${esc(postId)}"` : ''}>
      <svg class="post-artwork-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(spec.title)}">
        <rect width="${w}" height="${h}" fill="${bg}" />
        ${shapes}
      </svg>
      ${spec.durationLabel ? `<span class="post-duration-pill" aria-label="Duration ${esc(spec.durationLabel)}">${esc(spec.durationLabel)}</span>` : ''}
      <div class="post-artwork-caption ${isDarkCanvas ? 'post-artwork-caption--dark' : 'post-artwork-caption--light'}">
        <div class="post-artwork-caption__title">${esc(spec.title)}</div>
        <div class="post-artwork-caption__sub">${esc(spec.subtitle)}</div>
      </div>
    </div>
  `;
}

function renderMediaBlock(post, authorDomain) {
  const images = getPostImages(post);
  if (images.length) {
    return `<div class="post-media ${images.length > 1 ? 'post-media--collage' : ''}" data-post-media="${esc(post.id)}">${renderCollageHtml(images, { alt: `Post image from ${authorDomain.displayName}` })}</div>`;
  }
  if (post.artworkSpec) return renderArtworkSvg(post.artworkSpec, post.id);
  return '';
}

/* ═══════════════════════════════════════════════════════════════
   POLL — modern gauge with radio + smooth fill
   ═══════════════════════════════════════════════════════════════ */

function pollLevel(pct) {
  if (pct >= 50) return 'high';
  if (pct >= 30) return 'mid';
  if (pct >= 15) return 'low';
  return 'min';
}

function renderPoll(post) {
  if (!Array.isArray(post.pollOptions) || post.pollOptions.length < 2) return '';
  const votes = post.pollOptions.map((_, i) => Number(post.pollVotes?.[i] || 0));
  const total = votes.reduce((a, b) => a + b, 0);
  const voted = post.userVotedPollIndex != null;
  const lead = voted && total > 0 ? votes.indexOf(Math.max(...votes)) : -1;

  const rows = post.pollOptions.map((opt, idx) => {
    const pct = total > 0 ? Math.round((votes[idx] / total) * 100) : 0;
    const chosen = post.userVotedPollIndex === idx;
    const isLead = voted && lead === idx && total > 0;
    const lvl = pollLevel(pct);

    return `
      <button type="button"
              class="poll-row ${voted ? `poll-row--result poll-row--${lvl}` : ''} ${chosen ? 'is-chosen' : ''} ${isLead ? 'is-lead' : ''}"
              data-action="vote-poll"
              data-post-id="${esc(post.id)}"
              data-poll-idx="${idx}"
              role="radio"
              aria-checked="${chosen}"
              aria-label="${esc(opt)}${voted ? `, ${pct} percent` : ''}">
        ${voted ? `<span class="poll-row__fill" style="width:${Math.max(pct, 2)}%" aria-hidden="true"></span>` : ''}
        <span class="poll-row__radio" aria-hidden="true"></span>
        <span class="poll-row__label">
          ${esc(opt)}${chosen ? `<span class="poll-row__check" aria-hidden="true">${icon('check', 13)}</span>` : ''}
        </span>
        ${voted ? `<span class="poll-row__pct">${pct}%</span>` : ''}
      </button>
    `;
  }).join('');

  return `
    <div class="post-poll post-poll--v3" role="radiogroup" aria-label="Poll options">
      ${rows}
      <div class="poll-foot">
        <span>${formatCompactCount(total)} ${total === 1 ? 'vote' : 'votes'}</span>
        ${voted
          ? `<span class="poll-legend" aria-hidden="true">
               <i class="lv-high"></i>50%+
               <i class="lv-mid"></i>30%+
               <i class="lv-low"></i>15%+
               <i class="lv-min"></i>&lt;15%
             </span>`
          : '<span>Tap an option to vote</span>'}
      </div>
    </div>`;
}

/* ═══════════════════════════════════════════════════════════════
   REACTION SUMMARY + TEXT CLAMP
   ═══════════════════════════════════════════════════════════════ */

function renderReactionSummary(post, total) {
  const stack = getReactionStack(post);
  if (!total || !stack.length) return '';
  const names = stack.slice(0, 3).map((s) => REACTION_META[s.key].label).join(', ');
  return `
    <div class="post-engagement">
      <button type="button" class="reaction-summary" data-action="open-reaction-tray" data-post-id="${esc(post.id)}" aria-label="${total} reactions: ${esc(names)}. Open reactions">
        <span class="reaction-stack" aria-hidden="true">${stack.slice(0, 4).map((s, i) => `<span class="reaction-stack__item" style="z-index:${10 - i}">${renderReactionBadge(s.key, 22)}</span>`).join('')}</span>
      </button>
    </div>`;
}

function renderTextBlock(post, bodyHtml, withHandle = '') {
  const expanded = expandedPosts.has(post.id);
  return `
    <div class="post-text-wrap ${withHandle ? 'post-text-wrap--caption' : ''}">
      <div class="post-clamp ${expanded ? '' : 'is-clamped'}" data-clamp="${esc(post.id)}" data-copy-text>${withHandle}${bodyHtml}</div>
      <button type="button" class="post-see-more" data-action="toggle-clamp" data-post-id="${esc(post.id)}" aria-expanded="${expanded}" hidden>${expanded ? 'See less' : 'See more'}</button>
    </div>`;
}

/* ═══════════════════════════════════════════════════════════════
   RESONANCE BANNER
   ═══════════════════════════════════════════════════════════════ */

function renderResonanceBanner(post, hostDomain) {
  if (post.postType !== 'RESONANCE_CARD') return '';
  const creatorDomain = post.resonatedFromDomainId ? store.getDomainById(post.resonatedFromDomainId) : null;
  const originalPostId = post.resonatedFromPostId;

  if (!creatorDomain) {
    return `<div class="post-context-banner post-context-banner--resonance">${icon('echo', 14)} <span>Domain Echo · Featured by @${esc(hostDomain.handle)}</span></div>`;
  }

  return `
    <div class="post-context-banner post-context-banner--resonance">
      ${icon('echo', 14)}
      <span>Original by <a href="profile.html?id=${encodeURIComponent(creatorDomain.id)}">@${esc(creatorDomain.handle)}</a></span>
      <span aria-hidden="true" class="post-context-banner__sep">·</span>
      <span>Featured by @${esc(hostDomain.handle)}</span>
      ${originalPostId ? `<a href="post.html?id=${encodeURIComponent(originalPostId)}" class="post-context-banner__cta">View original →</a>` : ''}
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   MAIN RENDER
   ═══════════════════════════════════════════════════════════════ */

export function renderPostCard(post, authorDomain, { openReactionPostId = null, showOpenPostLink = true, domains = null } = {}) {
  if (!post || !authorDomain) return '';
  if (!Array.isArray(domains) || !domains.length) domains = store.getState().domains || [];

  const me = store.getOwnDomain();
  const totalReactions = getTotalReactions(post);
  const totalComments = getTotalCommentsCount(post);
  const ur = post.userReaction;
  const showTray = openReactionPostId === post.id;
  const isResonance = post.postType === 'RESONANCE_CARD';
  const isCollab = post.postType === 'COLLABORATION';
  const isPrivate = post.audienceScope === 'RESIDENTS_ONLY';
  const trayId = `reaction-tray-${post.id}`;
  const articleId = `post-${post.id}`;
  const authorId = `post-${post.id}-author`;

  const resolver = getResolver(domains);
  const bodyHtml = renderRichText(post.body, { resolveHandle: resolver });

  const contextBanner = isResonance
    ? renderResonanceBanner(post, authorDomain)
    : isCollab && post.collaborationFormat
    ? `<div class="post-context-banner post-context-banner--collab">${icon('users', 14)} <span>${esc(post.collaborationFormat)}${post.collaboratorHandle ? ` · with @${esc(post.collaboratorHandle)}` : ''}</span></div>`
    : '';

  const mediaHtml = renderMediaBlock(post, authorDomain);

  const linkCardHtml = post.linkTitle
    ? `<a href="post.html?id=${encodeURIComponent(post.id)}" class="post-link-card" aria-label="Link: ${esc(post.linkTitle)}">
        <span class="post-link-card__icon" aria-hidden="true">${icon('link', 18)}</span>
        <div class="post-link-card__body">
          <div class="post-link-card__domain">${esc(post.linkDomain || 'domane')}</div>
          <div class="post-link-card__title">${esc(post.linkTitle)}</div>
        </div>
        <span class="post-link-card__chev" aria-hidden="true">${icon('chevron-right', 16)}</span>
      </a>`
    : '';

  const reactionTrayHtml = showTray
    ? `<div class="reaction-tray" id="${trayId}" role="group" aria-label="Choose reaction">
        ${REACTION_TYPES.map((rt) => `
          <button type="button" class="reaction-tray__btn ${ur === rt.key ? 'is-active' : ''}" data-action="pick-reaction" data-post-id="${esc(post.id)}" data-reaction="${rt.key}" aria-pressed="${ur === rt.key}" aria-label="${rt.label}, ${post.reactions?.[rt.key] || 0} reactions">
            <span class="reaction-tray__glyph">${renderReactionGlyph(rt.key, 20)}</span>
            <span class="reaction-tray__label">${esc(rt.label)}</span>
            <span class="reaction-tray__count">${formatCompactCount(post.reactions?.[rt.key] || 0)}</span>
          </button>`).join('')}
      </div>`
    : '';

  const reactIcon = ur ? renderReactionGlyph(ur, 22) : icon('heart', 22);
  const reactColor = ur ? REACTION_META[ur]?.color : '';
  const reactLabel = ur ? REACTION_META[ur]?.label : 'React';

  const audienceLabel = isPrivate ? 'Residents' : 'Public';

  const mediaWithOverlays = mediaHtml;

  const clampEnabled = showOpenPostLink;
  const textBlock = (withHandle) => (clampEnabled
    ? renderTextBlock(post, bodyHtml, withHandle)
    : `<div class="post-text-wrap"><div class="post-clamp" data-copy-text>${withHandle}${bodyHtml}</div></div>`);

  const subParts = [`@${esc(authorDomain.handle)}`, esc(post.territory), esc(post.createdAtLabel)];
  if (post.isEdited) subParts.push('Edited');

  return `
    <article class="post-card post-card--discover" data-post-card="${esc(post.id)}" id="${articleId}" aria-labelledby="${authorId}">
      ${contextBanner}

      <header class="post-header">
        <a href="profile.html?id=${encodeURIComponent(authorDomain.id)}" class="post-header__avatar" aria-label="Open ${esc(authorDomain.displayName)}'s Domain profile">
          ${renderAvatar(authorDomain, 44)}
        </a>
        <a href="profile.html?id=${encodeURIComponent(authorDomain.id)}" class="post-header__meta">
          <span class="post-header__name" id="${authorId}">
            ${esc(authorDomain.displayName)}
            ${renderVerifiedBadge(authorDomain.isVerified)}
          </span>
          <span class="post-header__sub">${subParts.join(' · ')}</span>
        </a>
        <span class="post-audience ${isPrivate ? 'post-audience--residents' : ''}" role="img" aria-label="${isPrivate ? 'Residents only' : 'Public'}" title="${isPrivate ? 'Residents only' : 'Public'}">${icon(isPrivate ? 'lock' : 'globe', 14)}</span>
        <button type="button" class="post-more-btn" data-action="open-options" data-post-id="${esc(post.id)}" aria-label="Post options" aria-haspopup="menu">
          ${icon('dots', 18)}
        </button>
      </header>

      ${!mediaWithOverlays ? textBlock('') : ''}
      ${mediaWithOverlays}
      ${mediaWithOverlays ? textBlock(`<span class="post-caption__handle">@${esc(authorDomain.handle)}</span> `) : ''}
      ${linkCardHtml}
      ${renderPoll(post)}

      ${renderReactionSummary(post, totalReactions)}
      ${reactionTrayHtml}

      <footer class="post-actions" role="group" aria-label="Post actions">
        <div class="post-actions__group">
          <button type="button"
                  class="post-act ${ur ? 'is-active' : ''}"
                  data-action="toggle-like"
                  data-post-id="${esc(post.id)}"
                  aria-pressed="${Boolean(ur)}"
                  aria-label="${ur ? `You reacted ${reactLabel}. Tap to remove` : 'React with Heart'}. ${totalReactions} reactions."
                  title="React"
                  ${reactColor ? `style="--reaction-heart:${reactColor}"` : ''}>
            <span class="post-act__icon">${reactIcon}</span>
            <span class="post-act__num ${totalReactions ? '' : 'is-zero'}">${formatCompactCount(totalReactions)}</span>
          </button>

          <button type="button" class="post-act" data-action="open-comments" data-post-id="${esc(post.id)}" aria-label="${totalComments} comments. Open discussion.">
            <span class="post-act__icon">${icon('comment', 21)}</span>
            <span class="post-act__num ${totalComments ? '' : 'is-zero'}">${formatCompactCount(totalComments)}</span>
          </button>

          <button type="button" class="post-act ${isPrivate ? 'is-limited' : ''}" data-action="share-post" data-post-id="${esc(post.id)}" aria-label="Share post, ${post.sharesCount || 0} shares">
            <span class="post-act__icon">${icon('share', 20)}</span>
            <span class="post-act__num ${post.sharesCount ? '' : 'is-zero'}">${formatCompactCount(post.sharesCount || 0)}</span>
          </button>
        </div>

        <div class="post-actions__end">
        <button type="button" class="post-act post-act--save ${post.isBookmarked ? 'is-saved' : ''}" data-action="toggle-bookmark" data-post-id="${esc(post.id)}" aria-pressed="${Boolean(post.isBookmarked)}" aria-label="${post.isBookmarked ? 'Remove from bookmarks' : 'Save to bookmarks'}" title="${post.isBookmarked ? 'Saved' : 'Save'}">
          <span class="post-act__icon">${icon(post.isBookmarked ? 'bookmark-filled' : 'bookmark', 20)}</span>
        </button>
        <a href="post.html?id=${encodeURIComponent(post.id)}" class="post-actions__views" aria-label="${formatCompactCount(post.viewCount)} views. Open post analytics.">
          ${icon('views', 18)}
          <span>${formatCompactCount(post.viewCount)}</span>
        </a>
        </div>
      </footer>
    </article>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   CLAMP + MEDIA HANDLERS
   ═══════════════════════════════════════════════════════════════ */

function refreshClamps(root) {
  root.querySelectorAll('.post-clamp[data-clamp]').forEach((el) => {
    const btn = el.parentElement?.querySelector('.post-see-more');
    if (!btn) return;
    const wasClamped = el.classList.contains('is-clamped');
    if (!wasClamped) el.classList.add('is-clamped');
    const over = el.scrollHeight - el.clientHeight > 2;
    if (!wasClamped) el.classList.remove('is-clamped');
    btn.hidden = !over;
  });
}

function applySingleRatio(img) {
  const frame = img.closest('[data-single-frame]');
  if (!frame || !img.naturalWidth) return;
  const nat = img.naturalWidth / img.naturalHeight;
  frame.style.setProperty('--post-media-aspect', clampRatio(nat).toFixed(3));
  const fit = nat < MIN_RATIO || nat > MAX_RATIO;
  frame.classList.toggle('is-fit', fit);
  if (fit && !frame.querySelector('.post-media__blurfill')) {
    const bg = document.createElement('span');
    bg.className = 'post-media__blurfill';
    bg.setAttribute('aria-hidden', 'true');
    bg.style.backgroundImage = `url("${img.currentSrc || img.src}")`;
    frame.insertBefore(bg, frame.firstChild);
  }
}

/* ═══════════════════════════════════════════════════════════════
   DELEGATION
   ═══════════════════════════════════════════════════════════════ */

export function bindPostCardDelegation(containerEl, onStateChange) {
  if (!containerEl) return;

  currentFeedEl = containerEl;
  installGlobalResize();

  if (containerEl.dataset.postBound === '1') return;
  containerEl.dataset.postBound = '1';

  if (activeObserver) {
    activeObserver.disconnect();
    activeObserver = null;
  }

  let clampRaf = 0;
  const scheduleClamp = () => {
    cancelAnimationFrame(clampRaf);
    clampRaf = requestAnimationFrame(() => {
      if (document.contains(containerEl)) refreshClamps(containerEl);
    });
  };

  activeObserver = new MutationObserver(scheduleClamp);
  activeObserver.observe(containerEl, { childList: true, subtree: true });
  scheduleClamp();

  let openReactionPostId = null;
  const lastTapTimes = new Map();

  containerEl.addEventListener('load', (e) => {
    if (!(e.target instanceof HTMLImageElement)) return;
    if (!e.target.matches('[data-media-img]')) return;
    e.target.classList.add('is-loaded');
    const skel = e.target.parentElement?.querySelector('[data-media-skeleton]') || e.target.closest('.post-media__frame')?.querySelector('[data-media-skeleton]');
    if (skel) skel.classList.add('is-hidden');
    e.target.parentElement?.querySelectorAll?.('[data-media-skeleton]').forEach((n) => n.classList.add('is-hidden'));
    applySingleRatio(e.target);
  }, true);

  containerEl.addEventListener('error', (e) => {
    if (!(e.target instanceof HTMLImageElement)) return;
    if (!e.target.matches('[data-media-img]')) return;
    e.target.classList.add('is-error');
    const frame = e.target.closest('.post-media__frame, .post-collage__tile');
    frame?.querySelectorAll('[data-media-skeleton]').forEach((n) => n.classList.add('is-hidden'));
    const errEl = frame?.querySelector('[data-media-error]');
    if (errEl) errEl.hidden = false;
  }, true);

  initLongPress({
    container: containerEl,
    matchSelector: '[data-action="toggle-like"]',
    delay: 380,
    onTrigger: (_evt, btn) => {
      const postId = btn.dataset.postId;
      if (!postId) return;
      openReactionPostId = postId;
      if (onStateChange) onStateChange({ openReactionPostId });
    },
  });

  initLongPress({
    container: containerEl,
    matchSelector: '[data-post-card]',
    excludeSelector: 'button, a, input, textarea, [data-action], [data-copy-text]',
    delay: 520,
    onTrigger: (_evt, cardEl) => {
      const postId = cardEl.dataset.postCard;
      if (!postId) return;
      import('./modals.js').then(({ openPostOptionsModal }) => openPostOptionsModal(postId));
    },
  });

  bindCopyLongPress(containerEl);

  containerEl.addEventListener('click', (e) => {
    if (e.target.closest('.rich-mention, .rich-hashtag, .rich-link, .post-context-banner a')) return;

    const mediaEl = e.target.closest('[data-post-media]');
    if (mediaEl) {
      const postId = mediaEl.dataset.postMedia;
      const idxEl = e.target.closest('[data-photo-index]');
      const photoIndex = idxEl ? Number(idxEl.dataset.photoIndex) || 0 : 0;
      if (postId) {
        const now = Date.now();
        const prev = lastTapTimes.get(postId) || 0;
        if (now - prev < 300) {
          lastTapTimes.set(postId, 0);
          triggerLikeBurst(mediaEl);
          const post = store.getPostById(postId);
          if (post && !post.userReaction) store.reactToPost(postId, 'HEART');
          return;
        }
        lastTapTimes.set(postId, now);
        setTimeout(() => {
          if (lastTapTimes.get(postId) === now) {
            import('./modals.js').then((m) => m.openPhotoViewerModal(postId, photoIndex));
          }
        }, 300);
        return;
      }
    }

    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const postId = btn.dataset.postId;

    if (action === 'toggle-clamp') {
      const wrap = btn.parentElement;
      const clamp = wrap?.querySelector('.post-clamp');
      if (!clamp) return;
      const nowExpanded = clamp.classList.contains('is-clamped');
      clamp.classList.toggle('is-clamped', !nowExpanded);
      btn.textContent = nowExpanded ? 'See less' : 'See more';
      btn.setAttribute('aria-expanded', String(nowExpanded));
      if (nowExpanded) expandedPosts.add(postId); else expandedPosts.delete(postId);
      return;
    }

    if (action === 'toggle-like') {
      const post = store.getPostById(postId);
      if (!post) return;
      if (!post.userReaction) {
        btn.classList.add('is-active');
        triggerLikeBurst(btn);
      }
      store.reactToPost(postId, post.userReaction || 'HEART');
      if (onStateChange) onStateChange({ openReactionPostId });
      return;
    }

    if (action === 'open-reaction-tray') {
      openReactionPostId = openReactionPostId === postId ? null : postId;
      if (onStateChange) onStateChange({ openReactionPostId });
      return;
    }

    if (action === 'pick-reaction') {
      const post = store.getPostById(postId);
      const rt = btn.dataset.reaction;
      store.reactToPost(postId, rt);
      if (post && post.userReaction !== rt) triggerLikeBurst(btn);
      openReactionPostId = null;
      if (onStateChange) onStateChange({ openReactionPostId });
      return;
    }

    if (action === 'vote-poll') {
      store.votePoll(postId, Number(btn.dataset.pollIdx));
      if (onStateChange) onStateChange({ openReactionPostId });
      return;
    }

    if (action === 'toggle-bookmark') {
      store.toggleBookmark(postId);
      if (onStateChange) onStateChange({ openReactionPostId });
      return;
    }

    if (action === 'share-post') {
      import('./modals.js').then((m) => m.openShareModal(postId));
      return;
    }

    if (action === 'open-comments') {
      import('./modals.js').then(({ openCommentsModal }) => openCommentsModal(postId));
      return;
    }

    if (action === 'open-options') {
      import('./modals.js').then(({ openPostOptionsModal }) => openPostOptionsModal(postId));
    }
  });
}