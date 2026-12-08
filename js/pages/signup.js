/* ============================================================================
   DOMANE STUDIO — Creator analytics, KPIs, DGI, Library, Settings
   ════════════════════════════════════════════════════════════════════════════
   PHASE 5 CHANGES (over Phase 2 migration):
     ✓ Retention KPI — removed hardcoded 98.4 → "— Measurement pending"
     ✓ Engagement KPI — removed arbitrary "4% target" verdict →
       shows actual computation (actions / reach)
     ✓ "Resonance Conversion Funnel" card renamed to "Resonance Performance"
       (it's not a funnel — see charts.js)
     ✓ Disclosure note added to Overview: time-series vs real metrics
     ✓ All KPIs trace to real state
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { createSeriesForRange, CURRENT_USER_DOMAIN_ID } from '../data/seed.js';
import {
  RESONANCE_POLICIES,
  TERRITORIES,
  esc,
  formatCompactCount,
  formatRankBadge,
  computeDgiScore,
  getTotalCommentsCount,
  getTotalReactions,
} from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import {
  renderLineSeriesSvg,
  renderDgiPillarsHtml,
  renderReachVsViewsSvg,
  renderResonanceFunnelHtml,
} from '../components/charts.js';
import { openEditPostModal } from '../components/modals.js';
import { renderEmptyState } from '../components/emptyState.js';

const TABS = ['OVERVIEW', 'PERFORMANCE', 'LIBRARY', 'SETTINGS'];
const urlTab = (new URLSearchParams(location.search).get('tab') || '').toUpperCase();
let studioTab = TABS.includes(urlTab) ? urlTab : 'OVERVIEW';
let selectedSeriesIdx = null;

const num = (v) => Number(v) || 0;

function delta(series, key) {
  if (series.length < 2) return null;
  const a = num(series[series.length - 1][key]);
  const b = num(series[series.length - 2][key]);
  return b ? ((a - b) / b) * 100 : null;
}

function deltaChip(d, suffix = 'vs prior') {
  if (d == null) return `<span class="st-delta st-delta--flat">— ${suffix}</span>`;
  const up = d >= 0;
  return `<span class="st-delta ${up ? 'st-delta--up' : 'st-delta--down'}">${up ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}% ${suffix}</span>`;
}

function sparkline(values, w = 120, h = 36) {
  if (!values.length) return '';
  const max = Math.max(...values), min = Math.min(...values), span = max - min || 1;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 4 - ((v - min) / span) * (h - 8)).toFixed(1)}`);
  return `<svg class="st-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <polygon points="0,${h} ${pts.join(' ')} ${w},${h}" class="st-spark__area"/>
    <polyline points="${pts.join(' ')}" class="st-spark__line"/></svg>`;
}

function kpi({ label, value, note, spark, tone = '', hero = false, extra = '', wide = false }) {
  return `<article class="st-kpi ${hero ? 'st-kpi--hero' : 'st-kpi--sm'} ${wide ? 'st-kpi--wide' : ''} ${tone ? `st-kpi--${tone}` : ''}">
    <div class="st-kpi__label">${esc(label)}</div>
    <div class="st-kpi__value">${value}</div>
    <div class="st-kpi__foot">${note}</div>
    ${extra ? `<div class="st-kpi__extra">${extra}</div>` : ''}
    ${spark ? `<div class="st-kpi__spark">${spark}</div>` : ''}
  </article>`;
}

function card(title, sub, body, aside = '') {
  return `<section class="chart-card st-card">
    <div class="chart-card__head"><div><h2 class="t-title">${title}</h2>${sub ? `<p class="t-micro">${sub}</p>` : ''}</div>${aside}</div>${body}</section>`;
}

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();
  const me = store.getOwnDomain();
  const ownPosts = state.posts.filter((p) => p.domainId === CURRENT_USER_DOMAIN_ID && !p.isHiddenByUser);
  const ownStories = state.stories.filter((st) => st.domainId === CURRENT_USER_DOMAIN_ID);
  const series = createSeriesForRange(state.studioRange);
  const sum = (k) => series.reduce((a, p) => a + num(p[k]), 0);
  const totalViews = sum('qualifiedViews');
  const netResidents = sum('residentNetAdds');
  const resonanceReach = sum('resonanceReach');
  const dgiScore = computeDgiScore(me?.dgi);
  const focusedPoint = selectedSeriesIdx != null ? series[selectedSeriesIdx] : null;

  const psum = (fn) => ownPosts.reduce((t, p) => t + num(fn(p)), 0);
  const reach = psum((p) => p.qualifiedReach);
  const reactions = psum((p) => getTotalReactions(p));
  const comments = psum((p) => getTotalCommentsCount(p));
  const shares = psum((p) => p.sharesCount);
  const saves = psum((p) => p.savesCount);
  const interactions = reactions + comments + shares + saves;
  const engagement = reach ? (interactions / reach) * 100 : 0;

  const rankBadge = formatRankBadge(me?.rankPosition);
  const hasRank = Number(me?.rankPosition) >= 1;

  let bodyHtml = '';
  if (studioTab === 'OVERVIEW') {
    bodyHtml = `
      <div class="studio-stack">
        <div class="st-kpi-grid">
          ${kpi({ hero: true, label: 'Qualified Views', value: formatCompactCount(totalViews), note: deltaChip(delta(series, 'qualifiedViews')), spark: sparkline(series.map((p) => p.qualifiedViews), 260, 90),
            extra: `<span>Peak <b>${esc(series.reduce((a, b) => (b.qualifiedViews > a.qualifiedViews ? b : a)).label)}</b></span><span>Avg <b>${formatCompactCount(Math.round(totalViews / series.length))}</b></span><span>Latest <b>${formatCompactCount(series[series.length - 1].qualifiedViews)}</b></span>` })}
          ${kpi({ label: 'Net Residents', value: `+${formatCompactCount(netResidents)}`, note: deltaChip(delta(series, 'residentNetAdds')), spark: sparkline(series.map((p) => p.residentNetAdds), 120, 26) })}
          ${kpi({ label: 'Resonance Reach', value: formatCompactCount(resonanceReach), note: deltaChip(delta(series, 'resonanceReach')), spark: sparkline(series.map((p) => p.resonanceReach), 120, 26) })}
          ${kpi({ label: 'Engagement', value: `${engagement.toFixed(1)}%`, note: `<span class="st-delta st-delta--flat">${formatCompactCount(interactions)} actions / ${formatCompactCount(reach)} reach</span>` })}
          ${kpi({ label: 'Retention', value: '—', note: '<span class="st-delta st-delta--flat">Measurement pending</span>' })}
          ${kpi({ tone: 'accent', wide: true, label: 'Domane Rank', value: rankBadge, note: hasRank ? `<span class="st-delta ${num(me?.rankDelta) >= 0 ? 'st-delta--up' : 'st-delta--down'}">${num(me?.rankDelta) >= 0 ? '▲ Up' : '▼ Down'} ${Math.abs(num(me?.rankDelta))} places · DGI ${dgiScore}</span>` : '<span class="st-delta st-delta--flat">Not yet ranked</span>' })}
        </div>

        ${card('Qualified Views Trend', focusedPoint ? `${esc(focusedPoint.label)}: ${formatCompactCount(focusedPoint.qualifiedViews)} views · +${focusedPoint.residentNetAdds} Residents` : 'Tap any time marker to inspect exact metrics', renderLineSeriesSvg(series, selectedSeriesIdx), '<a href="?tab=performance" class="t-label" data-studio-tab="PERFORMANCE" style="color:var(--brand-blue);">Full performance →</a>')}

        <div class="studio-charts-grid">
          ${card('Domane Growth Index', '5 weighted pillars driving Top 100 eligibility', renderDgiPillarsHtml(me?.dgi), `<span class="st-score">${dgiScore}</span>`)}
          ${card('Resonance Performance', 'Placements, views, and Resident conversions', renderResonanceFunnelHtml(state.resonanceLineage))}
        </div>

        <p class="t-micro st-note" style="padding:4px 0;">Time-series graphs show demo activity. Post-level metrics (engagement, reach, interactions) derive from real interactions in this prototype. Retention measurement ships when historical Resident cohorts are available.</p>
      </div>`;
  } else if (studioTab === 'PERFORMANCE') {
    const postBars = [...ownPosts].slice(0, 8).reverse();
    const maxBar = Math.max(1, ...postBars.map((p) => num(p.viewCount)));
    const terr = TERRITORIES.map((t) => {
      const m = ownPosts.filter((p) => p.territory === t);
      return { t, n: m.length, views: m.reduce((a, p) => a + num(p.viewCount), 0), reach: m.reduce((a, p) => a + num(p.qualifiedReach), 0) };
    }).filter((x) => x.n);
    const maxT = Math.max(1, ...terr.map((x) => x.views));
    const sViews = ownStories.reduce((a, s) => a + num(s.viewCount), 0);
    const sReact = ownStories.reduce((a, s) => a + Object.values(s.reactions || {}).reduce((x, y) => x + num(y), 0), 0);
    const sReplies = ownStories.reduce((a, s) => a + (s.replies || []).length, 0);
    const sPoll = ownStories.reduce((a, s) => a + num(s.pollVotesA) + num(s.pollVotesB), 0);
    const pctInteractions = (n) => (interactions ? (n / interactions) * 100 : 0);
    const mix = [['Reactions', reactions, 'react'], ['Comments', comments, 'comment'], ['Shares', shares, 'share'], ['Saves', saves, 'save']];
    bodyHtml = `
      <div class="studio-stack">
        <div class="st-kpi-grid">
          ${kpi({ hero: true, label: 'Post Views', value: formatCompactCount(psum((p) => p.viewCount)), note: `<span class="st-delta st-delta--flat">${ownPosts.length} published posts</span>`, spark: sparkline(ownPosts.slice(0, 8).reverse().map((p) => num(p.viewCount)), 260, 90),
            extra: `<span>Reach <b>${formatCompactCount(reach)}</b></span><span>Actions <b>${formatCompactCount(interactions)}</b></span>` })}
          ${kpi({ label: 'Engagement', value: `${engagement.toFixed(1)}%`, note: `<span class="st-delta st-delta--flat">${formatCompactCount(interactions)} / ${formatCompactCount(reach)} reach</span>` })}
          ${kpi({ label: 'Residents', value: formatCompactCount(num(me?.residentCount)), note: deltaChip(delta(series, 'residentNetAdds'), 'net adds') })}
          ${kpi({ label: 'Shares', value: formatCompactCount(shares), note: '<span class="st-delta st-delta--flat">Public links</span>' })}
          ${kpi({ label: 'Saves', value: formatCompactCount(saves), note: '<span class="st-delta st-delta--flat">Bookmarks</span>' })}
        </div>
        <div class="studio-charts-grid">
          ${card('Post Performance', `Views per post · latest ${postBars.length}`, postBars.length
            ? `<div class="st-bars">${postBars.map((p, i) => `<div class="st-bar" title="${esc(p.body || 'Post')}"><b>${formatCompactCount(num(p.viewCount))}</b><div class="st-bar__track"><i style="height:${Math.max(4, Math.round((num(p.viewCount) / maxBar) * 100))}%"></i></div><span>${i + 1}</span></div>`).join('')}</div>`
            : '<p class="t-body-sm">Publish your first post to see performance here.</p>')}
          ${card('Interaction Mix', 'Actions received by your posts', `
            <div class="st-donut-wrap">
              <div class="st-donut ${interactions ? '' : 'is-empty'}" style="--a:${pctInteractions(reactions)}%;--b:${pctInteractions(reactions + comments)}%;--c:${pctInteractions(reactions + comments + shares)}%"><div><b>${formatCompactCount(interactions)}</b><span>actions</span></div></div>
              <ul class="st-legend">${mix.map(([l, v, k]) => `<li><i class="st-dot st-dot--${k}"></i><span>${l}</span><b>${formatCompactCount(v)}</b></li>`).join('')}</ul>
            </div>`)}
        </div>
        <div class="studio-charts-grid">
          ${card('Territory Performance', 'Views by Domain territory', terr.length
            ? terr.map((x) => `<div class="st-prog"><div class="st-prog__top"><span class="t-label">${esc(x.t)} <small>${x.n} posts</small></span><b>${formatCompactCount(x.views)}</b></div><div class="progress-track"><div class="progress-fill progress-fill--blue" style="width:${Math.round((x.views / maxT) * 100)}%"></div></div></div>`).join('')
            : '<p class="t-body-sm">Appears once you publish posts.</p>')}
          ${card('Stories & Statuses', 'Owner-only activity summary', `<div class="st-mini-grid"><div><b>${formatCompactCount(sViews)}</b><span>Views</span></div><div><b>${formatCompactCount(sReact)}</b><span>Reactions</span></div><div><b>${formatCompactCount(sReplies)}</b><span>Replies</span></div><div><b>${formatCompactCount(sPoll)}</b><span>Poll votes</span></div></div>`, '<a href="stories.html" class="t-label" style="color:var(--brand-blue);">Manage →</a>')}
        </div>
        ${card('Post Reach vs Total Views', 'Qualified reach inside total views', renderReachVsViewsSvg(ownPosts))}
        <p class="t-micro st-note">Metrics derive from activity stored in this prototype. Reach is summed per post and may count the same person more than once.</p>
      </div>`;
  } else if (studioTab === 'LIBRARY') {
    bodyHtml = ownPosts.length
      ? `<div class="studio-stack">
          ${ownPosts.map((p) => `
            <article class="library-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span class="audience-pill ${p.audienceScope === 'RESIDENTS_ONLY' ? 'audience-pill--residents' : 'audience-pill--public'}">
                  ${p.audienceScope === 'RESIDENTS_ONLY' ? 'Residents-only' : 'Public'} · ${esc(p.territory)}
                </span>
                <span class="t-micro">${esc(p.createdAtLabel)}</span>
              </div>
              <p class="t-body">${esc(p.body)}</p>
              <div class="t-micro">${formatCompactCount(p.viewCount)} views · ${formatCompactCount(p.qualifiedReach)} reach · ${getTotalReactions(p)} reactions · ${getTotalCommentsCount(p)} comments</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
                <button type="button" class="btn-pill btn-pill--sm ${p.isPinned ? 'btn-pill--primary' : 'btn-pill--outline'}" data-st-pin="${esc(p.id)}">${p.isPinned ? 'Pinned ✓' : 'Pin Post'}</button>
                ${p.audienceScope === 'PUBLIC' ? `<button type="button" class="btn-pill btn-pill--sm ${p.isResonanceEligible ? 'btn-pill--primary' : 'btn-pill--outline'}" data-st-echo="${esc(p.id)}">${p.isResonanceEligible ? 'Echo On' : 'Echo Off'}</button>` : ''}
                <button type="button" class="btn-pill btn-pill--sm btn-pill--subtle" data-st-aud="${esc(p.id)}">Switch to ${p.audienceScope === 'PUBLIC' ? 'Residents-only' : 'Public'}</button>
                <button type="button" class="btn-pill btn-pill--sm btn-pill--outline" data-st-edit="${esc(p.id)}">Edit</button>
                <a href="post.html?id=${encodeURIComponent(p.id)}" class="btn-pill btn-pill--sm btn-pill--outline">Inspect</a>
              </div>
            </article>
          `).join('')}
        </div>`
      : `<div class="studio-stack">${renderEmptyState({
          illustration: 'no-posts',
          title: 'Your library is empty',
          message: 'Publish your first dispatch to populate the library.',
          cta: { label: 'Create a post', href: 'compose.html' },
          size: 'lg',
        })}</div>`;
  } else {
    bodyHtml = `
      <div class="studio-stack">
        <section class="chart-card" style="display:flex;flex-direction:column;gap:10px;">
          <h2 class="t-title">Resonance &amp; Placement Policy</h2>
          <p class="t-body-sm">Control whether other Domains can echo your public posts with attribution.</p>
          ${RESONANCE_POLICIES.map((pol) => `
            <button type="button" class="policy-option ${me?.resonancePolicy === pol.key ? 'is-active' : ''}" data-pol="${pol.key}">
              <div class="t-label">${esc(pol.label)}</div>
              <div class="t-micro">${esc(pol.description)}</div>
            </button>
          `).join('')}
        </section>

        <section class="chart-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div class="t-label">Show Private Rank Badge on Profile</div>
            <div class="t-micro">${hasRank ? `Display ${rankBadge} on your Domain header` : 'You are not yet ranked — badge will appear when ranked'}</div>
          </div>
          <button type="button" class="toggle-switch ${me?.showRankOnProfile ? 'is-on' : ''}" id="studio-rank-toggle" aria-label="Toggle Rank Visibility"><span class="toggle-switch__knob"></span></button>
        </section>
      </div>
    `;
  }

  root.innerHTML = `
    <section class="studio-header-band st-head">
      <div class="st-head__row">
        <div>
          <span class="st-eyebrow">Creator Studio</span>
          <h1 class="t-h2">Domain analytics</h1>
          <p class="t-body-sm">KPIs, growth and governance for ${esc(me?.displayName || 'your Domain')}</p>
        </div>
        <div class="st-range">
          ${[{ key: 'TODAY', label: 'Today' }, { key: 'DAYS_7', label: '7D' }, { key: 'DAYS_30', label: '30D' }, { key: 'DAYS_90', label: '90D' }].map((r) =>
            `<button type="button" class="chip-pill ${state.studioRange === r.key ? 'is-ink-active' : ''}" data-range="${r.key}">${r.label}</button>`).join('')}
        </div>
      </div>
      <div class="mode-tabs" role="tablist">
        ${[['OVERVIEW', 'Overview'], ['PERFORMANCE', 'Performance'], ['LIBRARY', 'Library'], ['SETTINGS', 'Governance']].map(([k, l]) => `
          <button type="button" role="tab" aria-selected="${studioTab === k}" class="mode-tab ${studioTab === k ? 'is-active' : ''}" data-studio-tab="${k}">
            <span>${l}</span><span class="mode-tab__bar"></span>
          </button>`).join('')}
      </div>
    </section>
    ${bodyHtml}
  `;
  root.querySelectorAll('[data-range]').forEach((btn) => {
    btn.addEventListener('click', () => { selectedSeriesIdx = null; store.setStudioRange(btn.dataset.range); });
  });
  root.querySelectorAll('[data-studio-tab]').forEach((btn) => {
    btn.addEventListener('click', (e) => { e.preventDefault(); studioTab = btn.dataset.studioTab; selectedSeriesIdx = null; render(); });
  });
  root.querySelectorAll('[data-series-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.seriesIdx);
      selectedSeriesIdx = selectedSeriesIdx === idx ? null : idx;
      render();
    });
  });
  root.querySelectorAll('[data-st-pin]').forEach((btn) => {
    btn.addEventListener('click', () => store.togglePinPost(btn.dataset.stPin));
  });
  root.querySelectorAll('[data-st-echo]').forEach((btn) => {
    btn.addEventListener('click', () => store.togglePostResonanceEligibility(btn.dataset.stEcho));
  });
  root.querySelectorAll('[data-st-aud]').forEach((btn) => {
    btn.addEventListener('click', () => store.togglePostAudience(btn.dataset.stAud));
  });
  root.querySelectorAll('[data-st-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openEditPostModal(btn.dataset.stEdit));
  });
  root.querySelectorAll('[data-pol]').forEach((btn) => {
    btn.addEventListener('click', () => store.setOwnResonancePolicy(btn.dataset.pol));
  });
  document.getElementById('studio-rank-toggle')?.addEventListener('click', () => store.toggleShowRankOnProfile());
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({
  onRefresh: render,
  onHeaderAction: {
    export: () => {
      const blob = new Blob([JSON.stringify(store.getState(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `domane-studio-export-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      store.toast('Studio data exported');
    },
  },
});

render();
store.subscribe(render);