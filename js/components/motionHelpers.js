/* ============================================================================
   DOMANE MOTION HELPERS — focus trap, swipe dismiss, like burst, sheet drag
   ════════════════════════════════════════════════════════════════════════════
   PHASE 4 CHANGES:
     ✓ installSheetDrag: fixed pointerType check from `!== 'touch-body'`
       (invalid) to correct skip-if-body-tracking logic. This prevents
       touch double-processing that caused jitter (batch 7 §5).
     ✓ installSheetDrag: setPointerCapture only for mouse/pen, not touch
       (touch handled by touchmove listener).
   ═══════════════════════════════════════════════════════════════════════════ */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function installFocusTrap(container, initialFocusSelector = null) {
  if (!container) return { remove() {} };

  const focusables = () =>
    Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
      (el) => el.offsetParent !== null || el.getClientRects().length > 0
    );

  const handleKeydown = (e) => {
    if (e.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (e.shiftKey && (active === first || active === container)) {
      e.preventDefault();
      last.focus({ preventScroll: true });
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus({ preventScroll: true });
    }
  };

  container.addEventListener('keydown', handleKeydown);

  requestAnimationFrame(() => {
    const target = initialFocusSelector
      ? container.querySelector(initialFocusSelector)
      : focusables()[0];
    target?.focus({ preventScroll: true });
  });

  return {
    remove() {
      container.removeEventListener('keydown', handleKeydown);
    },
  };
}

export function installSwipeDismiss(panel, onDismiss) {
  if (!panel) return { remove() {} };

  let startY = 0;
  let currentY = 0;
  let tracking = false;
  const THRESHOLD = 100;
  const TOP_ZONE = 140;

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    const rect = panel.getBoundingClientRect();
    const touchY = e.touches[0].clientY;
    if (touchY - rect.top > TOP_ZONE) return;
    tracking = true;
    startY = touchY;
    currentY = startY;
    panel.classList.add('is-swiping');
  };

  const handleTouchMove = (e) => {
    if (!tracking) return;
    currentY = e.touches[0].clientY;
    const delta = Math.max(0, currentY - startY);
    panel.style.transform = `translateY(${delta}px)`;
    panel.style.opacity = String(Math.max(0.4, 1 - delta / 400));
  };

  const handleTouchEnd = () => {
    if (!tracking) return;
    tracking = false;
    panel.classList.remove('is-swiping');
    const delta = currentY - startY;
    panel.style.transform = '';
    panel.style.opacity = '';
    if (delta > THRESHOLD) onDismiss();
    startY = 0;
    currentY = 0;
  };

  panel.addEventListener('touchstart', handleTouchStart, { passive: true });
  panel.addEventListener('touchmove', handleTouchMove, { passive: true });
  panel.addEventListener('touchend', handleTouchEnd);
  panel.addEventListener('touchcancel', handleTouchEnd);

  return {
    remove() {
      panel.removeEventListener('touchstart', handleTouchStart);
      panel.removeEventListener('touchmove', handleTouchMove);
      panel.removeEventListener('touchend', handleTouchEnd);
      panel.removeEventListener('touchcancel', handleTouchEnd);
    },
  };
}

const HEART_PATH =
  'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5A5.5 5.5 0 0 1 7.5 3c1.74 0 3.41.81 4.5 2.09A5.99 5.99 0 0 1 16.5 3 5.5 5.5 0 0 1 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z';

export function triggerLikeBurst(sourceEl) {
  if (!sourceEl) return;
  const rect = sourceEl.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  const overlay = document.createElement('div');
  overlay.className = 'post-like-burst-overlay';

  const heart = document.createElement('div');
  heart.className = 'post-like-burst';
  heart.style.left = `${centerX}px`;
  heart.style.top = `${centerY}px`;
  heart.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HEART_PATH}"/></svg>`;
  overlay.appendChild(heart);

  const particles = document.createElement('div');
  particles.className = 'post-like-particles';
  particles.style.left = `${centerX}px`;
  particles.style.top = `${centerY}px`;

  const angles = [0, 45, 90, 135, 180, 225, 270, 315];
  const distance = 52;
  angles.forEach((angle) => {
    const p = document.createElement('span');
    p.className = 'post-like-particle';
    const dx = Math.cos((angle * Math.PI) / 180) * distance;
    const dy = Math.sin((angle * Math.PI) / 180) * distance;
    p.style.setProperty('--dx', `${dx.toFixed(1)}px`);
    p.style.setProperty('--dy', `${dy.toFixed(1)}px`);
    p.style.animationDelay = `${(Math.random() * 60).toFixed(0)}ms`;
    particles.appendChild(p);
  });
  overlay.appendChild(particles);

  document.body.appendChild(overlay);
  setTimeout(() => overlay.remove(), 900);
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ═══════════════════════════════════════════════════════════════
   SHEET DRAG — Phase 4 fixed pointerType handling
   ═══════════════════════════════════════════════════════════════ */

export function installSheetDrag(panel, { onDismiss, startFull = false, onFullChange } = {}) {
  if (!panel) return { remove() {} };
  const backdrop = panel.closest('.modal-backdrop');
  const vh = () => window.innerHeight;
  const fullH = () => (window.innerWidth >= 640 ? vh() - 24 : vh());
  const body = panel.querySelector('.sheet-body');

  let restH = 0;
  let isFull = false;
  let dragging = false;
  let startY = 0;
  let startH = 0;
  let curH = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;

  const measureRest = () => {
    if (!panel.classList.contains('is-full')) restH = panel.getBoundingClientRect().height;
  };
  requestAnimationFrame(measureRest);
  setTimeout(measureRest, 320);

  if (startFull) {
    isFull = true;
    panel.classList.add('is-full');
    restH = Math.round(vh() * 0.7);
  }

  const setFull = (v) => {
    isFull = v;
    panel.classList.toggle('is-full', v);
    if (onFullChange) onFullChange(v);
  };

  const begin = (y) => {
    dragging = true;
    startY = y;
    lastY = y;
    lastT = performance.now();
    velocity = 0;
    startH = panel.getBoundingClientRect().height;
    curH = startH;
    if (!isFull && !restH) restH = startH;
    panel.classList.remove('is-snapping');
    panel.classList.add('is-dragging');
    panel.style.height = `${startH}px`;
    panel.style.maxHeight = 'none';
  };

  const move = (y) => {
    if (!dragging) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastT);
    velocity = 0.8 * velocity + 0.2 * ((y - lastY) / dt);
    lastY = y;
    lastT = now;
    curH = Math.min(fullH(), Math.max(0, startH - (y - startY)));
    panel.style.height = `${curH}px`;
    if (backdrop) backdrop.style.opacity = String(Math.min(1, 0.25 + curH / (restH || startH || 1)));
  };

  const settle = (target, then) => {
    panel.classList.remove('is-dragging');
    panel.classList.add('is-snapping');
    panel.style.height = `${target}px`;
    setTimeout(() => {
      panel.classList.remove('is-snapping');
      if (then) then();
    }, 240);
  };

  const end = () => {
    if (!dragging) return;
    dragging = false;
    if (backdrop) backdrop.style.opacity = '';
    const F = fullH();
    const R = restH || startH;
    let action;
    if (velocity > 0.7) action = isFull && curH > R * 0.9 ? 'rest' : 'close';
    else if (velocity < -0.7) action = 'full';
    else if (curH < R * 0.55) action = 'close';
    else if (curH > (R + F) / 2) action = 'full';
    else action = 'rest';

    if (action === 'close') {
      panel.classList.remove('is-dragging');
      panel.style.height = '';
      panel.style.maxHeight = '';
      if (onDismiss) onDismiss();
    } else if (action === 'full') {
      settle(F, () => { setFull(true); panel.style.height = ''; panel.style.maxHeight = ''; });
    } else {
      settle(R, () => { setFull(false); panel.style.height = ''; panel.style.maxHeight = ''; });
    }
  };

  /* Phase 4 fix: pointer drag on handle + header (mouse, pen).
     Touch on the handle uses pointer events; touch from body uses touchmove.
     The bug was: `e.pointerType !== 'touch-body'` (never true) meant touch
     pointermove ALSO fired, doubling movement alongside touchmove. */
  const grabZone = (t) => t.closest('.sheet-handle, .sheet-header') && !t.closest('button, a, input, textarea, select, label');
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!grabZone(e.target)) return;
    begin(e.clientY);
    /* Pointer capture only for non-touch — touch uses native touch events */
    if (e.pointerType !== 'touch') {
      try { panel.setPointerCapture(e.pointerId); } catch {}
    }
  };
  const onPointerMove = (e) => {
    if (!dragging) return;
    /* Phase 4 fix: skip if body-tracking is active (touchmove handles it) */
    if (bodyTracking) return;
    move(e.clientY);
  };
  const onPointerUp = () => end();

  panel.addEventListener('pointerdown', onPointerDown);
  panel.addEventListener('pointermove', onPointerMove);
  panel.addEventListener('pointerup', onPointerUp);
  panel.addEventListener('pointercancel', onPointerUp);

  let bodyTracking = false;
  let bodyStartY = 0;
  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    if (!body || !body.contains(e.target)) return;
    if (body.scrollTop > 0) return;
    bodyTracking = true;
    bodyStartY = e.touches[0].clientY;
  };
  const onTouchMove = (e) => {
    if (!bodyTracking && !dragging) return;
    const y = e.touches[0].clientY;
    if (bodyTracking && !dragging) {
      if (y - bodyStartY > 8 && body.scrollTop <= 0) begin(y);
      else if (bodyStartY - y > 8) bodyTracking = false;
      else return;
    }
    if (dragging && bodyTracking) {
      if (e.cancelable) e.preventDefault();
      move(y);
    }
  };
  const onTouchEnd = () => {
    if (bodyTracking && dragging) end();
    bodyTracking = false;
  };
  panel.addEventListener('touchstart', onTouchStart, { passive: true });
  panel.addEventListener('touchmove', onTouchMove, { passive: false });
  panel.addEventListener('touchend', onTouchEnd);
  panel.addEventListener('touchcancel', onTouchEnd);

  return {
    remove() {
      panel.removeEventListener('pointerdown', onPointerDown);
      panel.removeEventListener('pointermove', onPointerMove);
      panel.removeEventListener('pointerup', onPointerUp);
      panel.removeEventListener('pointercancel', onPointerUp);
      panel.removeEventListener('touchstart', onTouchStart);
      panel.removeEventListener('touchmove', onTouchMove);
      panel.removeEventListener('touchend', onTouchEnd);
      panel.removeEventListener('touchcancel', onTouchEnd);
    },
  };
}