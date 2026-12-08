/* Interactive Expansion Network (Resonance lineage) + Influence radar */
import { esc, formatCompactCount } from '../core/utils.js';

const W = 640, H = 420, CX = W / 2, CY = H / 2;

function initials(handle) {
  return String(handle || '?').replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '?';
}

export function layoutNetwork(edges) {
  const hop1 = edges.filter((e) => (e.hopDepth || 1) < 2);
  const hop2 = edges.filter((e) => (e.hopDepth || 1) >= 2);
  const nodes = [];
  const step1 = (Math.PI * 2) / Math.max(1, hop1.length);
  hop1.forEach((e, i) => {
    const a = -Math.PI / 2 + i * step1;
    nodes.push({ edge: e, angle: a, x: CX + Math.cos(a) * 125, y: CY + Math.sin(a) * 105, parent: null });
  });
  hop2.forEach((e, i) => {
    const parent = nodes[i % Math.max(1, nodes.length)] || null;
    const base = parent ? parent.angle : i;
    const a = base + (i % 2 ? 0.42 : -0.42);
    nodes.push({ edge: e, angle: a, x: CX + Math.cos(a) * 235, y: CY + Math.sin(a) * 175, parent });
  });
  return nodes;
}

export function renderNetworkGraph(edges, ownHandle, selectedId = null) {
  const list = edges || [];
  const nodes = layoutNetwork(list);
  const maxViews = Math.max(1, ...list.map((e) => Number(e.qualifiedViewsContributed) || 0));
  const links = nodes.map((n) => {
    const sx = n.parent ? n.parent.x : CX, sy = n.parent ? n.parent.y : CY;
    const wgt = 1.5 + Math.min(5, (Number(n.edge.residentConversions) || 0) / 6);
    const sel = selectedId === n.edge.id;
    return `<path class="net-link ${n.edge.isRevoked ? 'is-revoked' : ''} ${sel ? 'is-selected' : ''}" d="M${sx},${sy} Q${(sx + n.x) / 2 + (n.y - sy) * 0.12},${(sy + n.y) / 2 - (n.x - sx) * 0.12} ${n.x},${n.y}" stroke-width="${wgt.toFixed(1)}" />`;
  }).join('');
  const hosts = nodes.map((n) => {
    const r = 18 + ((Number(n.edge.qualifiedViewsContributed) || 0) / maxViews) * 14;
    const sel = selectedId === n.edge.id;
    return `<g class="net-node ${n.edge.isRevoked ? 'is-revoked' : ''} ${sel ? 'is-selected' : ''}" data-net-node="${esc(n.edge.id)}" tabindex="0" role="button" aria-label="@${esc(n.edge.hostDomainHandle)}, hop ${n.edge.hopDepth}">
      <circle class="net-node__halo" cx="${n.x}" cy="${n.y}" r="${r + 7}" />
      <circle class="net-node__body" cx="${n.x}" cy="${n.y}" r="${r}" />
      <text class="net-node__ini" x="${n.x}" y="${n.y + 4}" text-anchor="middle">${esc(initials(n.edge.hostDomainHandle))}</text>
      <text class="net-node__lbl" x="${n.x}" y="${n.y + r + 15}" text-anchor="middle">@${esc(String(n.edge.hostDomainHandle).slice(0, 16))}</text>
      <text class="net-node__hop" x="${n.x + r * 0.78}" y="${n.y - r * 0.78}" text-anchor="middle">H${n.edge.hopDepth}</text>
    </g>`;
  }).join('');
  return `
    <svg class="net-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="Interactive Resonance expansion network">
      <defs><radialGradient id="net-bg" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#1F5BFF" stop-opacity=".10"/><stop offset="1" stop-color="#1F5BFF" stop-opacity="0"/></radialGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#net-bg)" />
      <ellipse class="net-ring" cx="${CX}" cy="${CY}" rx="125" ry="105" /><ellipse class="net-ring" cx="${CX}" cy="${CY}" rx="235" ry="175" />
      ${links}
      <g class="net-origin"><circle class="net-origin__pulse" cx="${CX}" cy="${CY}" r="34"/><circle cx="${CX}" cy="${CY}" r="34" fill="#1F5BFF"/>
        <text x="${CX}" y="${CY + 4}" text-anchor="middle" class="net-origin__txt">ORIGIN</text>
        <text x="${CX}" y="${CY + 54}" text-anchor="middle" class="net-node__lbl">@${esc(ownHandle)}</text></g>
      ${hosts}
    </svg>`;
}

export function renderNetworkDetail(edge) {
  if (!edge) return `<div class="net-detail net-detail--empty">Select a node to inspect attribution, reach and Resident conversions.</div>`;
  return `<div class="net-detail">
    <div class="net-detail__head"><div><div class="t-label">@${esc(edge.sourceDomainHandle)} → @${esc(edge.hostDomainHandle)}</div><div class="t-micro">Hop ${edge.hopDepth} · ${esc(edge.timestamp || '')}</div></div>
      <span class="audience-pill ${edge.isRevoked ? '' : 'audience-pill--residents'}">${edge.isRevoked ? 'Revoked' : 'Active'}</span></div>
    <div class="net-detail__stats"><div><b>${formatCompactCount(edge.qualifiedViewsContributed)}</b><span>Qualified views</span></div><div><b class="st-delta--up">+${edge.residentConversions || 0}</b><span>Residents gained</span></div></div>
    <div class="net-detail__actions"><a class="btn-pill btn-pill--outline btn-pill--sm" href="search.html?q=${encodeURIComponent('@' + edge.hostDomainHandle)}">View Domain</a>
      <button type="button" class="btn-pill btn-pill--sm ${edge.isRevoked ? 'btn-pill--primary' : 'btn-pill--outline'}" data-edge-toggle="${esc(edge.id)}">${edge.isRevoked ? 'Restore link' : 'Revoke link'}</button></div>
  </div>`;
}

/** Interactive radar for influence dimensions */
export function renderInfluenceRadar(dims, activeIdx = null) {
  const list = dims || [];
  if (list.length < 3) return '';
  const S = 360, c = S / 2, R = 125, n = list.length;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [c + Math.cos(a) * R * v, c + Math.sin(a) * R * v]; };
  const rings = [0.25, 0.5, 0.75, 1].map((k) => `<polygon class="rad-ring" points="${list.map((_, i) => pt(i, k).join(',')).join(' ')}"/>`).join('');
  const axes = list.map((_, i) => { const [x, y] = pt(i, 1); return `<line class="rad-axis" x1="${c}" y1="${c}" x2="${x}" y2="${y}"/>`; }).join('');
  const poly = list.map((d, i) => pt(i, (d.score || 0) / 100).join(',')).join(' ');
  const dots = list.map((d, i) => { const [x, y] = pt(i, (d.score || 0) / 100); const [lx, ly] = pt(i, 1.2);
    return `<circle class="rad-dot ${activeIdx === i ? 'is-active' : ''}" data-rad="${i}" cx="${x}" cy="${y}" r="${activeIdx === i ? 7 : 5}" tabindex="0"/>
      <text class="rad-lbl ${activeIdx === i ? 'is-active' : ''}" data-rad="${i}" x="${lx}" y="${ly}" text-anchor="middle">${esc(String(d.name).split(' ')[0])}</text>`; }).join('');
  return `<svg class="rad-svg" viewBox="0 0 ${S} ${S}" aria-label="Influence radar">${rings}${axes}<polygon class="rad-area" points="${poly}"/>${dots}</svg>`;
}
