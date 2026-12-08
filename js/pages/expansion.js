/* ============================================================================
   DOMANE EXPANSION — Frontiers, Lineage, Influence
   ════════════════════════════════════════════════════════════════════════════
   PHASE 2 MIGRATION:
     ✓ initAppShell({ onRefresh: render }) — no activeNav args
     ✓ Local PTR removed (shell auto-wires via PAGE_CONFIG.expansion.ptr)
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { esc, formatCompactCount } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { renderAvatar, renderVerifiedBadge } from '../components/icons.js';
import { renderNetworkGraph, renderNetworkDetail, renderInfluenceRadar } from '../components/networkGraph.js';

let activeTab = 'FRONTIERS';
let selectedEdgeId = null;
let hopFilter = 0;
let radIdx = null;

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();
  const me = store.getOwnDomain();

  const netEdges = state.resonanceLineage.filter((e) => hopFilter === 0 || (hopFilter === 1 ? (e.hopDepth || 1) < 2 : (e.hopDepth || 1) >= 2));
  let bodyHtml = '';
  if (activeTab === 'FRONTIERS') {
    bodyHtml = `
      <div class="expansion-stack">
        ${state.frontiers
          .map((item) => {
            const host = store.getDomainById(item.hostDomainId);
            const isJoined = item.status === 'Joined';
            const isDeclined = item.status === 'Declined';
            return `
              <article class="frontier-card">
                <div class="frontier-card__top">
                  <span class="audience-pill audience-pill--residents">${esc(item.kind)}</span>
                  <span class="t-label" style="color:${isJoined ? 'var(--brand-blue)' : 'var(--text-secondary)'};">${esc(item.status)}</span>
                </div>
                <h2 class="t-title">${esc(item.title)}</h2>
                ${
                  host
                    ? `<a href="profile.html?id=${encodeURIComponent(host.id)}" style="display:flex;align-items:center;gap:8px;">
                        ${renderAvatar(host, 28)}
                        <span class="t-label">${esc(host.displayName)}</span>
                        ${renderVerifiedBadge(host.isVerified)}
                        <span class="t-micro">@${esc(host.handle)}</span>
                      </a>`
                    : ''
                }
                <p class="t-body-sm" style="color:var(--ink);">${esc(item.description)}</p>
                <div class="t-micro">${esc(item.audienceNote)}</div>
                ${
                  !isJoined && !isDeclined
                    ? `<div class="frontier-actions">
                        <button type="button" class="btn-pill btn-pill--primary" style="flex:1;" data-fr-act="Joined" data-fr-id="${esc(item.id)}">Join Frontier</button>
                        <button type="button" class="btn-pill btn-pill--outline" style="flex:1;" data-fr-act="Declined" data-fr-id="${esc(item.id)}">Decline</button>
                      </div>`
                    : ''
                }
              </article>
            `;
          })
          .join('<div class="section-break"></div>')}
      </div>
    `;
  } else if (activeTab === 'LINEAGE') {
    bodyHtml = `
      <div class="expansion-stack">
        <div class="chart-card">
          <div class="chart-card__head">
            <div>
              <h2 class="t-title">Resonance Attribution Graph</h2>
              <p class="t-body-sm">Original post ownership and multi-hop placement lineage</p>
            </div>
            <span class="audience-pill audience-pill--residents">${state.resonanceLineage.filter((e) => !e.isRevoked).length} active</span>
          </div>
          <div class="net-filters">${[[0, 'All hops'], [1, 'Hop 1'], [2, 'Hop 2+']].map(([k, l]) => `<button type="button" class="chip-pill ${hopFilter === k ? 'is-ink-active' : ''}" data-hop="${k}">${l}</button>`).join('')}<span class="net-live"><i></i> Live</span></div>
          <div class="lineage-diagram-frame net-frame">
            ${renderNetworkGraph(netEdges, me?.handle || 'domain', selectedEdgeId)}
          </div>
          ${renderNetworkDetail(state.resonanceLineage.find((e) => e.id === selectedEdgeId))}
        </div>

        <section class="lineage-card-shell">
          ${state.resonanceLineage
            .map(
              (edge) => `
            <div class="lineage-edge-row">
              <div style="flex:1;min-width:0;">
                <div class="t-label">@${esc(edge.sourceDomainHandle)} → @${esc(edge.hostDomainHandle)}</div>
                <div class="t-micro">
                  Hop ${edge.hopDepth} · ${formatCompactCount(edge.qualifiedViewsContributed)} qualified views · +${edge.residentConversions} Residents · ${esc(edge.timestamp)}
                </div>
              </div>
              <button type="button" class="btn-pill btn-pill--sm ${edge.isRevoked ? 'btn-pill--primary' : 'btn-pill--outline'}" data-edge-toggle="${esc(edge.id)}">
                ${edge.isRevoked ? 'Restore' : 'Revoke'}
              </button>
            </div>
          `
            )
            .join('')}
        </section>
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="expansion-stack">
        <div class="chart-card">
          <div class="chart-card__head">
            <div>
              <h2 class="t-title">Cross-Domain Influence Footprint</h2>
              <p class="t-body-sm">6 weighted influence signals beyond direct Residents</p>
            </div>
          </div>
          <div class="rad-wrap">${renderInfluenceRadar(state.influenceDimensions, radIdx)}
            <div class="rad-detail">${radIdx != null && state.influenceDimensions[radIdx] ? `<b>${esc(state.influenceDimensions[radIdx].name)}</b><span class="rad-score">${state.influenceDimensions[radIdx].score}</span><p class="t-micro">${esc(state.influenceDimensions[radIdx].detail)}</p>` : '<p class="t-micro">Tap a point on the radar or a signal below to inspect it.</p>'}</div></div>
        </div>

        <section class="lineage-card-shell">
          ${state.influenceDimensions
            .map(
              (dim, di) => `
            <div class="influence-dim-row ${radIdx === di ? 'is-active' : ''}" data-rad="${di}" style="cursor:pointer;">
              <div style="flex:1;min-width:0;">
                <div class="t-label">${esc(dim.name)}</div>
                <div class="t-micro">${esc(dim.detail)}</div>
              </div>
              <span class="t-metric" style="color:var(--brand-blue);font-size:1.05rem;">${dim.score}</span>
            </div>
          `
            )
            .join('')}
        </section>
      </div>
    `;
  }

  root.innerHTML = `
    <section class="expansion-header surface-band">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
        <div>
          <h1 class="t-h2">Expansion Network</h1>
          <p class="t-body-sm">Collaborate, trace Resonance lineage, and measure non-Resident reach</p>
        </div>
        <a href="studio.html?tab=PERFORMANCE" class="btn-pill btn-pill--outline btn-pill--sm">Deep Insights</a>
      </div>
      <div class="mode-tabs" role="tablist">
        ${[
          { key: 'FRONTIERS', label: 'Frontiers' },
          { key: 'LINEAGE', label: 'Lineage' },
          { key: 'INFLUENCE', label: 'Influence' },
        ]
          .map(
            (t) => `
          <button type="button" class="mode-tab ${activeTab === t.key ? 'is-active' : ''}" data-exp-tab="${t.key}">
            <span>${t.label}</span>
            <span class="mode-tab__bar"></span>
          </button>
        `
          )
          .join('')}
      </div>
    </section>

    <div class="section-break"></div>
    ${bodyHtml}
  `;

  root.querySelectorAll('[data-exp-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.expTab;
      render();
    });
  });

  root.querySelectorAll('[data-net-node]').forEach((el) => {
    const pick = () => { selectedEdgeId = selectedEdgeId === el.dataset.netNode ? null : el.dataset.netNode; render(); };
    el.addEventListener('click', pick);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
  });
  root.querySelectorAll('[data-hop]').forEach((b) => b.addEventListener('click', () => { hopFilter = Number(b.dataset.hop); selectedEdgeId = null; render(); }));
  root.querySelectorAll('[data-rad]').forEach((el) => el.addEventListener('click', () => { radIdx = radIdx === Number(el.dataset.rad) ? null : Number(el.dataset.rad); render(); }));

  root.querySelectorAll('[data-fr-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.respondFrontier(btn.dataset.frId, btn.dataset.frAct);
    });
  });

  root.querySelectorAll('[data-edge-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.toggleLineageRevoked(btn.dataset.edgeToggle);
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({ onRefresh: render });

render();
store.subscribe(render);