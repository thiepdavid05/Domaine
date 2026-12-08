/* ============================================================================
   DOMANE ICONS — SVG icon set + avatar/attachment/badge helpers
   Phase 8A: avatars now blur-up fade in on load, keep initials as fallback
   ============================================================================ */

export function icon(name, size = 20, extraClass = '') {
  const cls = `domane-icon ${extraClass}`.trim();
  const strokeWeight = size <= 16 ? 1.5 : size >= 23 ? 2 : 1.75;
  const common = `width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWeight}" stroke-linecap="round" stroke-linejoin="round" class="${cls}" aria-hidden="true"`;

  switch (name) {
    case 'home':
      return `<svg ${common}><path d="M3 10.5 12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H4.5A1.5 1.5 0 0 1 3 20v-9.5Z"/></svg>`;
    case 'home-filled':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" class="${cls}" aria-hidden="true"><path d="M12.64 2.74a1 1 0 0 0-1.28 0l-8 6.67A1 1 0 0 0 3 10.18V20a2 2 0 0 0 2 2h4.25a.75.75 0 0 0 .75-.75V15.5a1.5 1.5 0 0 1 1.5-1.5h1a1.5 1.5 0 0 1 1.5 1.5v5.75c0 .41.34.75.75.75H19a2 2 0 0 0 2-2v-9.82a1 1 0 0 0-.36-.77l-8-6.67Z"/></svg>`;
    case 'explore':
      return `<svg ${common}><circle cx="11" cy="11" r="7.5"/><path d="m20.5 20.5-4.35-4.35"/></svg>`;
    case 'rankings':
      return `<svg ${common}><path d="M5 20V11M12 20V4M19 20V8"/></svg>`;
    case 'expansion':
      return `<svg ${common}><circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.7 10.7 15.3 7.3M8.7 13.3l6.6 3.4"/></svg>`;
    case 'studio':
      return `<svg ${common}><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 15l3-3 3 2 4-5"/></svg>`;
    case 'messages':
      return `<svg ${common}><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.5A8.5 8.5 0 1 1 21 11.5Z"/></svg>`;
    case 'alerts':
      return `<svg ${common}><path d="M18 8.5a6 6 0 0 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 14.5 18 8.5Z"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>`;
    case 'plus':
      return `<svg ${common}><path d="M12 5v14M5 12h14"/></svg>`;
    case 'sun':
      return `<svg ${common}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
    case 'moon':
      return `<svg ${common}><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/></svg>`;
    case 'heart':
      return `<svg ${common}><path d="M12 20.4s-7.5-4.7-9.4-9.2A5.3 5.3 0 0 1 12 5.6a5.3 5.3 0 0 1 9.4 5.6C19.5 15.7 12 20.4 12 20.4Z"/></svg>`;
    case 'heart-filled':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" class="${cls}" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5A5.5 5.5 0 0 1 7.5 3c1.74 0 3.41.81 4.5 2.09A5.99 5.99 0 0 1 16.5 3 5.5 5.5 0 0 1 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z"/></svg>`;
    case 'comment':
      return `<svg ${common}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/></svg>`;
    case 'share':
      return `<svg ${common}><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7Z"/></svg>`;
    case 'bookmark':
      return `<svg ${common}><path d="M19 21l-7-4.5L5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z"/></svg>`;
    case 'bookmark-filled':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" class="${cls}" aria-hidden="true"><path d="M6 3h12a2 2 0 0 1 2 2v16l-8-5-8 5V5a2 2 0 0 1 2-2Z"/></svg>`;
    case 'views':
      return `<svg ${common}><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>`;
    case 'dots':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" class="${cls}" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>`;
    case 'lock':
      return `<svg ${common}><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
    case 'globe':
      return `<svg ${common}><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/></svg>`;
    case 'pin':
      return `<svg ${common}><path d="M12 17v5M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6Z"/></svg>`;
    case 'echo':
      return `<svg ${common}><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>`;
    case 'camera':
      return `<svg ${common}><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z"/><circle cx="12" cy="13" r="4"/></svg>`;
    case 'check':
      return `<svg ${common}><path d="M20 6 9 17l-5-5"/></svg>`;
    case 'back':
      return `<svg ${common}><path d="m15 18-6-6 6-6"/></svg>`;
    case 'close':
      return `<svg ${common}><path d="M18 6 6 18M6 6l12 12"/></svg>`;
    case 'send':
      return `<svg ${common}><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`;
    case 'settings':
      return `<svg ${common}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`;
    case 'trash':
      return `<svg ${common}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`;
    case 'link':
      return `<svg ${common}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
    case 'shield':
      return `<svg ${common}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>`;
    case 'info':
      return `<svg ${common}><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>`;
    case 'users':
      return `<svg ${common}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
    case 'story':
      return `<svg ${common}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg>`;
    case 'flag':
      return `<svg ${common}><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1Z"/><path d="M4 22v-7"/></svg>`;
    case 'mute':
      return `<svg ${common}><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/></svg>`;
    case 'hide':
      return `<svg ${common}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/></svg>`;
    case 'chevron-right':
      return `<svg ${common}><path d="m9 18 6-6-6-6"/></svg>`;
    case 'chevron-left':
      return `<svg ${common}><path d="m15 18-6-6 6-6"/></svg>`;
    case 'search':
      return `<svg ${common}><circle cx="11" cy="11" r="7.5"/><path d="m20.5 20.5-4.35-4.35"/></svg>`;
    case 'copy':
      return `<svg ${common}><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>`;
    case 'menu':
      return `<svg ${common}><path d="M4 7h16M4 12h16M4 17h16"/></svg>`;
    case 'bookmark-outline':
      return `<svg ${common}><path d="M19 21l-7-4.5L5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z"/></svg>`;
    case 'attach':
      return `<svg ${common}><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`;
    default:
      return `<svg ${common}><circle cx="12" cy="12" r="8"/></svg>`;
  }
}

export function renderAttachmentHtml(attachment) {
  if (!attachment) return '';
  const safeName = String(attachment.name || 'file')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
  const safeSize = String(attachment.sizeLabel || '');
  if ((attachment.kind === 'gif' || attachment.kind === 'image') && attachment.dataUrl) {
    return `
      <div class="att-render-media">
        <img src="${attachment.dataUrl}" alt="${safeName}" loading="lazy" decoding="async" />
        ${attachment.kind === 'gif' ? '<span class="att-gif-badge">GIF</span>' : ''}
      </div>
    `;
  }
  return `
    <div class="att-file-pill">
      ${icon('attach', 14)}
      <span class="t-ellipsis">${safeName}</span>
      ${safeSize ? `<span style="opacity:0.75;flex-shrink:0;">· ${safeSize}</span>` : ''}
      ${
        attachment.dataUrl
          ? `<a href="${attachment.dataUrl}" download="${safeName}" style="font-weight:700;text-decoration:underline;flex-shrink:0;">Save</a>`
          : ''
      }
    </div>
  `;
}

/**
 * Render a domain avatar. Two modes:
 *   • Initials fallback (default when no avatarUri)
 *   • Photo (with blur-up fade-in on load, initials as error fallback)
 *
 * The `data-avatar-img` attribute is picked up by a global load/error handler
 * installed in shell.js to add `is-loaded` and swap to fallback on error.
 *
 * @param {object} domain
 * @param {number} [sizePx=40]
 * @param {string} [extraClass='']
 * @returns {string} HTML
 */
export function renderAvatar(domain, sizePx = 40, extraClass = '') {
  const isOwn = domain?.isOwnDomain;
  const cls = `avatar ${isOwn ? 'avatar--own' : ''} ${extraClass}`.trim();
  const style = `width:${sizePx}px;height:${sizePx}px;font-size:${Math.max(11, Math.round(sizePx * 0.36))}px;`;

  if (domain?.avatarUri) {
    const initials = (domain?.initials || 'DM').slice(0, 2);
    return `<span class="${cls} avatar--img" style="${style}" data-avatar-initials="${initials}"><img src="${domain.avatarUri}" alt="${domain.displayName || 'Avatar'}" decoding="async" data-avatar-img /></span>`;
  }

  const initials = (domain?.initials || 'DM').slice(0, 2);
  return `<span class="${cls}" style="${style}">${initials}</span>`;
}

export function renderVerifiedBadge(isVerified) {
  if (!isVerified) return '';
  return `<span class="verified-badge" title="Verified Domain">${icon('check', 10)}</span>`;
}

/* ── Reaction badges (coloured disc + white glyph) ─────────── */
const REACTION_GLYPH = {
  HEART: '<path d="M12 20.6s-7.2-4.5-9-8.8A5 5 0 0 1 12 6.3a5 5 0 0 1 9 5.5c-1.8 4.3-9 8.8-9 8.8Z" fill="#fff"/>',
  LIKE: '<path d="M7 11v9H4v-9h3Zm2 9V11l3.2-6.4A1.6 1.6 0 0 1 15 6l-.7 3.9h4.6a1.8 1.8 0 0 1 1.8 2.2l-1.4 6.4A2.4 2.4 0 0 1 17 20H9Z" fill="#fff"/>',
  SPARK: '<path d="M12 3l2.1 6.1L20.5 11l-6.4 1.9L12 19l-2.1-6.1L3.5 11l6.4-1.9L12 3Z" fill="#fff"/>',
  INSIGHTFUL: '<path d="M12 3.5a6 6 0 0 0-3.6 10.8c.5.4.8.9.8 1.5V16h5.6v-.2c0-.6.3-1.1.8-1.5A6 6 0 0 0 12 3.5ZM9.6 18h4.8v1.2a1.3 1.3 0 0 1-1.3 1.3h-2.2a1.3 1.3 0 0 1-1.3-1.3V18Z" fill="#fff"/>',
  CELEBRATE: '<path d="M4 20.5l4.2-11.6 7.4 7.4L4 20.5Z" fill="#fff"/><circle cx="15.5" cy="5.5" r="1.5" fill="#fff"/><circle cx="19.5" cy="10" r="1.3" fill="#fff"/><circle cx="19" cy="4.5" r="1" fill="#fff"/>',
  RESONATE: '<g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4l3 3-3 3"/><path d="M5 12v-1a4 4 0 0 1 4-4h10"/><path d="M8 20l-3-3 3-3"/><path d="M19 12v1a4 4 0 0 1-4 4H5"/></g>',
};
const REACTION_COLORS = {
  HEART: '#F0456F', LIKE: '#1F5BFF', SPARK: '#F59E0B',
  INSIGHTFUL: '#8057E8', CELEBRATE: '#16A06B', RESONATE: '#0EA5A4',
};

export function renderReactionBadge(key, size = 18) {
  const color = REACTION_COLORS[key] || '#1F5BFF';
  const glyph = REACTION_GLYPH[key] || REACTION_GLYPH.LIKE;
  return `<span class="reaction-badge" data-reaction-badge="${key}" style="width:${size}px;height:${size}px;background:${color}"><svg viewBox="0 0 24 24" width="${Math.round(size * 0.66)}" height="${Math.round(size * 0.66)}" aria-hidden="true">${glyph}</svg></span>`;
}

/* Bare coloured glyph (no disc) for the action bar / tray */
export function renderReactionGlyph(key, size = 22) {
  const color = REACTION_COLORS[key] || '#1F5BFF';
  const glyph = REACTION_GLYPH[key] || REACTION_GLYPH.LIKE;
  const recolored = glyph.replace(/#fff/g, color);
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" class="domane-icon">${recolored}</svg>`;
}
