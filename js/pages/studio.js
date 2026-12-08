/* ============================================================================
   DOMANE STUDIO — Creator analytics, KPIs, DGI, Library, Moderation, Settings
   ════════════════════════════════════════════════════════════════════════════
   PHASE 6 RESPONSE 3 CHANGES (over Phase 5):
     ✓ Library now filters by publication state (All / Published / Drafts / Scheduled)
     ✓ Library card actions differ per state:
         - Published: Pin, Echo, Switch audience, Add to Highlight, Edit, Inspect, Delete
         - Draft: Edit, Publish now, Delete
         - Scheduled: Publish now, Cancel to draft, Delete
     ✓ Add to Highlight opens openAddToHighlightModal
     ✓ New MODERATION tab showing own content moderation history
     ✓ Scheduled posts show scheduledFor date in library card
     ✓ All Phase 5 honesty fixes preserved (retention pending, no fake targets)
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { createSeriesForRange, CURRENT_USER_DOMAIN_ID } from '../data/seed.js';
import {
  RESONANCE_POLICIES,
  TERRITORIES,
  esc,
  formatCompactCount,
  formatRankBadge,
  formatRelativeTime,
  formatDateShort,
  computeDgiScore,
  getTotalCommentsCount,
  getTotalReactions,
  getPostImages,
} from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import {
  renderLineSeriesSvg,
  renderDgiPillarsHtml,
  renderReachVsViewsSvg,
  renderResonanceFunnelHtml,
} from '../components/charts.js';
import {
  openEditPostModal,
  openAddToHighlightModal,
} from '../components/modals.js';
import { renderEmptyState } from '../components/emptyState.js';

const TABS = ['OVERVIEW', 'PERFORMANCE', 'LIBRARY', 'MODERATION', 'SETTINGS'];
const LIBRARY_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'PUBLISHED', label: 'Published' },
  { key: 'DRAFT', label: 'Drafts' },
  { key: 'SCHEDULED', label: 'Scheduled' },
];

const params = new URLSearchParams(location.search);
const urlTab = (params.get('tab') || '').toUpperCase();
const urlFilter = (params.get('filter') || '').toUpperCase();

let studioTab = TABS.includes(urlTab) ? urlTab : 'OVERVIEW';
let libraryFilter = LIBRARY_FILTERS.some((f) => f.key === urlFilter) ? urlFilter : 'ALL';
let selectedSeriesIdx = null;

const num = (v) => Number(v) || 0;

function delta(series, key) {
  if (series.length < 2) return null;
  const a = num(series[series.length - 1][key]);
  const b = num(series[series.length - 2][key]);
  return b ? ((a - b) / b) * 100 : null;
}

function deltaChip(d, suffix = 'vs prior') {
  if (d == null) return `<span class="st-delta st-delta--flat">— ${suffix}</span>`;
  const up = d >= 0;
  return `<span class="st-delta ${up ? 'st-delta--up' : 'st-delta--down'}">${up ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}% ${suffix}</span>`;
}

function sparkline(values, w = 120, h = 36) {
  if (!values.length) return '';
  const max = Math.max(...values), min = Math.min(...values), span = max - min || 1;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 4 - ((v - min) / span) * (h - 8)).toFixed(1)}`);
  return `<svg class="st-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <polygon points="0,${h} ${pts.join(' ')} ${w},${h}" class="st-spark__area"/>
    <polyline points="${pts.join(' ')}" class="st-spark__line"/></svg>`;
}

function kpi({ label, value, note, spark, tone = '', hero = false, extra = '', wide = false }) {
  return `<article class="st-kpi ${hero ? 'st-kpi--hero' : 'st-kpi--sm'} ${wide ? 'st-kpi--wide' : ''} ${tone ? `st-kpi--${tone}` : ''}">
    <div class="st-kpi__label">${esc(label)}</div>
    <div class="st-kpi__value">${value}</div>
    <div class="st-kpi__foot">${note}</div>
    ${extra ? `<div class="st-kpi__extra">${extra}</div>` : ''}
    ${spark ? `<div class="st-kpi__spark">${spark}</div>` : ''}
  </article>`;
}

function card(title, sub, body, aside = '') {
  return `<section class="chart-card st-card">
    <div class="chart-card__head"><div><h2 class="t-title">${title}</h2>${sub ? `<p class="t-micro">${sub}</p>` : ''}</div>${aside}</div>${body}</section>`;
}

/* ═══════════════════════════════════════════════════════════════
   LIBRARY HELPERS
   ═══════════════════════════════════════════════════════════════ */

function getLibraryPosts(state) {
  const mine = state.posts.filter((p) => p.domainId === CURRENT_USER_DOMAIN_ID && !p.isHiddenByUser);
  return mine.filter((p) => {
    if (libraryFilter === 'ALL') return true;
    return p.publicationState === libraryFilter;
  });
}

function renderLibraryCard(p) {
  const isDraft = p.publicationState === 'DRAFT';
  const isScheduled = p.publicationState === 'SCHEDULED';
  const isPublished = p.publicationState === 'PUBLISHED';
  const audienceLabel = p.audienceScope === 'RESIDENTS_ONLY' ? 'Residents-only' : 'Public';
  const stateLabel = isDraft ? 'Draft' : isScheduled ? 'Scheduled' : audienceLabel;
  const stateClass = isDraft
    ? 'audience-pill--residents'
    : isScheduled
    ? 'audience-pill--residents'
    : p.audienceScope === 'RESIDENTS_ONLY'
    ? 'audience-pill--residents'
    : 'audience-pill--public';

  const scheduledNote = isScheduled && p.scheduledFor
    ? `<div class="t-micro" style="color:var(--brand-blue);font-weight:600;">Scheduled for ${formatDateShort(p.scheduledFor)} at ${new Date(p.scheduledFor).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</div>`
    : '';

  const draftNote = isDraft
    ? `<div class="t-micro" style="color:var(--text-muted);">Draft created ${formatRelativeTime(p.createdAt)}</div>`
    : '';

  const actions = isPublished
    ? `
      <button type="button" class="btn-pill btn-pill--sm ${p.isPinned ? 'btn-pill--primary' : 'btn-pill--outline'}" data-st-pin="${esc(p.id)}">${p.isPinned ? 'Pinned ✓' : 'Pin Post'}</button>
      ${p.audienceScope === 'PUBLIC' ? `<button type="button" class="btn-pill btn-pill--sm ${p.isResonanceEligible ? 'btn-pill--primary' : 'btn-pill--outline'}" data-st-echo="${esc(p.id)}">${p.isResonanceEligible ? 'Echo On' : 'Echo Off'}</button>` : ''}
      <button type="button" class="btn-pill btn-pill--sm btn-pill--subtle" data-st-aud="${esc(p.id)}">Switch to ${p.audienceScope === 'PUBLIC' ? 'Residents-only' : 'Public'}</button>
      <button type="button" class="btn-pill btn-pill--sm btn-pill--outline" data-st-highlight="${esc(p.id)}">Add to Highlight</button>
      <button type="button" class="btn-pill btn-pill--sm btn-pill--outline" data-st-edit="${esc(p.id)}">Edit</button>
      <a href="post.html?id=${encodeURIComponent(p.id)}" class="btn-pill btn-pill--sm btn-pill--outline">Inspect</a>
      <button type="button" class="btn-pill btn-pill--sm btn-pill--subtle" data-st-del="${esc(p.id)}">Delete</button>
    `
    : `
      <button type="button" class="btn-pill btn-pill--sm btn-pill--primary" data-st-publish="${esc(p.id)}">Publish now</button>
      ${isScheduled ? `<button type="button" class="btn-pill btn-pill--sm btn-pill--outline" data-st-cancel-sched="${esc(p.id)}">Cancel to Draft</button>` : ''}
      <button type="button" class="btn-pill btn-pill--sm btn-pill--outline" data-st-edit="${esc(p.id)}">Edit</button>
      <a href="post.html?id=${encodeURIComponent(p.id)}" class="btn-pill btn-pill--sm btn-pill--outline">Inspect</a>
      <button type="button" class="btn-pill btn-pill--sm btn-pill--subtle" data-st-del="${esc(p.id)}">Delete</button>
    `;

  const metrics = isPublished
    ? `<div class="t-micro">${formatCompactCount(p.viewCount)} views · ${formatCompactCount(p.qualifiedReach)} reach · ${getTotalReactions(p)} reactions · ${getTotalCommentsCount(p)} comments</div>`
    : `<div class="t-micro">Not yet published — no metrics</div>`;

  const imgs = getPostImages(p);
  let mediaHtml = '';
  if (imgs.length) {
    const shown = imgs.slice(0, 3);
    const extra = imgs.length - shown.length;
    mediaHtml = `<div class="library-media library-media--${shown.length}" aria-label="${imgs.length} attached ${imgs.length === 1 ? 'photo' : 'photos'}">
      ${shown.map((im, i) => `<span class="library-media__tile"><img src="${esc(im.src)}" alt="${esc(im.alt || 'Post photo')}" loading="lazy" decoding="async" />${extra > 0 && i === shown.length - 1 ? `<span class="library-media__more">+${extra}</span>` : ''}</span>`).join('')}
    </div>`;
  } else if (p.artworkSpec) {
    mediaHtml = `<div class="library-media library-media--art"><span class="library-media__art-title">${esc(p.artworkSpec.title || 'Artwork')}</span><span class="library-media__art-sub">${esc(p.artworkSpec.subtitle || '')}${p.artworkSpec.durationLabel ? ` · ${esc(p.artworkSpec.durationLabel)}` : ''}</span></div>`;
  }

  return `
    <article class="library-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <span class="audience-pill ${stateClass}">${esc(stateLabel)} · ${esc(p.territory || 'Creative')}</span>
        <span class="t-micro">${esc(p.createdAtLabel || formatRelativeTime(p.createdAt))}</span>
      </div>
      ${scheduledNote}
      ${draftNote}
      <p class="t-body">${esc(p.body || '(No caption)')}</p>
      ${mediaHtml}
      ${metrics}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
        ${actions}
      </div>
    </article>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   MODERATION HELPERS
   ═══════════════════════════════════════════════════════════════ */

function renderModerationTab(state) {
  const history = store.getModerationHistory();

  if (!history.length) {
    return renderEmptyState({
      illustration: 'no-notifications',
      title: 'No moderation actions',
      message: "Your Domain has no moderation history. If any of your content is flagged or restricted, we'll notify you here and in your Notifications.",
      size: 'lg',
    });
  }

  const rows = history
    .map((m) => {
      const post = state.posts.find((p) => p.id === m.postId);
      const actionLabel = m.action === 'REMOVED'
        ? 'Removed'
        : m.action === 'LIMITED'
        ? 'Limited'
        : 'Cleared';
      const actionTone = m.action === 'REMOVED'
        ? 'var(--accent-red)'
        : m.action === 'LIMITED'
        ? 'var(--accent-orange)'
        : 'var(--accent-green)';
      const preview = post ? (post.body || '(No caption)').slice(0, 120) : '(Post no longer available)';
      const linkedPostId = post ? post.id : null;
      return `
        <div class="moderation-row" style="padding:14px 16px;border-bottom:1px solid var(--hairline);display:flex;gap:12px;align-items:flex-start;">
          <span aria-hidden="true" style="flex-shrink:0;width:10px;height:10px;border-radius:50%;margin-top:6px;background:${actionTone};"></span>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <span class="t-label" style="color:${actionTone};">${esc(actionLabel)}</span>
              <span class="t-micro">${esc(formatRelativeTime(m.createdAt))}</span>
            </div>
            <p class="t-body-sm" style="color:var(--ink);margin-bottom:6px;">${esc(preview)}</p>
            ${m.reason ? `<p class="t-micro" style="color:var(--text-secondary);">Reason: ${esc(m.reason)}</p>` : ''}
            ${linkedPostId ? `<a href="post.html?id=${encodeURIComponent(linkedPostId)}" class="t-label" style="color:var(--brand-blue);display:inline-block;margin-top:6px;">View post →</a>` : ''}
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="studio-stack">
      <section class="chart-card">
        <h2 class="t-title" style="margin-bottom:4px;">Moderation history</h2>
        <p class="t-body-sm" style="margin-bottom:12px;">Actions taken on your content by Domane trust &amp; safety. All actions can be appealed within the Notifications view.</p>
        <div>${rows}</div>
      </section>
      <section class="chart-card">
        <h2 class="t-title" style="margin-bottom:8px;">Your content guidelines</h2>
        <ul class="about-list" style="font-size:.85rem;">
          <li>Only publish content you have the right to share.</li>
          <li>Respect privacy — don't share others' private information.</li>
          <li>Residents-only content stays private inside your Domain.</li>
          <li>Domane may limit or remove content that violates policy or law.</li>
        </ul>
      </section>
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   MAIN RENDER
   ═══════════════════════════════════════════════════════════════ */

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();
  const me = store.getOwnDomain();

  // Phase 6.3 — auto-publish scheduled posts that are due
  const dueToPublish = store.getScheduled().filter((p) => p.scheduledFor && p.scheduledFor <= Date.now());
  if (dueToPublish.length > 0) {
    dueToPublish.forEach((p) => store.publishPendingPost(p.id));
    store.toast(`${dueToPublish.length} scheduled post${dueToPublish.length === 1 ? '' : 's'} published`, { type: 'success' });
    // commit triggered emit → will re-render
    return;
  }

  const ownPosts = state.posts.filter((p) => p.domainId === CURRENT_USER_DOMAIN_ID && !p.isHiddenByUser);
  const publishedPosts = ownPosts.filter((p) => p.publicationState === 'PUBLISHED');
  const ownStories = state.stories.filter((st) => st.domainId === CURRENT_USER_DOMAIN_ID);
  const series = createSeriesForRange(state.studioRange);
  const sum = (k) => series.reduce((a, p) => a + num(p[k]), 0);
  const totalViews = sum('qualifiedViews');
  const netResidents = sum('residentNetAdds');
  const resonanceReach = sum('resonanceReach');
  const dgiScore = computeDgiScore(me?.dgi);
  const focusedPoint = selectedSeriesIdx != null ? series[selectedSeriesIdx] : null;

  const psum = (fn) => publishedPosts.reduce((t, p) => t + num(fn(p)), 0);
  const reach = psum((p) => p.qualifiedReach);
  const reactions = psum((p) => getTotalReactions(p));
  const comments = psum((p) => getTotalCommentsCount(p));
  const shares = psum((p) => p.sharesCount);
  const saves = psum((p) => p.savesCount);
  const interactions = reactions + comments + shares + saves;
  const engagement = reach ? (interactions / reach) * 100 : 0;

  const rankBadge = formatRankBadge(me?.rankPosition);
  const hasRank = Number(me?.rankPosition) >= 1;

  const drafts = store.getDrafts();
  const scheduled = store.getScheduled();

  let bodyHtml = '';
  if (studioTab === 'OVERVIEW') {
    bodyHtml = `
      <div class="studio-stack">
        <div class="st-kpi-grid">
          ${kpi({ hero: true, label: 'Qualified Views', value: formatCompactCount(totalViews), note: deltaChip(delta(series, 'qualifiedViews')), spark: sparkline(series.map((p) => p.qualifiedViews), 260, 90),
            extra: `<span>Peak <b>${esc(series.reduce((a, b) => (b.qualifiedViews > a.qualifiedViews ? b : a)).label)}</b></span><span>Avg <b>${formatCompactCount(Math.round(totalViews / series.length))}</b></span><span>Latest <b>${formatCompactCount(series[series.length - 1].qualifiedViews)}</b></span>` })}
          ${kpi({ label: 'Net Residents', value: `+${formatCompactCount(netResidents)}`, note: deltaChip(delta(series, 'residentNetAdds')), spark: sparkline(series.map((p) => p.residentNetAdds), 120, 26) })}
          ${kpi({ label: 'Resonance Reach', value: formatCompactCount(resonanceReach), note: deltaChip(delta(series, 'resonanceReach')), spark: sparkline(series.map((p) => p.resonanceReach), 120, 26) })}
          ${kpi({ label: 'Engagement', value: `${engagement.toFixed(1)}%`, note: `<span class="st-delta st-delta--flat">${formatCompactCount(interactions)} actions / ${formatCompactCount(reach)} reach</span>` })}
          ${kpi({ label: 'Retention', value: '—', note: '<span class="st-delta st-delta--flat">Measurement pending</span>' })}
          ${kpi({ tone: 'accent', wide: true, label: 'Domane Rank', value: rankBadge, note: hasRank ? `<span class="st-delta ${num(me?.rankDelta) >= 0 ? 'st-delta--up' : 'st-delta--down'}">${num(me?.rankDelta) >= 0 ? '▲ Up' : '▼ Down'} ${Math.abs(num(me?.rankDelta))} places · DGI ${dgiScore}</span>` : '<span class="st-delta st-delta--flat">Not yet ranked</span>' })}
        </div>

        ${card('Qualified Views Trend', focusedPoint ? `${esc(focusedPoint.label)}: ${formatCompactCount(focusedPoint.qualifiedViews)} views · +${focusedPoint.residentNetAdds} Residents` : 'Tap any time marker to inspect exact metrics', renderLineSeriesSvg(series, selectedSeriesIdx), '<a href="?tab=PERFORMANCE" class="t-label" data-studio-tab="PERFORMANCE" style="color:var(--brand-blue);">Full performance →</a>')}

        <div class="studio-charts-grid">
          ${card('Domane Growth Index', '5 weighted pillars driving Top 100 eligibility', renderDgiPillarsHtml(me?.dgi), `<span class="st-score">${dgiScore}</span>`)}
          ${card('Resonance Performance', 'Placements, views, and Resident conversions', renderResonanceFunnelHtml(state.resonanceLineage))}
        </div>

        <p class="t-micro st-note" style="padding:4px 0;">Time-series graphs show demo activity. Post-level metrics derive from real interactions. Retention measurement ships when historical Resident cohorts are available.</p>
      </div>`;
  } else if (studioTab === 'PERFORMANCE') {
    const postBars = [...publishedPosts].slice(0, 8).reverse();
    const maxBar = Math.max(1, ...postBars.map((p) => num(p.viewCount)));
    const terr = TERRITORIES.map((t) => {
      const m = publishedPosts.filter((p) => p.territory === t);
      return { t, n: m.length, views: m.reduce((a, p) => a + num(p.viewCount), 0), reach: m.reduce((a, p) => a + num(p.qualifiedReach), 0) };
    }).filter((x) => x.n);
    const maxT = Math.max(1, ...terr.map((x) => x.views));
    const sViews = ownStories.reduce((a, s) => a + num(s.viewCount), 0);
    const sReact = ownStories.reduce((a, s) => a + Object.values(s.reactions || {}).reduce((x, y) => x + num(y), 0), 0);
    const sReplies = ownStories.reduce((a, s) => a + (s.replies || []).length, 0);
    const sPoll = ownStories.reduce((a, s) => a + num(s.pollVotesA) + num(s.pollVotesB), 0);
    const pctInteractions = (n) => (interactions ? (n / interactions) * 100 : 0);
    const mix = [['Reactions', reactions, 'react'], ['Comments', comments, 'comment'], ['Shares', shares, 'share'], ['Saves', saves, 'save']];
    bodyHtml = `
      <div class="studio-stack">
        <div class="st-kpi-grid">
          ${kpi({ hero: true, label: 'Post Views', value: formatCompactCount(psum((p) => p.viewCount)), note: `<span class="st-delta st-delta--flat">${publishedPosts.length} published posts</span>`, spark: sparkline(publishedPosts.slice(0, 8).reverse().map((p) => num(p.viewCount)), 260, 90),
            extra: `<span>Reach <b>${formatCompactCount(reach)}</b></span><span>Actions <b>${formatCompactCount(interactions)}</b></span>` })}
          ${kpi({ label: 'Engagement', value: `${engagement.toFixed(1)}%`, note: `<span class="st-delta st-delta--flat">${formatCompactCount(interactions)} / ${formatCompactCount(reach)} reach</span>` })}
          ${kpi({ label: 'Residents', value: formatCompactCount(num(me?.residentCount)), note: deltaChip(delta(series, 'residentNetAdds'), 'net adds') })}
          ${kpi({ label: 'Shares', value: formatCompactCount(shares), note: '<span class="st-delta st-delta--flat">Public links</span>' })}
          ${kpi({ label: 'Saves', value: formatCompactCount(saves), note: '<span class="st-delta st-delta--flat">Bookmarks</span>' })}
        </div>
        <div class="studio-charts-grid">
          ${card('Post Performance', `Views per post · latest ${postBars.length}`, postBars.length
            ? `<div class="st-bars">${postBars.map((p, i) => `<div class="st-bar" title="${esc(p.body || 'Post')}"><b>${formatCompactCount(num(p.viewCount))}</b><div class="st-bar__track"><i style="height:${Math.max(4, Math.round((num(p.viewCount) / maxBar) * 100))}%"></i></div><span>${i + 1}</span></div>`).join('')}</div>`
            : '<p class="t-body-sm">Publish your first post to see performance here.</p>')}
          ${card('Interaction Mix', 'Actions received by your posts', `
            <div class="st-donut-wrap">
              <div class="st-donut ${interactions ? '' : 'is-empty'}" style="--a:${pctInteractions(reactions)}%;--b:${pctInteractions(reactions + comments)}%;--c:${pctInteractions(reactions + comments + shares)}%"><div><b>${formatCompactCount(interactions)}</b><span>actions</span></div></div>
              <ul class="st-legend">${mix.map(([l, v, k]) => `<li><i class="st-dot st-dot--${k}"></i><span>${l}</span><b>${formatCompactCount(v)}</b></li>`).join('')}</ul>
            </div>`)}
        </div>
        <div class="studio-charts-grid">
          ${card('Territory Performance', 'Views by Domain territory', terr.length
            ? terr.map((x) => `<div class="st-prog"><div class="st-prog__top"><span class="t-label">${esc(x.t)} <small>${x.n} posts</small></span><b>${formatCompactCount(x.views)}</b></div><div class="progress-track"><div class="progress-fill progress-fill--blue" style="width:${Math.round((x.views / maxT) * 100)}%"></div></div></div>`).join('')
            : '<p class="t-body-sm">Appears once you publish posts.</p>')}
          ${card('Stories & Statuses', 'Owner-only activity summary', `<div class="st-mini-grid"><div><b>${formatCompactCount(sViews)}</b><span>Views</span></div><div><b>${formatCompactCount(sReact)}</b><span>Reactions</span></div><div><b>${formatCompactCount(sReplies)}</b><span>Replies</span></div><div><b>${formatCompactCount(sPoll)}</b><span>Poll votes</span></div></div>`, '<a href="stories.html" class="t-label" style="color:var(--brand-blue);">Manage →</a>')}
        </div>
        ${card('Post Reach vs Total Views', 'Qualified reach inside total views', renderReachVsViewsSvg(publishedPosts))}
        <p class="t-micro st-note">Metrics derive from activity stored in this prototype. Reach is summed per post and may count the same person more than once.</p>
      </div>`;
  } else if (studioTab === 'LIBRARY') {
    const libraryPosts = getLibraryPosts(state);

    bodyHtml = `
      <div class="studio-stack">
        <div class="filter-strip" style="padding:0 0 8px;" role="radiogroup" aria-label="Filter library by publication state">
          ${LIBRARY_FILTERS.map((f) => {
            const count = f.key === 'ALL'
              ? ownPosts.length
              : f.key === 'PUBLISHED'
              ? publishedPosts.length
              : f.key === 'DRAFT'
              ? drafts.length
              : scheduled.length;
            return `<button type="button" class="chip-pill ${libraryFilter === f.key ? 'is-active' : ''}" data-lib-filter="${f.key}" role="radio" aria-checked="${libraryFilter === f.key}">
              ${esc(f.label)} (${count})
            </button>`;
          }).join('')}
        </div>
        ${libraryPosts.length
          ? `<div class="studio-stack">${libraryPosts.map(renderLibraryCard).join('')}</div>`
          : `<div class="studio-stack">${renderEmptyState({
              illustration: 'no-posts',
              title: libraryFilter === 'ALL'
                ? 'Your library is empty'
                : `No ${libraryFilter === 'DRAFT' ? 'drafts' : libraryFilter === 'SCHEDULED' ? 'scheduled posts' : 'published posts'}`,
              message: libraryFilter === 'ALL' || libraryFilter === 'PUBLISHED'
                ? 'Publish your first dispatch to populate the library.'
                : libraryFilter === 'DRAFT'
                ? 'Save a post as draft from the composer to see it here.'
                : 'Schedule a post from the composer to see it here.',
              cta: { label: 'Create a post', href: 'compose.html' },
              size: 'lg',
            })}</div>`}
      </div>`;
  } else if (studioTab === 'MODERATION') {
    bodyHtml = renderModerationTab(state);
  } else {
    bodyHtml = `
      <div class="studio-stack">
        <section class="chart-card" style="display:flex;flex-direction:column;gap:10px;">
          <h2 class="t-title">Resonance &amp; Placement Policy</h2>
          <p class="t-body-sm">Control whether other Domains can echo your public posts with attribution.</p>
          ${RESONANCE_POLICIES.map((pol) => `
            <button type="button" class="policy-option ${me?.resonancePolicy === pol.key ? 'is-active' : ''}" data-pol="${pol.key}">
              <div class="t-label">${esc(pol.label)}</div>
              <div class="t-micro">${esc(pol.description)}</div>
            </button>
          `).join('')}
        </section>

        <section class="chart-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div class="t-label">Show Private Rank Badge on Profile</div>
            <div class="t-micro">${hasRank ? `Display ${rankBadge} on your Domain header` : 'You are not yet ranked — badge will appear when ranked'}</div>
          </div>
          <button type="button" class="toggle-switch ${me?.showRankOnProfile ? 'is-on' : ''}" id="studio-rank-toggle" aria-label="Toggle Rank Visibility"><span class="toggle-switch__knob"></span></button>
        </section>
      </div>
    `;
  }

  root.innerHTML = `
    <section class="studio-header-band st-head">
      <div class="st-head__row">
        <div>
          <span class="st-eyebrow">Creator Studio</span>
          <h1 class="t-h2">Domain analytics</h1>
          <p class="t-body-sm">KPIs, growth and governance for ${esc(me?.displayName || 'your Domain')}</p>
        </div>
        <div class="st-range">
          ${[{ key: 'TODAY', label: 'Today' }, { key: 'DAYS_7', label: '7D' }, { key: 'DAYS_30', label: '30D' }, { key: 'DAYS_90', label: '90D' }].map((r) =>
            `<button type="button" class="chip-pill ${state.studioRange === r.key ? 'is-ink-active' : ''}" data-range="${r.key}">${r.label}</button>`).join('')}
        </div>
      </div>
      <div class="mode-tabs studio-tabs" role="tablist" aria-label="Studio sections">
        ${[['OVERVIEW', 'Overview'], ['PERFORMANCE', 'Performance'], ['LIBRARY', 'Library'], ['MODERATION', 'Moderation'], ['SETTINGS', 'Governance']].map(([k, l]) => `
          <button type="button" role="tab" aria-selected="${studioTab === k}" class="mode-tab ${studioTab === k ? 'is-active' : ''}" data-studio-tab="${k}">
            <span>${l}</span><span class="mode-tab__bar"></span>
          </button>`).join('')}
      </div>
    </section>
    ${bodyHtml}
  `;

  /* ── Handlers ── */

  root.querySelector('.studio-tabs .mode-tab.is-active')?.scrollIntoView({ inline: 'center', block: 'nearest' });

  root.querySelectorAll('[data-range]').forEach((btn) => {
    btn.addEventListener('click', () => { selectedSeriesIdx = null; store.setStudioRange(btn.dataset.range); });
  });
  root.querySelectorAll('[data-studio-tab]').forEach((btn) => {
    btn.addEventListener('click', (e) => { e.preventDefault(); studioTab = btn.dataset.studioTab; selectedSeriesIdx = null; render(); });
  });
  root.querySelectorAll('[data-series-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.seriesIdx);
      selectedSeriesIdx = selectedSeriesIdx === idx ? null : idx;
      render();
    });
  });

  /* Library filter */
  root.querySelectorAll('[data-lib-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      libraryFilter = btn.dataset.libFilter;
      render();
    });
  });

  /* Library actions */
  root.querySelectorAll('[data-st-pin]').forEach((btn) => {
    btn.addEventListener('click', () => store.togglePinPost(btn.dataset.stPin));
  });
  root.querySelectorAll('[data-st-echo]').forEach((btn) => {
    btn.addEventListener('click', () => store.togglePostResonanceEligibility(btn.dataset.stEcho));
  });
  root.querySelectorAll('[data-st-aud]').forEach((btn) => {
    btn.addEventListener('click', () => store.togglePostAudience(btn.dataset.stAud));
  });
  root.querySelectorAll('[data-st-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openEditPostModal(btn.dataset.stEdit));
  });
  root.querySelectorAll('[data-st-highlight]').forEach((btn) => {
    btn.addEventListener('click', () => openAddToHighlightModal(btn.dataset.stHighlight));
  });
  root.querySelectorAll('[data-st-publish]').forEach((btn) => {
    btn.addEventListener('click', () => store.publishPendingPost(btn.dataset.stPublish));
  });
  root.querySelectorAll('[data-st-cancel-sched]').forEach((btn) => {
    btn.addEventListener('click', () => store.cancelScheduledPost(btn.dataset.stCancelSched));
  });
  root.querySelectorAll('[data-st-del]').forEach((btn) => {
    btn.addEventListener('click', () => store.deletePost(btn.dataset.stDel));
  });

  /* Governance settings */
  root.querySelectorAll('[data-pol]').forEach((btn) => {
    btn.addEventListener('click', () => store.setOwnResonancePolicy(btn.dataset.pol));
  });
  document.getElementById('studio-rank-toggle')?.addEventListener('click', () => store.toggleShowRankOnProfile());
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({
  onRefresh: render,
  onHeaderAction: {
    export: () => {
      const blob = new Blob([JSON.stringify(store.getState(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `domane-studio-export-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      store.toast('Studio data exported');
    },
  },
});

render();
store.subscribe(render);