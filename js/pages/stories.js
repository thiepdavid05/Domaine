/* ============================================================================
   DOMANE STORIES — 24h Statuses: active + archive
   ════════════════════════════════════════════════════════════════════════════
   PHASE 2 MIGRATION:
     ✓ initAppShell({ onRefresh: render }) — no activeNav args
     ✓ Local PTR removed (shell auto-wires)
     ✓ Compose action wired via onHeaderAction
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { CURRENT_USER_DOMAIN_ID } from '../data/seed.js';
import { esc, formatCompactCount } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { icon, renderAvatar, renderVerifiedBadge } from '../components/icons.js';
import { openStoryViewerModal, openEditStoryModal } from '../components/modals.js';
import { confirm } from '../components/confirm.js';
import { renderEmptyState } from '../components/emptyState.js';

let pageTab = 'ACTIVE';
let activeFilter = 'ALL';

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();
  const domMap = new Map(state.domains.map((d) => [d.id, d]));

  const archiveStories = pageTab === 'ARCHIVE' ? store.getArchivedStoriesFor(CURRENT_USER_DOMAIN_ID) : [];
  const activeStories = store.getActiveStories().filter((st) => {
    if (activeFilter === 'RESIDENTS') return st.audienceScope === 'RESIDENTS_ONLY';
    if (activeFilter === 'MINE') return st.domainId === CURRENT_USER_DOMAIN_ID;
    return true;
  });

  let gridHtml = '';
  if (pageTab === 'ACTIVE') {
    if (activeStories.length) gridHtml = activeStories.map((st) => renderActiveCard(st, domMap)).join('');
    else if (activeFilter !== 'ALL') gridHtml = renderEmptyState({
      illustration: 'no-stories',
      title: 'No statuses match this filter',
      message: 'Try showing all active statuses.',
      cta: { label: 'Show all', actionId: 'clear-filter' },
    });
    else gridHtml = renderEmptyState({
      illustration: 'no-stories',
      title: 'No active 24h statuses',
      message: 'Statuses disappear after 24 hours. Publish one to appear in the tray.',
      cta: { label: 'Post a status', href: 'compose.html?mode=story' },
      size: 'lg',
    });
  } else {
    if (archiveStories.length) gridHtml = archiveStories.map((st) => renderArchiveCard(st, domMap)).join('');
    else gridHtml = renderEmptyState({
      illustration: 'no-stories',
      title: 'No archived statuses',
      message: 'Statuses you publish move here 24 hours after they go live.',
      cta: { label: 'Post a status', href: 'compose.html?mode=story' },
      size: 'lg',
    });
  }

  root.innerHTML = `
    <section class="stories-header">
      <div class="stories-header__top">
        <div>
          <h1 class="t-h2">24h Status</h1>
          <p class="t-body-sm">Ephemeral dispatches and live story polls across your Domains</p>
        </div>
        <a href="compose.html?mode=story" class="btn-pill btn-pill--primary btn-pill--sm">${icon('plus', 14)}<span>Post Status</span></a>
      </div>
      <div class="mode-tabs" role="tablist">
        <button type="button" class="mode-tab ${pageTab === 'ACTIVE' ? 'is-active' : ''}" data-page-tab="ACTIVE"><span>Active</span><span class="mode-tab__bar"></span></button>
        <button type="button" class="mode-tab ${pageTab === 'ARCHIVE' ? 'is-active' : ''}" data-page-tab="ARCHIVE"><span>Archive</span><span class="mode-tab__bar"></span></button>
      </div>
    </section>

    ${pageTab === 'ACTIVE' ? `
      <div class="filter-strip" style="padding:10px 16px;">
        ${[
          { key: 'ALL', label: 'All Active' },
          { key: 'RESIDENTS', label: 'Residents-only' },
          { key: 'MINE', label: 'My Status' },
        ].map((c) => `<button type="button" class="chip-pill ${activeFilter === c.key ? 'is-active' : ''}" data-stf="${c.key}">${esc(c.label)}</button>`).join('')}
      </div>
    ` : `
      <div class="stories-archive-hint">
        ${icon('info', 14)}
        <span>Archived statuses are visible only to you. Expired stories move here automatically.</span>
      </div>
    `}

    ${gridHtml.includes('empty-state') ? gridHtml : `<section class="stories-grid">${gridHtml}</section>`}
  `;

  root.querySelector('[data-empty-action="clear-filter"]')?.addEventListener('click', () => {
    activeFilter = 'ALL';
    render();
  });

  root.querySelectorAll('[data-page-tab]').forEach((btn) => {
    btn.addEventListener('click', () => { pageTab = btn.dataset.pageTab; render(); });
  });

  root.querySelectorAll('[data-stf]').forEach((btn) => {
    btn.addEventListener('click', () => { activeFilter = btn.dataset.stf; render(); });
  });

  root.querySelectorAll('[data-open-st]').forEach((btn) => {
    btn.addEventListener('click', () => openStoryViewerModal(btn.dataset.openSt, 0));
  });

  root.querySelectorAll('[data-edit-st]').forEach((btn) => {
    btn.addEventListener('click', () => openEditStoryModal(btn.dataset.editSt));
  });

  root.querySelectorAll('[data-del-st]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await confirm({
        title: 'Delete this status?',
        message: 'It will be permanently removed from your archive. This cannot be undone.',
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        destructive: true,
        iconName: 'trash',
      });
      if (ok) { store.deleteStory(btn.dataset.delSt); render(); }
    });
  });
}

function renderActiveCard(st, domMap) {
  const dom = domMap.get(st.domainId);
  const isOwn = st.domainId === CURRENT_USER_DOMAIN_ID;
  const totalVotes = (st.pollVotesA || 0) + (st.pollVotesB || 0) + (st.pollVotesExtra || []).reduce((a, b) => a + (b || 0), 0);
  return `
    <article class="story-preview-card ${!st.isViewed ? 'is-unread' : ''}">
      <div style="display:flex;align-items:center;gap:10px;width:100%;">
        ${renderAvatar(dom, 40)}
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:4px;">
            <span class="t-label t-ellipsis">${esc(dom?.displayName || 'Domain')}</span>
            ${renderVerifiedBadge(dom?.isVerified)}
          </div>
          <div class="t-micro">${esc(st.createdAtLabel)} · ${esc(st.expiresInLabel)}</div>
        </div>
        <span class="audience-pill ${st.audienceScope === 'RESIDENTS_ONLY' ? 'audience-pill--residents' : 'audience-pill--public'}">
          ${st.audienceScope === 'RESIDENTS_ONLY' ? 'Residents' : 'Public'}
        </span>
      </div>
      ${st.media?.src ? `<div class="story-preview-thumb" style="background-image:url('${esc(st.media.src)}')"></div>` : ''}
      <h2 class="t-title">${esc(st.headline)}</h2>
      <p class="t-body-sm" style="color:var(--ink);">${esc(st.caption)}</p>
      <div style="display:flex;align-items:center;justify-content:space-between;width:100%;margin-top:auto;gap:8px;">
        <span class="t-micro">${formatCompactCount(st.viewCount)} views${totalVotes > 0 ? ` · ${formatCompactCount(totalVotes)} votes` : ''}</span>
        <div style="display:flex;gap:8px;align-items:center;">
          ${isOwn ? `<button type="button" class="btn-pill btn-pill--outline btn-pill--sm" data-edit-st="${esc(st.id)}">Edit</button>` : ''}
          <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" data-open-st="${esc(st.id)}">
            ${st.pollQuestion ? 'Vote / View' : 'Open'}
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderArchiveCard(st, domMap) {
  const dom = domMap.get(st.domainId);
  const dateLabel = st.expiresAt ? new Date(st.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : st.createdAtLabel;
  return `
    <article class="story-preview-card story-preview-card--archive">
      <div style="display:flex;align-items:center;gap:10px;width:100%;">
        ${renderAvatar(dom, 36)}
        <div style="flex:1;min-width:0;">
          <div class="t-label t-ellipsis">${esc(dom?.displayName || 'Domain')}</div>
          <div class="t-micro">Expired ${esc(dateLabel)} · ${esc(st.audienceScope === 'RESIDENTS_ONLY' ? 'Residents-only' : 'Public')}</div>
        </div>
      </div>
      ${st.media?.src ? `<div class="story-preview-thumb" style="background-image:url('${esc(st.media.src)}')"></div>` : ''}
      <h2 class="t-title">${esc(st.headline)}</h2>
      <p class="t-body-sm" style="color:var(--ink);">${esc(st.caption)}</p>
      <div style="display:flex;align-items:center;justify-content:space-between;width:100%;margin-top:auto;gap:8px;">
        <span class="t-micro">${formatCompactCount(st.viewCount)} views</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" data-del-st="${esc(st.id)}">Delete</button>
          <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" data-open-st="${esc(st.id)}">View</button>
        </div>
      </div>
    </article>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({
  onRefresh: render,
  onHeaderAction: {
    compose: () => window.location.href = 'compose.html?mode=story',
  },
});

render();
store.subscribe(render);