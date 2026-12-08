/* ============================================================================
   DOMANE EMPTY STATE + ERROR STATE — unified components
   Every empty state has: illustration + headline + optional message + CTA
   Every error state has:   illustration + headline + message + retry CTA
   ============================================================================ */

import { esc } from '../core/utils.js';
import { getIllustration } from './illustrations.js';

/**
 * @param {object} opts
 * @param {string} [opts.illustration='no-results']
 * @param {string} [opts.title='Nothing here yet']
 * @param {string} [opts.message='']
 * @param {object|null} [opts.cta]     — { label, href? , actionId? }
 * @param {'sm'|'md'|'lg'} [opts.size='md']
 * @param {boolean} [opts.inCard=true]
 */
export function renderEmptyState({
  illustration = 'no-results',
  title = 'Nothing here yet',
  message = '',
  cta = null,
  size = 'md',
  inCard = true,
} = {}) {
  const svg = getIllustration(illustration);
  const ctaHtml = cta
    ? cta.href
      ? `<a href="${esc(cta.href)}" class="btn-pill btn-pill--primary btn-pill--sm">${esc(cta.label)}</a>`
      : `<button type="button" class="btn-pill btn-pill--primary btn-pill--sm" data-empty-action="${esc(cta.actionId || '')}">${esc(cta.label)}</button>`
    : '';

  return `
    <div class="empty-state ${inCard ? 'empty-state--card' : ''} empty-state--${size}">
      <div class="empty-state__illustration">${svg}</div>
      <h3 class="empty-state__title">${esc(title)}</h3>
      ${message ? `<p class="empty-state__message">${esc(message)}</p>` : ''}
      ${ctaHtml ? `<div class="empty-state__cta">${ctaHtml}</div>` : ''}
    </div>
  `;
}

/**
 * @param {object} opts
 * @param {string} [opts.title='Something went wrong']
 * @param {string} [opts.message='']
 * @param {string} [opts.retryLabel='Try again']
 * @param {string} [opts.actionId='retry']
 * @param {'sm'|'md'|'lg'} [opts.size='md']
 * @param {boolean} [opts.inCard=true]
 */
export function renderErrorState({
  title = 'Something went wrong',
  message = '',
  retryLabel = 'Try again',
  actionId = 'retry',
  size = 'md',
  inCard = true,
} = {}) {
  return `
    <div class="empty-state empty-state--error ${inCard ? 'empty-state--card' : ''} empty-state--${size}">
      <div class="empty-state__illustration empty-state__illustration--error">${getIllustration('error')}</div>
      <h3 class="empty-state__title">${esc(title)}</h3>
      ${message ? `<p class="empty-state__message">${esc(message)}</p>` : ''}
      <div class="empty-state__cta">
        <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" data-error-action="${esc(actionId)}">
          ${esc(retryLabel)}
        </button>
      </div>
    </div>
  `;
}

/**
 * Bind all empty/error action buttons in a container.
 * @param {HTMLElement} container
 * @param {object} handlers — { [actionId]: () => void }
 */
export function bindEmptyStateActions(container, handlers) {
  if (!container || !handlers) return;
  container.querySelectorAll('[data-empty-action]').forEach((btn) => {
    const id = btn.dataset.emptyAction;
    if (handlers[id]) btn.addEventListener('click', handlers[id]);
  });
  container.querySelectorAll('[data-error-action]').forEach((btn) => {
    const id = btn.dataset.errorAction;
    if (handlers[id]) btn.addEventListener('click', handlers[id]);
  });
}