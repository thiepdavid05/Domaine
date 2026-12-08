/* ============================================================================
   DOMANE PULL-TO-REFRESH — premium rubber-band physics, three states, haptic
   ════════════════════════════════════════════════════════════════════════════
   Replaces the crude v1 (in gestures.js). Used by every scrollable page.

   Behavior:
     • Only activates when the scroll container is at scrollTop === 0
     • Downward pull moves ONLY the page content (header + bottom nav stay put)
     • The indicator lives in the gap revealed under the header and tracks the pull
     • Pull resistance: displacement = actualPull × 0.5 (feels elastic)
     • Threshold crossed at 80px actual pull → haptic + state 'ready'
     • Release past threshold → state 'refreshing' → onRefresh() → state 'done'
     • Release before threshold → smooth spring snap-back
     • Any upward scroll during pull cancels PTR immediately

   States:
     idle      → hidden
     pulling   → circular arc fills (0% → 100% of threshold)
     ready     → arc pulses; release to refresh
     refreshing → spinner rotates; content stays offset
     done      → checkmark; brief pause; snap back

   Reduced motion:
     • No rubber-band (1:1 pull)
     • Instant state changes (no animation)
     • Snap back is instant
     • Haptic still fires (haptic isn't motion)

   Usage:
     const ptr = initPullToRefresh({
       container: document.getElementById('page-main'),   // scrollable
       onRefresh: async () => { await loadMore(); },
     });
     // later:
     ptr.destroy();
   ============================================================================ */

const STATE_IDLE = 'idle';
const STATE_PULLING = 'pulling';
const STATE_READY = 'ready';
const STATE_REFRESHING = 'refreshing';
const STATE_DONE = 'done';

const ARC_LEN = 94.25;
const HOLD_OFFSET = 60;      /* px the content rests at while refreshing */
const MIN_SPIN_MS = 650;     /* never flash the spinner */

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function haptic(strength = 'light') {
  if (typeof navigator === 'undefined' || !navigator.vibrate) return;
  try {
    navigator.vibrate(strength === 'heavy' ? 14 : strength === 'medium' ? 8 : 5);
  } catch {}
}

/* Rubber-band: fast at first, asymptotically approaches `limit`. */
function rubber(pull, limit) {
  return limit * (1 - Math.exp(-pull / (limit * 1.15)));
}

/**
 * The scroller is the document unless the container scrolls itself.
 * The element that MOVES is always the page content — never <body> — so the
 * sticky header and fixed bottom navigation never shift while pulling.
 */
function resolveTargets(container) {
  const docScroll = document.scrollingElement || document.documentElement;
  const content = document.getElementById('page-main') || container || document.body;
  if (container && container !== docScroll && container !== document.body) {
    const style = window.getComputedStyle(container);
    if (/(auto|scroll)/.test(style.overflowY) && container.scrollHeight > container.clientHeight) {
      return { scroller: container, translateEl: container };
    }
  }
  return { scroller: docScroll, translateEl: content };
}

function headerBottom() {
  const h = document.querySelector('.top-header');
  if (!h) return 0;
  return Math.max(0, Math.round(h.getBoundingClientRect().bottom));
}

/**
 * @param {object} opts
 * @param {HTMLElement} [opts.container]
 * @param {() => Promise<void>|void} opts.onRefresh
 * @param {number} [opts.threshold=78]  actual finger travel (px) that arms the refresh
 * @param {number} [opts.maxPull=170]   finger travel clamp
 * @param {boolean} [opts.haptic=true]
 * @returns {{ destroy: () => void }}
 */
export function initPullToRefresh({
  container = null,
  onRefresh,
  threshold = 78,
  maxPull = 170,
  haptic: hapticEnabled = true,
} = {}) {
  if (typeof document === 'undefined' || typeof onRefresh !== 'function') {
    return { destroy() {} };
  }

  const { scroller, translateEl } = resolveTargets(container);
  const reduced = prefersReducedMotion();

  let state = STATE_IDLE;
  let startY = 0;
  let startX = 0;
  let pull = 0;
  let tracking = false;
  let axisLocked = false;
  let armed = false;
  let raf = 0;
  let pendingOffset = 0;
  let destroyed = false;

  /* ── Indicator ─────────────────────────────────────────── */
  const indicator = document.createElement('div');
  indicator.className = 'ptr-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  indicator.dataset.state = STATE_IDLE;
  indicator.innerHTML = `
    <svg class="ptr-indicator__ring" viewBox="0 0 36 36">
      <circle class="ptr-indicator__track" cx="18" cy="18" r="15" fill="none" stroke-width="2.5"/>
      <circle class="ptr-indicator__arc" cx="18" cy="18" r="15" fill="none" stroke-width="2.5"
              stroke-dasharray="${ARC_LEN}" stroke-dashoffset="${ARC_LEN}" stroke-linecap="round"
              transform="rotate(-90 18 18)"/>
    </svg>
    <svg class="ptr-indicator__check" viewBox="0 0 24 24">
      <path d="M6 12.5l4 4 8-9" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
  document.body.appendChild(indicator);
  const arc = indicator.querySelector('.ptr-indicator__arc');

  /* Live region so screen-reader users still get feedback */
  const live = document.createElement('div');
  live.className = 'sr-only';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  document.body.appendChild(live);

  const setState = (next) => {
    if (state === next) return;
    state = next;
    indicator.dataset.state = next;
  };

  /* Single rAF-batched paint of content offset + indicator */
  const paint = (offset, progress, animate) => {
    pendingOffset = offset;
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      raf = 0;
      const o = pendingOffset;
      translateEl.style.transition = animate && !reduced
        ? 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)'
        : 'none';
      translateEl.style.transform = o > 0.5 ? `translate3d(0, ${o}px, 0)` : '';
      translateEl.style.willChange = o > 0.5 ? 'transform' : '';

      const top = headerBottom();
      const ease = Math.min(1, progress);
      indicator.style.setProperty('--ptr-top', `${top}px`);
      indicator.style.setProperty('--ptr-y', `${Math.max(0, o / 2 - 18)}px`);
      indicator.style.setProperty('--ptr-scale', String(0.55 + 0.45 * ease));
      indicator.style.setProperty('--ptr-opacity', String(o > 2 ? Math.min(1, o / 28) : 0));
      indicator.style.setProperty('--ptr-rotate', `${ease * 200}deg`);
      indicator.classList.toggle('is-animating', Boolean(animate) && !reduced);
      arc.style.strokeDashoffset = String(ARC_LEN - ARC_LEN * ease);
    });
  };

  const settle = (animate = true) => {
    paint(0, 0, animate);
    setState(STATE_IDLE);
    pull = 0;
    armed = false;
    setTimeout(() => {
      if (destroyed) return;
      translateEl.style.transition = '';
      translateEl.style.willChange = '';
    }, animate && !reduced ? 380 : 0);
  };

  /* ── Touch handling ────────────────────────────────────── */
  const onTouchStart = (e) => {
    if (state === STATE_REFRESHING || state === STATE_DONE) return;
    if (e.touches.length !== 1) return;
    if (scroller.scrollTop > 0) return;
    /* Don't hijack gestures that start inside a modal, sheet or horizontal scroller */
    if (e.target.closest?.('.modal-backdrop, .sheet-panel, .photo-viewer, [data-no-ptr]')) return;
    tracking = true;
    axisLocked = false;
    startY = e.touches[0].clientY;
    startX = e.touches[0].clientX;
    pull = 0;
    armed = false;
  };

  const onTouchMove = (e) => {
    if (!tracking || state === STATE_REFRESHING || state === STATE_DONE) return;
    const t = e.touches[0];
    const dy = t.clientY - startY;
    const dx = t.clientX - startX;

    if (!axisLocked) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { tracking = false; return; }
      if (Math.abs(dy) < 6) return;
      axisLocked = true;
    }

    if (dy <= 0 || scroller.scrollTop > 0) {
      tracking = false;
      if (state !== STATE_IDLE) settle(true);
      return;
    }

    if (e.cancelable) e.preventDefault();

    pull = Math.min(dy, maxPull);
    const progress = pull / threshold;
    const offset = reduced ? Math.min(pull * 0.6, 90) : rubber(pull, 104);
    paint(offset, progress, false);

    if (progress >= 1) {
      setState(STATE_READY);
      if (!armed) {
        armed = true;
        if (hapticEnabled) haptic('light');
      }
    } else {
      if (armed) armed = false;
      setState(STATE_PULLING);
    }
  };

  const onTouchEnd = async () => {
    if (!tracking) return;
    tracking = false;
    if (state === STATE_REFRESHING || state === STATE_DONE) return;

    if (state !== STATE_READY) {
      settle(true);
      return;
    }

    setState(STATE_REFRESHING);
    live.textContent = 'Refreshing';
    if (hapticEnabled) haptic('medium');
    paint(HOLD_OFFSET, 1, true);

    const began = Date.now();
    try {
      await onRefresh();
    } catch {
      /* caller handles errors */
    }
    const wait = MIN_SPIN_MS - (Date.now() - began);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (destroyed) return;

    setState(STATE_DONE);
    live.textContent = 'Updated';
    if (hapticEnabled) haptic('light');
    await new Promise((r) => setTimeout(r, reduced ? 80 : 520));
    if (destroyed) return;
    settle(true);
  };

  scroller.addEventListener('touchstart', onTouchStart, { passive: true });
  scroller.addEventListener('touchmove', onTouchMove, { passive: false });
  scroller.addEventListener('touchend', onTouchEnd);
  scroller.addEventListener('touchcancel', onTouchEnd);

  return {
    destroy() {
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', onTouchEnd);
      scroller.removeEventListener('touchcancel', onTouchEnd);
      indicator.remove();
      live.remove();
      translateEl.style.transform = '';
      translateEl.style.transition = '';
      translateEl.style.willChange = '';
    },
  };
}
