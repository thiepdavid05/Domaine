/* ============================================================================
   DOMANE FILE ATTACH — keyboard-accessible file-input trigger
   ════════════════════════════════════════════════════════════════════════════
   Replaces the broken `<label>+<input hidden>` pattern that appears 6+ times
   across compose.js, messages.js, post.js, profile.js, modals.js.

   The <label> pattern works for mouse and touch because browsers auto-trigger
   the input's click — but is NOT keyboard accessible. A <button> is focusable
   and Enter/Space activate it. We pair the button with a hidden input and
   bridge the click via JS.

   Usage (HTML string):
     ${renderFileAttachButton({ id: 'upload-photo', label: 'Add photo', accept: 'image/*', iconName: 'camera' })}
     ${renderFileAttachInput({ id: 'upload-photo', accept: 'image/*', multiple: true })}

   Usage (wiring, once per render):
     bindFileAttach(root);

   The page then attaches its own `change` handler to the input by id,
   exactly as it did before. No behavior changes for existing call sites.
   ============================================================================ */

import { esc } from '../core/utils.js';
import { icon } from './icons.js';

/**
 * Render the visible trigger button. The button carries `data-file-attach`
 * pointing at the paired input's id. `bindFileAttach` finds all these and
 * wires the click bridge.
 *
 * @param {object} opts
 * @param {string} opts.id            — id of the paired <input type="file">
 * @param {string} opts.label         — aria-label for screen readers
 * @param {string} [opts.className]   — extra classes for styling
 * @param {string} [opts.iconName]    — icon key (default 'attach')
 * @param {number} [opts.iconSize]    — icon size in px (default 18)
 * @param {string} [opts.text]        — optional visible text next to icon
 * @param {string} [opts.title]       — tooltip text (falls back to label)
 * @param {boolean} [opts.disabled]
 * @returns {string} HTML
 */
export function renderFileAttachButton({
  id,
  label,
  className = 'icon-action-btn',
  iconName = 'attach',
  iconSize = 18,
  text = '',
  title = '',
  disabled = false,
} = {}) {
  if (!id) throw new Error('renderFileAttachButton: id is required');
  const safeLabel = esc(label || 'Attach file');
  const safeTitle = esc(title || label || 'Attach file');
  return `
    <button
      type="button"
      class="${esc(className)}"
      data-file-attach="${esc(id)}"
      aria-label="${safeLabel}"
      title="${safeTitle}"
      ${disabled ? 'disabled aria-disabled="true"' : ''}
    >
      ${icon(iconName, iconSize)}
      ${text ? `<span>${esc(text)}</span>` : ''}
    </button>
  `.trim();
}

/**
 * Render the paired hidden <input type="file">. Pages attach their own
 * `change` handler by id, exactly as they did with the old <label> pattern.
 *
 * @param {object} opts
 * @param {string} opts.id
 * @param {string} [opts.accept]     — e.g. 'image/*' or 'image/*,.pdf'
 * @param {boolean} [opts.multiple]
 * @param {boolean} [opts.capture]   — e.g. 'user' | 'environment'
 * @returns {string} HTML
 */
export function renderFileAttachInput({
  id,
  accept = 'image/*',
  multiple = false,
  capture = null,
} = {}) {
  if (!id) throw new Error('renderFileAttachInput: id is required');
  return `
    <input
      type="file"
      id="${esc(id)}"
      accept="${esc(accept)}"
      ${multiple ? 'multiple' : ''}
      ${capture ? `capture="${esc(capture)}"` : ''}
      hidden
    />
  `.trim();
}

/**
 * Convenience: render button + input as a single HTML block. Use this when
 * you don't need to interleave markup between the two.
 */
export function renderFileAttach(opts) {
  return `${renderFileAttachButton(opts)}${renderFileAttachInput(opts)}`;
}

/**
 * Wire every `[data-file-attach]` button in `root` to its paired input.
 * Idempotent — safe to call on every re-render.
 *
 * @param {HTMLElement|Document} root
 */
export function bindFileAttach(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  root.querySelectorAll('[data-file-attach]').forEach((btn) => {
    if (btn.dataset.fileAttachBound === '1') return;
    btn.dataset.fileAttachBound = '1';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const targetId = btn.getAttribute('data-file-attach');
      if (!targetId) return;
      const input = document.getElementById(targetId);
      if (!input) return;
      input.click();
    });
  });
}