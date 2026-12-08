/* ============================================================================
   DOMANE GESTURES — swipe-back, long-press, edge-swipe, compose menu, copy
   ════════════════════════════════════════════════════════════════════════════
   PHASE 1 REWRITE — initPullToRefresh MOVED OUT of this module.
   The new premium PTR lives in ./pullToRefresh.js. This file re-exports
   initPullToRefresh for backward compatibility so any un-migrated page
   keeps working without changes.
   ═══════════════════════════════════════════════════════════════════════════ */

import { icon } from './icons.js';

/* Re-export the new pull-to-refresh so old imports resolve. */
export { initPullToRefresh } from './pullToRefresh.js';

/* ═══════════════════════════════════════════════════════════════
   HAPTIC
   ═══════════════════════════════════════════════════════════════ */

export function haptic(strength = 'light') {
  if (typeof navigator === 'undefined') return;
  if (navigator.vibrate) {
    try {
      const ms = strength === 'heavy' ? 12 : strength === 'medium' ? 8 : 4;
      navigator.vibrate(ms);
    } catch {}
  }
}

/* ═══════════════════════════════════════════════════════════════
   SWIPE-BACK from left edge
   ═══════════════════════════════════════════════════════════════ */

export function initSwipeBack({
  onBack,
  fromEdge = 28,
  threshold = 80,
  container = null,
} = {}) {
  if (typeof document === 'undefined' || typeof onBack !== 'function') {
    return { destroy() {} };
  }

  const containerEl = container || document.querySelector('.app-main') || document.body;
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let activePointer = null;

  const reset = () => {
    containerEl.style.transition = '';
    containerEl.style.transform = '';
    containerEl.style.opacity = '';
    tracking = false;
    activePointer = null;
  };

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse') return;
    if (e.clientX > fromEdge) return;
    startX = e.clientX;
    startY = e.clientY;
    activePointer = e.pointerId;
    tracking = false;
  };

  const onPointerMove = (e) => {
    if (activePointer !== e.pointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!tracking) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        activePointer = null;
        return;
      }
      if (dx > 12 && Math.abs(dx) > Math.abs(dy)) tracking = true;
      else return;
    }
    const clamped = Math.max(0, Math.min(dx, window.innerWidth * 0.42));
    containerEl.style.transition = 'none';
    containerEl.style.transform = `translateX(${clamped}px)`;
    containerEl.style.opacity = String(1 - clamped / (window.innerWidth * 0.6));
  };

  const onPointerUp = (e) => {
    if (activePointer !== e.pointerId) return;
    const dx = e.clientX - startX;
    if (tracking && dx >= threshold) {
      haptic('medium');
      containerEl.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms cubic-bezier(0.22, 1, 0.36, 1)';
      containerEl.style.transform = 'translateX(100%)';
      containerEl.style.opacity = '0';
      setTimeout(() => {
        onBack();
        requestAnimationFrame(() => {
          containerEl.style.transition = '';
          containerEl.style.transform = '';
          containerEl.style.opacity = '';
        });
      }, 140);
    } else {
      containerEl.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)';
      containerEl.style.transform = '';
      containerEl.style.opacity = '';
      setTimeout(() => {
        containerEl.style.transition = '';
      }, 240);
    }
    tracking = false;
    activePointer = null;
  };

  document.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('pointermove', onPointerMove);
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', onPointerUp);

  return {
    destroy() {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointercancel', onPointerUp);
      reset();
    },
  };
}

/* ═══════════════════════════════════════════════════════════════
   LONG-PRESS
   ═══════════════════════════════════════════════════════════════ */

export function initLongPress({
  container,
  matchSelector = null,
  excludeSelector = null,
  delay = 500,
  cancelDistance = 10,
  onTrigger,
} = {}) {
  if (!container || typeof onTrigger !== 'function') {
    return { destroy() {} };
  }

  let timer = null;
  let startX = 0;
  let startY = 0;
  let swallowNextClick = false;

  const cancelTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (excludeSelector && e.target.closest(excludeSelector)) return;
    const targetEl = matchSelector ? e.target.closest(matchSelector) : container;
    if (!targetEl) return;

    startX = e.clientX;
    startY = e.clientY;
    swallowNextClick = false;

    cancelTimer();
    timer = setTimeout(() => {
      timer = null;
      swallowNextClick = true;
      haptic('light');
      onTrigger(e, targetEl);
    }, delay);
  };

  const onPointerMove = (e) => {
    if (!timer) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.hypot(dx, dy) > cancelDistance) cancelTimer();
  };

  const onPointerUp = () => {
    cancelTimer();
  };

  const onClickCapture = (e) => {
    if (swallowNextClick) {
      swallowNextClick = false;
      e.preventDefault();
      e.stopPropagation();
    }
  };

  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', onPointerUp);
  container.addEventListener('pointercancel', onPointerUp);
  container.addEventListener('click', onClickCapture, true);

  return {
    destroy() {
      cancelTimer();
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      container.removeEventListener('click', onClickCapture, true);
    },
  };
}

/* ═══════════════════════════════════════════════════════════════
   EDGE-SWIPE (story viewer, photo viewer)
   ═══════════════════════════════════════════════════════════════ */

export function initEdgeSwipe({
  element,
  edgeWidth = 60,
  minDistance = 60,
  onSwipeLeft = null,
  onSwipeRight = null,
} = {}) {
  if (!element) return { destroy() {} };

  let startX = 0;
  let startY = 0;
  let edge = null;

  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    const x = e.touches[0].clientX;
    const w = window.innerWidth;
    if (x < edgeWidth) edge = 'left';
    else if (x > w - edgeWidth) edge = 'right';
    else { edge = null; return; }
    startX = x;
    startY = e.touches[0].clientY;
  };

  const onTouchEnd = (e) => {
    if (!edge) return;
    const touch = e.changedTouches[0];
    if (!touch) { edge = null; return; }
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (Math.abs(dy) > Math.abs(dx)) { edge = null; return; }
    if (edge === 'left' && dx >= minDistance && onSwipeRight) onSwipeRight();
    else if (edge === 'right' && dx <= -minDistance && onSwipeLeft) onSwipeLeft();
    edge = null;
  };

  element.addEventListener('touchstart', onTouchStart, { passive: true });
  element.addEventListener('touchend', onTouchEnd);

  return {
    destroy() {
      element.removeEventListener('touchstart', onTouchStart);
      element.removeEventListener('touchend', onTouchEnd);
    },
  };
}

/* ═══════════════════════════════════════════════════════════════
   COMPOSE RADIAL MENU
   ═══════════════════════════════════════════════════════════════ */

export function showComposeMenu({ anchorEl, onSelect } = {}) {
  const existing = document.querySelector('.compose-radial-menu');
  if (existing) existing.remove();

  const rect = anchorEl?.getBoundingClientRect();
  if (!rect) return;

  const menu = document.createElement('div');
  menu.className = 'compose-radial-menu';
  menu.setAttribute('role', 'menu');
  menu.style.top = `${rect.bottom + 8}px`;
  menu.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;

  const options = [
    { key: 'post', label: 'Domain Post', icon: 'plus', href: 'compose.html' },
    { key: 'story', label: '24h Status', icon: 'story', href: 'compose.html?mode=story' },
    { key: 'poll', label: 'Poll', icon: 'views', href: 'compose.html' },
  ];

  menu.innerHTML = options
    .map(
      (opt) => `
      <button type="button" class="compose-radial-btn" role="menuitem" data-radial="${opt.key}">
        <span class="compose-radial-icon">${icon(opt.icon, 18)}</span>
        <span>${opt.label}</span>
      </button>
    `
    )
    .join('');

  document.body.appendChild(menu);
  requestAnimationFrame(() => menu.classList.add('is-open'));

  const close = () => {
    menu.classList.remove('is-open');
    document.removeEventListener('click', onDocClick, true);
    document.removeEventListener('keydown', onKey);
    setTimeout(() => menu.remove(), 180);
  };

  const onDocClick = (e) => {
    if (menu.contains(e.target)) return;
    close();
  };

  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  setTimeout(() => {
    document.addEventListener('click', onDocClick, true);
    document.addEventListener('keydown', onKey);
  }, 0);

  menu.querySelectorAll('[data-radial]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.radial;
      const opt = options.find((o) => o.key === key);
      close();
      if (onSelect) onSelect(opt);
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   LONG-PRESS TO COPY
   ═══════════════════════════════════════════════════════════════ */

export function bindCopyLongPress(container, { delay = 480, selector = '[data-copy-text]' } = {}) {
  if (!container || container.dataset.copyBound === '1') return;
  container.dataset.copyBound = '1';

  let timer = null;
  let sx = 0;
  let sy = 0;
  let fired = false;

  const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };

  const copyText = async (text) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0;';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch { return false; }
  };

  container.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.target.closest(selector);
    if (!el || e.target.closest('a, button, input, textarea')) return;
    sx = e.clientX; sy = e.clientY; fired = false;
    clear();
    timer = setTimeout(async () => {
      timer = null;
      const text = (el.innerText || el.textContent || '').trim();
      if (!text) return;
      fired = true;
      haptic('light');
      el.classList.add('is-copied');
      setTimeout(() => el.classList.remove('is-copied'), 700);
      const ok = await copyText(text);
      import('../core/store.js').then(({ store }) => store.toast(ok ? 'Text copied' : 'Could not copy text'));
    }, delay);
  });
  container.addEventListener('pointermove', (e) => {
    if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clear();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => container.addEventListener(t, clear));
  container.addEventListener('click', (e) => {
    if (fired) { fired = false; e.preventDefault(); e.stopPropagation(); }
  }, true);
  container.addEventListener('contextmenu', (e) => {
    if (e.target.closest(selector) && window.matchMedia?.('(pointer: coarse)').matches) e.preventDefault();
  });
}