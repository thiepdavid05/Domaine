/* ============================================================================
   DOMANE ILLUSTRATIONS — line-art SVG library for empty / error / null states
   ──────────────────────────────────────────────────────────────────────────
   18 hand-crafted illustrations, each under 15 SVG elements, all using
   currentColor + 2px stroke, all designed at 120×120 viewBox.

   Usage:
     import { getIllustration } from './illustrations.js';
     const svg = getIllustration('no-posts'); // returns full <svg> string

   Fallback: unknown keys return 'no-results'.
   All illustrations are decorative (aria-hidden="true") — the surrounding
   headline + message carry the semantic meaning for assistive tech.
   ============================================================================ */

const SVG_OPEN =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
  'aria-hidden="true" focusable="false">';

const SVG_CLOSE = '</svg>';

/* ═══════════════════════════════════════════════════════════════════
   ILLUSTRATION LIBRARY
   ═══════════════════════════════════════════════════════════════════ */

const ILLUSTRATIONS = {
  /* ── Content / Feed ───────────────────────────────────────── */

  'no-posts': `
    <rect x="22" y="18" width="76" height="88" rx="10" />
    <circle cx="38" cy="36" r="6" />
    <line x1="52" y1="33" x2="78" y2="33" />
    <line x1="52" y1="40" x2="68" y2="40" />
    <line x1="32" y1="60" x2="88" y2="60" stroke-dasharray="3 5" />
    <line x1="32" y1="72" x2="80" y2="72" stroke-dasharray="3 5" />
    <line x1="32" y1="84" x2="62" y2="84" stroke-dasharray="3 5" />
  `,

  'no-media': `
    <rect x="20" y="26" width="80" height="68" rx="8" />
    <circle cx="42" cy="48" r="6" />
    <path d="M20 82 L46 58 L62 72 L82 52 L100 72" />
    <line x1="26" y1="22" x2="94" y2="98" stroke-dasharray="4 4" />
  `,

  'no-stories': `
    <circle cx="60" cy="60" r="34" stroke-dasharray="9 7" />
    <circle cx="60" cy="60" r="20" />
    <circle cx="60" cy="60" r="6" fill="currentColor" fill-opacity="0.18" />
  `,

  'no-resonance': `
    <path d="M24 60a36 36 0 0 1 36-36" />
    <path d="M32 60a28 28 0 0 1 28-28" />
    <path d="M40 60a20 20 0 0 1 20-20" />
    <circle cx="60" cy="60" r="6" fill="currentColor" fill-opacity="0.28" />
    <path d="M96 60a36 36 0 0 0-36-36" stroke-dasharray="3 5" />
    <path d="M88 60a28 28 0 0 0-28-28" stroke-dasharray="3 5" />
  `,

  'no-trend': `
    <rect x="20" y="20" width="80" height="80" rx="10" />
    <line x1="30" y1="88" x2="30" y2="72" stroke-dasharray="3 4" />
    <line x1="45" y1="88" x2="45" y2="60" stroke-dasharray="3 4" />
    <line x1="60" y1="88" x2="60" y2="68" stroke-dasharray="3 4" />
    <line x1="75" y1="88" x2="75" y2="52" stroke-dasharray="3 4" />
    <line x1="90" y1="88" x2="90" y2="44" stroke-dasharray="3 4" />
    <path d="M30 44 L48 36 L66 42 L84 28 L90 32" stroke-opacity="0.4" />
  `,

  /* ── Discovery / Search ──────────────────────────────────── */

  'no-search': `
    <circle cx="52" cy="52" r="26" />
    <line x1="72" y1="72" x2="94" y2="94" />
    <line x1="42" y1="48" x2="62" y2="48" stroke-dasharray="3 4" />
    <line x1="42" y1="58" x2="54" y2="58" stroke-dasharray="3 4" />
  `,

  'no-results': `
    <circle cx="52" cy="52" r="26" />
    <line x1="72" y1="72" x2="94" y2="94" />
    <line x1="44" y1="44" x2="60" y2="60" />
    <line x1="60" y1="44" x2="44" y2="60" />
  `,

  'no-rankings': `
    <path d="M26 88 L26 54 L44 54 L44 88 Z" />
    <path d="M50 88 L50 32 L72 32 L72 88 Z" />
    <path d="M78 88 L78 46 L96 46 L96 88 Z" stroke-dasharray="4 4" />
    <line x1="16" y1="92" x2="104" y2="92" />
    <text x="58" y="26" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="currentColor" stroke="none" text-anchor="middle">?</text>
  `,

  'no-frontiers': `
    <circle cx="60" cy="60" r="32" />
    <path d="M75 45 L67 67 L45 75 L53 53 Z" stroke-dasharray="3 4" />
    <circle cx="60" cy="60" r="3" fill="currentColor" />
    <line x1="60" y1="22" x2="60" y2="28" />
    <line x1="60" y1="92" x2="60" y2="98" />
    <line x1="22" y1="60" x2="28" y2="60" />
    <line x1="92" y1="60" x2="98" y2="60" />
  `,

  'no-insights': `
    <rect x="20" y="26" width="80" height="60" rx="8" />
    <path d="M28 72 L44 52 L58 62 L74 44 L92 58" stroke-opacity="0.35" />
    <circle cx="44" cy="52" r="3" fill="currentColor" />
    <circle cx="74" cy="44" r="3" fill="currentColor" />
    <line x1="34" y1="94" x2="86" y2="94" stroke-dasharray="3 4" />
  `,

  /* ── Social / People ─────────────────────────────────────── */

  'no-comments': `
    <path d="M22 28h56a8 8 0 0 1 8 8v28a8 8 0 0 1-8 8H50l-14 12v-12h-14a8 8 0 0 1-8-8V36a8 8 0 0 1 8-8Z" />
    <line x1="34" y1="46" x2="70" y2="46" />
    <line x1="34" y1="58" x2="58" y2="58" />
    <path d="M78 76h10a8 8 0 0 0 8-8V44" stroke-dasharray="3 4" />
  `,

  'no-messages': `
    <rect x="18" y="32" width="76" height="54" rx="8" />
    <path d="M18 38l38 26 38-26" />
    <circle cx="92" cy="30" r="10" fill="currentColor" fill-opacity="0.16" />
    <line x1="88" y1="30" x2="96" y2="30" />
    <line x1="92" y1="26" x2="92" y2="34" />
  `,

  'no-residents': `
    <circle cx="38" cy="52" r="14" />
    <circle cx="82" cy="52" r="14" stroke-dasharray="3 4" />
    <path d="M20 92a18 18 0 0 1 36 0" />
    <path d="M64 92a18 18 0 0 1 36 0" stroke-dasharray="3 4" />
    <circle cx="60" cy="32" r="9" stroke-dasharray="3 4" />
  `,

  'no-users': `
    <circle cx="60" cy="46" r="16" />
    <path d="M30 98a30 30 0 0 1 60 0" />
  `,

  'no-bookmarks': `
    <path d="M38 20h44a6 6 0 0 1 6 6v74l-28-18-28 18V26a6 6 0 0 1 6-6Z" />
    <line x1="48" y1="42" x2="72" y2="42" stroke-dasharray="3 4" />
    <line x1="48" y1="54" x2="64" y2="54" stroke-dasharray="3 4" />
  `,

  /* ── System / Alerts ────────────────────────────────────── */

  'no-notifications': `
    <path d="M88 76H32s10-6 10-26a18 18 0 0 1 36 0c0 20 10 26 10 26Z" />
    <path d="M52 84a8 8 0 0 0 16 0" />
    <text x="96" y="30" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="currentColor" stroke="none" text-anchor="middle">z</text>
    <text x="104" y="20" font-family="system-ui, sans-serif" font-size="9" font-weight="700" fill="currentColor" stroke="none" text-anchor="middle">z</text>
  `,

  'error': `
    <path d="M60 20L104 84H16Z" />
    <line x1="60" y1="46" x2="60" y2="64" />
    <circle cx="60" cy="74" r="2" fill="currentColor" />
  `,

  'offline': `
    <path d="M30 78a16 16 0 0 1 0-32 24 24 0 0 1 44-8 20 20 0 0 1 16 20 16 16 0 0 1 0 20Z" />
    <line x1="22" y1="22" x2="98" y2="98" />
  `,
};

/* ═══════════════════════════════════════════════════════════════════
   PUBLIC API
   ═══════════════════════════════════════════════════════════════════ */

const DEFAULT_KEY = 'no-results';

/**
 * Returns the full SVG markup for a named illustration.
 *
 * @param {string} name — one of the keys in ILLUSTRATIONS
 * @returns {string} complete <svg>…</svg> string (safe to innerHTML)
 *
 * @example
 *   el.innerHTML = getIllustration('no-posts');
 */
export function getIllustration(name) {
  const path = ILLUSTRATIONS[name] || ILLUSTRATIONS[DEFAULT_KEY];
  return `${SVG_OPEN}${path}${SVG_CLOSE}`;
}

/**
 * Returns the raw inner-path string for a named illustration,
 * useful when composing custom wrappers.
 *
 * @param {string} name
 * @returns {string}
 */
export function getIllustrationPaths(name) {
  return (ILLUSTRATIONS[name] || ILLUSTRATIONS[DEFAULT_KEY]).trim();
}

/**
 * Returns all available illustration keys, useful for testing
 * or building a dev preview page.
 *
 * @returns {string[]}
 */
export function illustrationKeys() {
  return Object.keys(ILLUSTRATIONS);
}

/**
 * True if the given key maps to a real illustration (not the fallback).
 *
 * @param {string} name
 * @returns {boolean}
 */
export function hasIllustration(name) {
  return Object.prototype.hasOwnProperty.call(ILLUSTRATIONS, name);
}

/* ═══════════════════════════════════════════════════════════════════
   NAMED EXPORTS — one per illustration, for tree-shaking consumers
   ═══════════════════════════════════════════════════════════════════ */

export const ILLUSTRATION_KEYS = [
  'no-posts',
  'no-media',
  'no-stories',
  'no-resonance',
  'no-trend',
  'no-search',
  'no-results',
  'no-rankings',
  'no-frontiers',
  'no-insights',
  'no-comments',
  'no-messages',
  'no-residents',
  'no-users',
  'no-bookmarks',
  'no-notifications',
  'error',
  'offline',
];