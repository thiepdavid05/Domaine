/* ============================================================================
   DOMANE COMPOSE — full-page composer (Post mode via composerCore + Story mode)
   ════════════════════════════════════════════════════════════════════════════
   PHASE 7.7 CHANGES (over Phase 6 Response 3):
     ✓ Post mode now uses composerCore.js (shared with quick compose modal)
     ✓ Draft save/restore works via the new state object
     ✓ Mode toggle preserves existing behavior (audience scope resets per mode)
     ✓ Story mode: full multi-panel editor preserved from Phase 6
     ✓ All prior a11y fixes preserved (fileAttach, alt text inputs)
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import {
  esc,
  getParam,
  readFileAsResizedDataUrl,
} from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { icon } from '../components/icons.js';
import {
  saveDraft,
  loadDraft,
  clearDraft,
  formatDraftAge,
} from '../core/draft.js';
import { celebratePublish } from '../core/celebrations.js';
import { announce } from '../core/a11y.js';
import {
  createPostComposerState,
  isPostComposerValid,
  renderPostComposerFields,
  bindPostComposerFields,
  buildPublishPayload,
  MAX_PHOTOS,
} from '../components/composerCore.js';
import {
  renderFileAttachButton,
  renderFileAttachInput,
  bindFileAttach,
} from '../components/fileAttach.js';

const MAX_STORY_PANELS = 5;

let composeMode = getParam('mode', 'post') === 'story' ? 'STORY' : 'POST';
let postState = createPostComposerState();
let draftRestoredNotice = null;
let draftSaveTimer = null;

/* Story state */
let storyPanels = [{ headline: '', caption: '', media: null, bg: '' }];
let activeStoryPanelIdx = 0;
let storyAudienceScope = 'PUBLIC';
let storyPollQ = '';
let storyPollA = '';
let storyPollB = '';
let storyExtra = [];

const STORY_BGS = [
  'linear-gradient(135deg, #1F5BFF, #8057E8)',
  'linear-gradient(135deg, #F0456F, #E58A36)',
  'linear-gradient(135deg, #159D91, #1F5BFF)',
  'linear-gradient(135deg, #239B70, #159D91)',
  'linear-gradient(135deg, #171923, #3B4258)',
  'linear-gradient(135deg, #E58A36, #F5C451)',
];

/* ═══════════════════════════════════════════════════════════════
   DRAFT MANAGEMENT
   ═══════════════════════════════════════════════════════════════ */

function getDraftScope() {
  return composeMode === 'STORY' ? 'story' : 'compose';
}

function loadInitialDrafts() {
  if (composeMode === 'POST') {
    const compose = loadDraft('compose');
    postState = createPostComposerState({
      body: compose?.body || '',
      audienceScope: compose?.audienceScope || 'PUBLIC',
      territory: compose?.territory || 'Creative',
      includeFrame: Boolean(compose?.includeFrame),
      frameTitle: compose?.frameTitle || '',
      includePoll: Boolean(compose?.includePoll),
      pollOptions: Array.isArray(compose?.pollOptions) && compose.pollOptions.length >= 2
        ? compose.pollOptions.slice(0, 6).map((o) => String(o || ''))
        : [compose?.pollOpt1 || '', compose?.pollOpt2 || '', compose?.pollOpt3 || ''],
      allowResonance: compose?.allowResonance !== false,
      images: Array.isArray(compose?.images)
        ? compose.images.map((i) => ({ ...i, alt: i.alt || '' }))
        : compose?.localImageUri
        ? [{ src: compose.localImageUri, w: 0, h: 0, alt: '' }]
        : [],
      photoBusy: false,
      photoNote: '',
    });
    draftRestoredNotice = compose ? { scope: 'compose', savedAt: compose.savedAt } : null;
  } else {
    const story = loadDraft('story');
    storyPanels = Array.isArray(story?.panels) && story.panels.length
      ? story.panels.slice(0, MAX_STORY_PANELS).map((p) => ({
          headline: String(p.headline || ''),
          caption: String(p.caption || ''),
          media: p.media || null,
          bg: p.bg || STORY_BGS[0],
        }))
      : [{ headline: '', caption: '', media: null, bg: STORY_BGS[0] }];
    activeStoryPanelIdx = 0;
    storyAudienceScope = story?.audienceScope || 'PUBLIC';
    storyPollQ = story?.pollQ || '';
    storyPollA = story?.pollA || '';
    storyPollB = story?.pollB || '';
    storyExtra = Array.isArray(story?.pollExtra) ? story.pollExtra : [];
    draftRestoredNotice = story ? { scope: 'story', savedAt: story.savedAt } : null;
  }
}

function saveCurrentDraft() {
  if (composeMode === 'STORY') {
    saveDraft('story', {
      panels: storyPanels.map((p) => ({
        headline: p.headline,
        caption: p.caption,
        media: p.media,
        bg: p.bg,
      })),
      audienceScope: storyAudienceScope,
      pollQ: storyPollQ,
      pollA: storyPollA,
      pollB: storyPollB,
      pollExtra: storyExtra,
    });
  } else {
    saveDraft('compose', {
      body: postState.body,
      audienceScope: postState.audienceScope,
      territory: postState.territory,
      includeFrame: postState.includeFrame,
      frameTitle: postState.frameTitle,
      includePoll: postState.includePoll,
      pollOptions: postState.pollOptions,
      allowResonance: postState.allowResonance,
      images: postState.images,
    });
  }
}

function scheduleDraftSave() {
  if (draftSaveTimer) clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(saveCurrentDraft, 500);
}

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */

function toDateTimeLocal(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ═══════════════════════════════════════════════════════════════
   RENDER
   ═══════════════════════════════════════════════════════════════ */

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;

  root.innerHTML = `
    <div class="compose-panel">
      <div class="mode-tabs" role="tablist">
        <button type="button" class="mode-tab ${composeMode === 'POST' ? 'is-active' : ''}" data-cmode="POST" role="tab" aria-selected="${composeMode === 'POST'}">
          <span>Domain Post</span>
          <span class="mode-tab__bar"></span>
        </button>
        <button type="button" class="mode-tab ${composeMode === 'STORY' ? 'is-active' : ''}" data-cmode="STORY" role="tab" aria-selected="${composeMode === 'STORY'}">
          <span>24h Status</span>
          <span class="mode-tab__bar"></span>
        </button>
      </div>

      ${draftRestoredNotice ? `
        <div class="compose-draft-banner" role="status">
          <span>${icon('info', 14)} Draft restored · saved ${esc(formatDraftAge(draftRestoredNotice.savedAt))}</span>
          <button type="button" class="compose-draft-clear" id="compose-clear-draft" aria-label="Discard draft">Discard</button>
        </div>
      ` : ''}

      ${composeMode === 'POST' ? renderPostMode() : renderStoryMode()}
    </div>
  `;

  bindFileAttach(root);
  attachHandlers();
}

/* ═══════════════════════════════════════════════════════════════
   POST MODE
   ═══════════════════════════════════════════════════════════════ */

function renderPostMode() {
  const defaultSchedule = toDateTimeLocal(new Date(Date.now() + 3600_000));

  return `
    ${renderPostComposerFields(postState, { idPrefix: 'comp' })}

    <div id="comp-schedule-panel" hidden style="display:none;flex-direction:column;gap:8px;padding:12px;background:var(--subtle-fill);border-radius:var(--radius-sm);border:1px solid var(--hairline);">
      <div class="t-label">Schedule this post</div>
      <label class="sr-only" for="comp-schedule-datetime">Publish date and time</label>
      <input type="datetime-local" class="soft-input" id="comp-schedule-datetime" value="${defaultSchedule}" aria-label="Publish date and time" />
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" id="comp-schedule-cancel">Cancel</button>
        <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" id="comp-schedule-confirm">Schedule Post</button>
      </div>
    </div>

    <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
      <a href="index.html" class="btn-pill btn-pill--outline">Cancel</a>
      <button type="button" class="btn-pill btn-pill--subtle" id="comp-save-draft-btn">Save Draft</button>
      <button type="button" class="btn-pill btn-pill--outline" id="comp-schedule-btn">Schedule…</button>
      <button type="button" class="btn-pill btn-pill--primary" id="comp-publish-post" ${postState.photoBusy ? 'disabled' : ''}>Publish Post</button>
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   STORY MODE
   ═══════════════════════════════════════════════════════════════ */

function renderStoryMode() {
  const currentPanel = storyPanels[activeStoryPanelIdx] || storyPanels[0];
  if (!currentPanel) return '';
  if (!currentPanel.bg) currentPanel.bg = STORY_BGS[0];

  const hasMedia = Boolean(currentPanel.media);
  const panelImageInputId = 'st-panel-file';

  return `
    <div class="compose-row-wrap">
      <button type="button" class="chip-pill ${storyAudienceScope === 'PUBLIC' ? 'is-active' : ''}" data-story-aud="PUBLIC" aria-pressed="${storyAudienceScope === 'PUBLIC'}">${icon('globe', 14)}<span>Public</span></button>
      <button type="button" class="chip-pill ${storyAudienceScope === 'RESIDENTS_ONLY' ? 'is-active' : ''}" data-story-aud="RESIDENTS_ONLY" aria-pressed="${storyAudienceScope === 'RESIDENTS_ONLY'}">${icon('lock', 14)}<span>Residents-only</span></button>
    </div>

    <div class="compose-note" role="note">${icon(storyAudienceScope === 'PUBLIC' ? 'globe' : 'lock', 14)}<span>${storyAudienceScope === 'PUBLIC'
      ? 'Expires in 24 hours · shown in public status trays'
      : 'Expires in 24 hours · visible only to your current Residents'}</span></div>

    <div class="story-panel-tabs" role="tablist" aria-label="Story panels">
      ${storyPanels.map((_, i) => `
        <button type="button" class="story-panel-tab ${activeStoryPanelIdx === i ? 'is-active' : ''}"
          role="tab" aria-selected="${activeStoryPanelIdx === i}"
          data-story-panel-tab="${i}" aria-label="Panel ${i + 1}">
          ${i + 1}
        </button>
      `).join('')}
      ${storyPanels.length < MAX_STORY_PANELS ? `
        <button type="button" class="story-panel-tab story-panel-tab--add" id="st-add-panel" aria-label="Add panel">${icon('plus', 14)}</button>
      ` : ''}
    </div>

    <div class="story-live-preview" id="st-preview" style="${hasMedia ? `background-image:url('${esc(currentPanel.media)}');` : `--story-bg:${currentPanel.bg};`}">
      <div class="story-live-preview__h" id="st-prev-h">${esc(currentPanel.headline || 'Your headline appears here')}</div>
      <div class="story-live-preview__c" id="st-prev-c">${esc(currentPanel.caption)}</div>
    </div>

    ${hasMedia ? `
      <div class="story-upload__preview">
        <img src="${esc(currentPanel.media)}" alt="Panel ${activeStoryPanelIdx + 1} image" />
        <button type="button" class="btn-pill btn-pill--sm btn-pill--subtle" id="st-panel-rm-img">Remove image</button>
      </div>
    ` : `
      <div class="compose-bg-row" role="radiogroup" aria-label="Status background">
        ${STORY_BGS.map((g, i) => `
          <button type="button" class="compose-bg-swatch ${currentPanel.bg === g ? 'is-active' : ''}"
            data-st-bg="${i}" role="radio" aria-checked="${currentPanel.bg === g}"
            aria-label="Background ${i + 1}" style="background:${g}"></button>
        `).join('')}
      </div>
      <div class="story-upload">
        <div style="width:100%;">
          ${renderFileAttachButton({
            id: panelImageInputId,
            label: 'Add image to this panel',
            className: 'story-upload__drop',
            iconName: 'camera',
            iconSize: 22,
            text: 'Add an image to this panel',
          })}
          ${renderFileAttachInput({
            id: panelImageInputId,
            accept: 'image/*',
          })}
        </div>
      </div>
    `}

    <label class="sr-only" for="st-panel-headline">Panel headline</label>
    <input type="text" id="st-panel-headline" class="soft-input" placeholder="Headline for this panel" value="${esc(currentPanel.headline)}" aria-label="Panel headline" maxlength="80" />

    <label class="sr-only" for="st-panel-caption">Panel caption</label>
    <textarea id="st-panel-caption" class="soft-textarea" placeholder="Short caption for this panel..." aria-label="Panel caption" maxlength="240">${esc(currentPanel.caption)}</textarea>

    ${activeStoryPanelIdx === 0 ? `
      <div role="group" aria-label="Story poll" style="display:flex;flex-direction:column;gap:8px;padding:8px 0;">
        <div class="t-label" style="font-size:.75rem;">Optional poll (Panel 1 only)</div>
        <label class="sr-only" for="st-pq">Poll question</label>
        <input type="text" id="st-pq" class="soft-input" placeholder="Optional poll question" value="${esc(storyPollQ)}" aria-label="Poll question" />
        <div class="poll-editor">
          <div class="poll-editor__row">
            <label class="sr-only" for="st-pa">Poll option A</label>
            <input type="text" id="st-pa" class="soft-input" placeholder="Option A" maxlength="60" value="${esc(storyPollA)}" aria-label="Poll option A" />
          </div>
          <div class="poll-editor__row">
            <label class="sr-only" for="st-pb">Poll option B</label>
            <input type="text" id="st-pb" class="soft-input" placeholder="Option B" maxlength="60" value="${esc(storyPollB)}" aria-label="Poll option B" />
          </div>
          ${storyExtra.map((val, i) => `
            <div class="poll-editor__row">
              <label class="sr-only" for="st-px-${i}">Poll option ${i + 3}</label>
              <input type="text" id="st-px-${i}" class="soft-input" data-st-extra="${i}" placeholder="Option ${i + 3} (optional)" maxlength="60" value="${esc(val)}" aria-label="Poll option ${i + 3}" />
              <button type="button" class="poll-editor__remove" data-st-extra-rm="${i}" aria-label="Remove option ${i + 3}">${icon('close', 14)}</button>
            </div>
          `).join('')}
          <div class="poll-editor__foot">
            <button type="button" class="chip-pill poll-editor__add" id="st-add-opt" ${storyExtra.length >= 4 ? 'disabled' : ''} aria-label="Add another poll option">+ Add option</button>
            <span class="t-micro">${2 + storyExtra.length} of 6</span>
          </div>
        </div>
      </div>
    ` : ''}

    <div style="display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap;">
      ${storyPanels.length > 1 ? `
        <button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" id="st-del-panel" aria-label="Delete this panel">${icon('trash', 14)}<span>Delete Panel</span></button>
      ` : '<span></span>'}
      <div style="display:flex;gap:8px;">
        <a href="stories.html" class="btn-pill btn-pill--outline">Cancel</a>
        <button type="button" class="btn-pill btn-pill--primary" id="comp-publish-story">Publish ${storyPanels.length > 1 ? `Story (${storyPanels.length} panels)` : '24h Status'}</button>
      </div>
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   HANDLERS
   ═══════════════════════════════════════════════════════════════ */

function attachHandlers() {
  const root = document.getElementById('page-root');
  if (!root) return;

  // Mode toggle
  root.querySelectorAll('[data-cmode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      saveCurrentDraft();
      composeMode = btn.dataset.cmode;
      loadInitialDrafts();
      render();
    });
  });

  // Discard draft
  document.getElementById('compose-clear-draft')?.addEventListener('click', () => {
    clearDraft(getDraftScope());
    draftRestoredNotice = null;
    if (composeMode === 'STORY') {
      storyPanels = [{ headline: '', caption: '', media: null, bg: STORY_BGS[0] }];
      activeStoryPanelIdx = 0;
      storyAudienceScope = 'PUBLIC';
      storyPollQ = '';
      storyPollA = '';
      storyPollB = '';
      storyExtra = [];
    } else {
      postState = createPostComposerState();
    }
    announce('Draft discarded');
    store.toast('Draft discarded');
    render();
  });

  if (composeMode === 'POST') {
    bindPostModeHandlers(root);
  } else {
    bindStoryModeHandlers(root);
  }
}

function bindPostModeHandlers(root) {
  bindPostComposerFields(root, postState, {
    idPrefix: 'comp',
    onMutate: () => {
      scheduleDraftSave();
      render();
    },
  });

  document.getElementById('comp-publish-post')?.addEventListener('click', (e) => {
    if (!isPostComposerValid(postState)) {
      store.toast('Write a post or attach media first');
      return;
    }
    const btn = e.currentTarget;
    const payload = buildPublishPayload(postState);
    const created = store.publishPost({ ...payload, publicationState: 'PUBLISHED' });
    if (created) {
      celebratePublish(btn);
      clearDraft('compose');
      setTimeout(() => {
        window.location.href = `post.html?id=${encodeURIComponent(created.id)}`;
      }, 700);
    }
  });

  document.getElementById('comp-save-draft-btn')?.addEventListener('click', () => {
    if (!isPostComposerValid(postState)) {
      store.toast('Write a post or attach media first');
      return;
    }
    const payload = buildPublishPayload(postState);
    const created = store.publishPost({ ...payload, publicationState: 'DRAFT' });
    if (created) {
      clearDraft('compose');
      setTimeout(() => {
        window.location.href = 'studio.html?tab=LIBRARY&filter=DRAFT';
      }, 400);
    }
  });

  document.getElementById('comp-schedule-btn')?.addEventListener('click', () => {
    const panel = document.getElementById('comp-schedule-panel');
    if (panel) {
      panel.hidden = false;
      panel.style.display = 'flex';
      announce('Schedule panel opened');
      document.getElementById('comp-schedule-datetime')?.focus();
    }
  });

  document.getElementById('comp-schedule-cancel')?.addEventListener('click', () => {
    const panel = document.getElementById('comp-schedule-panel');
    if (panel) {
      panel.hidden = true;
      panel.style.display = 'none';
    }
  });

  document.getElementById('comp-schedule-confirm')?.addEventListener('click', () => {
    if (!isPostComposerValid(postState)) {
      store.toast('Write a post or attach media first');
      return;
    }
    const dtInput = document.getElementById('comp-schedule-datetime');
    const ts = dtInput?.value ? new Date(dtInput.value).getTime() : null;
    if (!ts || ts <= Date.now()) {
      store.toast('Pick a future date and time');
      return;
    }
    const payload = buildPublishPayload(postState);
    const created = store.publishPost({
      ...payload,
      publicationState: 'SCHEDULED',
      scheduledFor: ts,
    });
    if (created) {
      clearDraft('compose');
      setTimeout(() => {
        window.location.href = 'studio.html?tab=LIBRARY&filter=SCHEDULED';
      }, 400);
    }
  });
}

function bindStoryModeHandlers(root) {
  // Sync story state from inputs
  const syncStory = () => {
    const currentPanel = storyPanels[activeStoryPanelIdx];
    if (currentPanel) {
      const ph = document.getElementById('st-panel-headline');
      if (ph) currentPanel.headline = ph.value;
      const pc = document.getElementById('st-panel-caption');
      if (pc) currentPanel.caption = pc.value;
    }
    const sq = document.getElementById('st-pq');
    if (sq) storyPollQ = sq.value;
    const sa = document.getElementById('st-pa');
    if (sa) storyPollA = sa.value;
    const sb = document.getElementById('st-pb');
    if (sb) storyPollB = sb.value;
    document.querySelectorAll('[data-st-extra]').forEach((el) => {
      storyExtra[Number(el.dataset.stExtra)] = el.value;
    });
  };

  // Input listeners
  ['st-panel-headline', 'st-panel-caption', 'st-pq', 'st-pa', 'st-pb'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', () => {
      syncStory();
      scheduleDraftSave();
    });
  });

  // Extra poll options
  document.querySelectorAll('[data-st-extra]').forEach((el) => {
    el.addEventListener('input', () => { syncStory(); scheduleDraftSave(); });
  });
  document.getElementById('st-add-opt')?.addEventListener('click', () => {
    syncStory();
    if (storyExtra.length >= 4) return;
    storyExtra.push('');
    scheduleDraftSave();
    render();
    document.getElementById(`st-px-${storyExtra.length - 1}`)?.focus();
  });
  document.querySelectorAll('[data-st-extra-rm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncStory();
      storyExtra.splice(Number(btn.dataset.stExtraRm), 1);
      scheduleDraftSave();
      render();
    });
  });

  // Live preview update
  ['st-panel-headline', 'st-panel-caption'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', () => {
      const panel = storyPanels[activeStoryPanelIdx];
      if (!panel) return;
      const h = document.getElementById('st-prev-h');
      const c = document.getElementById('st-prev-c');
      if (h) h.textContent = panel.headline || 'Your headline appears here';
      if (c) c.textContent = panel.caption || '';
    });
  });

  // Story audience
  root.querySelectorAll('[data-story-aud]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncStory();
      storyAudienceScope = btn.dataset.storyAud;
      scheduleDraftSave();
      render();
    });
  });

  // Panel tabs
  root.querySelectorAll('[data-story-panel-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncStory();
      activeStoryPanelIdx = Number(btn.dataset.storyPanelTab);
      scheduleDraftSave();
      render();
    });
  });

  // Add panel
  document.getElementById('st-add-panel')?.addEventListener('click', () => {
    syncStory();
    if (storyPanels.length >= MAX_STORY_PANELS) return;
    storyPanels.splice(activeStoryPanelIdx + 1, 0, {
      headline: '',
      caption: '',
      media: null,
      bg: STORY_BGS[0],
    });
    activeStoryPanelIdx += 1;
    scheduleDraftSave();
    render();
  });

  // Delete panel
  document.getElementById('st-del-panel')?.addEventListener('click', () => {
    if (storyPanels.length <= 1) return;
    syncStory();
    storyPanels.splice(activeStoryPanelIdx, 1);
    activeStoryPanelIdx = Math.max(0, activeStoryPanelIdx - 1);
    scheduleDraftSave();
    render();
  });

  // Background swatches
  root.querySelectorAll('[data-st-bg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncStory();
      const panel = storyPanels[activeStoryPanelIdx];
      if (panel) panel.bg = STORY_BGS[Number(btn.dataset.stBg)];
      scheduleDraftSave();
      render();
    });
  });

  // Panel image upload
  document.getElementById('st-panel-file')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    syncStory();
    try {
      const dataUrl = await readFileAsResizedDataUrl(f, 1080, 0.82);
      if (storyPanels[activeStoryPanelIdx]) {
        storyPanels[activeStoryPanelIdx].media = dataUrl;
        scheduleDraftSave();
        render();
      }
    } catch {
      store.toast('Could not read image');
    }
  });

  document.getElementById('st-panel-rm-img')?.addEventListener('click', () => {
    syncStory();
    if (storyPanels[activeStoryPanelIdx]) {
      storyPanels[activeStoryPanelIdx].media = null;
      scheduleDraftSave();
      render();
    }
  });

  // Publish story
  document.getElementById('comp-publish-story')?.addEventListener('click', (e) => {
    syncStory();
    const btn = e.currentTarget;
    const missing = storyPanels.findIndex((p) => !String(p.headline || '').trim());
    if (missing >= 0) {
      store.toast(`Panel ${missing + 1} needs a headline`);
      activeStoryPanelIdx = missing;
      render();
      return;
    }
    const panelsPayload = storyPanels.map((p) => ({
      headline: p.headline,
      caption: p.caption,
      media: p.media ? { src: p.media, alt: p.headline, aspectRatio: '3 / 4' } : null,
    }));
    const created = store.publishStory({
      panels: panelsPayload,
      audienceScope: storyAudienceScope,
      bg: storyPanels[0]?.bg || STORY_BGS[0],
      isTextOnly: storyPanels.every((p) => !p.media),
      pollQuestion: storyPollQ,
      pollOptionA: storyPollA,
      pollOptionB: storyPollB,
      pollExtra: storyExtra,
    });
    if (created) {
      celebratePublish(btn);
      clearDraft('story');
      setTimeout(() => {
        window.location.href = 'stories.html';
      }, 700);
    }
  });
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({
  onRefresh: render,
  onHeaderAction: {
    publish: () => {
      const btn = composeMode === 'POST'
        ? document.getElementById('comp-publish-post')
        : document.getElementById('comp-publish-story');
      btn?.click();
    },
  },
});

loadInitialDrafts();
render();

if (draftRestoredNotice) {
  setTimeout(() => announce('Draft restored'), 300);
}