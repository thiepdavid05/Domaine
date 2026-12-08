/* ============================================================================
   DOMANE SAVED — Bookmarked posts
   ════════════════════════════════════════════════════════════════════════════
   PHASE 2 MIGRATION:
     ✓ initAppShell({ onRefresh: render }) — no activeNav args
     ✓ Local PTR removed (shell auto-wires)
     ✓ Filter header action wired
   ────────────────────────────────────────────────────────────────
   DEFERRED TO PHASE 3.1:
     • Current audience filter uses store.canViewPost() which blocks
       Residents-only bookmarks when user has left the Domain.
       Phase 3.1 test will formally verify this via a scenario test.
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { esc } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { renderPostCard, bindPostCardDelegation } from '../components/postCard.js';
import { renderEmptyState, bindEmptyStateActions } from '../components/emptyState.js';

let savedFilter = 'ALL';
let openReactionPostId = null;

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();
  const domMap = new Map(state.domains.map((d) => [d.id, d]));

  /* Phase 2 fix: use store.canViewPost() as the single source of truth.
     This closes the bookmark audience leak (batch 12 §1). */
  const bookmarked = state.posts.filter((p) => {
    if (p.isHiddenByUser || !p.isBookmarked) return false;
    return store.canViewPost(p);
  });
  const filtered = bookmarked.filter((p) => {
    if (savedFilter === 'POLLS') return p.postType === 'POLL';
    if (savedFilter === 'MEDIA') return Boolean(p.media || p.localImageUri || p.artworkSpec || (p.images && p.images.length));
    return true;
  });

  let feedHtml = '';
  if (filtered.length) feedHtml = filtered.map((p) => renderPostCard(p, domMap.get(p.domainId), { openReactionPostId })).join('<div class="section-break"></div>');
  else if (bookmarked.length > 0) feedHtml = renderEmptyState({
    illustration: 'no-results',
    title: 'No saves match this filter',
    message: `You have ${bookmarked.length} saved ${bookmarked.length === 1 ? 'post' : 'posts'}. Try a different filter.`,
    cta: { label: 'Show all saves', actionId: 'clear-filter' },
  });
  else feedHtml = renderEmptyState({
    illustration: 'no-bookmarks',
    title: 'Nothing saved yet',
    message: 'Tap the bookmark icon on any post to save it here for offline reading.',
    cta: { label: 'Explore Domains', href: 'explore.html' },
    size: 'lg',
  });

  root.innerHTML = `
    <section class="saved-header">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
        <div>
          <h1 class="t-h2">Saved Bookmarks</h1>
          <p class="t-body-sm">${bookmarked.length} bookmarked ${bookmarked.length === 1 ? 'dispatch' : 'dispatches'} stored locally</p>
        </div>
        <a href="explore.html" class="btn-pill btn-pill--outline btn-pill--sm">Explore More</a>
      </div>
      <div class="filter-strip" style="padding:0;">
        ${[
          { key: 'ALL', label: `All (${bookmarked.length})` },
          { key: 'MEDIA', label: 'Media & Frames' },
          { key: 'POLLS', label: 'Polls' },
        ].map((c) => `<button type="button" class="chip-pill ${savedFilter === c.key ? 'is-active' : ''}" data-sv="${c.key}">${esc(c.label)}</button>`).join('')}
      </div>
    </section>

    <section class="home-feed-list" id="saved-feed-list">${feedHtml}</section>
  `;

  bindEmptyStateActions(root, {
    'clear-filter': () => { savedFilter = 'ALL'; render(); },
  });

  root.querySelectorAll('[data-sv]').forEach((btn) => {
    btn.addEventListener('click', () => { savedFilter = btn.dataset.sv; render(); });
  });

  const feedEl = document.getElementById('saved-feed-list');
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

initAppShell({ onRefresh: render });

render();
store.subscribe(render);