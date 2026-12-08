/* ============================================================================
   DOMANE SEARCH — Domains, Posts, People, Topics
   ════════════════════════════════════════════════════════════════════════════
   PHASE 7 CHANGES (over Phase 6 Response 1):
     ✓ Search input debounced 180ms — no full page re-render per keystroke
     ✓ Split render() into renderShell() + renderResultsOnly()
     ✓ Input element stays mounted → focus preserved across searches
     ✓ Clear button visibility toggled without re-rendering
     ✓ Post card interactions trigger renderResultsOnly() → no shell flicker
     ✓ All Phase 2/3/4 a11y fixes preserved
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { CATEGORIES, TERRITORIES, esc, formatCompactCount, getParam } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { icon, renderAvatar, renderVerifiedBadge } from '../components/icons.js';
import { renderPostCard, bindPostCardDelegation } from '../components/postCard.js';
import { renderEmptyState, bindEmptyStateActions } from '../components/emptyState.js';

const RECENT_KEY = 'domane_recent_searches_v1';
const MAX_RECENT = 5;
const DEBOUNCE_MS = 180;
const TABS = [
  { key: 'domains', label: 'Domains' },
  { key: 'posts', label: 'Posts' },
  { key: 'people', label: 'People' },
  { key: 'topics', label: 'Topics' },
];

let activeTab = getParam('tab', 'domains');
if (!TABS.some((t) => t.key === activeTab)) activeTab = 'domains';
let queryValue = getParam('q', '');
let openReactionPostId = null;
let inputDebounce = null;

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */

function getRecentSearches() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(0, MAX_RECENT) : [];
  } catch { return []; }
}

function pushRecentSearch(q) {
  const trimmed = String(q || '').trim();
  if (!trimmed) return;
  const list = getRecentSearches().filter((x) => x.toLowerCase() !== trimmed.toLowerCase());
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([trimmed, ...list].slice(0, MAX_RECENT))); } catch {}
}

function clearRecentSearches() {
  try { localStorage.removeItem(RECENT_KEY); } catch {}
}

function getFilteredData(state) {
  const q = queryValue.trim().toLowerCase();
  const domMap = new Map(state.domains.map((d) => [d.id, d]));
  const visibleDomains = state.domains.filter((d) => !d.isBlocked);

  const matchesDomainQuery = (d) =>
    q && (
      d.displayName.toLowerCase().includes(q) ||
      d.handle.toLowerCase().includes(q) ||
      (d.bio || '').toLowerCase().includes(q) ||
      (d.category || '').toLowerCase().includes(q) ||
      (d.region || '').toLowerCase().includes(q)
    );

  const matchedDomains = q ? visibleDomains.filter((d) => !d.isOwnDomain && matchesDomainQuery(d)) : [];
  const matchedPeople = q ? visibleDomains.filter(matchesDomainQuery) : [];
  const matchedPosts = q
    ? state.posts.filter((p) => {
        if (p.audienceScope !== 'PUBLIC' || p.isHiddenByUser) return false;
        if (!store.canViewPost(p)) return false;
        const author = domMap.get(p.domainId);
        if (!author || author.isBlocked) return false;
        return (
          (p.body || '').toLowerCase().includes(q) ||
          (p.territory || '').toLowerCase().includes(q) ||
          (author.displayName || '').toLowerCase().includes(q) ||
          (author.handle || '').toLowerCase().includes(q)
        );
      })
    : [];

  return { matchedDomains, matchedPeople, matchedPosts, domMap };
}

/* ═══════════════════════════════════════════════════════════════
   RENDER PIECES
   ═══════════════════════════════════════════════════════════════ */

function renderSearchBar() {
  return `
    <div class="search-bar-band">
      <div class="search-bar-wrap">
        <span class="search-bar-icon">${icon('explore', 18)}</span>
        <input type="search" class="search-bar-input" id="search-input"
          placeholder="Search Domains, posts, people, or topics"
          value="${esc(queryValue)}" autocomplete="off" autocapitalize="off" spellcheck="false" />
        <button type="button" class="search-bar-clear" id="search-clear" aria-label="Clear search" ${!queryValue ? 'hidden' : ''}>${icon('close', 16)}</button>
      </div>
    </div>
  `;
}

function renderTabs() {
  return `
    <div class="search-tabs" role="tablist">
      ${TABS.map(
        (t) => `<button type="button" class="search-tab ${activeTab === t.key ? 'is-active' : ''}" data-search-tab="${t.key}" role="tab" aria-selected="${activeTab === t.key}">${t.label}</button>`
      ).join('')}
    </div>
  `;
}

function renderRecentAndSuggestions() {
  const recent = getRecentSearches();
  const suggested = CATEGORIES.filter((c) => c !== 'All');
  return `
    ${recent.length ? `
      <div class="search-recent-wrap">
        <div class="search-recent-head">
          <span class="search-recent-title">Recent searches</span>
          <button type="button" class="search-recent-clear" id="search-clear-recent">Clear</button>
        </div>
        <div class="search-recent-list">
          ${recent.map((q) => `
            <button type="button" class="search-recent-item" data-search-recent="${esc(q)}">
              <span class="search-recent-icon">${icon('explore', 14)}</span>
              <span>${esc(q)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    ` : ''}
    <div class="search-recent-wrap">
      <div class="search-recent-head">
        <span class="search-recent-title">Browse categories</span>
      </div>
    </div>
    <div class="search-suggested-chips">
      ${suggested.map((c) => `<button type="button" class="chip-pill" data-search-cat="${esc(c)}">${esc(c)}</button>`).join('')}
    </div>
  `;
}

function renderDomainsTab(matchedDomains) {
  if (!matchedDomains.length) {
    return renderEmptyState({
      illustration: 'no-search',
      title: 'No Domains found',
      message: `Nothing matched "${queryValue}". Try a different keyword or browse categories.`,
      cta: { label: 'Browse categories', actionId: 'goto-topics' },
      inCard: false,
    });
  }
  return `
    <div class="search-results">
      ${matchedDomains.map((d) => `
        <a href="profile.html?id=${encodeURIComponent(d.id)}" class="search-domain-row">
          ${renderAvatar(d, 44)}
          <div class="search-domain-meta">
            <div class="search-domain-name-row">
              <span class="search-domain-name">${esc(d.displayName)}</span>
              ${renderVerifiedBadge(d.isVerified)}
            </div>
            <div class="search-domain-sub">@${esc(d.handle)} · ${esc(d.category)} · ${formatCompactCount(d.residentCount)} Residents</div>
            <div class="search-domain-bio">${esc(d.bio)}</div>
          </div>
        </a>
      `).join('')}
    </div>
  `;
}

function renderPostsTab(matchedPosts, domMap) {
  if (!matchedPosts.length) {
    return renderEmptyState({
      illustration: 'no-posts',
      title: 'No posts found',
      message: `Nothing matched "${queryValue}". Try a different keyword or search for a Domain.`,
      cta: { label: 'Search Domains', actionId: 'goto-domains' },
      inCard: false,
    });
  }
  return `
    <div class="home-feed-list" id="search-posts-list">
      ${matchedPosts.map((p) => renderPostCard(p, domMap.get(p.domainId), { openReactionPostId })).join('<div class="section-break"></div>')}
    </div>
  `;
}

function renderPeopleTab(matchedPeople) {
  if (!matchedPeople.length) {
    return renderEmptyState({
      illustration: 'no-results',
      title: 'No people found',
      message: `Nothing matched "${queryValue}". Try a different name or handle.`,
      inCard: false,
    });
  }
  return `
    <div class="search-results">
      ${matchedPeople.map((d) => `
        <a href="profile.html?id=${encodeURIComponent(d.id)}" class="search-domain-row">
          ${renderAvatar(d, 48)}
          <div class="search-domain-meta">
            <div class="search-domain-name-row">
              <span class="search-domain-name">${esc(d.displayName)}</span>
              ${renderVerifiedBadge(d.isVerified)}
            </div>
            <div class="search-domain-sub">@${esc(d.handle)} · ${esc(d.region || 'Everywhere')}</div>
            <div class="search-domain-bio">${esc(d.bio)}</div>
          </div>
        </a>
      `).join('')}
    </div>
  `;
}

function renderTopicsTab(state) {
  const q = queryValue.trim().toLowerCase();
  const territoryCounts = {};
  state.posts.forEach((p) => {
    if (p.audienceScope !== 'PUBLIC') return;
    const t = p.territory || 'Other';
    territoryCounts[t] = (territoryCounts[t] || 0) + 1;
  });

  const catCounts = CATEGORIES.filter((c) => c !== 'All').map((c) => ({
    label: c,
    count: state.posts.filter((p) => {
      if (p.audienceScope !== 'PUBLIC') return false;
      const author = state.domains.find((d) => d.id === p.domainId);
      return author && author.category === c;
    }).length,
  }));
  const terrCounts = TERRITORIES.map((t) => ({ label: t, count: territoryCounts[t] || 0 }));

  const matchedCats = q ? catCounts.filter((c) => c.label.toLowerCase().includes(q)) : catCounts;
  const matchedTerrs = q ? terrCounts.filter((c) => c.label.toLowerCase().includes(q)) : terrCounts;

  if (!matchedCats.length && !matchedTerrs.length) {
    return renderEmptyState({
      illustration: 'no-results',
      title: 'No topics found',
      message: `Nothing matched "${queryValue}". Try a different keyword.`,
      inCard: false,
    });
  }

  return `
    ${matchedCats.length ? `
      <div class="search-recent-wrap" style="padding-bottom:0;">
        <div class="search-recent-head"><span class="search-recent-title">Categories</span></div>
      </div>
      <div class="search-topic-grid">
        ${matchedCats.map((c) => `
          <a href="explore.html?cat=${encodeURIComponent(c.label)}" class="search-topic-card">
            <span class="search-topic-label">${esc(c.label)}</span>
            <span class="search-topic-count">${c.count} ${c.count === 1 ? 'post' : 'posts'}</span>
          </a>
        `).join('')}
      </div>
    ` : ''}
    ${matchedTerrs.length ? `
      <div class="search-recent-wrap" style="padding-bottom:0;">
        <div class="search-recent-head"><span class="search-recent-title">Territories</span></div>
      </div>
      <div class="search-topic-grid">
        ${matchedTerrs.map((c) => `
          <a href="explore.html?cat=All" class="search-topic-card">
            <span class="search-topic-label">${esc(c.label)}</span>
            <span class="search-topic-count">${c.count} ${c.count === 1 ? 'post' : 'posts'}</span>
          </a>
        `).join('')}
      </div>
    ` : ''}
  `;
}

function renderResultsBody() {
  const state = store.getState();
  const { matchedDomains, matchedPeople, matchedPosts, domMap } = getFilteredData(state);
  if (!queryValue.trim()) {
    if (activeTab === 'topics') return renderTopicsTab(state);
    return renderRecentAndSuggestions();
  }
  if (activeTab === 'domains') return renderDomainsTab(matchedDomains);
  if (activeTab === 'posts') return renderPostsTab(matchedPosts, domMap);
  if (activeTab === 'people') return renderPeopleTab(matchedPeople);
  return renderTopicsTab(state);
}

/* ═══════════════════════════════════════════════════════════════
   RENDER — full shell (init + tab change) vs partial (input)
   ═══════════════════════════════════════════════════════════════ */

function render() {
  /* Cancel any pending debounce — full re-render supersedes it */
  if (inputDebounce) { clearTimeout(inputDebounce); inputDebounce = null; }

  const root = document.getElementById('page-root');
  if (!root) return;

  root.innerHTML = `<div class="search-shell">
    ${renderSearchBar()}
    ${renderTabs()}
    <div id="search-results-body"></div>
  </div>`;

  bindShellHandlers();
  renderResultsOnly();

  /* Focus input on first mount only — preserves autofocus intent without
     stealing focus from tab buttons on subsequent renders */
  requestAnimationFrame(() => {
    document.getElementById('search-input')?.focus({ preventScroll: true });
  });
}

function renderResultsOnly() {
  const body = document.getElementById('search-results-body');
  if (!body) return;
  body.innerHTML = renderResultsBody();
  bindResultsHandlers();
}

/* ═══════════════════════════════════════════════════════════════
   HANDLERS — shell (input + tabs + clear)
   ═══════════════════════════════════════════════════════════════ */

function bindShellHandlers() {
  const input = document.getElementById('search-input');
  if (input) {
    input.addEventListener('input', (e) => {
      queryValue = e.target.value;

      /* Update clear button visibility immediately — no debounce needed */
      const clearBtn = document.getElementById('search-clear');
      if (clearBtn) clearBtn.hidden = !queryValue;

      /* Debounce results re-render — input element stays mounted so focus
         and cursor are preserved automatically */
      if (inputDebounce) clearTimeout(inputDebounce);
      inputDebounce = setTimeout(() => {
        inputDebounce = null;
        renderResultsOnly();
      }, DEBOUNCE_MS);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        pushRecentSearch(queryValue);
        if (inputDebounce) { clearTimeout(inputDebounce); inputDebounce = null; }
        renderResultsOnly();
      }
    });
  }

  document.getElementById('search-clear')?.addEventListener('click', () => {
    queryValue = '';
    const inputEl = document.getElementById('search-input');
    if (inputEl) {
      inputEl.value = '';
      inputEl.focus({ preventScroll: true });
    }
    const clearBtn = document.getElementById('search-clear');
    if (clearBtn) clearBtn.hidden = true;
    if (inputDebounce) { clearTimeout(inputDebounce); inputDebounce = null; }
    renderResultsOnly();
  });

  document.querySelectorAll('[data-search-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.searchTab;
      if (queryValue.trim()) pushRecentSearch(queryValue);
      render(); /* Full re-render so tab active state updates */
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   HANDLERS — results body only
   ═══════════════════════════════════════════════════════════════ */

function bindResultsHandlers() {
  const body = document.getElementById('search-results-body');
  if (!body) return;

  bindEmptyStateActions(body, {
    'goto-topics': () => { activeTab = 'topics'; render(); },
    'goto-domains': () => { activeTab = 'domains'; render(); },
  });

  document.getElementById('search-clear-recent')?.addEventListener('click', () => {
    clearRecentSearches();
    renderResultsOnly();
  });

  body.querySelectorAll('[data-search-recent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      queryValue = btn.dataset.searchRecent;
      render(); /* Full re-render to update input's value attribute */
    });
  });

  body.querySelectorAll('[data-search-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.location.href = `explore.html?cat=${encodeURIComponent(btn.dataset.searchCat)}`;
    });
  });

  const feedEl = document.getElementById('search-posts-list');
  if (feedEl) {
    bindPostCardDelegation(feedEl, (opts) => {
      openReactionPostId = opts.openReactionPostId ?? null;
      /* Partial re-render preserves input focus */
      renderResultsOnly();
    });
  }
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({ onRefresh: render });

render();
store.subscribe(render);