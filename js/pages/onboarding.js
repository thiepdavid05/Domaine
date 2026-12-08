/* ============================================================================
   DOMANE ONBOARDING — 5-step first-visit flow + Domain wizard
   ════════════════════════════════════════════════════════════════════════════
   PHASE 1 REWRITE — fixes from audit:
     🚨 v1 checked ONBOARDED_KEY only. After signOut, ONBOARDED_KEY remained
        '1', so onboarding redirected to index.html → index gate saw
        signedIn=false → redirected to onboarding → loop forever.
     ✅ v2 checks BOTH signedIn AND onboarded.
     🚨 v1 skipToDemo discarded signIn result — one validation change away
        from infinite loop.
     ✅ v2 checks result.ok before persisting.
     🚨 v1 had no reserved-handle check.
     ✅ v2 uses isHandleReserved from utils.js.
   ═══════════════════════════════════════════════════════════════════════════ */

import { store, ONBOARDED_KEY } from '../core/store.js';
import { CURRENT_USER_DOMAIN_ID } from '../data/seed.js';
import { CATEGORIES, esc, isHandleReserved } from '../core/utils.js';
import { icon } from '../components/icons.js';

const CATEGORIES_LIST = CATEGORIES.filter((c) => c !== 'All');

let step = 1;
let handleValue = '';
let displayNameValue = '';
let categoryValue = 'Photography';
let handleStatus = { state: 'idle', msg: '' };
let nameStatus = { state: 'idle', msg: '' };
let demoAudience = 'PUBLIC';
let demoEchoOpen = false;

/* ═══════════════════════════════════════════════════════════════
   BOOTSTRAP — the critical gate
   ═══════════════════════════════════════════════════════════════ */

function bootstrap() {
  // Redirect home ONLY if both signed in AND onboarded.
  // Otherwise, render onboarding. This closes the sign-out loop.
  let onboarded = false;
  try { onboarded = localStorage.getItem(ONBOARDED_KEY) === '1'; } catch {}
  if (onboarded && store.isSignedIn()) {
    window.location.replace('index.html');
    return;
  }
  render();
}

function persistAndGoHome() {
  try { localStorage.setItem(ONBOARDED_KEY, '1'); } catch {}
  window.location.replace('index.html');
}

function skipToDemo() {
  const result = store.signIn({ email: 'demo@domane.app', password: 'demo' });
  if (result?.ok) persistAndGoHome();
}

/* ═══════════════════════════════════════════════════════════════
   RENDER
   ═══════════════════════════════════════════════════════════════ */

function render() {
  const root = document.getElementById('onboarding-root');
  if (!root) return;

  let body = '';
  if (step === 1) body = renderWelcome();
  else if (step === 2) body = renderOwnDomain();
  else if (step === 3) body = renderResonate();
  else if (step === 4) body = renderRank();
  else if (step === 5) body = renderReady();
  else if (step === 6) body = renderWizard();

  root.innerHTML = body;
  attachHandlers();
}

function renderDots(currentStep) {
  const total = 5;
  return `
    <div class="onb-dots" aria-hidden="true">
      ${Array.from({ length: total }, (_, i) => `
        <span class="onb-dot ${i < currentStep ? 'is-done' : ''} ${i === currentStep - 1 ? 'is-active' : ''}"></span>
      `).join('')}
    </div>
  `;
}

function renderWelcome() {
  return `
    <div class="onb-step onb-step--welcome" data-onb-step="1">
      <div class="onb-hero-bg">
        <img src="https://picsum.photos/seed/domane-welcome-lisbon/1200/1800" alt="" />
        <div class="onb-hero-scrim"></div>
      </div>
      <div class="onb-welcome-inner">
        <header class="onb-brand">
          <img src="assets/images/domane-logo.png" alt="" />
          <span>Domane</span>
        </header>
        <div class="onb-welcome-spacer"></div>
        <div class="onb-welcome-text">
          <h1 class="onb-display">One person.<br/>One Domain.</h1>
          <p class="onb-sub">A social home you own. Publish your world. Grow your Residents.</p>
        </div>
        <div class="onb-welcome-actions">
          <button type="button" class="onb-btn-primary" data-onb-action="next">Get started</button>
          <button type="button" class="onb-btn-ghost" data-onb-action="skip-demo">Continue as demo</button>
          <a href="signup.html?mode=signin" class="onb-link">Already have an account? <strong>Sign in</strong></a>
        </div>
      </div>
    </div>
  `;
}

function renderOwnDomain() {
  const isPublic = demoAudience === 'PUBLIC';
  return `
    <div class="onb-step onb-step--feature" data-onb-step="2">
      <div class="onb-feature-shell">
        <button type="button" class="onb-skip" data-onb-action="skip-demo">Skip</button>
        <div class="onb-feature-media">
          <div class="onb-audience-demo">
            <div class="onb-audience-toggle" role="group">
              <button type="button" class="onb-aud-toggle-btn ${isPublic ? 'is-active' : ''}" data-onb-aud="PUBLIC">${icon('globe', 14)}<span>Public</span></button>
              <button type="button" class="onb-aud-toggle-btn ${!isPublic ? 'is-active' : ''}" data-onb-aud="RESIDENTS_ONLY">${icon('lock', 14)}<span>Residents</span></button>
            </div>
            <div class="onb-mini-post ${isPublic ? 'is-public' : 'is-private'}">
              <div class="onb-mini-post__header">
                <div class="onb-mini-avatar">ER</div>
                <div class="onb-mini-meta"><div class="onb-mini-name">Elena Rostova</div><div class="onb-mini-handle">@elenarostova</div></div>
                <div class="onb-mini-aud-badge ${isPublic ? 'audience-pill audience-pill--public' : 'audience-pill audience-pill--residents'}">
                  ${icon(isPublic ? 'globe' : 'lock', 10)}<span>${isPublic ? 'Public' : 'Residents'}</span>
                </div>
              </div>
              <div class="onb-mini-media"></div>
              <div class="onb-mini-caption">Kunsthaus at 07:40, waiting for the light.</div>
              <div class="onb-mini-hint">${isPublic ? 'Anyone can discover this post' : 'Only Residents of this Domain can see this'}</div>
            </div>
          </div>
        </div>
        <div class="onb-feature-text">
          <div class="onb-kicker">Own your Domain</div>
          <h2 class="onb-h2">You own the keys.</h2>
          <p class="onb-body">Only you publish inside your Domain. Residents join to follow. Nobody else posts in your name.</p>
        </div>
        <div class="onb-feature-footer">
          ${renderDots(1)}
          <button type="button" class="onb-btn-primary" data-onb-action="next">Continue</button>
        </div>
      </div>
    </div>
  `;
}

function renderResonate() {
  return `
    <div class="onb-step onb-step--feature" data-onb-step="3">
      <div class="onb-feature-shell">
        <button type="button" class="onb-skip" data-onb-action="skip-demo">Skip</button>
        <div class="onb-feature-media">
          <div class="onb-echo-demo">
            <div class="onb-echo-card">
              <div class="onb-echo-banner">${icon('echo', 12)}<span>Domain Echo · via @elenarostova</span></div>
              <div class="onb-echo-header">
                <div class="onb-mini-avatar onb-mini-avatar--me">AM</div>
                <div class="onb-mini-meta"><div class="onb-mini-name">Alex Mercer</div><div class="onb-mini-handle">@alexmercer</div></div>
              </div>
              <div class="onb-echo-media"></div>
              <div class="onb-echo-caption">Alfama steps, 08:10. Paired with Zurich.</div>
              ${demoEchoOpen ? `
                <div class="onb-echo-lineage">
                  <div class="onb-echo-lineage-row"><span class="onb-echo-lineage-dot"></span><span><strong>@alexmercer</strong> — original</span></div>
                  <div class="onb-echo-lineage-row"><span class="onb-echo-lineage-dot onb-echo-lineage-dot--host"></span><span><strong>@elenarostova</strong> — echoed with attribution</span></div>
                </div>
              ` : ''}
              <button type="button" class="onb-echo-btn" data-onb-action="toggle-echo">${demoEchoOpen ? 'Hide attribution' : 'See attribution'}</button>
            </div>
          </div>
        </div>
        <div class="onb-feature-text">
          <div class="onb-kicker">Discover &amp; Resonate</div>
          <h2 class="onb-h2">Your content travels — always attributed.</h2>
          <p class="onb-body">Other Domains can feature your public posts with a click-through back to you. You control who can echo.</p>
        </div>
        <div class="onb-feature-footer">
          ${renderDots(2)}
          <button type="button" class="onb-btn-primary" data-onb-action="next">Continue</button>
        </div>
      </div>
    </div>
  `;
}

function renderRank() {
  const pillars = [
    { label: 'Resident Strength', pct: 25 },
    { label: 'Engagement Quality', pct: 30 },
    { label: 'Audience Reach', pct: 20 },
    { label: 'Growth Momentum', pct: 15 },
    { label: 'Cross-Domain Influence', pct: 10 },
  ];
  return `
    <div class="onb-step onb-step--feature" data-onb-step="4">
      <div class="onb-feature-shell">
        <button type="button" class="onb-skip" data-onb-action="skip-demo">Skip</button>
        <div class="onb-feature-media">
          <div class="onb-rank-demo">
            <div class="onb-rank-header">
              <div><div class="onb-rank-kicker">DGI · Your Score</div><div class="onb-rank-score">72.4</div></div>
              <span class="onb-rank-tag">Top 100</span>
            </div>
            <div class="onb-rank-pillars">
              ${pillars.map((p, i) => `
                <div class="onb-rank-pillar">
                  <div class="onb-rank-pillar-label"><span>${p.label}</span><span class="onb-rank-pillar-pct">${p.pct}%</span></div>
                  <div class="onb-rank-pillar-track"><div class="onb-rank-pillar-fill" style="animation-delay:${i * 90}ms"></div></div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
        <div class="onb-feature-text">
          <div class="onb-kicker">Grow &amp; Rank</div>
          <h2 class="onb-h2">Ranked by what matters.</h2>
          <p class="onb-body">The Domane Growth Index scores five signals. No pay-to-win. Your rank is private unless you show it.</p>
        </div>
        <div class="onb-feature-footer">
          ${renderDots(3)}
          <button type="button" class="onb-btn-primary" data-onb-action="next">Continue</button>
        </div>
      </div>
    </div>
  `;
}

function renderReady() {
  return `
    <div class="onb-step onb-step--ready" data-onb-step="5">
      <div class="onb-ready-inner">
        <button type="button" class="onb-skip" data-onb-action="skip-demo">Skip</button>
        <div class="onb-ready-hero"><img src="https://picsum.photos/seed/domane-ready-lisbon/900/1100" alt="" /></div>
        <div class="onb-ready-text">
          <h2 class="onb-display onb-display--sm">Ready to build<br/>yours?</h2>
          <p class="onb-sub onb-sub--dark">It takes 30 seconds. You can change everything later.</p>
        </div>
        <div class="onb-ready-actions">
          <button type="button" class="onb-btn-primary" data-onb-action="wizard">Create your Domain</button>
          <button type="button" class="onb-btn-ghost onb-btn-ghost--dark" data-onb-action="skip-demo">Continue as demo</button>
        </div>
        <div class="onb-ready-dots">${renderDots(4)}</div>
      </div>
    </div>
  `;
}

function validateHandle(v) {
  if (!v) return { state: 'idle', msg: '' };
  if (v.length < 3) return { state: 'err', msg: 'At least 3 characters' };
  if (isHandleReserved(v)) return { state: 'err', msg: 'That handle is reserved' };
  const taken = store.getState().domains.some((d) => d.id !== CURRENT_USER_DOMAIN_ID && d.handle === v);
  if (taken) return { state: 'err', msg: 'Already taken' };
  return { state: 'ok', msg: `@${v} is available` };
}

function validateName(v) {
  if (!v.trim()) return { state: 'idle', msg: '' };
  return { state: 'ok', msg: 'Looks good' };
}

function renderFieldHint(status, idleHint) {
  if (status.state === 'ok') return `<div class="onb-field-hint is-ok">✓ ${esc(status.msg)}</div>`;
  if (status.state === 'err') return `<div class="onb-field-hint is-err">${esc(status.msg)}</div>`;
  return idleHint ? `<div class="onb-field-hint">${esc(idleHint)}</div>` : '';
}

function renderWizard() {
  const canSubmit = handleStatus.state === 'ok' && nameStatus.state === 'ok';
  return `
    <div class="onb-step onb-step--wizard" data-onb-step="6">
      <div class="onb-wizard-shell">
        <header class="onb-wizard-header">
          <button type="button" class="onb-back-btn" data-onb-action="back" aria-label="Back">${icon('back', 20)}</button>
          <span class="onb-wizard-step">Create Domain</span>
        </header>
        <div class="onb-wizard-body">
          <div class="onb-wizard-heading">
            <h2 class="onb-h2 onb-h2--dark">Create your Domain</h2>
            <p class="onb-body onb-body--dark">Pick a handle and a display name. These are yours.</p>
          </div>
          <div class="onb-field">
            <label class="onb-field-label" for="onb-handle">Handle</label>
            <div class="onb-handle-input-wrap ${handleStatus.state === 'ok' ? 'is-ok' : (handleStatus.state === 'err' ? 'is-err' : '')}">
              <span class="onb-handle-prefix">@</span>
              <input type="text" id="onb-handle" class="onb-handle-input" placeholder="yourname" value="${esc(handleValue)}" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="24" />
            </div>
            ${renderFieldHint(handleStatus, 'Lowercase letters, numbers, dots, underscores')}
          </div>
          <div class="onb-field">
            <label class="onb-field-label" for="onb-name">Display name</label>
            <input type="text" id="onb-name" class="soft-input onb-input" placeholder="e.g. Alex Mercer" value="${esc(displayNameValue)}" autocomplete="off" maxlength="40" />
            ${renderFieldHint(nameStatus)}
          </div>
          <div class="onb-field">
            <label class="onb-field-label">Primary category</label>
            <div class="onb-chips">
              ${CATEGORIES_LIST.map((cat) => `<button type="button" class="onb-chip ${categoryValue === cat ? 'is-active' : ''}" data-onb-cat="${esc(cat)}">${esc(cat)}</button>`).join('')}
            </div>
          </div>
        </div>
        <footer class="onb-wizard-footer">
          <button type="button" class="onb-btn-primary" data-onb-action="submit-wizard" ${!canSubmit ? 'disabled' : ''}>Create Domain</button>
        </footer>
      </div>
    </div>
  `;
}

function attachHandlers() {
  const root = document.getElementById('onboarding-root');
  if (!root) return;

  root.querySelectorAll('[data-onb-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.onbAction;
      if (action === 'next') { step = Math.min(6, step + 1); render(); }
      else if (action === 'skip-demo') skipToDemo();
      else if (action === 'wizard') { step = 6; render(); }
      else if (action === 'back') { step = Math.max(1, step - 1); render(); }
      else if (action === 'submit-wizard') submitWizard();
      else if (action === 'toggle-echo') { demoEchoOpen = !demoEchoOpen; render(); }
    });
  });

  root.querySelectorAll('[data-onb-aud]').forEach((btn) => {
    btn.addEventListener('click', () => { demoAudience = btn.dataset.onbAud; render(); });
  });

  root.querySelectorAll('[data-onb-cat]').forEach((btn) => {
    btn.addEventListener('click', () => { categoryValue = btn.dataset.onbCat; render(); });
  });

  const handleInput = document.getElementById('onb-handle');
  if (handleInput) {
    handleInput.addEventListener('input', (e) => {
      const cleaned = e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24);
      handleValue = cleaned;
      handleStatus = validateHandle(cleaned);

      const wrap = handleInput.parentElement;
      if (wrap) {
        wrap.classList.remove('is-ok', 'is-err');
        if (handleStatus.state === 'ok') wrap.classList.add('is-ok');
        else if (handleStatus.state === 'err') wrap.classList.add('is-err');
      }

      const field = wrap?.parentElement;
      const oldHint = field?.querySelector('.onb-field-hint');
      if (oldHint) oldHint.remove();
      if (field) {
        const hintHtml = renderFieldHint(handleStatus, 'Lowercase letters, numbers, dots, underscores');
        if (hintHtml) field.insertAdjacentHTML('beforeend', hintHtml);
      }

      if (cleaned !== e.target.value) {
        e.target.value = cleaned;
        e.target.setSelectionRange(cleaned.length, cleaned.length);
      }

      const submitBtn = root.querySelector('[data-onb-action="submit-wizard"]');
      if (submitBtn) submitBtn.disabled = !(handleStatus.state === 'ok' && nameStatus.state === 'ok');
    });
  }

  const nameInput = document.getElementById('onb-name');
  if (nameInput) {
    nameInput.addEventListener('input', (e) => {
      displayNameValue = e.target.value;
      nameStatus = validateName(displayNameValue);

      const field = nameInput.closest('.onb-field');
      const oldHint = field?.querySelector('.onb-field-hint');
      if (oldHint) oldHint.remove();
      if (field) {
        const hintHtml = renderFieldHint(nameStatus);
        if (hintHtml) field.insertAdjacentHTML('beforeend', hintHtml);
      }

      const submitBtn = root.querySelector('[data-onb-action="submit-wizard"]');
      if (submitBtn) submitBtn.disabled = !(handleStatus.state === 'ok' && nameStatus.state === 'ok');
    });
  }
}

function submitWizard() {
  if (handleStatus.state !== 'ok') { store.toast(handleStatus.msg || 'Pick an available handle'); return; }
  if (!displayNameValue.trim()) { store.toast('Add a display name'); return; }
  const result = store.signUp({ handle: handleValue, displayName: displayNameValue, category: categoryValue });
  if (result.ok) persistAndGoHome();
}

bootstrap();