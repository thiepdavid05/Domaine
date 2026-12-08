/* ============================================================================
   DOMANE SETTINGS — preferences, identity, signout, reset
   ════════════════════════════════════════════════════════════════════════════
   PHASE 2 MIGRATION + FIX:
     ✓ initAppShell({ onRefresh: render }) — no activeNav args
     ✓ formatRankBadge() replaces `|| 118` fallback (audit §2.7)
     ✓ No PTR (settings config has ptr:false anyway)
     ✓ No bottom nav (settings config has nav: 'none')
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { RESONANCE_POLICIES, esc, formatRankBadge } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { icon } from '../components/icons.js';
import { confirm } from '../components/confirm.js';

let resetConfirming = false;
let resetConfirmText = '';

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();
  const me = store.getOwnDomain();
  const session = store.getSession();
  const muted = state.domains.filter((d) => d.isMuted);
  const blocked = state.domains.filter((d) => d.isBlocked);

  /* Phase 2 fix: no fabricated rank display. */
  const hasRank = Number(me?.rankPosition) >= 1;
  const rankBadge = formatRankBadge(me?.rankPosition);

  root.innerHTML = `
    <div class="settings-stack">

      <section class="settings-card settings-card--session">
        <div class="settings-session-row">
          <div class="settings-session-avatar">${me?.initials || 'DM'}</div>
          <div class="settings-session-meta">
            <div class="t-label">${esc(me?.displayName || 'Your Domain')}</div>
            <div class="t-micro">@${esc(me?.handle || 'domain')} · Signed in${session.signedInAt ? ` since ${formatSessionDate(session.signedInAt)}` : ''}</div>
          </div>
          <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" id="set-signout-btn">
            Sign out
          </button>
        </div>
      </section>

      <section class="settings-card">
        <h1 class="t-h2">Domain Settings &amp; Preferences</h1>
        <div class="settings-row">
          <div>
            <div class="t-label">Dark Mode</div>
            <div class="t-micro">Light mode is default; switch anytime with saved preference</div>
          </div>
          <button type="button" class="toggle-switch ${state.isDarkMode ? 'is-on' : ''}" id="set-theme-toggle" aria-label="Toggle Dark Mode">
            <span class="toggle-switch__knob"></span>
          </button>
        </div>
        <div class="settings-row">
          <div>
            <div class="t-label">Show Private Rank Badge on Profile</div>
            <div class="t-micro">${hasRank ? `Display ${rankBadge} on your Domain header` : 'You are not yet ranked — badge will appear when ranked'}</div>
          </div>
          <button type="button" class="toggle-switch ${me?.showRankOnProfile ? 'is-on' : ''}" id="set-rank-toggle" aria-label="Toggle Rank Visibility">
            <span class="toggle-switch__knob"></span>
          </button>
        </div>
      </section>

      <section class="settings-card">
        <h2 class="t-title">Edit Domain Identity</h2>
        <input type="text" id="set-name" class="soft-input" placeholder="Display Name" value="${esc(me?.displayName || '')}" />
        <input type="text" id="set-region" class="soft-input" placeholder="City / Region" value="${esc(me?.region || '')}" />
        <textarea id="set-bio" class="soft-textarea" placeholder="Domain Bio">${esc(me?.bio || '')}</textarea>
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" id="set-save-bio">Save Profile</button>
        </div>
      </section>

      <section class="settings-card">
        <h2 class="t-title">Resonance Attribution Policy</h2>
        ${RESONANCE_POLICIES.map(
          (pol) => `
          <button type="button" class="policy-option ${me?.resonancePolicy === pol.key ? 'is-active' : ''}" data-spol="${pol.key}">
            <div class="t-label">${esc(pol.label)}</div>
            <div class="t-micro">${esc(pol.description)}</div>
          </button>
        `
        ).join('')}
      </section>

      <section class="settings-card">
        <h2 class="t-title">Muted &amp; Blocked Domains</h2>
        ${
          muted.length || blocked.length
            ? `
              ${muted
                .map(
                  (d) => `
                <div class="settings-row">
                  <div>
                    <div class="t-label">${esc(d.displayName)} (Muted)</div>
                    <div class="t-micro">@${esc(d.handle)}</div>
                  </div>
                  <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" data-unmute="${esc(d.id)}">Unmute</button>
                </div>
              `
                )
                .join('')}
              ${blocked
                .map(
                  (d) => `
                <div class="settings-row">
                  <div>
                    <div class="t-label">${esc(d.displayName)} (Blocked)</div>
                    <div class="t-micro">@${esc(d.handle)}</div>
                  </div>
                  <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" data-unblock="${esc(d.id)}">Unblock</button>
                </div>
              `
                )
                .join('')}
            `
            : `<p class="t-body-sm">No muted or blocked Domains.</p>`
        }
      </section>

      <section class="settings-card">
        <h2 class="t-title">Content Library</h2>
        <a href="stories.html" class="settings-nav-row">
          <div>
            <div class="t-label">24h Status Archive</div>
            <div class="t-micro">View expired stories from your Domain</div>
          </div>
          ${icon('chevron-right', 18)}
        </a>
        <a href="saved.html" class="settings-nav-row">
          <div>
            <div class="t-label">Saved Bookmarks</div>
            <div class="t-micro">Posts you bookmarked for later</div>
          </div>
          ${icon('chevron-right', 18)}
        </a>
        <a href="studio.html" class="settings-nav-row">
          <div>
            <div class="t-label">Creator Studio</div>
            <div class="t-micro">Analytics, DGI, and content governance</div>
          </div>
          ${icon('chevron-right', 18)}
        </a>
      </section>

      <section class="settings-card">
        <h2 class="t-title">Local Data &amp; Storage</h2>
        <p class="t-body-sm">All changes, bookmarks, uploaded photos, and messages persist locally in your browser offline storage.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" id="set-export-btn">Export JSON</button>
          ${
            resetConfirming
              ? `<div class="settings-reset-confirm">
                  <div class="t-label">Type "reset" to confirm</div>
                  <input
                    type="text"
                    id="set-reset-input"
                    class="soft-input"
                    placeholder="reset"
                    value="${esc(resetConfirmText)}"
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                  />
                  <div class="settings-reset-actions">
                    <button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" id="set-reset-cancel">Cancel</button>
                    <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" id="set-reset-go" ${resetConfirmText === 'reset' ? '' : 'disabled'}>
                      Reset Everything
                    </button>
                  </div>
                </div>`
              : `<button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" id="set-reset-btn">Reset Demo Data</button>`
          }
        </div>
      </section>

    </div>
  `;

  attachHandlers();
}

function formatSessionDate(ts) {
  try {
    const d = new Date(ts);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return 'recently';
  }
}

function attachHandlers() {
  const root = document.getElementById('page-root');
  if (!root) return;

  document.getElementById('set-theme-toggle')?.addEventListener('click', () => store.toggleTheme());
  document.getElementById('set-rank-toggle')?.addEventListener('click', () => store.toggleShowRankOnProfile());

  document.getElementById('set-signout-btn')?.addEventListener('click', async () => {
    const ok = await confirm({
      title: 'Sign out?',
      message: 'You can sign back in anytime. Your Domain, posts, Residents, and messages stay safe.',
      confirmLabel: 'Sign out',
      cancelLabel: 'Cancel',
      iconName: 'shield',
    });
    if (ok) {
      store.signOut();
      window.location.replace('signup.html?mode=signin');
    }
  });

  document.getElementById('set-save-bio')?.addEventListener('click', () => {
    store.updateOwnBio({
      displayName: document.getElementById('set-name')?.value,
      region: document.getElementById('set-region')?.value,
      bio: document.getElementById('set-bio')?.value,
    });
  });

  root.querySelectorAll('[data-spol]').forEach((btn) => {
    btn.addEventListener('click', () => store.setOwnResonancePolicy(btn.dataset.spol));
  });

  root.querySelectorAll('[data-unmute]').forEach((btn) => {
    btn.addEventListener('click', () => store.unmuteDomain(btn.dataset.unmute));
  });

  root.querySelectorAll('[data-unblock]').forEach((btn) => {
    btn.addEventListener('click', () => store.unblockDomain(btn.dataset.unblock));
  });

  document.getElementById('set-export-btn')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store.getState(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'domane-state-export.json';
    a.click();
    URL.revokeObjectURL(url);
    store.toast('Domain data exported');
  });

  document.getElementById('set-reset-btn')?.addEventListener('click', () => {
    resetConfirming = true;
    resetConfirmText = '';
    render();
    setTimeout(() => document.getElementById('set-reset-input')?.focus(), 60);
  });

  document.getElementById('set-reset-cancel')?.addEventListener('click', () => {
    resetConfirming = false;
    resetConfirmText = '';
    render();
  });

  const resetInput = document.getElementById('set-reset-input');
  if (resetInput) {
    resetInput.addEventListener('input', (e) => {
      resetConfirmText = e.target.value;
      const goBtn = document.getElementById('set-reset-go');
      if (goBtn) {
        goBtn.disabled = resetConfirmText !== 'reset';
      }
    });
    resetInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && resetConfirmText === 'reset') {
        e.preventDefault();
        doReset();
      }
    });
  }

  document.getElementById('set-reset-go')?.addEventListener('click', () => {
    if (resetConfirmText === 'reset') doReset();
  });

  function doReset() {
    resetConfirming = false;
    resetConfirmText = '';
    store.resetDemoData();
    render();
  }
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({ onRefresh: render });

render();
store.subscribe(render);