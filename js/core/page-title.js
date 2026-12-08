/* ============================================================================
   DOMANE PAGE TITLE — single source of truth for document.title
   Announces title changes to screen readers once per real change.
   ============================================================================ */

import { announce } from './a11y.js';

const BASE = 'Domane';
let lastSet = '';

/**
 * Set the document title for the current page.
 * Announced to screen readers only when the title actually changes.
 *
 * @param {string} pageName — e.g. 'Home', 'Explore', 'Profile'
 * @param {object} [opts]
 * @param {string} [opts.badge] — e.g. 'Public', 'Live'
 * @param {string} [opts.dynamic] — overrides badge, e.g. '@elena' for profile
 * @param {boolean} [opts.silent=false] — skip SR announcement
 */
export function setPageTitle(pageName, opts = {}) {
  if (typeof document === 'undefined') return;
  const { badge = '', dynamic = null, silent = false } = opts;
  const parts = [BASE];
  if (pageName) parts.push(pageName);
  const secondary = dynamic || badge;
  if (secondary) parts.push(secondary);
  const title = parts.join(' · ');
  if (title === lastSet) return;
  lastSet = title;
  document.title = title;
  if (!silent) announce(title);
}

/**
 * Update the title's dynamic portion without losing the page name.
 * Used when browsing profile.html?id=X where the @handle becomes the primary label.
 *
 * @param {string} pageName
 * @param {string} dynamic
 */
export function setDynamicTitle(pageName, dynamic) {
  setPageTitle(pageName, { dynamic });
}

/**
 * Get the current title string (for debugging or tests).
 * @returns {string}
 */
export function getPageTitle() {
  return lastSet;
}