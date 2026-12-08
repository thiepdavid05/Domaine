/* ============================================================================
   DOMANE CONFIRM — promise-based confirmation dialog (v2)
   ════════════════════════════════════════════════════════════════════════════
   Fixed from v1 (batch 6 finding):
     🚨 v1 had a global Enter handler that ALWAYS confirmed, regardless of
        focus. Tab to Cancel + Enter = confirmed the destructive action.
        This was a data-loss class bug present on every destructive flow.
     ✅ v2 relies on the browser's native Enter-on-focused-button behavior.
        Only the button that actually has focus fires.

   Improvements over v1:
     • Proper focus trap (Tab/Shift+Tab cycle, wrap both directions)
     • Focus restored to trigger on close
     • Escape cancels
     • `role="alertdialog"` (was `role="dialog"`)
     • Spring animation via CSS tokens
     • Haptic feedback on confirm when destructive (opt-out via `haptic:false`)
     • Reduced-motion: instant open/close, no animation
     • Async-safe (resolve fires after animation completes, so callers can
       navigate immediately without racing the DOM teardown)

   Usage:
     const ok = await confirm({
       title: 'Delete this post?',
       message: 'This cannot be undone.',
       confirmLabel: 'Delete',
       cancelLabel: 'Cancel',
       destructive: true,
       iconName: 'trash',
     });
     if (ok) store.deletePost(postId);
   ============================================================================ */

import { esc } from '../core/utils.js';
import { icon } from './icons.js';

let activeResolve = null;
let activeKeyboardHandler = null;
let activeCleanup = null;

function getRoot() {
  let root = document.getElementById('domane-confirm-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'domane-confirm-root';
    document.body.appendChild(root);
  }
  return root;
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function haptic() {
  if (typeof navigator === 'undefined' || !navigator.vibrate) return;
  try {
    navigator.vibrate(8);
  } catch {}
}

/**
 * Show a modal confirmation. Returns a Promise<boolean>.
 * Awaiting resolves `true` (confirm) or `false` (cancel / Escape / backdrop).
 *
 * @param {object} [opts]
 * @param {string} [opts.title='Are you sure?']
 * @param {string} [opts.message='']
 * @param {string} [opts.confirmLabel='Confirm']
 * @param {string} [opts.cancelLabel='Cancel']
 * @param {boolean} [opts.destructive=false]
 * @param {string|null} [opts.iconName=null]
 * @param {boolean} [opts.haptic=true]           — haptic on destructive confirm
 * @returns {Promise<boolean>}
 */
export function confirm({
  title = 'Are you sure?',
  message = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  iconName = null,
  haptic: hapticEnabled = true,
} = {}) {
  return new Promise((resolve) => {
    // Cancel any prior dialog (only one confirm at a time).
    if (activeResolve) {
      try { activeResolve(false); } catch {}
      if (activeKeyboardHandler) document.removeEventListener('keydown', activeKeyboardHandler);
      if (activeCleanup) activeCleanup({ skipAnimation: true });
      activeResolve = null;
      activeKeyboardHandler = null;
      activeCleanup = null;
    }

    const previousFocus = document.activeElement;
    const root = getRoot();
    const reduced = prefersReducedMotion();
    const closeDelay = reduced ? 0 : 200;

    const iconBlock = iconName
      ? `<div class="confirm-dialog__icon ${destructive ? 'confirm-dialog__icon--danger' : ''}" aria-hidden="true">${icon(iconName, 24)}</div>`
      : '';

    root.innerHTML = `
      <div class="confirm-backdrop" data-cf-close="1">
        <div class="confirm-dialog" role="alertdialog" aria-modal="true"
             aria-labelledby="cf-title" ${message ? 'aria-describedby="cf-desc"' : ''}>
          ${iconBlock}
          <h2 class="confirm-dialog__title" id="cf-title">${esc(title)}</h2>
          ${message ? `<p class="confirm-dialog__message" id="cf-desc">${esc(message)}</p>` : ''}
          <div class="confirm-dialog__actions">
            <button type="button" class="confirm-dialog__btn confirm-dialog__btn--cancel" data-cf-cancel="1">
              ${esc(cancelLabel)}
            </button>
            <button type="button" class="confirm-dialog__btn ${destructive ? 'confirm-dialog__btn--danger' : 'confirm-dialog__btn--primary'}" data-cf-confirm="1">
              ${esc(confirmLabel)}
            </button>
          </div>
        </div>
      </div>
    `;

    const backdrop = root.querySelector('.confirm-backdrop');
    const dialog = root.querySelector('.confirm-dialog');
    const confirmBtn = root.querySelector('[data-cf-confirm="1"]');
    const cancelBtn = root.querySelector('[data-cf-cancel="1"]');

    // Wire clicks FIRST, then animate open on next frame.
    const finish = (value) => {
      if (activeResolve !== resolve) return;
      activeResolve = null;
      if (activeKeyboardHandler) {
        document.removeEventListener('keydown', activeKeyboardHandler);
        activeKeyboardHandler = null;
      }
      if (value === true && destructive && hapticEnabled) haptic();
      backdrop?.classList.remove('is-open');
      dialog?.classList.remove('is-open');
      setTimeout(() => {
        root.innerHTML = '';
        if (previousFocus && document.contains(previousFocus)) {
          try { previousFocus.focus({ preventScroll: true }); } catch {}
        }
        resolve(value);
        activeCleanup = null;
      }, closeDelay);
    };

    activeResolve = resolve;
    activeCleanup = ({ skipAnimation } = {}) => {
      if (!skipAnimation) {
        backdrop?.classList.remove('is-open');
        dialog?.classList.remove('is-open');
      }
      setTimeout(() => { root.innerHTML = ''; }, closeDelay);
    };

    // Click handlers
    confirmBtn?.addEventListener('click', () => finish(true));
    cancelBtn?.addEventListener('click', () => finish(false));
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) finish(false);
    });

    // Keyboard: Escape cancels, Tab cycles. NO global Enter handler —
    // the focused button fires its own click on Enter, which is correct.
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finish(false);
        return;
      }
      if (e.key === 'Tab') {
        const focusables = [cancelBtn, confirmBtn].filter(Boolean);
        if (!focusables.length) return;
        const idx = focusables.indexOf(document.activeElement);
        if (e.shiftKey && (idx === 0 || idx === -1)) {
          e.preventDefault();
          focusables[focusables.length - 1].focus();
        } else if (!e.shiftKey && idx === focusables.length - 1) {
          e.preventDefault();
          focusables[0].focus();
        }
      }
    };
    activeKeyboardHandler = handleKey;
    document.addEventListener('keydown', handleKey);

    // Animate open + focus confirm
    requestAnimationFrame(() => {
      backdrop?.classList.add('is-open');
      dialog?.classList.add('is-open');
      try { confirmBtn?.focus({ preventScroll: true }); } catch {}
    });
  });
}