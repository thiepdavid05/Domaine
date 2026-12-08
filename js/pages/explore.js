/* ============================================================================
   DOMANE EXPLORE — search, categories, domain carousel, feed
   ════════════════════════════════════════════════════════════════════════════
   PHASE 7 CHANGES (over Phase 2):
     ✓ Search input debounced 180ms — no full page re-render per keystroke
     ✓ Split render() into full shell + updateContent()
     ✓ Input stays mounted → focus preserved across searches
     ✓ Post card interactions trigger updateContent() → no shell flicker
     ✓ Infinite scroll now safe from cascade (skeleton.js fix)
     ✓ All prior a11y fixes preserved
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { CATEGORIES, esc, formatCompactCount, getParam } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { icon, renderAvatar, renderVerifiedBadge } from '../components/icons.js';
import { renderPostCard, bindPostCardDelegation } from '../components/postCard.js';
import { renderFeedSkeletonHtml, renderScrollFooter, attachInfiniteScroll } from '../components/skeleton.js';
import { renderEmptyState, bindEmptyStateActions } from '../components/emptyState.js';
import { announce } from '../core/a11y.js';

const DEBOUNCE_MS = 180;
const initialCat = getParam('cat', 'All');
let searchQuery = '';
let selectedCategory = CATEGORIES.includes(initialCat) ? initialCat : 'All';
let visibleCount = 4;
let openReactionPostId = null;
let initialSkeleton = true;
let lastQuery = '';
let inputDebounce = null;

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */

function getFilteredData() {
  const state = store.getState();
  const domMap = new Map(state.domains.map((d) => [d.id, d]));
  const q = searchQuery.trim().toLowerCase();

  const matchingDomains = state.domains
    .filter((d) => !d.isOwnDomain && !d.isBlocked)
    .filter((d) => selectedCategory === 'All' || d.category === selectedCategory)
    .filter((d) => !q || d.displayName.toLowerCase().includes(q) || d.handle.toLowerCase().includes(q) || (d.bio || '').toLowerCase().includes(q) || d.category.toLowerCase().includes(q))
    .slice(0, 12);

  const publicPosts = state.posts.filter((p) => {
    if (p.isHiddenByUser || p.audienceScope !== 'PUBLIC') return false;
    if (!store.canViewPost(p)) return false;
    const author = domMap.get(p.domainId);
    if (!author || author.isBlocked || author.isMuted) return false;
    if (selectedCategory !== 'All' && author.category !== selectedCategory) return false;
    if (q && !p.body.toLowerCase().includes(q) && !author.displayName.toLowerCase().includes(q) && !(p.territory || '').toLowerCase().includes(q)) return false;
    return true;
  });

  return { state, domMap, matchingDomains, publicPosts };
}

/* ═══════════════════════════════════════════════════════════════
   RENDER PIECES
   ═══════════════════════════════════════════════════════════════ */

function renderSearchBand() {
  return `
    <section class="explore-search-band">
      <div class="explore-search-band__head">
        <a href="search.html" class="explore-advanced-search-link">
          ${icon('explore', 16)}
          <span>Search Domains, posts, people, topics</span>
        </a>
      </div>
      <div class="explore-search-box">
        <span class="explore-search-box__icon" aria-hidden="true">${icon('explore', 17)}</span>
        <input type="search" id="explore-search-input" class="soft-input" placeholder="Filter public content..." value="${esc(searchQuery)}" autocomplete="off" aria-label="Filter public content" />
        <button type="button" id="explore-clear-btn" class="explore-search-box__clear" aria-label="Clear search" ${!searchQuery ? 'hidden' : ''}>${icon('close', 16)}</button>
      </div>
      <div class="filter-strip" role="radiogroup" aria-label="Filter by category" style="padding-left:0;padding-right:0;">
        ${CATEGORIES.map((cat) => `<button type="button" class="chip-pill ${selectedCategory === cat ? 'is-active' : ''}" data-cat="${esc(cat)}" role="radio" aria-checked="${selectedCategory === cat}">${esc(cat)}</button>`).join('')}
      </div>
    </section>
  `;
}

function renderContentBody() {
  const { matchingDomains, publicPosts } = getFilteredData();
  const q = searchQuery.trim();
  const slice = publicPosts.slice(0, visibleCount);
  const hasMore = visibleCount < publicPosts.length;

  const domainsHtml = matchingDomains.length
    ? `<div class="discover-carousel explore-discover-grid">
        ${matchingDomains.map((d) => `
          <article class="discover-card" aria-label="${esc(d.displayName)} Domain">
            <div style="display:flex;align-items:center;gap:10px;">
              <a href="profile.html?id=${encodeURIComponent(d.id)}" aria-label="Open ${esc(d.displayName)}'s profile">${renderAvatar(d, 40)}</a>
              <a href="profile.html?id=${encodeURIComponent(d.id)}" style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;gap:4px;">
                  <span class="t-label t-ellipsis">${esc(d.displayName)}</span>
                  ${renderVerifiedBadge(d.isVerified)}
                </div>
                <div class="t-micro t-ellipsis">${esc(d.category)} · ${formatCompactCount(d.residentCount)} Residents</div>
              </a>
            </div>
            <p class="discover-card__bio">${esc(d.bio)}</p>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;">
              <a href="profile.html?id=${encodeURIComponent(d.id)}" class="t-label" style="color:var(--brand-blue);">Visit Domain</a>
              <button type="button" class="btn-pill btn-pill--sm ${d.isCurrentUserResident ? 'btn-pill--outline' : 'btn-pill--primary'}" data-join-domain="${esc(d.id)}" aria-pressed="${d.isCurrentUserResident}" aria-label="${d.isCurrentUserResident ? 'Leave' : 'Join'} ${esc(d.displayName)}'s Domain">
                ${d.isCurrentUserResident ? 'Resident' : 'Join'}
              </button>
            </div>
          </article>
        `).join('')}
      </div>`
    : renderEmptyState({
        illustration: 'no-search',
        title: 'No Domains match this filter',
        message: 'Try a different category or a different keyword.',
        cta: { label: 'Clear filters', actionId: 'clear-filters' },
      });

  let feedHtml = '';
  if (initialSkeleton) feedHtml = renderFeedSkeletonHtml(2);
  else if (slice.length) feedHtml = slice.map((p) => {
    const domMap = new Map(store.getState().domains.map((d) => [d.id, d]));
    return renderPostCard(p, domMap.get(p.domainId), { openReactionPostId });
  }).join('<div class="section-break"></div>');
  else if (q || selectedCategory !== 'All') feedHtml = renderEmptyState({
    illustration: 'no-results',
    title: 'No Public posts match',
    message: 'Residents-only dispatches are strictly excluded from Explore. Try a different filter.',
    cta: { label: 'Clear filters', actionId: 'clear-filters' },
  });
  else feedHtml = renderEmptyState({
    illustration: 'no-posts',
    title: 'No Public posts yet',
    message: 'Be the first to publish a Public dispatch — or check back soon.',
    cta: { label: 'Create a post', href: 'compose.html' },
  });

  return `
    <section class="discover-band" aria-label="Public Domains">
      <div class="discover-band__head">
        <h2 class="t-title">Public Domains</h2>
        <span class="t-micro" aria-live="polite">${matchingDomains.length} matching</span>
      </div>
      ${domainsHtml}
    </section>

    <div class="section-break"></div>

    <div class="stream-head surface-band">
      <h2 class="t-title">Public Discovery Stream</h2>
      <span class="t-micro">Public posts only</span>
    </div>

    <section class="home-feed-list" id="explore-feed-list" role="feed" aria-label="Public posts discovery stream" aria-busy="${initialSkeleton}" aria-live="polite">${feedHtml}</section>

    ${!initialSkeleton && slice.length ? renderScrollFooter({ hasMore, totalShown: slice.length, itemLabel: 'public posts' }) : ''}
  `;
}

/* ═══════════════════════════════════════════════════════════════
   RENDER — full shell vs partial content
   ═══════════════════════════════════════════════════════════════ */

function render() {
  if (inputDebounce) { clearTimeout(inputDebounce); inputDebounce = null; }

  const root = document.getElementById('page-root');
  if (!root) return;

  root.innerHTML = `
    ${renderSearchBand()}
    <div class="section-break"></div>
    <div id="explore-content">
      ${renderContentBody()}
    </div>
  `;

  bindShellHandlers();
  bindContentHandlers();
  announceIfQuerySettled();
}

function updateContent() {
  const el = document.getElementById('explore-content');
  if (!el) return;
  el.innerHTML = renderContentBody();
  bindContentHandlers();
  announceIfQuerySettled();
}

function announceIfQuerySettled() {
  const { publicPosts } = getFilteredData();
  const currentQuery = searchQuery.trim();
  if (!initialSkeleton && currentQuery !== lastQuery) {
    if (currentQuery && publicPosts.length === 0) {
      announce(`No results for ${currentQuery}`);
    } else if (currentQuery) {
      announce(`${publicPosts.length} ${publicPosts.length === 1 ? 'post' : 'posts'} found for ${currentQuery}`);
    }
    lastQuery = currentQuery;
  }
}

/* ═══════════════════════════════════════════════════════════════
   HANDLERS — shell
   ═══════════════════════════════════════════════════════════════ */

function bindShellHandlers() {
  const searchInput = document.getElementById('explore-search-input');
  searchInput?.addEventListener('input', (e) => {
    searchQuery = e.target.value;

    const clearBtn = document.getElementById('explore-clear-btn');
    if (clearBtn) clearBtn.hidden = !searchQuery;

    if (inputDebounce) clearTimeout(inputDebounce);
    inputDebounce = setTimeout(() => {
      inputDebounce = null;
      visibleCount = 4;
      updateContent();
    }, DEBOUNCE_MS);
  });

  document.getElementById('explore-clear-btn')?.addEventListener('click', () => {
    searchQuery = '';
    const el = document.getElementById('explore-search-input');
    if (el) {
      el.value = '';
      el.focus({ preventScroll: true });
    }
    const clearBtn = document.getElementById('explore-clear-btn');
    if (clearBtn) clearBtn.hidden = true;
    if (inputDebounce) { clearTimeout(inputDebounce); inputDebounce = null; }
    visibleCount = 4;
    updateContent();
  });

  document.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCategory = btn.dataset.cat;
      visibleCount = 4;
      announce(`Category: ${selectedCategory}`);
      /* Full re-render so category chip active state updates */
      render();
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   HANDLERS — content body only
   ═══════════════════════════════════════════════════════════════ */

function bindContentHandlers() {
  const contentEl = document.getElementById('explore-content');
  if (!contentEl) return;

  bindEmptyStateActions(contentEl, {
    'clear-filters': () => {
      searchQuery = '';
      selectedCategory = 'All';
      visibleCount = 4;
      announce('Filters cleared');
      render();
    },
  });

  contentEl.querySelectorAll('[data-join-domain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wasJoined = btn.getAttribute('aria-pressed') === 'true';
      btn.setAttribute('aria-pressed', String(!wasJoined));
      btn.textContent = wasJoined ? 'Join' : 'Resident';
      btn.classList.toggle('btn-pill--primary', wasJoined);
      btn.classList.toggle('btn-pill--outline', !wasJoined);
      store.toggleResident(btn.dataset.joinDomain);
    });
  });

  const feedEl = document.getElementById('explore-feed-list');
  if (feedEl) {
    bindPostCardDelegation(feedEl, (opts) => {
      openReactionPostId = opts.openReactionPostId ?? null;
      updateContent(); /* Partial re-render preserves search input */
    });
  }

  const { publicPosts } = getFilteredData();
  const hasMore = visibleCount < publicPosts.length;
  if (!initialSkeleton && hasMore) {
    attachInfiniteScroll('scroll-sentinel', () => {
      visibleCount += 3;
      updateContent();
    });
  }
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({
  onRefresh: async () => {
    if (inputDebounce) { clearTimeout(inputDebounce); inputDebounce = null; }
    initialSkeleton = true;
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
    await new Promise((r) => setTimeout(r, 500));
    visibleCount = 4;
    openReactionPostId = null;
    initialSkeleton = false;
    render();
    announce('Explore refreshed');
  },
});

render();
store.subscribe(render);

setTimeout(() => {
  initialSkeleton = false;
  updateContent();
}, 220);