/* ============================================================================
   DOMANE CHARTS — data visualization helpers (all honest)
   ════════════════════════════════════════════════════════════════════════════
   PHASE 5 CHANGES (over Phase 1 baseline):
     ✓ renderResonanceFunnelHtml — real percentages computed from actual
       edge data. FABRICATION REMOVED (was 74% / 42% hardcoded).
     ✓ renderDgiPillarsHtml — null guards + weight clarification
       (shows both 0-100 per-dimension score AND weighted contribution)
     ✓ renderResonanceFunnelHtml empty-state when no active data
   ────────────────────────────────────────────────────────────────
   Every value rendered here traces to real state. No invented percentages,
   no hardcoded conversion rates, no arbitrary benchmarks.
   ═══════════════════════════════════════════════════════════════════════════ */

import { esc, formatCompactCount } from '../core/utils.js';

/* ═══════════════════════════════════════════════════════════════
   LINE SERIES — Qualified Views Trend
   ═══════════════════════════════════════════════════════════════ */

export function renderLineSeriesSvg(series, selectedIndex = null) {
  if (!series || !series.length) return '';
  const w = 600, h = 250, padL = 44, padR = 18, padT = 26, padB = 14;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const vals = series.map((p) => p.qualifiedViews);
  const maxV = Math.max(1, ...vals) * 1.12;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const peakIdx = vals.indexOf(Math.max(...vals));
  const step = series.length > 1 ? plotW / (series.length - 1) : 0;
  const pts = series.map((p, i) => ({ x: padL + i * step, y: padT + plotH - (p.qualifiedViews / maxV) * plotH, ...p }));
  const smooth = pts.map((p, i) => {
    if (i === 0) return `M${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    const q = pts[i - 1], cx = ((q.x + p.x) / 2).toFixed(1);
    return `C${cx},${q.y.toFixed(1)} ${cx},${p.y.toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(' ');
  const base = (padT + plotH).toFixed(1);
  const area = `${smooth} L${pts[pts.length - 1].x.toFixed(1)},${base} L${pts[0].x.toFixed(1)},${base} Z`;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const y = padT + plotH * f;
    return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="currentColor" stroke-opacity="${f === 1 ? 0.18 : 0.07}" />
      <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="currentColor" fill-opacity="0.5">${formatCompactCount(Math.round(maxV * (1 - f)))}</text>`;
  }).join('');
  const avgY = padT + plotH - (avg / maxV) * plotH;
  const hit = pts.map((p, i) => {
    const x0 = i === 0 ? padL : p.x - step / 2;
    const wd = series.length === 1 ? plotW : (i === 0 || i === pts.length - 1 ? step / 2 : step);
    return `<rect class="lc-hit" data-series-idx="${i}" x="${x0.toFixed(1)}" y="${padT}" width="${wd.toFixed(1)}" height="${plotH}" fill="transparent" />`;
  }).join('');
  const dots = pts.map((p, i) => {
    const active = selectedIndex === i, peak = i === peakIdx;
    return `<g class="lc-dot ${active ? 'is-active' : ''}">
      ${active ? `<line x1="${p.x.toFixed(1)}" y1="${padT}" x2="${p.x.toFixed(1)}" y2="${base}" stroke="#1F5BFF" stroke-opacity=".35" stroke-dasharray="3 4"/>` : ''}
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${active ? 7 : peak ? 5.5 : 3.6}" fill="${active ? '#1F5BFF' : '#fff'}" stroke="#1F5BFF" stroke-width="2.4"/></g>`;
  }).join('');
  let tip = '';
  if (selectedIndex != null && pts[selectedIndex]) {
    const p = pts[selectedIndex], prev = pts[selectedIndex - 1];
    const d = prev && prev.qualifiedViews ? ((p.qualifiedViews - prev.qualifiedViews) / prev.qualifiedViews) * 100 : null;
    const tw = 112, tx = Math.min(Math.max(p.x - tw / 2, padL), w - padR - tw), ty = Math.max(2, p.y - 54);
    tip = `<g class="lc-tip" pointer-events="none"><rect x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" width="${tw}" height="42" rx="9" fill="#0A0A0A"/>
      <text x="${(tx + 10).toFixed(1)}" y="${(ty + 17).toFixed(1)}" font-size="11" fill="#fff" font-weight="700">${esc(p.label)} · ${formatCompactCount(p.qualifiedViews)}</text>
      <text x="${(tx + 10).toFixed(1)}" y="${(ty + 33).toFixed(1)}" font-size="10.5" font-weight="700" fill="${d == null ? '#aaa' : d >= 0 ? '#4ade80' : '#f87171'}">${d == null ? 'baseline' : `${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}%`}</text></g>`;
  }
  const pk = pts[peakIdx];
  return `
    <div class="chart-svg-wrap lc-wrap">
      <svg viewBox="0 0 ${w} ${h}" width="100%" aria-label="Qualified Views Line Chart">
        <defs><linearGradient id="lcFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F5BFF" stop-opacity=".32"/><stop offset="1" stop-color="#1F5BFF" stop-opacity="0"/></linearGradient></defs>
        ${grid}
        <line x1="${padL}" y1="${avgY.toFixed(1)}" x2="${w - padR}" y2="${avgY.toFixed(1)}" stroke="#f59e0b" stroke-width="1.4" stroke-dasharray="5 5"/>
        <text x="${w - padR}" y="${(avgY - 5).toFixed(1)}" text-anchor="end" font-size="10" font-weight="700" fill="#f59e0b">avg ${formatCompactCount(Math.round(avg))}</text>
        <path d="${area}" fill="url(#lcFill)"/>
        <path d="${smooth}" fill="none" stroke="#1F5BFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" class="lc-line"/>
        <text x="${pk.x.toFixed(1)}" y="${(pk.y - 11).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1a9b57">PEAK</text>
        ${hit}${dots}${tip}
      </svg>
      <div class="chart-axis-row">
        ${series.map((pt, i) => `<button type="button" class="chart-axis-btn ${selectedIndex === i ? 'is-active' : ''}" data-series-idx="${i}">${esc(pt.label)}</button>`).join('')}
      </div>
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   DGI PILLARS — clarified weights
   ────────────────────────────────────────────────────────────────
   Shows both:
     • Raw score 0-100 (per-dimension achievement) with proportional bar
     • Weighted contribution in points (score × weight)
   A user reading "87/100 → 21.8 pts" understands the raw score IS a
   0-100 metric, and 21.8 is what it contributes to the composite DGI.
   ═══════════════════════════════════════════════════════════════ */

export function renderDgiPillarsHtml(dgi) {
  if (!dgi) return '';
  const items = [
    { label: 'Resident Strength', weight: 25, score: dgi.residentStrength, accent: true },
    { label: 'Engagement Quality', weight: 30, score: dgi.engagementQuality, accent: true },
    { label: 'Audience Reach', weight: 20, score: dgi.audienceReach, accent: false },
    { label: 'Growth Momentum', weight: 15, score: dgi.growthMomentum, accent: false },
    { label: 'Cross-Domain Influence', weight: 10, score: dgi.crossDomainInfluence, accent: false },
  ];
  return `
    <div style="display:flex;flex-direction:column;gap:10px;">
      ${items
        .map((item) => {
          const score = Number.isFinite(item.score) ? Math.max(0, Math.min(100, item.score)) : 0;
          const contribution = (score * item.weight) / 100;
          return `
        <div class="progress-row">
          <div class="progress-row__top">
            <span class="t-label">${esc(item.label)} <span class="t-micro" style="font-weight:500;">· ${item.weight}% weight</span></span>
            <span class="t-metric">${score}/100 → ${contribution.toFixed(1)} pts</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${item.accent ? 'progress-fill--blue' : ''}" style="width:${score}%"></div>
          </div>
        </div>
      `;
        })
        .join('')}
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   REACH VS VIEWS — real per-post data
   ═══════════════════════════════════════════════════════════════ */

export function renderReachVsViewsSvg(posts) {
  const list = (posts || []).slice(0, 5).filter((p) => p && Number.isFinite(p.viewCount));
  if (!list.length) return '';
  const maxViews = Math.max(1, ...list.map((p) => p.viewCount));
  const w = 520;
  const barH = 44;
  const h = list.length * barH + 14;

  const rows = list
    .map((p, idx) => {
      const y = 10 + idx * barH;
      const totalW = Math.max(8, (p.viewCount / maxViews) * (w - 130));
      const reachW = Math.max(6, ((p.qualifiedReach || 0) / maxViews) * (w - 130));
      return `
        <text x="0" y="${y + 13}" font-size="11" font-weight="600" fill="currentColor">${esc(p.territory)} · ${esc(p.createdAtLabel)}</text>
        <text x="${w}" y="${y + 13}" font-size="11" font-weight="700" text-anchor="end" fill="#1F5BFF">${formatCompactCount(p.qualifiedReach || 0)} / ${formatCompactCount(p.viewCount)}</text>
        <rect x="0" y="${y + 20}" width="${w}" height="8" rx="4" fill="currentColor" fill-opacity="0.08" />
        <rect x="0" y="${y + 20}" width="${totalW.toFixed(1)}" height="8" rx="4" fill="currentColor" fill-opacity="0.28" />
        <rect x="0" y="${y + 20}" width="${reachW.toFixed(1)}" height="8" rx="4" fill="#1F5BFF" />
      `;
    })
    .join('');

  return `
    <div class="chart-svg-wrap">
      <svg viewBox="0 0 ${w} ${h}" width="100%" aria-label="Post Reach versus Total Views">
        ${rows}
      </svg>
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   RESONANCE PERFORMANCE — honest, real data
   ────────────────────────────────────────────────────────────────
   Previously (batch 6 §1) this showed hardcoded 100% / 74% / 42%
   percentages that implied a conversion funnel. That was fabricated.

   Reality: resonance placements, views, and conversions are three
   DIFFERENT units. A bar chart is honest; a "funnel" is not.

   The bars use proportional widths relative to the largest value,
   and the footer shows the real conversion rate.
   ═══════════════════════════════════════════════════════════════ */

export function renderResonanceFunnelHtml(edges) {
  const active = (edges || []).filter((e) => !e.isRevoked);
  const hops = active.length;
  const views = active.reduce((acc, e) => acc + (Number(e.qualifiedViewsContributed) || 0), 0);
  const conv = active.reduce((acc, e) => acc + (Number(e.residentConversions) || 0), 0);

  if (hops === 0) {
    return `<p class="t-body-sm" style="padding:8px 0;color:var(--text-secondary);">
      No active Resonances yet — feature a public post to see performance here.
    </p>`;
  }

  const maxVal = Math.max(views, hops, conv, 1);
  const convRate = views > 0 ? (conv / views) * 100 : 0;
  const avgViewsPerHop = hops > 0 ? views / hops : 0;

  const rows = [
    { label: 'Resonance placements', value: hops, display: `${hops}` },
    { label: 'Qualified views', value: views, display: formatCompactCount(views) },
    { label: 'New Residents', value: conv, display: `+${conv}` },
  ];

  return `
    <div style="display:flex;flex-direction:column;gap:10px;">
      ${rows.map((r) => `
        <div class="progress-row">
          <div class="progress-row__top">
            <span class="t-label">${esc(r.label)}</span>
            <span class="t-metric">${r.display}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill progress-fill--blue" style="width:${Math.max(2, (r.value / maxVal) * 100)}%"></div>
          </div>
        </div>
      `).join('')}
      <p class="t-micro" style="margin-top:2px;">
        ${convRate.toFixed(1)}% of qualified views became Residents · ${avgViewsPerHop.toFixed(0)} avg views per placement
      </p>
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   LINEAGE GRAPH — real edge data
   ═══════════════════════════════════════════════════════════════ */

export function renderLineageGraphSvg(edges, ownHandle = 'domain') {
  const activeEdges = (edges || []).filter((e) => !e.isRevoked).slice(0, 4);
  const w = 520;
  const h = 190;
  const origin = { x: 84, y: h / 2 };

  const nodes = activeEdges.map((edge, idx) => {
    const stepY = activeEdges.length === 1 ? h / 2 : 34 + (idx * (h - 68)) / Math.max(1, activeEdges.length - 1);
    const x = edge.hopDepth >= 2 ? 415 : 275;
    return { x, y: stepY, edge };
  });

  const connectors = nodes
    .map((node) => {
      const startX = node.edge.hopDepth >= 2 && nodes[0] ? nodes[0].x : origin.x;
      const startY = node.edge.hopDepth >= 2 && nodes[0] ? nodes[0].y : origin.y;
      return `<line x1="${startX}" y1="${startY}" x2="${node.x}" y2="${node.y}" stroke="#1F5BFF" stroke-width="2" stroke-opacity="0.7" />`;
    })
    .join('');

  const hostNodes = nodes
    .map(
      (n) => `
      <circle cx="${n.x}" cy="${n.y}" r="22" fill="#FFFFFF" stroke="#1F5BFF" stroke-width="2" />
      <text x="${n.x}" y="${n.y + 4}" font-size="10" font-weight="700" text-anchor="middle" fill="#0A0A0A">H${n.edge.hopDepth}</text>
      <text x="${n.x}" y="${n.y + 34}" font-size="10" font-weight="600" text-anchor="middle" fill="currentColor">@${esc(n.edge.hostDomainHandle.slice(0, 14))}</text>
    `
    )
    .join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" width="100%" aria-label="Resonance Lineage Diagram">
      ${connectors}
      <circle cx="${origin.x}" cy="${origin.y}" r="26" fill="#1F5BFF" />
      <text x="${origin.x}" y="${origin.y + 4}" font-size="10" font-weight="700" text-anchor="middle" fill="#FFFFFF">ORIGIN</text>
      <text x="${origin.x}" y="${origin.y + 39}" font-size="10" font-weight="700" text-anchor="middle" fill="currentColor">@${esc(ownHandle)}</text>
      ${hostNodes}
    </svg>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   INFLUENCE BARS — real dimension data
   ═══════════════════════════════════════════════════════════════ */

export function renderInfluenceBarsSvg(dimensions) {
  const list = dimensions || [];
  if (!list.length) return '';
  const w = 520;
  const rowH = 34;
  const h = list.length * rowH + 8;

  const bars = list
    .map((d, i) => {
      const y = 6 + i * rowH;
      const score = Number.isFinite(d.score) ? Math.max(0, Math.min(100, d.score)) : 0;
      const fillW = (score / 100) * (w - 190);
      return `
        <text x="0" y="${y + 16}" font-size="12" font-weight="600" fill="currentColor">${esc(d.name)}</text>
        <rect x="155" y="${y + 6}" width="${w - 195}" height="12" rx="6" fill="currentColor" fill-opacity="0.08" />
        <rect x="155" y="${y + 6}" width="${fillW.toFixed(1)}" height="12" rx="6" fill="#1F5BFF" />
        <text x="${w}" y="${y + 16}" font-size="12" font-weight="700" text-anchor="end" fill="#1F5BFF">${score}</text>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" width="100%" aria-label="Cross-Domain Influence Dimensions">
      ${bars}
    </svg>
  `;
}