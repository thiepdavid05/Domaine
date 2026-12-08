/* ============================================================================
   DOMANE UTILITIES — pure helpers, formatting, audience predicates, constants
   ════════════════════════════════════════════════════════════════════════════
   CONTRACT: This module is PURE. No imports from store, seed, or any
   state-aware module. Everything here is deterministic given its arguments.
   Anything that needs to read store state lives in store.js.

   Phase 3 change:
     • RESONANCE_POLICIES[APPROVAL_REQUIRED].description updated to be
       honest about current behavior (blocks Resonance until workflow
       ships in Phase 6.5). Label marked "(beta)".

   Sections:
     1. Escape
     2. Numbers
     3. Dates & time
     4. Ranks
     5. DGI
     6. Lookups
     7. IDs
     8. Post audience predicates
     9. Handle rules
    10. Post aggregates
    11. Image compression
    12. Reactions
    13. File handling
    14. Constants
   ============================================================================ */

/* ═══════════════════════════════════════════════════════════════
   1. ESCAPE
   ═══════════════════════════════════════════════════════════════ */

export function esc(str) {
  if (str == null) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* ═══════════════════════════════════════════════════════════════
   2. NUMBERS
   ═══════════════════════════════════════════════════════════════ */

export function formatNumber(n) {
  const num = Number(n) || 0;
  return num.toLocaleString('en-US');
}

export function formatCompactCount(count) {
  const n = Number(count) || 0;
  if (n >= 1_000_000) {
    const val = (n / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${val}M`;
  }
  if (n >= 1_000) {
    const val = (n / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${val}K`;
  }
  return String(n);
}

export function formatCommaCount(count) {
  return (Number(count) || 0).toLocaleString('en-US');
}

export function formatPercent(value, decimals = 0) {
  const num = Number(value) || 0;
  return `${num.toFixed(decimals)}%`;
}

export function pct(numerator, denominator, decimals = 0) {
  const num = Number(numerator) || 0;
  const den = Number(denominator) || 0;
  if (den === 0) return `${(0).toFixed(decimals)}%`;
  return `${((num / den) * 100).toFixed(decimals)}%`;
}

/* ═══════════════════════════════════════════════════════════════
   3. DATES & TIME
   ═══════════════════════════════════════════════════════════════ */

export function formatRelativeTime(ts, fallback = '—') {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  const diffSec = Math.max(0, Math.floor((Date.now() - n) / 1000));
  if (diffSec < 5) return 'now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return formatDateShort(n, fallback);
}

export function formatDateShort(ts, fallback = '—') {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  try {
    const d = new Date(n);
    const now = new Date();
    const sameYear = d.getFullYear() === now.getFullYear();
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
  } catch {
    return fallback;
  }
}

/* ═══════════════════════════════════════════════════════════════
   4. RANKS
   ═══════════════════════════════════════════════════════════════ */

export function formatRankBadge(position, fallback = '—') {
  const n = Number(position);
  if (!Number.isFinite(n) || n < 1) return `#${fallback}`;
  return `#${Math.floor(n)}`;
}

export function getOwnRank(domains, userId) {
  if (!Array.isArray(domains)) return null;
  const d = domains.find((x) => x && x.id === userId);
  return Number.isFinite(d?.rankPosition) && d.rankPosition >= 1 ? d.rankPosition : null;
}

/* ═══════════════════════════════════════════════════════════════
   5. DGI
   ═══════════════════════════════════════════════════════════════ */

export function computeDgiScore(dgi) {
  if (!dgi) return 0;
  const raw =
    (dgi.residentStrength || 0) * 0.25 +
    (dgi.engagementQuality || 0) * 0.3 +
    (dgi.audienceReach || 0) * 0.2 +
    (dgi.growthMomentum || 0) * 0.15 +
    (dgi.crossDomainInfluence || 0) * 0.1;
  return Math.round(raw * 10) / 10;
}

/* ═══════════════════════════════════════════════════════════════
   6. LOOKUPS
   ═══════════════════════════════════════════════════════════════ */

export function findDomainByHandle(domains, handle) {
  if (!handle || !Array.isArray(domains)) return null;
  const h = String(handle).toLowerCase().replace(/^@+/, '');
  return domains.find((d) => d.handle && d.handle.toLowerCase() === h) || null;
}

export function getParam(name, fallback = null) {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get(name) ?? fallback;
  } catch {
    return fallback;
  }
}

/* ═══════════════════════════════════════════════════════════════
   7. IDs
   ═══════════════════════════════════════════════════════════════ */

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/* ═══════════════════════════════════════════════════════════════
   8. POST AUDIENCE PREDICATES
   ═══════════════════════════════════════════════════════════════ */

export function isPublicPost(post) {
  return post?.audienceScope === 'PUBLIC';
}

export function isResidentsOnlyPost(post) {
  return post?.audienceScope === 'RESIDENTS_ONLY';
}

export function isDraftPost(post) {
  return post?.publicationState === 'DRAFT';
}

export function isScheduledPost(post) {
  return post?.publicationState === 'SCHEDULED';
}

export function isRemovedPost(post) {
  return post?.publicationState === 'REMOVED';
}

export function isLimitedPost(post) {
  return post?.publicationState === 'LIMITED';
}

export function resolveAudienceLabel(scope) {
  if (scope === 'RESIDENTS_ONLY') return 'Residents-only';
  return 'Public';
}

/* ═══════════════════════════════════════════════════════════════
   9. HANDLE RULES
   ═══════════════════════════════════════════════════════════════ */

export const RESERVED_HANDLES = Object.freeze([
  'admin', 'root', 'system', 'staff', 'official', 'moderator', 'mod',
  'domane', 'help', 'support', 'safety', 'trust', 'security',
  'about', 'terms', 'privacy', 'legal',
  'api', 'www', 'mail', 'email',
  'null', 'undefined', 'true', 'false', 'nan',
  'me', 'you', 'self',
  'profile', 'post', 'explore', 'rankings', 'expansion', 'studio',
  'messages', 'notifications', 'settings', 'saved', 'residents',
  'search', 'compose', 'stories', 'about', 'insights', 'signup',
  'onboarding',
]);

export function isHandleReserved(handle) {
  const h = String(handle || '').trim().replace(/^@+/, '').toLowerCase();
  if (!h) return false;
  return RESERVED_HANDLES.includes(h);
}

/* ═══════════════════════════════════════════════════════════════
   10. POST AGGREGATES
   ═══════════════════════════════════════════════════════════════ */

export function getTotalReactions(post) {
  if (!post || !post.reactions) return 0;
  return Object.values(post.reactions).reduce((acc, v) => acc + (Number(v) || 0), 0);
}

export function getTotalCommentsCount(post) {
  if (!post || !Array.isArray(post.comments)) return 0;
  return post.comments.reduce(
    (acc, c) => acc + 1 + (Array.isArray(c.replies) ? c.replies.length : 0),
    0
  );
}

/* ═══════════════════════════════════════════════════════════════
   11. IMAGE COMPRESSION
   ═══════════════════════════════════════════════════════════════ */

let _webpOk = null;

function supportsWebp() {
  if (_webpOk !== null) return _webpOk;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    _webpOk = c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    _webpOk = false;
  }
  return _webpOk;
}

function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => loadImgEl(file));
  }
  return loadImgEl(file);
}

function loadImgEl(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Unsupported image format'));
    };
    img.src = url;
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read image'));
    r.readAsDataURL(blob);
  });
}

function canvasToBlob(canvas, type, q) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, q));
}

export async function compressImageFile(file, { maxDim = 1600, targetBytes = 320 * 1024, minQuality = 0.5 } = {}) {
  if (!file) throw new Error('No file selected');
  if (file.type && !file.type.startsWith('image/')) throw new Error('Please choose an image file');

  const bmp = await loadBitmap(file);
  const srcW = bmp.width || bmp.naturalWidth;
  const srcH = bmp.height || bmp.naturalHeight;
  if (!srcW || !srcH) throw new Error('Unsupported image format');

  const mime = supportsWebp() ? 'image/webp' : 'image/jpeg';
  let scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  let best = null;

  for (let pass = 0; pass < 4; pass += 1) {
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, w, h);

    let q = 0.86;
    while (q >= minQuality - 0.001) {
      const blob = await canvasToBlob(canvas, mime, q);
      if (!blob) break;
      best = { blob, width: w, height: h };
      if (blob.size <= targetBytes) break;
      q -= 0.07;
    }
    if (best && best.blob.size <= targetBytes) break;
    if (Math.max(w, h) <= 800) break;
    scale *= 0.82;
  }
  if (bmp.close) {
    try {
      bmp.close();
    } catch {}
  }
  if (!best) throw new Error('Could not process image');

  const dataUrl = await blobToDataUrl(best.blob);
  return {
    dataUrl,
    width: best.width,
    height: best.height,
    bytes: best.blob.size,
    originalBytes: file.size,
  };
}

export async function readFileAsResizedDataUrl(file, maxDimension = 1600, quality = 0.82) {
  const target = maxDimension >= 1400 ? 360 * 1024 : 220 * 1024;
  const floor = Math.max(0.3, Math.min(0.9, Number(quality) || 0.82));
  const out = await compressImageFile(file, {
    maxDim: maxDimension,
    targetBytes: target,
    minQuality: Math.min(0.55, floor),
  });
  return out.dataUrl;
}

function parseAspect(a) {
  if (typeof a === 'number' && a > 0) return a;
  if (typeof a === 'string') {
    const m = a.match(/([\d.]+)\s*\/\s*([\d.]+)/);
    if (m && Number(m[2]) > 0) return Number(m[1]) / Number(m[2]);
    const n = Number(a);
    if (n > 0) return n;
  }
  return null;
}

export function getPostImages(post) {
  if (!post) return [];
  if (Array.isArray(post.images) && post.images.length) {
    return post.images
      .filter((i) => i && i.src)
      .map((i) => ({
        src: i.src,
        w: i.w || 0,
        h: i.h || 0,
        ratio: i.w && i.h ? i.w / i.h : null,
        alt: i.alt || '',
      }));
  }
  const src = post.media?.src || post.localImageUri;
  if (!src) return [];
  const ratio = parseAspect(post.media?.aspectRatio);
  return [{ src, w: 0, h: 0, ratio, alt: post.media?.alt || '' }];
}

/* ═══════════════════════════════════════════════════════════════
   12. REACTIONS
   ═══════════════════════════════════════════════════════════════ */

export const REACTION_META = {
  HEART:      { color: '#F0456F', label: 'Heart' },
  LIKE:       { color: '#1F5BFF', label: 'Like' },
  SPARK:      { color: '#F59E0B', label: 'Spark' },
  INSIGHTFUL: { color: '#8057E8', label: 'Insightful' },
  CELEBRATE:  { color: '#16A06B', label: 'Celebrate' },
};

export function getReactionStack(post, max = 6) {
  const r = post?.reactions || {};
  return Object.keys(REACTION_META)
    .map((key) => ({ key, count: Number(r[key]) || 0 }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, max);
}

/* ═══════════════════════════════════════════════════════════════
   13. FILE HANDLING
   ═══════════════════════════════════════════════════════════════ */

export function formatFileSize(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export async function readAttachmentFile(file) {
  if (!file) throw new Error('No file selected');
  const mime = (file.type || '').toLowerCase();
  const name = file.name || 'attachment';
  const sizeLabel = formatFileSize(file.size);

  if (mime === 'image/gif' || name.toLowerCase().endsWith('.gif')) {
    return new Promise((resolve, reject) => {
      if (file.size > 2_600_000) {
        reject(new Error('This GIF is a bit too large — try one under 2.6 MB.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Couldn't read that GIF"));
      reader.onload = () =>
        resolve({
          kind: 'gif',
          name,
          sizeLabel,
          mimeType: 'image/gif',
          dataUrl: reader.result,
        });
      reader.readAsDataURL(file);
    });
  }

  if (mime.startsWith('image/')) {
    const dataUrl = await readFileAsResizedDataUrl(file, 780, 0.8);
    return {
      kind: 'image',
      name,
      sizeLabel,
      mimeType: 'image/jpeg',
      dataUrl,
    };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Couldn't read that file"));
    reader.onload = () => {
      const canStoreInline = file.size <= 450_000;
      resolve({
        kind: 'file',
        name,
        sizeLabel,
        mimeType: mime || 'application/octet-stream',
        dataUrl: canStoreInline ? reader.result : null,
      });
    };
    if (file.size <= 450_000) reader.readAsDataURL(file);
    else resolve({ kind: 'file', name, sizeLabel, mimeType: mime || 'application/octet-stream', dataUrl: null });
  });
}

/* ═══════════════════════════════════════════════════════════════
   14. CONSTANTS
   ═══════════════════════════════════════════════════════════════ */

export const EXPANSION_STAGES = [
  { key: 'ORIGIN', title: 'Origin', summary: 'Personal Domain established' },
  { key: 'EXPANSION', title: 'Expansion', summary: 'Attracting voluntary Residents' },
  { key: 'INFLUENCE', title: 'Influence', summary: 'Reach beyond home Residents' },
  { key: 'NETWORK', title: 'Network', summary: 'Active Resonance & collaborations' },
  { key: 'LEGACY', title: 'Legacy', summary: 'Sustained cross-Domain footprint' },
];

export const REACTION_TYPES = [
  { key: 'HEART', label: 'Heart' },
  { key: 'LIKE', label: 'Like' },
  { key: 'SPARK', label: 'Spark' },
  { key: 'INSIGHTFUL', label: 'Insightful' },
  { key: 'CELEBRATE', label: 'Celebrate' },
];

/**
 * Resonance policies. The `description` field describes ACTUAL current behavior,
 * not future intent. Only `ELIGIBLE` and `OFF` work fully; `APPROVAL_REQUIRED`
 * currently blocks (safe default) until the approval inbox ships in Phase 6.5.
 */
export const RESONANCE_POLICIES = [
  {
    key: 'ELIGIBLE',
    label: 'Opt-in Eligible',
    description: 'Public posts can be featured with attribution',
  },
  {
    key: 'APPROVAL_REQUIRED',
    label: 'Approval Required (beta)',
    description: 'Blocks Resonance until the approval inbox ships',
  },
  {
    key: 'OFF',
    label: 'Disabled',
    description: 'No external Resonance placements allowed',
  },
];

export const CATEGORIES = [
  'All',
  'Photography',
  'Design',
  'Architecture',
  'Sound',
  'Cinema',
  'Culture',
  'Everyday',
];

export const TERRITORIES = ['Creative', 'Everyday', 'Spotlight', 'Interests', 'Memories'];