/* ============================================================================
   DOMANE CELEBRATIONS — signature moment + logo easter egg
   Restrained, purposeful, premium. Every animation respects reduced-motion.
   ============================================================================ */

import { haptic } from '../components/gestures.js';
import { prefersReducedMotion } from '../core/a11y.js';

/**
 * Celebration particle burst on successful post/story publish.
 * 10 particles radiate outward from the anchor element, fading in 800ms.
 * Falls back to a soft pulse ring for reduced-motion users.
 *
 * @param {HTMLElement} anchorEl — button that triggered the action
 * @param {object} [opts]
 * @param {string[]} [opts.colors] — particle colors
 * @param {number} [opts.count=10] — number of particles
 */
export function celebratePublish(anchorEl, opts = {}) {
  if (!anchorEl || typeof document === 'undefined') return;

  const rect = anchorEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  const colors = opts.colors || ['#1F5BFF', '#8057E8', '#FFFFFF', '#1F5BFF'];
  const count = typeof opts.count === 'number' ? opts.count : 10;
  const reduced = prefersReducedMotion();

  const overlay = document.createElement('div');
  overlay.className = 'celebration-overlay';
  overlay.setAttribute('aria-hidden', 'true');

  /* Pulse ring — always shown (0ms if reduced-motion) */
  const pulse = document.createElement('div');
  pulse.className = 'celebration-pulse';
  pulse.style.left = `${cx}px`;
  pulse.style.top = `${cy}px`;
  if (reduced) pulse.style.animation = 'none';
  overlay.appendChild(pulse);

  /* Particles — skipped for reduced-motion */
  if (!reduced) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const distance = 44 + Math.random() * 34;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance;

      const particle = document.createElement('div');
      particle.className = 'celebration-particle';
      particle.style.left = `${cx}px`;
      particle.style.top = `${cy}px`;
      particle.style.setProperty('--dx', `${dx.toFixed(1)}px`);
      particle.style.setProperty('--dy', `${dy.toFixed(1)}px`);
      particle.style.setProperty('--celebration-color', colors[i % colors.length]);
      particle.style.animationDelay = `${Math.floor(Math.random() * 50)}ms`;
      overlay.appendChild(particle);
    }
  }

  document.body.appendChild(overlay);
  haptic('light');
  setTimeout(() => overlay.remove(), reduced ? 320 : 1200);
}

/**
 * Logo easter egg: long-press the Domane logo to trigger a 360° spin
 * and a small tooltip revealing the product tagline.
 * Idempotent — safe to call on the same element multiple times.
 *
 * @param {HTMLElement} logoEl — the .top-header__logo element
 */
export function initLogoEasterEgg(logoEl) {
  if (!logoEl || logoEl.dataset.easterEggInit === '1') return;
  logoEl.dataset.easterEggInit = '1';

  let pressTimer = null;
  let tooltipEl = null;

  const clearTimer = () => {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
  };

  const trigger = () => {
    if (logoEl.classList.contains('is-spinning')) return;

    haptic('medium');
    logoEl.classList.add('is-spinning');

    /* Remove any existing tooltip */
    if (tooltipEl && tooltipEl.parentElement) {
      tooltipEl.remove();
    }

    tooltipEl = document.createElement('div');
    tooltipEl.className = 'logo-easter-egg-tooltip';
    tooltipEl.textContent = 'One person. One Domain.';
    tooltipEl.setAttribute('role', 'status');

    const rect = logoEl.getBoundingClientRect();
    tooltipEl.style.top = `${rect.bottom + 10}px`;
    tooltipEl.style.left = `${rect.left + rect.width / 2}px`;

    document.body.appendChild(tooltipEl);
    requestAnimationFrame(() => tooltipEl.classList.add('is-visible'));

    setTimeout(() => {
      if (tooltipEl) {
        tooltipEl.classList.remove('is-visible');
        const toRemove = tooltipEl;
        tooltipEl = null;
        setTimeout(() => toRemove.remove(), 300);
      }
      logoEl.classList.remove('is-spinning');
    }, 2800);
  };

  logoEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearTimer();
    pressTimer = setTimeout(trigger, 1500);
  });

  ['pointerup', 'pointercancel', 'pointerleave'].forEach((evt) => {
    logoEl.addEventListener(evt, clearTimer);
  });
}