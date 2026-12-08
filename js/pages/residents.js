/* ============================================================================
   DOMANE RESIDENTS — Directory
   ════════════════════════════════════════════════════════════════════════════
   PHASE 6 CHANGES:
     ✓ "Sample Residents" tab renamed to "Top Domains"
     ✓ Copy added under the tab row explaining what each tab shows
     ✓ The third tab still shows top-ranked Domains (not real Residents)
       because the store doesn't have per-Domain resident lists yet.
       Real per-Domain resident data is a Phase 9 feature. This tab is
       honest about what it shows.
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { esc, formatCompactCount, formatRankBadge } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { renderAvatar, renderVerifiedBadge } from '../components/icons.js';
import { renderEmptyState } from '../components/emptyState.js';

let directoryTab = 'JOINED';

const TAB_COPY = {
  JOINED: 'Domains you have joined as a Resident',
  SUGGESTED: 'Domains worth discovering',
  TOP_DOMAINS: 'Highest-ranked Domains on Domane right now',
};

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();
  const me = store.getOwnDomain();

  const joined = state.domains.filter((d) => !d.isOwnDomain && !d.isBlocked && d.isCurrentUserResident);
  const suggested = state.domains.filter((d) => !d.isOwnDomain && !d.isBlocked && !d.isCurrentUserResident).slice(0, 14);
  const topDomains = [...state.domains]
    .filter((d) => !d.isOwnDomain && !d.isBlocked && d.rankPosition >= 1 && d.rankPosition <= 100)
    .sort((a, b) => a.rankPosition - b.rankPosition)
    .slice(0, 12);

  const list =
    directoryTab === 'JOINED'
      ? joined
      : directoryTab === 'SUGGESTED'
      ? suggested
      : topDomains;

  let gridHtml = '';
  if (list.length) {
    gridHtml = list
      .map(
        (d) => `
        <article class="resident-card">
          <div style="display:flex;align-items:center;gap:10px;">
            <a href="profile.html?id=${encodeURIComponent(d.id)}">${renderAvatar(d, 42)}</a>
            <a href="profile.html?id=${encodeURIComponent(d.id)}" style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;gap:4px;">
                <span class="t-label t-ellipsis">${esc(d.displayName)}</span>
                ${renderVerifiedBadge(d.isVerified)}
              </div>
              <div class="t-micro t-ellipsis">
                ${d.rankPosition >= 1 ? `${formatRankBadge(d.rankPosition)} · ` : ''}${esc(d.category)} · ${formatCompactCount(d.residentCount)} Residents
              </div>
            </a>
          </div>
          <p class="t-body-sm" style="color:var(--ink);">${esc(d.bio)}</p>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;">
            <a href="profile.html?id=${encodeURIComponent(d.id)}" class="t-label" style="color:var(--brand-blue);">Visit Domain</a>
            <button type="button" class="btn-pill btn-pill--sm ${d.isCurrentUserResident ? 'btn-pill--outline' : 'btn-pill--primary'}" data-rjoin="${esc(d.id)}">
              ${d.isCurrentUserResident ? 'Resident ✓' : 'Join'}
            </button>
          </div>
        </article>
      `
      )
      .join('');
  } else if (directoryTab === 'JOINED') {
    gridHtml = renderEmptyState({
      illustration: 'no-residents',
      title: "You haven't joined any Domains yet",
      message: 'Joining a Domain makes you a Resident. You see their posts in Residents, and you can interact with them.',
      cta: { label: 'Find Domains', href: 'explore.html' },
      size: 'lg',
    });
  } else if (directoryTab === 'SUGGESTED') {
    gridHtml = renderEmptyState({
      illustration: 'no-results',
      title: 'No Domains to suggest',
      message: "You're already a Resident of every Domain in the network.",
      cta: { label: 'Explore Domains', href: 'explore.html' },
    });
  } else {
    gridHtml = renderEmptyState({
      illustration: 'no-results',
      title: 'No ranked Domains yet',
      message: 'Rankings appear once Domains have published and gathered Residents.',
      cta: { label: 'Explore Domains', href: 'explore.html' },
    });
  }

  const ownResidentCount = me?.residentCount || 0;

  root.innerHTML = `
    <section class="residents-header">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
        <div>
          <h1 class="t-h2">Residents Directory</h1>
          <p class="t-body-sm">${formatCompactCount(ownResidentCount)} ${ownResidentCount === 1 ? 'Resident' : 'Residents'} in your Domain · You reside in ${joined.length} ${joined.length === 1 ? 'Domain' : 'Domains'}</p>
        </div>
      </div>

      <div class="mode-tabs" role="tablist">
        <button type="button" class="mode-tab ${directoryTab === 'JOINED' ? 'is-active' : ''}" data-rtab="JOINED">
          <span>Joined (${joined.length})</span>
          <span class="mode-tab__bar"></span>
        </button>
        <button type="button" class="mode-tab ${directoryTab === 'SUGGESTED' ? 'is-active' : ''}" data-rtab="SUGGESTED">
          <span>Suggested</span>
          <span class="mode-tab__bar"></span>
        </button>
        <button type="button" class="mode-tab ${directoryTab === 'TOP_DOMAINS' ? 'is-active' : ''}" data-rtab="TOP_DOMAINS">
          <span>Top Domains</span>
          <span class="mode-tab__bar"></span>
        </button>
      </div>
      <p class="t-micro" style="padding:8px 16px 4px;">${esc(TAB_COPY[directoryTab] || '')}</p>
    </section>

    ${
      list.length
        ? `<section class="residents-grid">${gridHtml}</section>`
        : gridHtml
    }
  `;

  root.querySelectorAll('[data-rtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      directoryTab = btn.dataset.rtab;
      /* Legacy support — old persisted state might reference MY_RESIDENTS */
      if (directoryTab === 'MY_RESIDENTS') directoryTab = 'TOP_DOMAINS';
      render();
    });
  });

  root.querySelectorAll('[data-rjoin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wasJoined = btn.textContent.includes('✓');
      if (!wasJoined) {
        btn.textContent = 'Resident ✓';
        btn.classList.remove('btn-pill--primary');
        btn.classList.add('btn-pill--outline');
      } else {
        btn.textContent = 'Join';
        btn.classList.remove('btn-pill--outline');
        btn.classList.add('btn-pill--primary');
      }
      store.toggleResident(btn.dataset.rjoin);
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({ onRefresh: render });

render();
store.subscribe(render);