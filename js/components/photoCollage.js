/* ============================================================================
   DOMANE PHOTO COLLAGE — automatic layout by photo count + orientation
   1 photo  → adaptive frame (clamped ratio, blurred fill when extreme)
   2        → side-by-side (portrait) or stacked (landscape)
   3        → one lead + two stacked (tall lead or wide lead)
   4        → 2 × 2
   5+       → 2 on top, 3 below, "+N" on the last tile
   ============================================================================ */

import { esc } from '../core/utils.js';

const MAX_TILES = 5;
export const MIN_RATIO = 0.8;
export const MAX_RATIO = 1.91;

export function clampRatio(r) {
  if (!r || !Number.isFinite(r)) return 1.25;
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, r));
}

function orient(img) {
  if (!img?.ratio) return 'p';
  return img.ratio >= 1.08 ? 'l' : 'p';
}

function tile(img, i, { extra = 0, alt = 'Photo', preview = false } = {}) {
  return `
    <${preview ? 'div' : 'button type="button"'} class="post-collage__tile" ${preview ? '' : `data-photo-index="${i}" aria-label="Open photo ${i + 1}"`}>
      <span class="post-media__skeleton" data-media-skeleton aria-hidden="true"></span>
      <img class="post-media__img" src="${esc(img.src)}" alt="${esc(img.alt || alt)}" loading="lazy" decoding="async" data-media-img data-collage-img />
      ${extra > 0 ? `<span class="post-collage__more" aria-label="${extra} more photos">+${extra}</span>` : ''}
    </${preview ? 'div' : 'button'}>`;
}

export function renderCollageHtml(images, { alt = 'Photo', preview = false } = {}) {
  const n = images.length;
  if (!n) return '';
  if (n === 1) {
    const img = images[0];
    const ratio = clampRatio(img.ratio);
    const fit = img.ratio && (img.ratio < MIN_RATIO || img.ratio > MAX_RATIO);
    return `
      <div class="post-media__frame ${fit ? 'is-fit' : ''}" data-single-frame style="--post-media-aspect:${ratio.toFixed(3)};">
        ${fit ? `<span class="post-media__blurfill" style="background-image:url('${esc(img.src)}')" aria-hidden="true"></span>` : ''}
        <span class="post-media__skeleton" data-media-skeleton aria-hidden="true"></span>
        <${preview ? 'div' : 'button type="button"'} class="post-media__tapzone" ${preview ? '' : 'data-photo-index="0" aria-label="Open photo"'}>
          <img class="post-media__img" src="${esc(img.src)}" alt="${esc(img.alt || alt)}" loading="lazy" decoding="async" data-media-img />
        </${preview ? 'div' : 'button'}>
        <div class="post-media__error" data-media-error hidden role="status"><span>Couldn't load this image</span></div>
      </div>`;
  }

  const shown = images.slice(0, MAX_TILES);
  const extra = Math.max(0, n - MAX_TILES);
  let variant;
  if (n === 2) variant = orient(images[0]) === 'l' && orient(images[1]) === 'l' ? 'n2 n2--stack' : 'n2';
  else if (n === 3) variant = orient(images[0]) === 'l' ? 'n3 n3--wide' : 'n3';
  else if (n === 4) variant = 'n4';
  else variant = 'n5';

  return `
    <div class="post-collage post-collage--${variant.split(' ').join(' post-collage--')}" role="group" aria-label="${n} photos">
      ${shown.map((img, i) => tile(img, i, { extra: i === shown.length - 1 ? extra : 0, alt, preview })).join('')}
    </div>`;
}
