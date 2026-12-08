/* ============================================================================
   DOMANE RANKINGS — Top 100 cap, DGI snapshot, honest period tabs
   ════════════════════════════════════════════════════════════════════════════
   PHASE 5 CHANGES:
     ✓ Daily / Weekly / Monthly tabs disabled (no historical snapshots exist)
     ✓ "All-time" renamed to "Current" — reflects what's actually shown
     ✓ Note added explaining historical snapshots are pending
     ✓ formatRankBadge everywhere
     ✓ Click handler only wired for available windows
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { CATEGORIES, esc, computeDgiScore, formatCompactCount, formatRankBadge } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { renderAvatar, renderVerifiedBadge } from '../components/icons.js';
import { renderScrollFooter, attachInfiniteScroll } from '../components/skeleton.js';

/* Phase 5: only ALL_TIME is available — historical snapshots don't exist yet.
   Disabling the others rather than showing no-op tabs that lie to the user. */
const WINDOWS = [
  { key: 'DAILY', label: 'Daily', available: false },
  { key: 'WEEKLY', label: 'Weekly', available: false },
  { key: 'MONTHLY', label: 'Monthly', available: false },
  { key: 'ALL_TIME', label: 'Current', available: true },
];

let selectedWindow = 'ALL_TIME';
let selectedCategory = 'All';
let visibleLimit = 25;

function getWindowScore(domain) {
  /* Current DGI snapshot only. Historical period scores are pending. */
  return computeDgiScore(domain.dgi);
}

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();

  const top100 = state.domains
    .filter((d) => d.rankPosition >= 1 && d.rankPosition <= 100)
    .filter((d) => selectedCategory === 'All' || d.category === selectedCategory)
    .sort((a, b) => a.rankPosition - b.rankPosition)
    .slice(0, 100);

  const podium = top100.slice(0, 3);
  const boardSlice = top100.slice(3, Math.min(100, visibleLimit));
  const shownCount = Math.min(top100.length, 3 + boardSlice.length);
  const hasMore = shownCount < top100.length;

  const me = store.getOwnDomain();
  const ownRankLabel = Number(me?.rankPosition) >= 1
    ? `My Rank ${formatRankBadge(me.rankPosition)}`
    : 'My Rank';

  root.innerHTML = `
    <section class="rankings-header-band">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div>
          <h1 class="t-h2">Domane Top 100</h1>
          <p class="t-body-sm">Current DGI snapshot · Strictly capped at #100</p>
        </div>
        <a href="studio.html" class="btn-pill btn-pill--outline btn-pill--sm">${esc(ownRankLabel)}</a>
      </div>

      <div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:2px;">
        ${WINDOWS.map(
          (w) => `<button
            type="button"
            class="chip-pill ${selectedWindow === w.key ? 'is-ink-active' : ''}"
            data-win="${w.key}"
            ${!w.available ? 'disabled aria-disabled="true" title="Historical period rankings coming soon"' : ''}
          >${esc(w.label)}</button>`
        ).join('')}
      </div>
      <p class="t-micro" style="margin-top:4px;">Historical period rankings coming soon. Showing current DGI snapshot.</p>

      <div class="filter-strip" style="padding:4px 0 0;">
        ${CATEGORIES.map(
          (c) => `<button type="button" class="chip-pill ${selectedCategory === c ? 'is-active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`
        ).join('')}
      </div>
    </section>

    <div class="section-break"></div>

    <section class="podium-list podium-list--grid">
      ${podium
        .map((d, idx) => {
          const isFirst = idx === 0;
          const score = getWindowScore(d);
          return `
            <a href="profile.html?id=${encodeURIComponent(d.id)}" class="podium-card ${isFirst ? 'podium-card--first' : ''}">
              <span class="podium-rank">${formatRankBadge(d.rankPosition)}</span>
              ${renderAvatar(d, 44)}
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:4px;">
                  <span class="t-title t-ellipsis">${esc(d.displayName)}</span>
                  ${renderVerifiedBadge(d.isVerified)}
                </div>
                <div class="t-micro">${esc(d.category)} · ${formatCompactCount(d.residentCount)} Residents</div>
              </div>
              <div class="rank-score-col">
                <div class="t-metric" style="color:${isFirst ? 'var(--brand-blue)' : 'var(--ink)'};">${score}</div>
                <div class="t-micro">DGI</div>
              </div>
            </a>
          `;
        })
        .join('')}
    </section>

    <section class="rankings-table-card">
      ${boardSlice
        .map((d) => {
          const deltaLabel = d.rankDelta > 0 ? `+${d.rankDelta}` : d.rankDelta === 0 ? '—' : `${d.rankDelta}`;
          const score = getWindowScore(d);
          return `
            <a href="profile.html?id=${encodeURIComponent(d.id)}" class="rank-row">
              <span class="rank-row__pos">${formatRankBadge(d.rankPosition)}</span>
              ${renderAvatar(d, 36)}
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:4px;">
                  <span class="t-label t-ellipsis">${esc(d.displayName)}</span>
                  ${renderVerifiedBadge(d.isVerified)}
                </div>
                <div class="t-micro">${esc(d.category)} · ${formatCompactCount(d.residentCount)} Residents</div>
              </div>
              <div class="rank-score-col">
                <div class="t-label t-num">${score} DGI</div>
                <div class="t-micro ${d.rankDelta > 0 ? 'rank-delta--up' : ''}">${deltaLabel}</div>
              </div>
            </a>
          `;
        })
        .join('')}
    </section>

    ${renderScrollFooter({ hasMore, totalShown: shownCount, itemLabel: 'ranked Domains (max 100)' })}
  `;

  /* Phase 5: only wire click handlers for available windows.
     Disabled buttons don't fire click anyway, but skipping the listener
     avoids ever setting `selectedWindow` to an unavailable value. */
  root.querySelectorAll('[data-win]:not([disabled])').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedWindow = btn.dataset.win;
      render();
    });
  });

  root.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCategory = btn.dataset.cat;
      visibleLimit = 25;
      render();
    });
  });

  if (hasMore) {
    attachInfiniteScroll('scroll-sentinel', () => {
      visibleLimit = Math.min(100, visibleLimit + 25);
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