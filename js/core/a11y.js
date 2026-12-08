/* ============================================================================
   DOMANE A11Y — screen reader announcements, focus management, keyboard shortcuts
   ════════════════════════════════════════════════════════════════════════════
   All utilities are SSR-safe (return no-ops when `document` is undefined).
   ============================================================================ */

/* ═══════════════════════════════════════════════════════════════════
   SCREEN READER ANNOUNCER
   ═══════════════════════════════════════════════════════════════════ */

let _announcer = null;

function getAnnouncer() {
  if (typeof document === 'undefined') return null;
  if (_announcer && document.body.contains(_announcer)) return _announcer;

  let el = document.getElementById('domane-announcer');
  if (!el) {
    el = document.createElement('div');
    el.id = 'domane-announcer';
    el.className = 'sr-only';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-atomic', 'true');
    document.body.appendChild(el);
  }
  _announcer = el;
  return el;
}

/**
 * Announce text to screen readers via the polite live region.
 * @param {string} message
 * @param {object} [opts]
 * @param {boolean} [opts.assertive=false] — use assertive (interrupts)
 * @param {number} [opts.delay=20] — ms delay to ensure re-announcement of same text
 */
export function announce(message, { assertive = false, delay = 20 } = {}) {
  const el = getAnnouncer();
  if (!el) return;
  const text = String(message || '').trim();
  if (!text) return;

  el.setAttribute('aria-live', assertive ? 'assertive' : 'polite');

  /* Clear first so identical messages re-announce */
  el.textContent = '';

  setTimeout(() => {
    el.textContent = text;
  }, delay);
}

/* ═══════════════════════════════════════════════════════════════════
   FOCUS UTILITIES
   ═══════════════════════════════════════════════════════════════════ */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  'summary',
  '[contenteditable="true"]',
].join(', ');

/**
 * Return all tabbable elements inside a container, in DOM order.
 * @param {HTMLElement} container
 * @returns {HTMLElement[]}
 */
export function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.offsetParent === null && el.getClientRects().length === 0) return false;
    return true;
  });
}

/**
 * Focus the first tabbable element inside the container.
 * @param {HTMLElement} container
 * @param {string} [preferSelector] — CSS selector to prefer over "first"
 * @returns {boolean} — true if focus was moved
 */
export function focusFirst(container, preferSelector = null) {
  if (!container) return false;
  let target = null;
  if (preferSelector) {
    target = container.querySelector(preferSelector);
  }
  if (!target) {
    target = getFocusableElements(container)[0];
  }
  if (target) {
    target.focus({ preventScroll: true });
    return true;
  }
  return false;
}

/**
 * Safely restore focus to an element if it still exists in the DOM.
 * @param {HTMLElement | null} el
 */
export function restoreFocus(el) {
  if (el && document.contains(el)) {
    el.focus({ preventScroll: true });
  }
}

/* ═══════════════════════════════════════════════════════════════════
   REDUCED MOTION
   ═══════════════════════════════════════════════════════════════════ */

/**
 * @returns {boolean}
 */
export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * @returns {boolean}
 */
export function prefersContrast() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-contrast: more)').matches;
}

/* ═══════════════════════════════════════════════════════════════════
   KEYBOARD SHORTCUTS — GitHub-style `g` + key navigation
   ═══════════════════════════════════════════════════════════════════ */

const SHORTCUT_ROUTES = {
  h: 'index.html',
  e: 'explore.html',
  r: 'rankings.html',
  x: 'expansion.html',
  s: 'studio.html',
  m: 'messages.html',
  a: 'notifications.html',
  p: 'profile.html',
  c: 'compose.html',
};

const SHORTCUT_LABELS = {
  h: 'Home',
  e: 'Explore',
  r: 'Rankings',
  x: 'Expansion',
  s: 'Studio',
  m: 'Messages',
  a: 'Alerts',
  p: 'Profile',
  c: 'Compose',
};

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return false;
}

let shortcutsInstalled = false;

/**
 * Install global keyboard shortcuts. Idempotent.
 */
export function initKeyboardShortcuts() {
  if (typeof window === 'undefined') return;
  if (shortcutsInstalled) return;
  shortcutsInstalled = true;

  let gPressedAt = 0;
  const G_WINDOW = 1500;

  const onKeyDown = (e) => {
    /* Ignore when typing */
    if (isTypingTarget(e.target)) return;
    /* Ignore modifier combos */
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const key = e.key.toLowerCase();

    /* Slash → search */
    if (key === '/' && !e.shiftKey) {
      e.preventDefault();
      window.location.href = 'search.html';
      return;
    }

    /* g + key navigation */
    if (key === 'g' && !e.shiftKey) {
      gPressedAt = Date.now();
      return;
    }

    if (Date.now() - gPressedAt < G_WINDOW && SHORTCUT_ROUTES[key]) {
      e.preventDefault();
      announce(`Navigating to ${SHORTCUT_LABELS[key]}`);
      window.location.href = SHORTCUT_ROUTES[key];
      gPressedAt = 0;
    }
  };

  document.addEventListener('keydown', onKeyDown);
}

/* ═══════════════════════════════════════════════════════════════════
   SKIP LINK
   ═══════════════════════════════════════════════════════════════════ */

/**
 * Ensure the page has a skip-to-main-content link and main target is focusable.
 * Idempotent — safe to call multiple times.
 */
export function ensureSkipLink() {
  if (typeof document === 'undefined') return;

  /* Make <main> focusable so skip link works cross-browser */
  const main = document.getElementById('page-main');
  if (main && !main.hasAttribute('tabindex')) {
    main.setAttribute('tabindex', '-1');
  }

  /* Inject skip link if not present */
  if (document.getElementById('domane-skip-link')) return;

  const link = document.createElement('a');
  link.id = 'domane-skip-link';
  link.className = 'skip-link';
  link.setAttribute('tabindex', '-1');
  link.setAttribute('aria-hidden', 'true');
  link.href = '#page-main';
  link.textContent = 'Skip to main content';

  link.addEventListener('click', (e) => {
    e.preventDefault();
    if (main) {
      main.focus({ preventScroll: false });
      main.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
      announce('Skipped to main content');
    }
  });

  document.body.insertBefore(link, document.body.firstChild);
}

/* ═══════════════════════════════════════════════════════════════════
   PAGE TITLE ANNOUNCEMENTS
   ═══════════════════════════════════════════════════════════════════ */

let lastTitle = '';

/**
 * Update document.title and announce to screen readers on change.
 * @param {string} title
 */
export function setPageTitle(title) {
  if (typeof document === 'undefined') return;
  const clean = String(title || 'Domane').trim();
  if (clean === lastTitle) return;
  lastTitle = clean;
  document.title = clean;
  announce(clean);
}

/* ═══════════════════════════════════════════════════════════════════
   LIVE REGION HELPER — announces form errors, status changes
   ═══════════════════════════════════════════════════════════════════ */

/**
 * Announce a form error. Uses assertive mode for immediate interruption.
 * @param {string} message
 */
export function announceError(message) {
  announce(message, { assertive: true });
}

/**
 * Announce a status update. Polite mode.
 * @param {string} message
 */
export function announceStatus(message) {
  announce(message);
}

/* ═══════════════════════════════════════════════════════════════════
   ALIAS EXPORT for convenience
   ═══════════════════════════════════════════════════════════════════ */

export const a11y = {
  announce,
  announceError,
  announceStatus,
  setPageTitle,
  focusFirst,
  getFocusableElements,
  restoreFocus,
  prefersReducedMotion,
  prefersContrast,
  initKeyboardShortcuts,
  ensureSkipLink,
};