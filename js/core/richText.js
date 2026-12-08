/* ============================================================================
   DOMANE RICH TEXT — safe mention / hashtag / URL parsing for post bodies
   ════════════════════════════════════════════════════════════════════════════
   Workflow:
     1. Escape entire input (XSS-safe — no user markup survives)
     2. Extract URLs → replace with private-use Unicode tokens
     3. Link @mentions (with a handle resolver)
     4. Link #hashtags
     5. Restore URLs as proper <a> tags
   Result is safe to inject via innerHTML: only our controlled <a> tags exist.
   ============================================================================ */

import { esc } from './utils.js';

/* Private-use Unicode characters — never appear in real text input */
const URL_TOKEN_START = '\uE000';
const URL_TOKEN_END = '\uE001';

const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;
const MENTION_PATTERN = /@([a-z0-9_.]{2,24})/gi;
const HASHTAG_PATTERN = /#([a-zA-Z][a-zA-Z0-9_]{0,50})/g;

const TRAILING_PUNCT = /[.,;:!?)\]}]+$/;

/**
 * Builds a handle resolver from an array of domains.
 * Returns a function that maps `handle` → domain | null.
 *
 * @param {Array<{ id: string, handle: string }>} domains
 * @returns {(handle: string) => object | null}
 */
export function makeDomainResolver(domains) {
  const map = new Map();
  if (Array.isArray(domains)) {
    for (const d of domains) {
      if (d && typeof d.handle === 'string') {
        map.set(d.handle.toLowerCase(), d);
      }
    }
  }
  return (handle) => map.get(String(handle || '').toLowerCase()) || null;
}

/**
 * Renders user text with safe rich formatting.
 *
 * @param {string} text
 * @param {object} [opts]
 * @param {(handle: string) => object | null} [opts.resolveHandle]
 *   If provided, @mentions of existing domains become clickable profile links.
 * @param {string} [opts.linkClass='rich-link']
 * @param {string} [opts.mentionClass='rich-mention']
 * @param {string} [opts.hashtagClass='rich-hashtag']
 * @returns {string} safe HTML string
 */
export function renderRichText(text, opts = {}) {
  const {
    resolveHandle = null,
    linkClass = 'rich-link',
    mentionClass = 'rich-mention',
    hashtagClass = 'rich-hashtag',
  } = opts;

  if (!text) return '';
  const raw = String(text);

  /* Step 1 — escape everything */
  let html = esc(raw);

  /* Step 2 — extract URLs, keep trailing punctuation outside the link */
  const urlTokens = [];
  html = html.replace(URL_PATTERN, (match) => {
    const clean = match.replace(TRAILING_PUNCT, '');
    const trailing = match.slice(clean.length);
    const idx = urlTokens.length;
    urlTokens.push(clean);
    return `${URL_TOKEN_START}${idx}${URL_TOKEN_END}${trailing}`;
  });

  /* Step 3 — mentions */
  html = html.replace(MENTION_PATTERN, (match, handle) => {
    if (!resolveHandle) return match;
    const domain = resolveHandle(handle);
    if (!domain || !domain.id) return match;
    return `<a href="profile.html?id=${encodeURIComponent(domain.id)}" class="${mentionClass}">@${handle}</a>`;
  });

  /* Step 4 — hashtags */
  html = html.replace(HASHTAG_PATTERN, (match, tag) => {
    return `<a href="search.html?q=%23${encodeURIComponent(tag)}&amp;tab=posts" class="${hashtagClass}">#${tag}</a>`;
  });

  /* Step 5 — restore URLs as safe anchors */
  const tokenRegex = new RegExp(`${URL_TOKEN_START}(\\d+)${URL_TOKEN_END}`, 'g');
  html = html.replace(tokenRegex, (_, idx) => {
    const url = urlTokens[Number(idx)];
    if (!url) return '';
    return `<a href="${url}" class="${linkClass}" target="_blank" rel="noopener noreferrer nofollow">${url}</a>`;
  });

  return html;
}

/**
 * Convenience: renders rich text directly into a container element.
 *
 * @param {HTMLElement} el
 * @param {string} text
 * @param {object} [opts] — same options as renderRichText
 */
export function renderRichTextInto(el, text, opts) {
  if (!el) return;
  el.innerHTML = renderRichText(text, opts);
}