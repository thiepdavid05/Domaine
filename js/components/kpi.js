/* ============================================================================
   DOMANE KPI — reusable KPI card + delta chip + sparkline
   ════════════════════════════════════════════════════════════════════════════
   Extracted from studio.js so it can be used by:
     • Studio Overview KPIs
     • Studio Performance KPIs
     • Profile DGI stat row (own profile only)
     • Any future analytics surface

   Every number shown must trace to real state. No fabricated metrics.
   The `delta` helper computes real change; `renderDeltaChip` renders it
   with proper semantic colors (positive=green, negative=red, flat=neutral).

   Usage:
     ${renderKpiCard({
       label: 'Qualified Views',
       value: formatCompactCount(totalViews),
       delta: computeDelta(series, 'qualifiedViews'),
       spark: renderSparkline(series.map(p => p.qualifiedViews)),
       hero: true,
       extra: `<span>Peak <b>May 4</b></span>`,
     })}
   ============================================================================ */

import { esc } from '../core/utils.js';

/**
 * Compute percent change between the last two points of a series.
 * Returns null when there's no baseline to compare (fewer than 2 points,
 * or previous value is 0). NEVER fabricates a delta.
 *
 * @param {Array<object>} series
 * @param {string} key
 * @returns {number|null}
 */
export function computeDelta(series, key) {
  if (!Array.isArray(series) || series.length < 2) return null;
  const a = Number(series[series.length - 1]?.[key]) || 0;
  const b = Number(series[series.length - 2]?.[key]) || 0;
  if (b === 0) return null;
  return ((a - b) / b) * 100;
}

/**
 * Render a delta chip with semantic coloring.
 *
 * @param {number|null} delta     — percent (positive = up)
 * @param {object} [opts]
 * @param {string} [opts.suffix]  — e.g. 'vs prior'
 * @param {boolean} [opts.inverse] — true when up is bad (e.g. report rate)
 * @returns {string} HTML
 */
export function renderDeltaChip(delta, { suffix = 'vs prior', inverse = false } = {}) {
  if (delta == null || !Number.isFinite(delta)) {
    return `<span class="kpi-delta kpi-delta--flat">— ${esc(suffix)}</span>`;
  }
  const isUp = delta >= 0;
  const isGood = inverse ? !isUp : isUp;
  const tone = isGood ? 'up' : 'down';
  const arrow = isUp ? '▲' : '▼';
  return `<span class="kpi-delta kpi-delta--${tone}">${arrow} ${Math.abs(delta).toFixed(1)}% ${esc(suffix)}</span>`;
}

/**
 * Inline SVG sparkline. Renders as a filled area + line, sized to `w × h`.
 *
 * @param {number[]} values
 * @param {object} [opts]
 * @param {number} [opts.w=120]
 * @param {number} [opts.h=36]
 * @param {string} [opts.ariaLabel]
 * @returns {string} SVG markup
 */
export function renderSparkline(values, { w = 120, h = 36, ariaLabel = 'Trend' } = {}) {
  if (!Array.isArray(values) || !values.length) return '';
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => {
    const x = i * step;
    const y = h - 4 - ((v - min) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `
    <svg class="kpi-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"
         role="img" aria-label="${esc(ariaLabel)}">
      <polygon points="0,${h} ${pts.join(' ')} ${w},${h}" class="kpi-spark__area"/>
      <polyline points="${pts.join(' ')}" class="kpi-spark__line"/>
    </svg>
  `.trim();
}

/**
 * Render a KPI card. Supports three tiers (hero / standard / compact),
 * accent tone, wide layout, extra metadata row, and sparkline.
 *
 * @param {object} opts
 * @param {string} opts.label
 * @param {string|number} opts.value
 * @param {string} [opts.delta]     — pre-rendered delta chip HTML
 * @param {string} [opts.note]      — small note under value
 * @param {string} [opts.spark]     — pre-rendered sparkline SVG
 * @param {string} [opts.extra]     — extra metadata row HTML
 * @param {boolean} [opts.hero]     — larger, primary KPI
 * @param {boolean} [opts.wide]     — spans 2 columns on desktop
 * @param {string} [opts.tone]      — 'accent' | '' (default)
 * @returns {string}
 */
export function renderKpiCard({
  label,
  value,
  delta = '',
  note = '',
  spark = '',
  extra = '',
  hero = false,
  wide = false,
  tone = '',
} = {}) {
  const classes = [
    'kpi-card',
    hero ? 'kpi-card--hero' : 'kpi-card--standard',
    wide ? 'kpi-card--wide' : '',
    tone === 'accent' ? 'kpi-card--accent' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `
    <article class="${classes}">
      <div class="kpi-card__label">${esc(label)}</div>
      <div class="kpi-card__value">${value}</div>
      ${delta || note ? `<div class="kpi-card__foot">${delta}${note}</div>` : ''}
      ${extra ? `<div class="kpi-card__extra">${extra}</div>` : ''}
      ${spark ? `<div class="kpi-card__spark">${spark}</div>` : ''}
    </article>
  `.trim();
}