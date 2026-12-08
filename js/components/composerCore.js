/* ============================================================================
   DOMANE COMPOSER CORE — shared post composer for compose.html + quick modal
   ════════════════════════════════════════════════════════════════════════════
   Phase 7.7 — unifies the 3 post composer surfaces into one implementation.

   API:
     createPostComposerState(overrides?)    → state object
     isPostComposerValid(state)             → boolean
     renderPostComposerFields(state, opts)  → HTML for the fields block
     bindPostComposerFields(root, state, { onMutate, idPrefix })
     buildPublishPayload(state)             → payload for store.publishPost

   The consumer (compose.html or quick modal) provides its own action buttons
   (Publish / Draft / Schedule / Cancel) and calls buildPublishPayload() +
   store.publishPost() with the returned payload.
   ═══════════════════════════════════════════════════════════════════════════ */

import { TERRITORIES, esc, compressImageFile, formatFileSize } from '../core/utils.js';
import { icon } from './icons.js';
import { renderCollageHtml } from './photoCollage.js';
import { announce } from '../core/a11y.js';
import {
  renderFileAttachButton,
  renderFileAttachInput,
  bindFileAttach,
} from './fileAttach.js';

export const MAX_PHOTOS = 10;
export const MAX_POLL_OPTIONS = 6;
export const MIN_POLL_OPTIONS = 2;

export function createPostComposerState(overrides = {}) {
  return {
    body: '',
    audienceScope: 'PUBLIC',
    territory: 'Creative',
    includeFrame: false,
    frameTitle: '',
    includePoll: false,
    pollOptions: ['', '', ''],
    allowResonance: true,
    images: [],
    photoBusy: false,
    photoNote: '',
    ...overrides,
  };
}

export function isPostComposerValid(state) {
  if (!state || state.photoBusy) return false;
  const hasBody = String(state.body || '').trim().length > 0;
  const hasImage = Array.isArray(state.images) && state.images.length > 0;
  const hasPoll = state.includePoll
    && (state.pollOptions || []).filter((o) => String(o || '').trim()).length >= MIN_POLL_OPTIONS;
  return hasBody || hasImage || hasPoll;
}

/* ═══════════════════════════════════════════════════════════════
   RENDER
   ═══════════════════════════════════════════════════════════════ */

export function renderPostComposerFields(state, { idPrefix = 'cc', showAudienceNote = true } = {}) {
  const photoInputId = `${idPrefix}-file-input`;
  const photoBtnDisabled = state.images.length >= MAX_PHOTOS || state.photoBusy;

  return `
    <div class="compose-row-wrap" role="group" aria-label="Audience scope">
      <button type="button" class="chip-pill ${state.audienceScope === 'PUBLIC' ? 'is-active' : ''}" data-cc-aud="PUBLIC" aria-pressed="${state.audienceScope === 'PUBLIC'}">${icon('globe', 14)}<span>Public</span></button>
      <button type="button" class="chip-pill ${state.audienceScope === 'RESIDENTS_ONLY' ? 'is-active' : ''}" data-cc-aud="RESIDENTS_ONLY" aria-pressed="${state.audienceScope === 'RESIDENTS_ONLY'}">${icon('lock', 14)}<span>Residents-only</span></button>
    </div>

    ${showAudienceNote ? `
      <div class="compose-note" role="note">${icon(state.audienceScope === 'PUBLIC' ? 'globe' : 'lock', 14)}<span>${state.audienceScope === 'PUBLIC'
        ? 'Eligible for Home feeds of Residents and non-Residents'
        : 'Delivered only to your current Residents'}</span></div>
    ` : ''}

    <div class="compose-row-wrap" role="group" aria-label="Territory">
      ${TERRITORIES.map(
        (t) => `<button type="button" class="chip-pill ${state.territory === t ? 'is-ink-active' : ''}" data-cc-ter="${esc(t)}" aria-pressed="${state.territory === t}">${esc(t)}</button>`
      ).join('')}
    </div>

    <label class="sr-only" for="${idPrefix}-body">Post caption</label>
    <textarea id="${idPrefix}-body" class="soft-textarea" placeholder="Write a dispatch, architectural study, or essay for your Domain..." aria-label="Post caption">${esc(state.body)}</textarea>

    ${state.images.length || state.photoBusy ? `
      <div class="compose-photos">
        ${state.images.length ? `
          <div class="compose-photos__preview" id="${idPrefix}-preview">${renderCollageHtml(state.images.map((i) => ({ src: i.src, ratio: i.w && i.h ? i.w / i.h : null, alt: i.alt })), { preview: true })}</div>
          <div class="compose-photos__strip">
            ${state.images.map((im, i) => `
              <div class="compose-thumb">
                <img src="${esc(im.src)}" alt="${esc(im.alt || `Photo ${i + 1}`)}" />
                ${i === 0 ? '<span class="compose-thumb__lead">Cover</span>' : ''}
                <button type="button" class="compose-thumb__rm" data-cc-rm-photo="${i}" aria-label="Remove photo ${i + 1}">${icon('close', 12)}</button>
              </div>`).join('')}
          </div>
          <div role="group" aria-label="Photo alt text descriptions" style="display:flex;flex-direction:column;gap:6px;padding:8px 0;">
            ${state.images.map((im, i) => `
              <div style="display:flex;align-items:center;gap:8px;">
                <label for="${idPrefix}-alt-${i}" style="min-width:60px;font-size:.75rem;font-weight:600;color:var(--text-secondary);">Photo ${i + 1}</label>
                <input type="text" class="soft-input" id="${idPrefix}-alt-${i}" data-cc-alt-for="${i}"
                  placeholder="Describe this photo for screen readers"
                  value="${esc(im.alt || '')}"
                  maxlength="280"
                  aria-label="Alt text for photo ${i + 1}" />
              </div>
            `).join('')}
          </div>` : ''}
        <div class="compose-photos__note ${state.photoBusy ? 'is-busy' : ''}" role="status" aria-live="polite">
          ${icon(state.photoBusy ? 'info' : 'check', 13)}<span>${esc(state.photoBusy ? state.photoNote : (state.photoNote || `${state.images.length} ${state.images.length === 1 ? 'photo' : 'photos'} ready`))}</span>
        </div>
      </div>
    ` : ''}

    <div class="compose-row-wrap">
      ${renderFileAttachButton({
        id: photoInputId,
        label: state.images.length ? `Add photos (${state.images.length} of ${MAX_PHOTOS})` : 'Add photos',
        className: 'chip-pill',
        iconName: 'camera',
        iconSize: 14,
        text: state.images.length ? `Add Photos (${state.images.length}/${MAX_PHOTOS})` : 'Add Photos',
        disabled: photoBtnDisabled,
      })}
      ${renderFileAttachInput({
        id: photoInputId,
        accept: 'image/*',
        multiple: true,
      })}
      <button type="button" class="chip-pill ${state.includeFrame ? 'is-ink-active' : ''}" data-cc-frame-toggle aria-pressed="${state.includeFrame}">Editorial Frame</button>
      <button type="button" class="chip-pill ${state.includePoll ? 'is-ink-active' : ''}" data-cc-poll-toggle aria-pressed="${state.includePoll}">Poll</button>
    </div>

    ${state.includeFrame && !state.images.length ? `
      <label class="sr-only" for="${idPrefix}-frame-title">Frame title</label>
      <input type="text" id="${idPrefix}-frame-title" class="soft-input" data-cc-frame-title placeholder="Frame title (e.g. LISBON COLONNADE · 35MM)" value="${esc(state.frameTitle)}" aria-label="Frame title" />
    ` : ''}

    ${state.includePoll ? renderPollEditor(state, idPrefix) : ''}

    ${state.audienceScope === 'PUBLIC' ? `
      <div class="compose-switch-row">
        <div>
          <div class="t-label" id="${idPrefix}-res-label">Allow Domain Echo (Resonance)</div>
          <div class="t-micro">Eligible for attributed cross-Domain featuring</div>
        </div>
        <button type="button" class="toggle-switch ${state.allowResonance ? 'is-on' : ''}" data-cc-res-toggle role="switch" aria-checked="${state.allowResonance}" aria-labelledby="${idPrefix}-res-label"><span class="toggle-switch__knob"></span></button>
      </div>
    ` : ''}
  `;
}


/* Poll editor — dynamic options (2 to MAX_POLL_OPTIONS) */
function renderPollEditor(state, idPrefix) {
  const opts = Array.isArray(state.pollOptions) ? state.pollOptions : [];
  const canAdd = opts.length < MAX_POLL_OPTIONS;
  return `
    <fieldset class="poll-editor">
      <legend class="sr-only">Poll options</legend>
      ${opts.map((opt, i) => `
        <div class="poll-editor__row">
          <label class="sr-only" for="${idPrefix}-p${i}">Poll option ${i + 1}</label>
          <input type="text" id="${idPrefix}-p${i}" class="soft-input" data-cc-poll="${i}" maxlength="60" placeholder="Option ${i + 1}${i >= MIN_POLL_OPTIONS ? ' (optional)' : ''}" value="${esc(opt)}" aria-label="Poll option ${i + 1}" />
          ${opts.length > MIN_POLL_OPTIONS ? `<button type="button" class="poll-editor__remove" data-cc-poll-remove="${i}" aria-label="Remove option ${i + 1}">${icon('close', 14)}</button>` : ''}
        </div>
      `).join('')}
      <div class="poll-editor__foot">
        <button type="button" class="chip-pill poll-editor__add" data-cc-poll-add ${canAdd ? '' : 'disabled'} aria-label="Add another poll option">+ Add option</button>
        <span class="t-micro">${opts.length} of ${MAX_POLL_OPTIONS}</span>
      </div>
    </fieldset>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   BIND
   ═══════════════════════════════════════════════════════════════ */

let pendingPollFocus = null;

export function bindPostComposerFields(root, state, { onMutate, idPrefix = 'cc' } = {}) {
  if (!root || !state) return;
  bindFileAttach(root);

  const safeMutate = typeof onMutate === 'function' ? onMutate : () => {};

  /* Text inputs */
  document.getElementById(`${idPrefix}-body`)?.addEventListener('input', (e) => {
    state.body = e.target.value;
    safeMutate();
  });

  document.getElementById(`${idPrefix}-frame-title`)?.addEventListener('input', (e) => {
    state.frameTitle = e.target.value;
    safeMutate();
  });

  root.querySelectorAll('[data-cc-poll]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(input.dataset.ccPoll);
      if (!Array.isArray(state.pollOptions)) state.pollOptions = ['', '', ''];
      state.pollOptions[idx] = e.target.value;
      safeMutate();
    });
  });

  root.querySelector('[data-cc-poll-add]')?.addEventListener('click', () => {
    if (!Array.isArray(state.pollOptions)) state.pollOptions = ['', ''];
    if (state.pollOptions.length >= MAX_POLL_OPTIONS) return;
    state.pollOptions.push('');
    pendingPollFocus = state.pollOptions.length - 1;
    announce(`Poll option ${state.pollOptions.length} added`);
    safeMutate();
  });

  root.querySelectorAll('[data-cc-poll-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.pollOptions.length <= MIN_POLL_OPTIONS) return;
      state.pollOptions.splice(Number(btn.dataset.ccPollRemove), 1);
      announce('Poll option removed');
      safeMutate();
    });
  });

  if (pendingPollFocus != null) {
    const target = document.getElementById(`${idPrefix}-p${pendingPollFocus}`);
    pendingPollFocus = null;
    target?.focus();
  }

  root.querySelectorAll('[data-cc-alt-for]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(input.dataset.ccAltFor);
      if (state.images[idx]) {
        state.images[idx].alt = e.target.value;
        safeMutate();
      }
    });
  });

  /* Audience toggle */
  root.querySelectorAll('[data-cc-aud]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.audienceScope = btn.dataset.ccAud;
      if (state.audienceScope === 'RESIDENTS_ONLY') state.allowResonance = false;
      announce(`Audience set to ${state.audienceScope === 'PUBLIC' ? 'Public' : 'Residents-only'}`);
      safeMutate();
    });
  });

  /* Territory */
  root.querySelectorAll('[data-cc-ter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.territory = btn.dataset.ccTer;
      safeMutate();
    });
  });

  /* Frame toggle */
  root.querySelector('[data-cc-frame-toggle]')?.addEventListener('click', () => {
    state.includeFrame = !state.includeFrame;
    safeMutate();
  });

  /* Poll toggle */
  root.querySelector('[data-cc-poll-toggle]')?.addEventListener('click', () => {
    state.includePoll = !state.includePoll;
    safeMutate();
  });

  /* Resonance toggle */
  root.querySelector('[data-cc-res-toggle]')?.addEventListener('click', () => {
    state.allowResonance = !state.allowResonance;
    announce(state.allowResonance ? 'Domain Echo enabled' : 'Domain Echo disabled');
    safeMutate();
  });

  /* Remove photo */
  root.querySelectorAll('[data-cc-rm-photo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.images.splice(Number(btn.dataset.ccRmPhoto), 1);
      state.photoNote = '';
      safeMutate();
    });
  });

  /* Reveal preview images */
  root.querySelectorAll(`#${idPrefix}-preview [data-media-img]`).forEach((img) => img.classList.add('is-loaded'));
  root.querySelectorAll(`#${idPrefix}-preview [data-media-skeleton]`).forEach((n) => n.classList.add('is-hidden'));

  /* Photo upload */
  document.getElementById(`${idPrefix}-file-input`)?.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || [])
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, MAX_PHOTOS - state.images.length);
    e.target.value = '';
    if (!files.length) return;

    state.photoBusy = true;
    state.photoNote = `Optimizing ${files.length} ${files.length === 1 ? 'photo' : 'photos'}…`;
    safeMutate();

    const many = state.images.length + files.length > 1;
    let before = 0;
    let after = 0;
    let failed = 0;
    for (const f of files) {
      try {
        const out = await compressImageFile(f, {
          maxDim: 1600,
          targetBytes: many ? 240 * 1024 : 380 * 1024,
        });
        state.images.push({ src: out.dataUrl, w: out.width, h: out.height, alt: '' });
        before += out.originalBytes;
        after += out.bytes;
      } catch {
        failed += 1;
      }
    }

    state.photoBusy = false;
    if (state.images.length > 0) state.includeFrame = false;
    state.photoNote = after
      ? `Optimized ${formatFileSize(before)} → ${formatFileSize(after)}${failed ? ` · ${failed} skipped` : ''}`
      : 'Could not load the selected images';
    announce(state.photoNote);
    safeMutate();
  });
}

/* ═══════════════════════════════════════════════════════════════
   PAYLOAD
   ═══════════════════════════════════════════════════════════════ */

export function buildPublishPayload(state) {
  const cleanPoll = state.includePoll
    ? (state.pollOptions || [])
        .map((o) => String(o || '').trim())
        .filter(Boolean)
    : [];
  return {
    body: state.body,
    audienceScope: state.audienceScope,
    territory: state.territory,
    includeFrame: state.includeFrame,
    frameTitle: state.frameTitle,
    images: state.images,
    pollOptions: cleanPoll,
    allowResonance: state.audienceScope === 'PUBLIC' && state.allowResonance,
  };
}