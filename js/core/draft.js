/* ============================================================================
   DOMANE DRAFT — sessionStorage-based draft preservation
   Preserves compose and story drafts across page navigation and tab crashes.
   Drafts auto-expire after 24 hours.
   ============================================================================ */

const DRAFT_KEY_PREFIX = 'domane_draft_';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Save a draft for the given scope.
 * @param {string} scope — e.g. 'compose', 'story', 'comment'
 * @param {object} data — arbitrary draft payload
 */
export function saveDraft(scope, data) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(
      DRAFT_KEY_PREFIX + scope,
      JSON.stringify({ ...data, savedAt: Date.now() })
    );
  } catch {
    /* sessionStorage full or disabled — silent */
  }
}

/**
 * Load a draft for the given scope. Returns null if none or expired.
 * @param {string} scope
 * @returns {object | null}
 */
export function loadDraft(scope) {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY_PREFIX + scope);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.savedAt && Date.now() - parsed.savedAt > MAX_AGE_MS) {
      clearDraft(scope);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Clear a draft for the given scope.
 * @param {string} scope
 */
export function clearDraft(scope) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(DRAFT_KEY_PREFIX + scope);
  } catch {}
}

/**
 * Check if a draft exists for the given scope.
 * @param {string} scope
 * @returns {boolean}
 */
export function hasDraft(scope) {
  return loadDraft(scope) !== null;
}

/**
 * Clear all drafts (used by settings reset).
 */
export function clearAllDrafts() {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const keys = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(DRAFT_KEY_PREFIX)) keys.push(key);
    }
    keys.forEach((k) => sessionStorage.removeItem(k));
  } catch {}
}

/**
 * Format a relative time label for the draft ("saved 2m ago").
 * @param {number} savedAt
 * @returns {string}
 */
export function formatDraftAge(savedAt) {
  if (!savedAt) return '';
  const seconds = Math.floor((Date.now() - savedAt) / 1000);
  if (seconds < 30) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return 'more than a day ago';
}