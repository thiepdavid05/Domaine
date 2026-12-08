/* ============================================================================
   DOMANE MODALS — sheet + dialog orchestration
   ════════════════════════════════════════════════════════════════════════════
   PHASE 7.9 CHANGES (over Phase 6 Response 2):
     ✓ openQuickComposeModal now uses composerCore.js (single source)
       — same fields, same state, same handlers as compose.html
       — compact action buttons: Cancel + Publish only
     ✓ All other modals preserved (comments, edit post, post options,
       edit domain, domain options, edit story, story viewer, add-to-highlight,
       share, photo viewer)
     ✓ All Phase 4 a11y fixes preserved (fileAttach everywhere, no aria-live
       on comment lists, story viewer Space guard, RECENT sort, closeModal
       timer race fix, share modal resonance gate)
     ✓ All Phase 6 additions preserved (add-to-highlight modal,
       highlights postIds support, resonance attribution, notification time)
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { CURRENT_USER_DOMAIN_ID } from '../data/seed.js';
import {
  CATEGORIES,
  REACTION_TYPES,
  RESONANCE_POLICIES,
  TERRITORIES,
  esc,
  formatCompactCount,
  getPostImages,
  getTotalReactions,
  readAttachmentFile,
  readFileAsResizedDataUrl,
  uid,
} from '../core/utils.js';
import { icon, renderAttachmentHtml, renderAvatar, renderVerifiedBadge } from './icons.js';
import { installFocusTrap, installSheetDrag, prefersReducedMotion } from './motionHelpers.js';
import { haptic, bindCopyLongPress } from './gestures.js';
import { announce } from '../core/a11y.js';
import {
  renderFileAttachButton,
  renderFileAttachInput,
  bindFileAttach,
} from './fileAttach.js';
import {
  createPostComposerState,
  isPostComposerValid,
  renderPostComposerFields,
  bindPostComposerFields,
  buildPublishPayload,
} from './composerCore.js';

let previousFocusBeforeModal = null;
let modalRootInitialized = false;
let activeStoryTimer = null;
let closeTimerId = null;

const REACTION_LABELS = REACTION_TYPES.reduce((acc, rt) => {
  acc[rt.key] = rt.label;
  return acc;
}, {});

/* ═══════════════════════════════════════════════════════════════
   ROOT MANAGEMENT
   ═══════════════════════════════════════════════════════════════ */

function getModalRoot() {
  let root = document.getElementById('domane-modal-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'domane-modal-root';
    document.body.appendChild(root);
  }
  if (!modalRootInitialized) {
    modalRootInitialized = true;
    document.addEventListener('keydown', handleGlobalEscape);
  }
  return root;
}

function handleGlobalEscape(e) {
  if (e.key !== 'Escape') return;
  const root = document.getElementById('domane-modal-root');
  if (root && root.children.length > 0) closeModal();
}

function clearStoryTimer() {
  if (activeStoryTimer) {
    clearTimeout(activeStoryTimer);
    activeStoryTimer = null;
  }
}

let sheetFullPersist = false;
let sheetDragHandle = null;

function mountModalHtml(html) {
  const root = getModalRoot();
  const wasEmpty = root.children.length === 0;
  if (wasEmpty) previousFocusBeforeModal = document.activeElement;

  if (closeTimerId) {
    clearTimeout(closeTimerId);
    closeTimerId = null;
  }

  const prevBody = root.querySelector('.sheet-body');
  const prevScroll = prevBody ? prevBody.scrollTop : 0;
  const prevNearBottom = prevBody ? prevBody.scrollHeight - prevBody.scrollTop - prevBody.clientHeight < 8 : false;
  if (sheetDragHandle) { sheetDragHandle.remove(); sheetDragHandle = null; }

  root.innerHTML = html;
  bindCopyLongPress(root);
  bindFileAttach(root);

  const backdrop = root.querySelector('.modal-backdrop');
  const panel = root.querySelector('.sheet-panel');
  const storyViewer = root.querySelector('.story-viewer');

  const trapTarget = panel || storyViewer;
  if (trapTarget) installFocusTrap(trapTarget);
  if (panel) {
    sheetDragHandle = installSheetDrag(panel, {
      onDismiss: () => closeModal(),
      startFull: !wasEmpty && sheetFullPersist,
      onFullChange: (v) => { sheetFullPersist = v; },
    });
    if (!wasEmpty) {
      backdrop?.classList.add('no-anim', 'is-open');
      panel.classList.add('no-anim', 'is-open');
      const body = panel.querySelector('.sheet-body');
      if (body) body.scrollTop = prevNearBottom && prevBody && prevBody.scrollHeight < body.scrollHeight ? body.scrollHeight : prevScroll;
      setTimeout(() => { backdrop?.classList.remove('no-anim'); panel.classList.remove('no-anim'); }, 60);
      return;
    }
  }

  requestAnimationFrame(() => {
    backdrop?.classList.add('is-open');
    panel?.classList.add('is-open');
    storyViewer?.classList.add('is-open');
  });
}

export function closeModal() {
  clearStoryTimer();
  sheetFullPersist = false;
  const root = document.getElementById('domane-modal-root');
  if (!root || root.children.length === 0) return;

  const backdrop = root.querySelector('.modal-backdrop');
  const panel = root.querySelector('.sheet-panel');
  const storyViewer = root.querySelector('.story-viewer');
  const focusBack = previousFocusBeforeModal;
  previousFocusBeforeModal = null;

  backdrop?.classList.remove('is-open');
  backdrop?.classList.add('is-closing');
  panel?.classList.remove('is-open');
  panel?.classList.add('is-closing');
  storyViewer?.classList.remove('is-open');
  storyViewer?.classList.add('is-closing');

  const delay = prefersReducedMotion() ? 0 : 220;
  if (closeTimerId) clearTimeout(closeTimerId);
  closeTimerId = setTimeout(() => {
    closeTimerId = null;
    root.innerHTML = '';
    if (focusBack && document.contains(focusBack)) focusBack.focus({ preventScroll: true });
  }, delay);
}

/* ═══════════════════════════════════════════════════════════════
   COMMENTS MODAL
   ═══════════════════════════════════════════════════════════════ */

export function openCommentsModal(postId) {
  let sortMode = 'TOP';
  let replyTo = null;
  let editingCommentId = null;
  let openMenuCommentId = null;
  let pendingAttachment = null;
  let editAttachment = null;
  let editRemoveAttachment = false;

  const render = () => {
    const post = store.getPostById(postId);
    if (!post) { closeModal(); return; }
    const me = store.getOwnDomain();

    const sorted = [...(post.comments || [])].sort((a, b) => {
      if (sortMode === 'TOP') return (b.likesCount || 0) - (a.likesCount || 0);
      const aTime = Number(a.createdAt) || 0;
      const bTime = Number(b.createdAt) || 0;
      return bTime - aTime;
    });

    const totalComments = sorted.reduce(
      (acc, c) => acc + 1 + (Array.isArray(c.replies) ? c.replies.length : 0),
      0
    );

    const renderCommentNode = (c, isNested = false) => {
      const canEditOrDelete = c.authorDomainId === CURRENT_USER_DOMAIN_ID;
      const authorDom = store.getDomainById(c.authorDomainId);
      const avatarDom = authorDom || { initials: c.authorInitials, isOwnDomain: canEditOrDelete };
      const isEditing = editingCommentId === c.id;
      const isMenuOpen = openMenuCommentId === c.id;
      const currentEditAtt = editRemoveAttachment ? null : editAttachment || c.attachment;
      const editFileInputId = `c-edit-file-${esc(c.id)}`;

      return `
        <div class="comment-row ${isNested ? 'comment-row--nested' : ''}" role="article" aria-label="Comment by ${esc(c.authorName)}">
          ${renderAvatar(avatarDom, isNested ? 28 : 34)}
          <div class="comment-row__body">
            <div class="comment-row__meta">
              <span class="comment-row__author">${esc(c.authorName)}</span>
              ${renderVerifiedBadge(c.authorVerified)}
              <span class="comment-row__time">${esc(c.timestamp)}${c.isEdited ? ' · Edited' : ''}</span>
              <button type="button" class="comment-more-btn" data-c-menu="${esc(c.id)}" aria-label="Comment options" aria-expanded="${isMenuOpen}" aria-haspopup="menu">
                ${icon('dots', 15)}
              </button>
            </div>

            ${isEditing ? `
              <div class="comment-edit-box">
                <label class="sr-only" for="c-edit-input-${esc(c.id)}">Edit comment text</label>
                <input type="text" class="soft-input" id="c-edit-input-${esc(c.id)}" value="${esc(c.text)}" aria-label="Edit comment text" />
                ${currentEditAtt ? renderAttachmentHtml(currentEditAtt) : ''}
                <div style="display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap;">
                  <div style="display:flex;gap:6px;align-items:center;">
                    ${renderFileAttachButton({
                      id: editFileInputId,
                      label: currentEditAtt ? 'Replace attachment' : 'Attach file',
                      className: 'chip-pill',
                      iconName: 'attach',
                      iconSize: 13,
                      text: currentEditAtt ? 'Replace File' : 'Attach File',
                    })}
                    ${renderFileAttachInput({
                      id: editFileInputId,
                      accept: 'image/*,.gif,.pdf,.txt,*',
                    })}
                    ${currentEditAtt ? `<button type="button" class="chip-pill" id="c-edit-rm-att" aria-label="Remove attachment">Remove File</button>` : ''}
                  </div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" data-c-edit-cancel="1">Cancel</button>
                    <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" data-c-edit-save="${esc(c.id)}">Save</button>
                  </div>
                </div>
              </div>
            ` : `
              ${c.text ? `<div class="comment-row__text" data-copy-text>${esc(c.text)}</div>` : ''}
              ${c.attachment ? renderAttachmentHtml(c.attachment) : ''}
            `}

            ${isMenuOpen ? `
              <div class="comment-inline-menu" role="menu" aria-label="Comment actions">
                ${canEditOrDelete
                  ? `<button type="button" class="chip-pill" data-c-act="edit" data-cid="${esc(c.id)}" role="menuitem">Edit</button>
                     <button type="button" class="chip-pill" data-c-act="delete" data-cid="${esc(c.id)}" role="menuitem">Delete</button>`
                  : `${!isNested ? `<button type="button" class="chip-pill" data-c-act="reply" data-cid="${esc(c.id)}" data-handle="${esc(c.authorHandle)}" role="menuitem">Reply</button>` : ''}
                     <button type="button" class="chip-pill" data-c-act="report" data-cid="${esc(c.id)}" role="menuitem">Report</button>`}
                <button type="button" class="chip-pill" data-c-act="copy" data-ctext="${esc(c.text)}" role="menuitem">Copy</button>
              </div>
            ` : ''}

            <div class="comment-row__actions">
              <button type="button" class="comment-row__like ${c.isLiked ? 'is-liked' : ''}" data-c-act="like" data-cid="${esc(c.id)}" aria-pressed="${c.isLiked}" aria-label="${c.isLiked ? 'Unlike' : 'Like'} comment, ${c.likesCount || 0} likes">
                ${c.isLiked ? 'Liked' : 'Like'}${c.likesCount > 0 ? ` · ${c.likesCount}` : ''}
              </button>
              ${!isNested ? `<button type="button" data-c-act="reply" data-cid="${esc(c.id)}" data-handle="${esc(c.authorHandle)}" aria-label="Reply to @${esc(c.authorHandle)}">Reply</button>` : ''}
              ${canEditOrDelete ? `<button type="button" data-c-act="edit" data-cid="${esc(c.id)}" aria-label="Edit comment">Edit</button>` : ''}
              ${canEditOrDelete ? `<button type="button" data-c-act="delete" data-cid="${esc(c.id)}" aria-label="Delete comment">Delete</button>` : ''}
            </div>
            ${!isNested && Array.isArray(c.replies) ? c.replies.map((r) => renderCommentNode(r, true)).join('') : ''}
          </div>
        </div>
      `;
    };

    const composerFileInputId = 'modal-c-file-input';

    const html = `
      <div class="modal-backdrop" data-modal-close="1">
        <div class="sheet-panel sheet-panel--tall" role="dialog" aria-modal="true" aria-labelledby="comments-title" aria-describedby="comments-sub">
          <div class="sheet-handle" aria-hidden="true"></div>
          <div class="sheet-header">
            <div>
              <div class="sheet-header__title" id="comments-title">Comments</div>
              <div class="sheet-header__sub" id="comments-sub">${post.audienceScope === 'RESIDENTS_ONLY' ? 'Residents-only conversation' : 'Public Domain discussion'} · ${totalComments} ${totalComments === 1 ? 'comment' : 'comments'}</div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <button type="button" class="chip-pill ${sortMode === 'TOP' ? 'is-ink-active' : ''}" data-c-sort="TOP" aria-pressed="${sortMode === 'TOP'}" aria-label="Sort by top reactions">Top</button>
              <button type="button" class="chip-pill ${sortMode === 'RECENT' ? 'is-ink-active' : ''}" data-c-sort="RECENT" aria-pressed="${sortMode === 'RECENT'}" aria-label="Sort by most recent">Recent</button>
              <button type="button" class="icon-action-btn" data-modal-close="1" aria-label="Close comments dialog">${icon('close', 18)}</button>
            </div>
          </div>

          <div class="sheet-body">
            ${sorted.length
              ? `<div class="comment-list">${sorted.map((c) => renderCommentNode(c, false)).join('')}</div>`
              : `<div class="empty-state"><h3>No comments yet</h3><p>Start the conversation inside this Domain.</p></div>`}
          </div>

          ${replyTo ? `<div class="reply-banner" role="status"><span>Replying to @${esc(replyTo.handle)}</span><button type="button" data-c-cancel-reply="1" style="font-weight:700;">Cancel</button></div>` : ''}

          ${pendingAttachment ? `
            <div class="att-preview-bar" aria-live="polite">
              ${(pendingAttachment.kind === 'image' || pendingAttachment.kind === 'gif') && pendingAttachment.dataUrl
                ? `<img src="${pendingAttachment.dataUrl}" alt="Preview of ${esc(pendingAttachment.name)}" class="att-preview-thumb" />`
                : `<span aria-hidden="true">${icon('attach', 18)}</span>`}
              <div style="flex:1;min-width:0;">
                <div class="t-label t-ellipsis">${esc(pendingAttachment.name)}</div>
                <div class="t-micro">${pendingAttachment.kind.toUpperCase()} · ${esc(pendingAttachment.sizeLabel)}</div>
              </div>
              <button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" id="modal-c-rm-att" aria-label="Remove attachment">Remove</button>
            </div>
          ` : ''}

          <form class="sheet-footer comment-compose-bar" id="modal-comment-form">
            ${renderAvatar(me, 34)}
            ${renderFileAttachButton({
              id: composerFileInputId,
              label: 'Attach image, GIF, or file to comment',
              className: 'icon-action-btn',
              iconName: 'attach',
              iconSize: 19,
            })}
            ${renderFileAttachInput({
              id: composerFileInputId,
              accept: 'image/*,.gif,.pdf,.txt,*',
            })}
            <label class="sr-only" for="modal-comment-input">Add a comment</label>
            <input type="text" class="soft-input" id="modal-comment-input" placeholder="${replyTo ? `Reply to @${esc(replyTo.handle)}...` : 'Add a comment, GIF, or file...'}" autocomplete="off" enterkeyhint="send" aria-label="${replyTo ? `Reply to @${esc(replyTo.handle)}` : 'Add a comment'}" />
            <button type="submit" class="btn-pill btn-pill--primary btn-pill--sm">${icon('send', 15)}<span>Post</span></button>
          </form>
        </div>
      </div>
    `;

    mountModalHtml(html);
    const root = getModalRoot();

    root.querySelectorAll('[data-modal-close="1"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target === el || e.currentTarget.tagName === 'BUTTON') closeModal();
      });
    });
    document.getElementById('ep-poll-add')?.addEventListener('click', () => {
      syncDrafts();
      if (pollDrafts.length >= 6) return;
      pollDrafts.push('');
      render();
      document.getElementById(`ep-poll-${pollDrafts.length - 1}`)?.focus();
    });
    root.querySelectorAll('[data-ep-poll-rm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDrafts();
        pollDrafts.splice(Number(btn.dataset.epPollRm), 1);
        render();
      });
    });

    root.querySelectorAll('[data-c-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sortMode = btn.dataset.cSort;
        announce(`Comments sorted by ${sortMode === 'TOP' ? 'top reactions' : 'most recent'}`);
        render();
      });
    });

    root.querySelectorAll('[data-c-menu]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.cMenu;
        openMenuCommentId = openMenuCommentId === cid ? null : cid;
        render();
      });
    });

    root.querySelector('[data-c-edit-cancel]')?.addEventListener('click', () => {
      editingCommentId = null; editAttachment = null; editRemoveAttachment = false; render();
    });

    document.getElementById('c-edit-rm-att')?.addEventListener('click', () => {
      editAttachment = null; editRemoveAttachment = true; render();
    });

    if (editingCommentId) {
      document.getElementById(`c-edit-file-${editingCommentId}`)?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          editAttachment = await readAttachmentFile(file);
          editRemoveAttachment = false;
          announce(`Attached ${editAttachment.name}`);
          render();
        } catch (err) {
          store.toast(err.message || 'Could not attach file');
        }
      });
    }

    root.querySelectorAll('[data-c-edit-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.cEditSave;
        const val = document.getElementById(`c-edit-input-${cid}`)?.value || '';
        store.editComment(postId, cid, val, {
          attachment: editAttachment,
          removeAttachment: editRemoveAttachment,
        });
        editingCommentId = null;
        openMenuCommentId = null;
        editAttachment = null;
        editRemoveAttachment = false;
        render();
      });
    });

    root.querySelector('[data-c-cancel-reply]')?.addEventListener('click', () => {
      replyTo = null;
      render();
    });

    document.getElementById('modal-c-rm-att')?.addEventListener('click', () => {
      pendingAttachment = null;
      announce('Attachment removed');
      render();
    });

    document.getElementById('modal-c-file-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingAttachment = await readAttachmentFile(file);
        announce(`Attached ${pendingAttachment.name}, ready to post`);
        render();
      } catch (err) {
        store.toast(err.message || 'Could not attach file');
      }
    });

    root.querySelectorAll('[data-c-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.cAct;
        const cid = btn.dataset.cid;
        if (act === 'like') { store.toggleCommentLike(postId, cid); render(); }
        else if (act === 'reply') {
          replyTo = { id: cid, handle: btn.dataset.handle };
          openMenuCommentId = null;
          render();
          document.getElementById('modal-comment-input')?.focus();
        }
        else if (act === 'edit') {
          editingCommentId = cid; editAttachment = null; editRemoveAttachment = false; openMenuCommentId = null;
          render();
          document.getElementById(`c-edit-input-${cid}`)?.focus();
        }
        else if (act === 'delete') { store.deleteComment(postId, cid); openMenuCommentId = null; render(); }
        else if (act === 'copy') {
          navigator.clipboard?.writeText(btn.dataset.ctext || '').catch(() => {});
          store.toast('Comment text copied');
          openMenuCommentId = null;
          render();
        }
        else if (act === 'report') {
          store.toast('Comment flagged for moderation review');
          openMenuCommentId = null;
          render();
        }
      });
    });

    document.getElementById('modal-comment-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('modal-comment-input');
      const val = input ? input.value.trim() : '';
      if (!val && !pendingAttachment) return;
      store.addComment(postId, val, replyTo ? replyTo.id : null, pendingAttachment);
      announce(replyTo ? 'Reply posted' : 'Comment posted');
      replyTo = null;
      pendingAttachment = null;
      render();
    });
  };

  render();
}

/* ═══════════════════════════════════════════════════════════════
   ADD TO HIGHLIGHT MODAL
   ═══════════════════════════════════════════════════════════════ */

export function openAddToHighlightModal(postId) {
  const post = store.getPostById(postId);
  if (!post || post.domainId !== CURRENT_USER_DOMAIN_ID) {
    store.toast('You can only add your own posts to Highlights');
    return;
  }

  let newTitle = '';

  const render = () => {
    const me = store.getOwnDomain();
    const highlights = Array.isArray(me?.highlights) ? me.highlights : [];
    const currentIds = store.getPostHighlightIds(postId);

    const listHtml = highlights.length
      ? highlights
          .map((h) => {
            const isIn = currentIds.includes(h.id);
            const count = Array.isArray(h.postIds) ? h.postIds.length : (h.itemCount || 0);
            return `
              <button type="button" class="option-row ${isIn ? 'option-row--accent' : ''}"
                      data-highlight-toggle="${esc(h.id)}"
                      aria-pressed="${isIn}"
                      role="menuitemcheckbox"
                      aria-checked="${isIn}">
                <span aria-hidden="true" style="width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:${isIn ? 'var(--brand-blue)' : 'var(--subtle-fill)'};color:${isIn ? 'var(--on-blue)' : 'var(--text-secondary)'};border:1.5px solid ${isIn ? 'var(--brand-blue)' : 'var(--hairline)'};">
                  ${isIn ? icon('check', 14) : ''}
                </span>
                <div style="flex:1;min-width:0;">
                  <div class="option-row__title">${esc(h.title)}</div>
                  <div class="option-row__sub">${count} ${count === 1 ? 'post' : 'posts'}</div>
                </div>
              </button>
            `;
          })
          .join('')
      : `<div class="empty-state" style="padding:20px 8px;text-align:center;">
          <p class="t-body-sm" style="color:var(--text-secondary);">No Highlights yet — create one below.</p>
        </div>`;

    const html = `
      <div class="modal-backdrop" data-modal-close="1">
        <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="highlight-title" aria-describedby="highlight-sub">
          <div class="sheet-handle" aria-hidden="true"></div>
          <div class="sheet-header">
            <div>
              <div class="sheet-header__title" id="highlight-title">Add to Highlight</div>
              <div class="sheet-header__sub" id="highlight-sub">Curate this post into a featured collection on your Domain</div>
            </div>
            <button type="button" class="icon-action-btn" data-modal-close="1" aria-label="Close add-to-highlight dialog">${icon('close', 18)}</button>
          </div>

          <div class="sheet-body" role="menu" aria-label="Highlights" style="padding:6px 0 12px;">
            ${listHtml}
          </div>

          <div class="sheet-footer" style="display:flex;flex-direction:column;gap:10px;">
            <div class="t-micro" style="font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Create new Highlight</div>
            <div style="display:flex;gap:8px;">
              <label class="sr-only" for="new-highlight-title">New Highlight title</label>
              <input type="text" id="new-highlight-title" class="soft-input" placeholder="e.g. Summer Travels"
                     value="${esc(newTitle)}" maxlength="60" autocomplete="off" aria-label="New Highlight title" />
              <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" id="new-highlight-btn"
                      ${newTitle.trim() ? '' : 'disabled'}>Create</button>
            </div>
          </div>
        </div>
      </div>
    `;

    mountModalHtml(html);
    const root = getModalRoot();

    root.querySelectorAll('[data-modal-close="1"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target === el || e.currentTarget.tagName === 'BUTTON') closeModal();
      });
    });

    root.querySelectorAll('[data-highlight-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.highlightToggle;
        const result = store.togglePostInHighlight(postId, hid);
        if (result === 'added') {
          const hl = (store.getOwnDomain()?.highlights || []).find((h) => h.id === hid);
          announce(`Added to ${hl?.title || 'Highlight'}`);
        } else if (result === 'removed') {
          announce('Removed from Highlight');
        }
        render();
      });
    });

    const input = document.getElementById('new-highlight-title');
    const createBtn = document.getElementById('new-highlight-btn');
    if (input) {
      input.addEventListener('input', (e) => {
        newTitle = e.target.value;
        if (createBtn) createBtn.disabled = !newTitle.trim();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && newTitle.trim()) {
          e.preventDefault();
          createHighlightAndAdd();
        }
      });
    }

    function createHighlightAndAdd() {
      const title = newTitle.trim();
      if (!title) return;
      const created = store.createHighlight(title);
      if (created) {
        store.addPostToHighlight(postId, created.id);
        announce(`Created Highlight "${title}" with this post`);
        newTitle = '';
        render();
      }
    }

    createBtn?.addEventListener('click', createHighlightAndAdd);
  };

  render();
}

/* ═══════════════════════════════════════════════════════════════
   EDIT POST MODAL
   ═══════════════════════════════════════════════════════════════ */

export function openEditPostModal(postId) {
  const initialPost = store.getPostById(postId);
  if (!initialPost || initialPost.domainId !== CURRENT_USER_DOMAIN_ID) return;

  let bodyDraft = initialPost.body || '';
  let territory = initialPost.territory || 'Creative';
  let audienceScope = initialPost.audienceScope || 'PUBLIC';
  let allowResonance = Boolean(initialPost.isResonanceEligible);
  let frameTitle = initialPost.artworkSpec?.title || '';
  let frameSubtitle = initialPost.artworkSpec?.subtitle || '';
  let localImageUri = initialPost.localImageUri || null;
  let removeImage = false;
  let pollDrafts = [...(initialPost.pollOptions || [])];

  const me = store.getOwnDomain();
  const availableTerritories = Array.from(new Set([...TERRITORIES, ...(me?.territories || [])]));

  const render = () => {
    const post = store.getPostById(postId);
    if (!post) { closeModal(); return; }

    const editPhotoInputId = 'ep-file-input';

    const html = `
      <div class="modal-backdrop" data-modal-close="1">
        <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="edit-post-title" aria-describedby="edit-post-sub">
          <div class="sheet-handle" aria-hidden="true"></div>
          <div class="sheet-header">
            <div>
              <div class="sheet-header__title" id="edit-post-title">Edit Post</div>
              <div class="sheet-header__sub" id="edit-post-sub">Update caption, territory, audience, or media</div>
            </div>
            <button type="button" class="icon-action-btn" data-modal-close="1" aria-label="Close edit post dialog">${icon('close', 18)}</button>
          </div>

          <div class="sheet-body" style="display:flex;flex-direction:column;gap:12px;">
            <div role="group" aria-label="Audience scope" style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="chip-pill ${audienceScope === 'PUBLIC' ? 'is-active' : ''}" data-ep-aud="PUBLIC" aria-pressed="${audienceScope === 'PUBLIC'}">${icon('globe', 14)}<span>Public</span></button>
              <button type="button" class="chip-pill ${audienceScope === 'RESIDENTS_ONLY' ? 'is-active' : ''}" data-ep-aud="RESIDENTS_ONLY" aria-pressed="${audienceScope === 'RESIDENTS_ONLY'}">${icon('lock', 14)}<span>Residents-only</span></button>
            </div>

            <div role="group" aria-label="Territory" style="display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;">
              ${availableTerritories.map((t) => `<button type="button" class="chip-pill ${territory === t ? 'is-ink-active' : ''}" data-ep-ter="${esc(t)}" aria-pressed="${territory === t}">${esc(t)}</button>`).join('')}
            </div>

            <label class="sr-only" for="ep-body">Post caption</label>
            <textarea id="ep-body" class="soft-textarea" aria-label="Post caption">${esc(bodyDraft)}</textarea>

            ${localImageUri ? `
              <div style="position:relative;">
                <img src="${localImageUri}" alt="Current post photo" class="compose-preview-img" />
                <button type="button" id="ep-rm-img" class="btn-pill btn-pill--subtle btn-pill--sm" style="position:absolute;top:8px;right:8px;" aria-label="Remove post image">Remove Image</button>
              </div>
            ` : ''}

            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${renderFileAttachButton({
                id: editPhotoInputId,
                label: localImageUri ? 'Replace photo' : 'Attach photo',
                className: 'chip-pill',
                iconName: 'camera',
                iconSize: 14,
                text: localImageUri ? 'Replace Photo' : 'Attach Photo',
              })}
              ${renderFileAttachInput({
                id: editPhotoInputId,
                accept: 'image/*',
              })}
            </div>

            ${post.artworkSpec ? `
              <fieldset style="display:flex;flex-direction:column;gap:8px;border:none;padding:0;margin:0;">
                <legend class="t-label">Editorial Frame Text</legend>
                <label class="sr-only" for="ep-frame-title">Frame title</label>
                <input type="text" id="ep-frame-title" class="soft-input" placeholder="Frame title" value="${esc(frameTitle)}" aria-label="Frame title" />
                <label class="sr-only" for="ep-frame-sub">Frame subtitle</label>
                <input type="text" id="ep-frame-sub" class="soft-input" placeholder="Frame subtitle" value="${esc(frameSubtitle)}" aria-label="Frame subtitle" />
              </fieldset>
            ` : ''}

            ${pollDrafts.length >= 2 ? `
              <fieldset class="poll-editor">
                <legend class="t-label">Poll Options</legend>
                ${pollDrafts.map((opt, idx) => `
                  <div class="poll-editor__row">
                    <label class="sr-only" for="ep-poll-${idx}">Poll option ${idx + 1}</label>
                    <input type="text" class="soft-input" id="ep-poll-${idx}" data-ep-poll="${idx}" maxlength="60" value="${esc(opt)}" placeholder="Option ${idx + 1}" aria-label="Poll option ${idx + 1}" />
                    ${pollDrafts.length > 2 ? `<button type="button" class="poll-editor__remove" data-ep-poll-rm="${idx}" aria-label="Remove option ${idx + 1}">${icon('close', 14)}</button>` : ''}
                  </div>
                `).join('')}
                <div class="poll-editor__foot">
                  <button type="button" class="chip-pill poll-editor__add" id="ep-poll-add" ${pollDrafts.length >= 6 ? 'disabled' : ''} aria-label="Add another poll option">+ Add option</button>
                  <span class="t-micro">${pollDrafts.length} of 6 · votes on kept options are preserved</span>
                </div>
              </fieldset>
            ` : ''}

            ${audienceScope === 'PUBLIC' ? `
              <div class="compose-switch-row">
                <div>
                  <div class="t-label" id="ep-res-label">Allow Domain Echo (Resonance)</div>
                  <div class="t-micro">Let other Domains feature this post with attribution</div>
                </div>
                <button type="button" class="toggle-switch ${allowResonance ? 'is-on' : ''}" id="ep-res-toggle" role="switch" aria-checked="${allowResonance}" aria-labelledby="ep-res-label"><span class="toggle-switch__knob"></span></button>
              </div>
            ` : ''}
          </div>

          <div class="sheet-footer" style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn-pill btn-pill--outline" data-modal-close="1">Cancel</button>
            <button type="button" class="btn-pill btn-pill--primary" id="ep-save-btn">Save Changes</button>
          </div>
        </div>
      </div>
    `;

    mountModalHtml(html);
    const root = getModalRoot();

    const syncDrafts = () => {
      const b = document.getElementById('ep-body'); if (b) bodyDraft = b.value;
      const ft = document.getElementById('ep-frame-title'); if (ft) frameTitle = ft.value;
      const fs = document.getElementById('ep-frame-sub'); if (fs) frameSubtitle = fs.value;
      root.querySelectorAll('[data-ep-poll]').forEach((inp) => { pollDrafts[Number(inp.dataset.epPoll)] = inp.value; });
    };

    root.querySelectorAll('[data-modal-close="1"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target === el || e.currentTarget.tagName === 'BUTTON') closeModal();
      });
    });
    root.querySelectorAll('[data-ep-aud]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDrafts();
        audienceScope = btn.dataset.epAud;
        announce(`Audience set to ${audienceScope === 'PUBLIC' ? 'Public' : 'Residents-only'}`);
        render();
      });
    });
    root.querySelectorAll('[data-ep-ter]').forEach((btn) => {
      btn.addEventListener('click', () => { syncDrafts(); territory = btn.dataset.epTer; render(); });
    });
    document.getElementById('ep-res-toggle')?.addEventListener('click', () => {
      syncDrafts();
      allowResonance = !allowResonance;
      announce(allowResonance ? 'Domain Echo enabled' : 'Domain Echo disabled');
      render();
    });
    document.getElementById('ep-rm-img')?.addEventListener('click', () => {
      syncDrafts(); localImageUri = null; removeImage = true; render();
    });
    document.getElementById('ep-file-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      syncDrafts();
      try {
        localImageUri = await readFileAsResizedDataUrl(file, 920, 0.82);
        removeImage = false;
        announce('Photo attached');
        render();
      } catch { store.toast('Could not load selected photo'); }
    });
    document.getElementById('ep-save-btn')?.addEventListener('click', () => {
      syncDrafts();
      store.editPost(postId, {
        body: bodyDraft, territory, audienceScope, frameTitle, frameSubtitle,
        localImageUri, removeImage,
        pollOptions: pollDrafts.length >= 2 ? pollDrafts : undefined,
        allowResonance,
      });
      closeModal();
    });
  };

  render();
}

/* ═══════════════════════════════════════════════════════════════
   POST OPTIONS MODAL
   ═══════════════════════════════════════════════════════════════ */

export function openPostOptionsModal(postId) {
  const post = store.getPostById(postId);
  if (!post) return;
  const author = store.getDomainById(post.domainId);
  const isOwn = post.domainId === CURRENT_USER_DOMAIN_ID;

  const html = `
    <div class="modal-backdrop" data-modal-close="1">
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="post-options-title" aria-describedby="post-options-sub">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="sheet-header">
          <div>
            <div class="sheet-header__title" id="post-options-title">Post Options</div>
            <div class="sheet-header__sub" id="post-options-sub">@${esc(author?.handle || 'domain')} · ${post.audienceScope === 'RESIDENTS_ONLY' ? 'Residents-only' : 'Public'}</div>
          </div>
          <button type="button" class="icon-action-btn" data-modal-close="1" aria-label="Close post options dialog">${icon('close', 18)}</button>
        </div>
        <div class="sheet-body" role="menu" aria-label="Post actions" style="padding:6px 0 12px;">
          ${isOwn ? `<button type="button" class="option-row option-row--accent" data-opt="edit-post" role="menuitem">
            <span aria-hidden="true">${icon('settings', 20)}</span>
            <div><div class="option-row__title">Edit Post</div><div class="option-row__sub">Modify caption, territory, audience, photo, or poll</div></div>
          </button>` : ''}

          <a href="post.html?id=${encodeURIComponent(post.id)}" class="option-row" role="menuitem">
            <span aria-hidden="true">${icon('views', 20)}</span>
            <div><div class="option-row__title">View Post &amp; Analytics</div><div class="option-row__sub">${formatCompactCount(post.viewCount)} views · ${formatCompactCount(post.qualifiedReach)} qualified reach</div></div>
          </a>

          ${post.audienceScope === 'PUBLIC' && post.isResonanceEligible && !isOwn ? `
            <button type="button" class="option-row option-row--accent" data-opt="resonate" role="menuitem">
              <span aria-hidden="true">${icon('echo', 20)}</span>
              <div><div class="option-row__title">Resonate into Your Domain</div><div class="option-row__sub">Feature with attributed lineage link</div></div>
            </button>
          ` : ''}

          ${isOwn ? `
            <button type="button" class="option-row" data-opt="add-to-highlight" role="menuitem">
              <span aria-hidden="true">${icon('star', 20)}</span>
              <div><div class="option-row__title">Add to Highlight</div><div class="option-row__sub">Feature this post in a curated collection</div></div>
            </button>
          ` : ''}

          <button type="button" class="option-row" data-opt="bookmark" role="menuitem">
            <span aria-hidden="true">${icon(post.isBookmarked ? 'bookmark-filled' : 'bookmark', 20)}</span>
            <div><div class="option-row__title">${post.isBookmarked ? 'Remove from Bookmarks' : 'Save to Bookmarks'}</div><div class="option-row__sub">Saved locally in your Domain library</div></div>
          </button>

          <button type="button" class="option-row" data-opt="copy-link" role="menuitem">
            <span aria-hidden="true">${icon('link', 20)}</span>
            <div><div class="option-row__title">Copy Domane Link</div><div class="option-row__sub">${post.audienceScope === 'RESIDENTS_ONLY' ? 'Restricted to Residents-only' : 'Shareable Domain permalink'}</div></div>
          </button>

          ${isOwn ? `
            <button type="button" class="option-row" data-opt="pin" role="menuitem">
              <span aria-hidden="true">${icon('pin', 20)}</span>
              <div><div class="option-row__title">${post.isPinned ? 'Unpin from Domain' : 'Pin to Domain Profile'}</div><div class="option-row__sub">Highlight at the top of your Domain</div></div>
            </button>
            <button type="button" class="option-row" data-opt="audience" role="menuitem">
              <span aria-hidden="true">${icon(post.audienceScope === 'PUBLIC' ? 'lock' : 'globe', 20)}</span>
              <div><div class="option-row__title">${post.audienceScope === 'PUBLIC' ? 'Switch to Residents-only' : 'Make Post Public'}</div><div class="option-row__sub">Enforces who can view and share this post</div></div>
            </button>
            ${post.audienceScope === 'PUBLIC' ? `
              <button type="button" class="option-row" data-opt="echo-toggle" role="menuitem">
                <span aria-hidden="true">${icon('echo', 20)}</span>
                <div><div class="option-row__title">${post.isResonanceEligible ? 'Turn Off Domain Echo' : 'Allow Domain Echo'}</div><div class="option-row__sub">Control external Resonance placements</div></div>
              </button>
            ` : ''}
            <button type="button" class="option-row" data-opt="delete" role="menuitem">
              <span aria-hidden="true">${icon('trash', 20)}</span>
              <div><div class="option-row__title">Delete Post</div><div class="option-row__sub">Permanently remove from your Domain</div></div>
            </button>
          ` : `
            <button type="button" class="option-row" data-opt="hide" role="menuitem">
              <span aria-hidden="true">${icon('hide', 20)}</span>
              <div><div class="option-row__title">Hide Post</div><div class="option-row__sub">Remove from your feed stream</div></div>
            </button>
            <button type="button" class="option-row" data-opt="mute" role="menuitem">
              <span aria-hidden="true">${icon('mute', 20)}</span>
              <div><div class="option-row__title">Mute @${esc(author?.handle || 'domain')}</div><div class="option-row__sub">Silence posts while keeping Resident status</div></div>
            </button>
            <button type="button" class="option-row" data-opt="block" role="menuitem">
              <span aria-hidden="true">${icon('shield', 20)}</span>
              <div><div class="option-row__title">Block Domain</div><div class="option-row__sub">Remove all visibility and Resident link</div></div>
            </button>
            <button type="button" class="option-row" data-opt="report" role="menuitem">
              <span aria-hidden="true">${icon('flag', 20)}</span>
              <div><div class="option-row__title">Report Post</div><div class="option-row__sub">Send to Domane trust &amp; safety review</div></div>
            </button>
          `}
        </div>
      </div>
    </div>
  `;

  mountModalHtml(html);
  const root = getModalRoot();

  root.querySelectorAll('[data-modal-close="1"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target === el || e.currentTarget.tagName === 'BUTTON') closeModal();
    });
  });

  root.querySelectorAll('[data-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const opt = btn.dataset.opt;
      if (opt === 'edit-post') { openEditPostModal(postId); return; }
      if (opt === 'add-to-highlight') { openAddToHighlightModal(postId); return; }
      if (opt === 'resonate') store.resonatePostToOwnDomain(postId);
      else if (opt === 'bookmark') store.toggleBookmark(postId);
      else if (opt === 'copy-link') store.sharePost(postId);
      else if (opt === 'pin') store.togglePinPost(postId);
      else if (opt === 'audience') store.togglePostAudience(postId);
      else if (opt === 'echo-toggle') store.togglePostResonanceEligibility(postId);
      else if (opt === 'delete') store.deletePost(postId);
      else if (opt === 'hide') store.hidePost(postId);
      else if (opt === 'mute') store.muteDomain(post.domainId);
      else if (opt === 'block') store.blockDomain(post.domainId);
      else if (opt === 'report') store.toast('Safety report submitted for review');
      closeModal();
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   EDIT DOMAIN MODAL
   ═══════════════════════════════════════════════════════════════ */

export function openEditDomainModal(initialSection = 'IDENTITY') {
  const me = store.getOwnDomain();
  if (!me) return;

  let section = initialSection;
  let displayName = me.displayName || '';
  let handle = me.handle || '';
  let bio = me.bio || '';
  let category = me.category || 'Photography';
  let region = me.region || '';
  let territories = [...(me.territories || [])];
  let highlights = JSON.parse(JSON.stringify(me.highlights || []));
  let lifeChapters = JSON.parse(JSON.stringify(me.lifeChapters || []));
  let resonancePolicy = me.resonancePolicy || 'APPROVAL_REQUIRED';
  let showRankOnProfile = Boolean(me.showRankOnProfile);

  const render = () => {
    const latestMe = store.getOwnDomain();
    const avatarInputId = 'ed-avatar-file';
    const coverInputId = 'ed-cover-file';

    const html = `
      <div class="modal-backdrop" data-modal-close="1">
        <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="edit-domain-title" aria-describedby="edit-domain-sub">
          <div class="sheet-handle" aria-hidden="true"></div>
          <div class="sheet-header">
            <div>
              <div class="sheet-header__title" id="edit-domain-title">Edit Domain Profile</div>
              <div class="sheet-header__sub" id="edit-domain-sub">@${esc(latestMe.handle)} · Customize identity, territories &amp; chapters</div>
            </div>
            <button type="button" class="icon-action-btn" data-modal-close="1" aria-label="Close edit domain dialog">${icon('close', 18)}</button>
          </div>

          <div class="filter-strip" role="tablist" aria-label="Edit sections" style="border-bottom:1px solid var(--hairline);">
            ${[
              { key: 'IDENTITY', label: 'Identity & Media' },
              { key: 'TERRITORIES', label: 'Territories & Highlights' },
              { key: 'CHAPTERS', label: 'Life Chapters' },
              { key: 'GOVERNANCE', label: 'Governance' },
            ].map((t) => `<button type="button" class="chip-pill ${section === t.key ? 'is-ink-active' : ''}" data-ed-sec="${t.key}" role="tab" aria-selected="${section === t.key}">${esc(t.label)}</button>`).join('')}
          </div>

          <div class="sheet-body" role="tabpanel" aria-label="${esc(section.charAt(0) + section.slice(1).toLowerCase())} section" style="display:flex;flex-direction:column;gap:12px;">
            ${section === 'IDENTITY' ? `
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                ${renderAvatar(latestMe, 48)}
                ${renderFileAttachButton({
                  id: avatarInputId,
                  label: 'Upload avatar',
                  className: 'btn-pill btn-pill--outline btn-pill--sm',
                  iconName: 'camera',
                  iconSize: 14,
                  text: 'Upload Avatar',
                })}
                ${renderFileAttachInput({ id: avatarInputId, accept: 'image/*' })}
                ${latestMe.avatarUri ? `<button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" id="ed-rm-avatar" aria-label="Remove avatar">Remove Avatar</button>` : ''}
                ${renderFileAttachButton({
                  id: coverInputId,
                  label: 'Upload cover',
                  className: 'btn-pill btn-pill--outline btn-pill--sm',
                  iconName: 'camera',
                  iconSize: 14,
                  text: 'Upload Cover',
                })}
                ${renderFileAttachInput({ id: coverInputId, accept: 'image/*' })}
                ${latestMe.coverUri ? `<button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" id="ed-rm-cover" aria-label="Remove cover banner">Remove Cover</button>` : ''}
              </div>
              <div><label class="t-label" for="ed-name">Display Name</label><input type="text" id="ed-name" class="soft-input" value="${esc(displayName)}" aria-label="Display name" /></div>
              <div><label class="t-label" for="ed-handle">Domain Handle</label><input type="text" id="ed-handle" class="soft-input" value="${esc(handle)}" aria-label="Domain handle" /></div>
              <div><label class="t-label" for="ed-region">City / Region</label><input type="text" id="ed-region" class="soft-input" value="${esc(region)}" aria-label="City or region" /></div>
              <div role="group" aria-label="Primary category">
                <label class="t-label">Primary Category</label>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                  ${CATEGORIES.filter((c) => c !== 'All').map((cat) => `<button type="button" class="chip-pill ${category === cat ? 'is-active' : ''}" data-ed-cat="${esc(cat)}" aria-pressed="${category === cat}">${esc(cat)}</button>`).join('')}
                </div>
              </div>
              <div><label class="t-label" for="ed-bio">Bio</label><textarea id="ed-bio" class="soft-textarea" aria-label="Domain bio">${esc(bio)}</textarea></div>
            ` : section === 'TERRITORIES' ? `
              <div role="group" aria-label="Domain territories">
                <div class="t-label" style="margin-bottom:6px;">Domain Territories</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${territories.map((t, idx) => `
                    <span class="chip-pill is-ink-active">
                      <span>${esc(t)}</span>
                      ${territories.length > 1 ? `<button type="button" data-ed-rm-ter="${idx}" aria-label="Remove ${esc(t)} territory" style="margin-left:4px;font-weight:700;">×</button>` : ''}
                    </span>
                  `).join('')}
                </div>
                <div style="display:flex;gap:8px;margin-top:8px;">
                  <label class="sr-only" for="ed-new-ter">New territory name</label>
                  <input type="text" id="ed-new-ter" class="soft-input" placeholder="Add new territory (e.g. Archive)" aria-label="New territory name" />
                  <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" id="ed-add-ter">Add</button>
                </div>
              </div>
              <hr class="divider-line" />
              <div role="group" aria-label="Domain highlights">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                  <span class="t-label">Domain Highlights (${highlights.length})</span>
                </div>
                <p class="t-micro" style="margin-bottom:10px;">Highlights are curated post collections you feature on your profile. Add posts from the ⋯ menu on any post.</p>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  ${highlights.map((h, idx) => {
                    const isLegacy = !Array.isArray(h.postIds) || h.postIds.length === 0;
                    const count = Array.isArray(h.postIds) ? h.postIds.length : (h.itemCount || 0);
                    return `
                      <div style="display:flex;gap:6px;align-items:center;">
                        <label class="sr-only" for="hl-title-${idx}">Highlight ${idx + 1} title</label>
                        <input type="text" class="soft-input" id="hl-title-${idx}" data-hl-title="${idx}" value="${esc(h.title)}" placeholder="Highlight title" aria-label="Highlight ${idx + 1} title" />
                        <span class="t-micro" style="white-space:nowrap;min-width:52px;text-align:right;">${count} ${count === 1 ? 'post' : 'posts'}${isLegacy ? ' (tag)' : ''}</span>
                        <button type="button" class="icon-action-btn" data-hl-rm="${idx}" aria-label="Delete highlight ${idx + 1}">${icon('trash', 16)}</button>
                      </div>
                    `;
                  }).join('')}
                </div>
                <div style="display:flex;gap:8px;margin-top:8px;">
                  <label class="sr-only" for="ed-new-hl">New highlight title</label>
                  <input type="text" id="ed-new-hl" class="soft-input" placeholder="New highlight title" aria-label="New highlight title" />
                  <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" id="ed-add-hl">Add Highlight</button>
                </div>
              </div>
            ` : section === 'CHAPTERS' ? `
              <div role="group" aria-label="Life chapters">
                <div class="t-label">Life Chapters (${lifeChapters.length})</div>
                ${lifeChapters.map((ch, idx) => `
                  <fieldset style="padding:12px;border-radius:var(--radius-sm);background:var(--subtle-fill);border:1px solid var(--hairline);display:flex;flex-direction:column;gap:8px;margin:8px 0;">
                    <legend class="sr-only">Chapter ${idx + 1}</legend>
                    <div style="display:flex;gap:8px;align-items:center;">
                      <label class="sr-only" for="ch-era-${idx}">Chapter ${idx + 1} era</label>
                      <input type="text" class="soft-input" id="ch-era-${idx}" data-ch-era="${idx}" value="${esc(ch.era)}" placeholder="Era (e.g. 2026)" aria-label="Chapter ${idx + 1} era" />
                      <button type="button" class="icon-action-btn" data-ch-rm="${idx}" aria-label="Delete chapter ${idx + 1}">${icon('trash', 16)}</button>
                    </div>
                    <label class="sr-only" for="ch-title-${idx}">Chapter ${idx + 1} title</label>
                    <input type="text" class="soft-input" id="ch-title-${idx}" data-ch-title="${idx}" value="${esc(ch.title)}" placeholder="Chapter title" aria-label="Chapter ${idx + 1} title" />
                    <label class="sr-only" for="ch-sum-${idx}">Chapter ${idx + 1} summary</label>
                    <textarea class="soft-textarea" id="ch-sum-${idx}" style="min-height:68px;" data-ch-sum="${idx}" placeholder="Chapter summary" aria-label="Chapter ${idx + 1} summary">${esc(ch.summary)}</textarea>
                  </fieldset>
                `).join('')}
                <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" id="ed-add-ch" style="align-self:flex-start;">${icon('plus', 14)}<span>Add Life Chapter</span></button>
              </div>
            ` : `
              <div role="radiogroup" aria-label="Resonance Attribution Policy">
                <div class="t-label" style="margin-bottom:8px;">Resonance Attribution Policy</div>
                ${RESONANCE_POLICIES.map((pol) => `
                  <button type="button" class="policy-option ${resonancePolicy === pol.key ? 'is-active' : ''}" data-ed-pol="${pol.key}" role="radio" aria-checked="${resonancePolicy === pol.key}">
                    <div class="t-label">${esc(pol.label)}</div>
                    <div class="t-micro">${esc(pol.description)}</div>
                  </button>
                `).join('')}
              </div>
              <div class="compose-switch-row">
                <div>
                  <div class="t-label" id="ed-rank-label">Show Private Rank Badge on Profile</div>
                  <div class="t-micro">Display ${Number(latestMe.rankPosition) >= 1 ? `#${latestMe.rankPosition}` : '—'} on your cover banner</div>
                </div>
                <button type="button" class="toggle-switch ${showRankOnProfile ? 'is-on' : ''}" id="ed-rank-toggle" role="switch" aria-checked="${showRankOnProfile}" aria-labelledby="ed-rank-label"><span class="toggle-switch__knob"></span></button>
              </div>
            `}
          </div>

          <div class="sheet-footer" style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn-pill btn-pill--outline" data-modal-close="1">Cancel</button>
            <button type="button" class="btn-pill btn-pill--primary" id="ed-save-all">Save Domain</button>
          </div>
        </div>
      </div>
    `;

    mountModalHtml(html);
    const root = getModalRoot();

    const syncInputs = () => {
      const n = document.getElementById('ed-name'); if (n) displayName = n.value;
      const h = document.getElementById('ed-handle'); if (h) handle = h.value;
      const r = document.getElementById('ed-region'); if (r) region = r.value;
      const b = document.getElementById('ed-bio'); if (b) bio = b.value;
      root.querySelectorAll('[data-hl-title]').forEach((inp) => {
        const idx = Number(inp.dataset.hlTitle);
        if (highlights[idx]) highlights[idx].title = inp.value;
      });
      root.querySelectorAll('[data-ch-era]').forEach((inp) => { lifeChapters[Number(inp.dataset.chEra)].era = inp.value; });
      root.querySelectorAll('[data-ch-title]').forEach((inp) => { lifeChapters[Number(inp.dataset.chTitle)].title = inp.value; });
      root.querySelectorAll('[data-ch-sum]').forEach((inp) => { lifeChapters[Number(inp.dataset.chSum)].summary = inp.value; });
    };

    root.querySelectorAll('[data-modal-close="1"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target === el || e.currentTarget.tagName === 'BUTTON') closeModal();
      });
    });
    root.querySelectorAll('[data-ed-sec]').forEach((btn) => {
      btn.addEventListener('click', () => { syncInputs(); section = btn.dataset.edSec; render(); });
    });
    root.querySelectorAll('[data-ed-cat]').forEach((btn) => {
      btn.addEventListener('click', () => { syncInputs(); category = btn.dataset.edCat; render(); });
    });
    document.getElementById('ed-avatar-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try { const dataUrl = await readFileAsResizedDataUrl(file, 320, 0.84); store.updateOwnAvatar(dataUrl); render(); }
      catch { store.toast('Could not load avatar'); }
    });
    document.getElementById('ed-cover-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try { const dataUrl = await readFileAsResizedDataUrl(file, 1080, 0.82); store.updateOwnCover(dataUrl); render(); }
      catch { store.toast('Could not load cover'); }
    });
    document.getElementById('ed-rm-avatar')?.addEventListener('click', () => { store.removeOwnAvatar(); render(); });
    document.getElementById('ed-rm-cover')?.addEventListener('click', () => { store.removeOwnCover(); render(); });
    root.querySelectorAll('[data-ed-rm-ter]').forEach((btn) => {
      btn.addEventListener('click', () => { syncInputs(); territories.splice(Number(btn.dataset.edRmTer), 1); render(); });
    });
    document.getElementById('ed-add-ter')?.addEventListener('click', () => {
      syncInputs();
      const val = document.getElementById('ed-new-ter')?.value.trim();
      if (val && !territories.includes(val)) { territories.push(val); render(); }
    });
    root.querySelectorAll('[data-hl-rm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncInputs();
        const idx = Number(btn.dataset.hlRm);
        const hl = highlights[idx];
        if (!hl) return;
        const exists = (store.getOwnDomain()?.highlights || []).some((h) => h.id === hl.id);
        if (exists) {
          store.deleteHighlight(hl.id);
          highlights = JSON.parse(JSON.stringify(store.getOwnDomain()?.highlights || []));
        } else {
          highlights.splice(idx, 1);
        }
        render();
      });
    });
    document.getElementById('ed-add-hl')?.addEventListener('click', () => {
      syncInputs();
      const title = document.getElementById('ed-new-hl')?.value.trim();
      if (title) {
        const created = store.createHighlight(title, territories[0] || 'Creative');
        if (created) highlights = JSON.parse(JSON.stringify(store.getOwnDomain()?.highlights || []));
        render();
      }
    });
    root.querySelectorAll('[data-ch-rm]').forEach((btn) => {
      btn.addEventListener('click', () => { syncInputs(); lifeChapters.splice(Number(btn.dataset.chRm), 1); render(); });
    });
    document.getElementById('ed-add-ch')?.addEventListener('click', () => {
      syncInputs();
      lifeChapters.unshift({ id: uid('lc'), era: '2026 · New', title: 'Untitled Chapter', postCount: 0, summary: 'Describe this era in your Domain.' });
      render();
    });
    root.querySelectorAll('[data-ed-pol]').forEach((btn) => {
      btn.addEventListener('click', () => { resonancePolicy = btn.dataset.edPol; render(); });
    });
    document.getElementById('ed-rank-toggle')?.addEventListener('click', () => { showRankOnProfile = !showRankOnProfile; render(); });
    document.getElementById('ed-save-all')?.addEventListener('click', () => {
      syncInputs();
      store.updateOwnDomainFull({
        displayName, handle, bio, category, region, territories,
        highlights: highlights.filter((h) => (h.title || '').trim()),
        lifeChapters: lifeChapters.filter((c) => (c.title || '').trim()),
        showRankOnProfile, resonancePolicy,
      });
      closeModal();
    });
  };

  render();
}

/* ═══════════════════════════════════════════════════════════════
   DOMAIN OPTIONS MODAL
   ═══════════════════════════════════════════════════════════════ */

export function openDomainOptionsModal(domainId) {
  const dom = store.getDomainById(domainId);
  if (!dom) return;
  const isOwn = dom.id === CURRENT_USER_DOMAIN_ID;

  const html = `
    <div class="modal-backdrop" data-modal-close="1">
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="domain-options-title" aria-describedby="domain-options-sub">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="sheet-header">
          <div>
            <div class="sheet-header__title" id="domain-options-title">${isOwn ? 'Domain Edit Menu' : 'Domain Options'}</div>
            <div class="sheet-header__sub" id="domain-options-sub">@${esc(dom.handle)} · ${esc(dom.category)}</div>
          </div>
          <button type="button" class="icon-action-btn" data-modal-close="1" aria-label="Close domain options dialog">${icon('close', 18)}</button>
        </div>
        <div class="sheet-body" role="menu" aria-label="Domain actions" style="padding:6px 0 12px;">
          ${isOwn ? `
            <button type="button" class="option-row option-row--accent" data-dopt="edit-identity" role="menuitem"><span aria-hidden="true">${icon('settings', 20)}</span><div><div class="option-row__title">Edit Domain Identity &amp; Bio</div><div class="option-row__sub">Name, @handle, category, region, avatar &amp; cover</div></div></button>
            <button type="button" class="option-row" data-dopt="edit-territories" role="menuitem"><span aria-hidden="true">${icon('pin', 20)}</span><div><div class="option-row__title">Edit Territories &amp; Highlights</div><div class="option-row__sub">Organize Domain tabs and curated collections</div></div></button>
            <button type="button" class="option-row" data-dopt="edit-chapters" role="menuitem"><span aria-hidden="true">${icon('story', 20)}</span><div><div class="option-row__title">Edit Life Chapters</div><div class="option-row__sub">Manage era milestones inside your Passport</div></div></button>
            <button type="button" class="option-row" data-dopt="edit-governance" role="menuitem"><span aria-hidden="true">${icon('shield', 20)}</span><div><div class="option-row__title">Edit Resonance &amp; Rank Privacy</div><div class="option-row__sub">Placement approval rules and rank visibility</div></div></button>
            <a href="studio.html" class="option-row" role="menuitem"><span aria-hidden="true">${icon('studio', 20)}</span><div><div class="option-row__title">Open Creator Studio</div><div class="option-row__sub">Manage analytics, Library posts, and DGI</div></div></a>
            <a href="saved.html" class="option-row" role="menuitem"><span aria-hidden="true">${icon('bookmark', 20)}</span><div><div class="option-row__title">Saved Bookmarks</div><div class="option-row__sub">View your bookmarked Domain dispatches</div></div></a>
            <a href="residents.html" class="option-row" role="menuitem"><span aria-hidden="true">${icon('users', 20)}</span><div><div class="option-row__title">Residents Directory</div><div class="option-row__sub">Manage joined Domains and Residents</div></div></a>
          ` : `
            <button type="button" class="option-row option-row--accent" data-dopt="message" role="menuitem"><span aria-hidden="true">${icon('messages', 20)}</span><div><div class="option-row__title">Message @${esc(dom.handle)}</div><div class="option-row__sub">Open direct conversation</div></div></button>
            <button type="button" class="option-row" data-dopt="mute" role="menuitem"><span aria-hidden="true">${icon('mute', 20)}</span><div><div class="option-row__title">${dom.isMuted ? 'Unmute Domain' : 'Mute Domain'}</div><div class="option-row__sub">Hide posts from Home feed while keeping Resident status</div></div></button>
            <button type="button" class="option-row" data-dopt="block" role="menuitem"><span aria-hidden="true">${icon('shield', 20)}</span><div><div class="option-row__title">${dom.isBlocked ? 'Unblock Domain' : 'Block Domain'}</div><div class="option-row__sub">Remove all visibility and Resident link</div></div></button>
            <button type="button" class="option-row" data-dopt="report" role="menuitem"><span aria-hidden="true">${icon('flag', 20)}</span><div><div class="option-row__title">Report Domain</div><div class="option-row__sub">Submit to Domane trust &amp; safety review</div></div></button>
          `}
          <button type="button" class="option-row" data-dopt="copy-url" role="menuitem"><span aria-hidden="true">${icon('link', 20)}</span><div><div class="option-row__title">Copy Domain Link</div><div class="option-row__sub">Share @${esc(dom.handle)} on Domane</div></div></button>
        </div>
      </div>
    </div>
  `;

  mountModalHtml(html);
  const root = getModalRoot();

  root.querySelectorAll('[data-modal-close="1"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target === el || e.currentTarget.tagName === 'BUTTON') closeModal();
    });
  });

  root.querySelectorAll('[data-dopt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.dopt;
      if (act === 'edit-identity') return openEditDomainModal('IDENTITY');
      if (act === 'edit-territories') return openEditDomainModal('TERRITORIES');
      if (act === 'edit-chapters') return openEditDomainModal('CHAPTERS');
      if (act === 'edit-governance') return openEditDomainModal('GOVERNANCE');
      if (act === 'message') {
        const tid = store.openOrCreateThreadForDomain(dom.id);
        window.location.href = tid ? `messages.html?thread=${encodeURIComponent(tid)}` : 'messages.html';
        return;
      }
      if (act === 'mute') { if (dom.isMuted) store.unmuteDomain(dom.id); else store.muteDomain(dom.id); }
      else if (act === 'block') { if (dom.isBlocked) store.unblockDomain(dom.id); else store.blockDomain(dom.id); }
      else if (act === 'report') store.toast('Domain flagged for safety review');
      else if (act === 'copy-url') {
        const url = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}profile.html?id=${encodeURIComponent(dom.id)}`;
        navigator.clipboard?.writeText(url).catch(() => {});
        store.toast(`Copied @${dom.handle} link`);
      }
      closeModal();
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   EDIT STORY MODAL
   ═══════════════════════════════════════════════════════════════ */

export function openEditStoryModal(storyId) {
  const initial = store.getState().stories.find((s) => s.id === storyId);
  if (!initial || initial.domainId !== CURRENT_USER_DOMAIN_ID) return;

  let headline = initial.headline || '';
  let caption = initial.caption || '';
  let audienceScope = initial.audienceScope || 'PUBLIC';
  let pollQuestion = initial.pollQuestion || '';
  let pollOptionA = initial.pollOptionA || '';
  let pollOptionB = initial.pollOptionB || '';
  let pollExtra = Array.isArray(initial.pollExtra) ? [...initial.pollExtra] : [];

  const render = () => {
    const html = `
      <div class="modal-backdrop" data-modal-close="1">
        <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="edit-story-title" aria-describedby="edit-story-sub">
          <div class="sheet-handle" aria-hidden="true"></div>
          <div class="sheet-header">
            <div>
              <div class="sheet-header__title" id="edit-story-title">Edit 24h Status</div>
              <div class="sheet-header__sub" id="edit-story-sub">Update headline, audience, or live poll</div>
            </div>
            <button type="button" class="icon-action-btn" data-modal-close="1" aria-label="Close edit status dialog">${icon('close', 18)}</button>
          </div>
          <div class="sheet-body" style="display:flex;flex-direction:column;gap:10px;">
            <div role="group" aria-label="Status audience" style="display:flex;gap:8px;">
              <button type="button" class="chip-pill ${audienceScope === 'PUBLIC' ? 'is-active' : ''}" data-es-aud="PUBLIC" aria-pressed="${audienceScope === 'PUBLIC'}">Public</button>
              <button type="button" class="chip-pill ${audienceScope === 'RESIDENTS_ONLY' ? 'is-active' : ''}" data-es-aud="RESIDENTS_ONLY" aria-pressed="${audienceScope === 'RESIDENTS_ONLY'}">Residents-only</button>
            </div>
            <label class="sr-only" for="es-head">Status headline</label>
            <input type="text" id="es-head" class="soft-input" value="${esc(headline)}" placeholder="Status headline" aria-label="Status headline" />
            <label class="sr-only" for="es-cap">Status caption</label>
            <textarea id="es-cap" class="soft-textarea" placeholder="Caption" aria-label="Status caption">${esc(caption)}</textarea>
            <label class="sr-only" for="es-pq">Optional poll question</label>
            <input type="text" id="es-pq" class="soft-input" value="${esc(pollQuestion)}" placeholder="Optional poll question" aria-label="Optional poll question" />
            <div class="poll-editor">
              <div class="poll-editor__row"><label class="sr-only" for="es-pa">Poll option A</label>
                <input type="text" id="es-pa" class="soft-input" maxlength="60" value="${esc(pollOptionA)}" placeholder="Option A" aria-label="Poll option A" /></div>
              <div class="poll-editor__row"><label class="sr-only" for="es-pb">Poll option B</label>
                <input type="text" id="es-pb" class="soft-input" maxlength="60" value="${esc(pollOptionB)}" placeholder="Option B" aria-label="Poll option B" /></div>
              ${pollExtra.map((val, i) => `
                <div class="poll-editor__row">
                  <label class="sr-only" for="es-px-${i}">Poll option ${i + 3}</label>
                  <input type="text" id="es-px-${i}" class="soft-input" data-es-extra="${i}" maxlength="60" value="${esc(val)}" placeholder="Option ${i + 3} (optional)" aria-label="Poll option ${i + 3}" />
                  <button type="button" class="poll-editor__remove" data-es-extra-rm="${i}" aria-label="Remove option ${i + 3}">${icon('close', 14)}</button>
                </div>`).join('')}
              <div class="poll-editor__foot">
                <button type="button" class="chip-pill poll-editor__add" id="es-add-opt" ${pollExtra.length >= 4 ? 'disabled' : ''} aria-label="Add another poll option">+ Add option</button>
                <span class="t-micro">${2 + pollExtra.length} of 6</span>
              </div>
            </div>
          </div>
          <div class="sheet-footer" style="display:flex;justify-content:space-between;gap:8px;">
            <button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" id="es-del-btn" aria-label="Delete this status">Delete Status</button>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn-pill btn-pill--outline" data-modal-close="1">Cancel</button>
              <button type="button" class="btn-pill btn-pill--primary" id="es-save-btn">Save</button>
            </div>
          </div>
        </div>
      </div>
    `;

    mountModalHtml(html);
    const root = getModalRoot();

    const sync = () => {
      headline = document.getElementById('es-head')?.value || '';
      caption = document.getElementById('es-cap')?.value || '';
      pollQuestion = document.getElementById('es-pq')?.value || '';
      pollOptionA = document.getElementById('es-pa')?.value || '';
      pollOptionB = document.getElementById('es-pb')?.value || '';
      root.querySelectorAll('[data-es-extra]').forEach((el) => { pollExtra[Number(el.dataset.esExtra)] = el.value; });
    };

    root.querySelectorAll('[data-modal-close="1"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target === el || e.currentTarget.tagName === 'BUTTON') closeModal();
      });
    });
    root.querySelectorAll('[data-es-aud]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sync();
        audienceScope = btn.dataset.esAud;
        announce(`Status audience set to ${audienceScope === 'PUBLIC' ? 'Public' : 'Residents-only'}`);
        render();
      });
    });
    document.getElementById('es-add-opt')?.addEventListener('click', () => {
      sync();
      if (pollExtra.length >= 4) return;
      pollExtra.push('');
      render();
      document.getElementById(`es-px-${pollExtra.length - 1}`)?.focus();
    });
    root.querySelectorAll('[data-es-extra-rm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sync();
        pollExtra.splice(Number(btn.dataset.esExtraRm), 1);
        render();
      });
    });
    document.getElementById('es-del-btn')?.addEventListener('click', () => { store.deleteStory(storyId); closeModal(); });
    document.getElementById('es-save-btn')?.addEventListener('click', () => {
      sync();
      store.editStory(storyId, { headline, caption, audienceScope, pollQuestion, pollOptionA, pollOptionB, pollExtra });
      closeModal();
    });
  };

  render();
}

/* ═══════════════════════════════════════════════════════════════
   STORY VIEWER MODAL
   ═══════════════════════════════════════════════════════════════ */

export function openStoryViewerModal(storyId, initialPanelIdx = 0) {
  clearStoryTimer();

  const initialState = store.getState();
  const initialStory = initialState.stories.find((s) => s.id === storyId);
  if (!initialStory) { closeModal(); return; }

  const initialDom = store.getDomainById(initialStory.domainId);
  const canView = initialStory.audienceScope !== 'RESIDENTS_ONLY'
    || Boolean(initialDom?.isOwnDomain)
    || Boolean(initialDom?.isCurrentUserResident);
  if (!canView) {
    store.toast('This status is only visible to Residents');
    closeModal();
    return;
  }

  const isOwner = initialStory.domainId === CURRENT_USER_DOMAIN_ID;
  if (!isOwner) store.markStoryViewed(storyId);

  const orderedStories = store.getState().stories.filter((s) => {
    const d = store.getDomainById(s.domainId);
    if (!d || d.isBlocked) return false;
    if (s.archivedAt) return false;
    if (s.expiresAt && s.expiresAt <= Date.now()) return false;
    if (store.isStoryMutedByDomain(s.domainId) && !d.isOwnDomain) return false;
    return s.audienceScope === 'PUBLIC' || d.isOwnDomain || d.isCurrentUserResident;
  }).sort((a, b) => (b.domainId === CURRENT_USER_DOMAIN_ID ? 1 : 0) - (a.domainId === CURRENT_USER_DOMAIN_ID ? 1 : 0));
  const currentIdx = orderedStories.findIndex((s) => s.id === storyId);
  const nextStoryId = currentIdx >= 0 && currentIdx < orderedStories.length - 1
    ? orderedStories[currentIdx + 1].id
    : null;
  const prevStoryId = currentIdx > 0 ? orderedStories[currentIdx - 1].id : null;

  const getPanels = (story) => {
    if (Array.isArray(story.panels) && story.panels.length) return story.panels;
    return [{ headline: story.headline, caption: story.caption, media: story.media || null }];
  };

  const initialPanelCount = Math.max(1, getPanels(initialStory).length);
  let currentPanelIdx = Math.max(0, Math.min(initialPanelIdx, initialPanelCount - 1));
  let paused = false;
  let showViewerList = false;
  let wasHold = false;
  let wasSwipe = false;
  let holdStart = 0;

  const advanceDuration = 6000;

  const scheduleAdvance = () => {
    clearStoryTimer();
    if (prefersReducedMotion() || paused) return;
    activeStoryTimer = setTimeout(advance, advanceDuration);
  };

  const advance = () => {
    const cur = store.getState().stories.find((s) => s.id === storyId);
    if (!cur) { closeModal(); return; }
    const panels = getPanels(cur);
    if (currentPanelIdx < panels.length - 1) {
      currentPanelIdx += 1;
      render();
    } else if (nextStoryId) {
      openStoryViewerModal(nextStoryId, 0);
    } else {
      closeModal();
    }
  };

  const retreat = () => {
    if (currentPanelIdx > 0) {
      currentPanelIdx -= 1;
      render();
    } else if (prevStoryId) {
      openStoryViewerModal(prevStoryId, 0);
    }
  };

  const render = () => {
    const currentStory = store.getState().stories.find((s) => s.id === storyId);
    if (!currentStory) { closeModal(); return; }

    const panels = getPanels(currentStory);
    const panelCount = Math.max(1, panels.length);
    if (currentPanelIdx >= panelCount) currentPanelIdx = panelCount - 1;
    const panel = panels[currentPanelIdx];

    const dom = store.getDomainById(currentStory.domainId) || store.getOwnDomain();
    const isOwn = currentStory.domainId === CURRENT_USER_DOMAIN_ID;
    const isPrivate = currentStory.audienceScope === 'RESIDENTS_ONLY';

    const reactions = currentStory.reactions || {};
    const viewers = Array.isArray(currentStory.viewers) ? currentStory.viewers : [];

    const showPoll = currentPanelIdx === 0 && Boolean(currentStory.pollQuestion);
    const pollLabels = [currentStory.pollOptionA, currentStory.pollOptionB, ...(currentStory.pollExtra || [])].filter(Boolean);
    const pollVotes = [currentStory.pollVotesA || 0, currentStory.pollVotesB || 0, ...(currentStory.pollVotesExtra || [])].slice(0, pollLabels.length);
    const totalVotes = pollVotes.reduce((a, b) => a + b, 0);
    const pollPct = pollVotes.map((v) => (totalVotes ? Math.round((v / totalVotes) * 100) : 0));

    const viewerRows = viewers.map((vid) => store.getDomainById(vid)).filter(Boolean);

    const html = `
      <div class="story-viewer" role="dialog" aria-modal="true" aria-labelledby="story-viewer-title" aria-describedby="story-viewer-meta">
        <div class="story-viewer__inner">
          <div class="story-progress" role="progressbar" aria-valuemin="1" aria-valuemax="${panelCount}" aria-valuenow="${currentPanelIdx + 1}" aria-label="Story panel ${currentPanelIdx + 1} of ${panelCount}">
            ${Array.from({ length: panelCount }, (_, i) => `
              <div class="story-progress__segment ${i < currentPanelIdx ? 'is-done' : ''} ${i === currentPanelIdx ? 'is-active' : ''}" aria-hidden="true">
                <div class="story-progress__fill"></div>
              </div>
            `).join('')}
          </div>

          <div class="story-viewer__header">
            ${renderAvatar(dom, 36)}
            <div style="flex:1;min-width:0;">
              <div class="story-viewer__name" id="story-viewer-title">
                <span>${esc(dom.displayName)}</span>
                ${renderVerifiedBadge(dom.isVerified)}
              </div>
              <div class="story-viewer__meta" id="story-viewer-meta">
                @${esc(dom.handle)} · ${esc(currentStory.createdAtLabel)} · ${esc(currentStory.expiresInLabel)}
              </div>
            </div>
            <span class="audience-pill ${isPrivate ? 'audience-pill--residents' : 'audience-pill--public'}">
              ${isPrivate ? 'Residents' : 'Public'}
            </span>
            ${isOwn ? `<button type="button" class="story-viewer__edit-btn" id="story-edit-btn" aria-label="Edit this status">Edit</button>` : ''}
            <button type="button" class="story-viewer__close-btn" id="story-close-btn" aria-label="Close story viewer">${icon('close', 20)}</button>
          </div>

          <div class="story-viewer__stage" id="story-stage">
            ${panel.media?.src ? `
              <div class="story-viewer__media" style="--story-aspect: ${panel.media.aspectRatio || '3 / 4'};">
                <img src="${esc(panel.media.src)}" alt="${esc(panel.media.alt || panel.headline || 'Status media')}" />
              </div>
            ` : `
              <div class="story-viewer__media story-viewer__media--text" ${currentStory.bg ? `style="background:${esc(currentStory.bg)}"` : ''}>
                <div class="story-viewer__text-panel">
                  <div class="story-viewer__text-kicker">TEXT STATUS · 24H</div>
                  <h2 class="story-viewer__text-headline">${esc(panel.headline)}</h2>
                  ${panel.caption ? `<p class="story-viewer__text-caption">${esc(panel.caption)}</p>` : ''}
                </div>
              </div>
            `}

            ${panel.media?.src ? `
              <div class="story-viewer__overlay">
                <h2 class="story-viewer__headline">${esc(panel.headline)}</h2>
                ${panel.caption ? `<p class="story-viewer__caption">${esc(panel.caption)}</p>` : ''}
              </div>
            ` : ''}

            <button type="button" class="story-viewer__tap story-viewer__tap--left" data-st-tap="left" aria-label="Previous panel"></button>
            <button type="button" class="story-viewer__tap story-viewer__tap--right" data-st-tap="right" aria-label="Next panel"></button>

            ${showPoll ? `
              <div class="story-viewer__poll" role="radiogroup" aria-label="Status poll">
                <div class="story-viewer__poll-question">${esc(currentStory.pollQuestion)}</div>
                ${pollLabels.map((lab, idx) => `
                <button type="button" class="story-poll-btn ${currentStory.userPollChoice === idx ? 'is-selected' : ''}" data-st-vote="${idx}" role="radio" aria-checked="${currentStory.userPollChoice === idx}">
                  <span>${esc(lab)}</span>
                  <span class="t-num" aria-hidden="true">${pollPct[idx]}%</span>
                </button>`).join('')}
              </div>
            ` : ''}
          </div>

          ${isOwn ? `
            <div class="story-viewer__footer story-viewer__footer--owner">
              <button type="button" class="story-viewer__viewers-btn" id="story-viewers-btn" aria-label="View list of ${viewers.length} ${viewers.length === 1 ? 'viewer' : 'viewers'}">
                ${icon('views', 16)}
                <span>${viewers.length} ${viewers.length === 1 ? 'viewer' : 'viewers'}</span>
              </button>
              ${Object.keys(reactions).length ? `
                <div class="story-viewer__reaction-summary" aria-live="polite" aria-label="Reactions to this status">
                  ${Object.entries(reactions).map(([k, v]) => `<span class="story-reaction-chip" aria-label="${esc(REACTION_LABELS[k] || k)}: ${v}">${esc(REACTION_LABELS[k] || k)} ${v}</span>`).join('')}
                </div>
              ` : ''}
            </div>
          ` : `
            <div class="story-viewer__footer">
              <div class="story-viewer__reactions" role="group" aria-label="React to this status">
                ${REACTION_TYPES.map((rt) => `
                  <button type="button" class="story-reaction-btn" data-st-react="${rt.key}" aria-label="React with ${rt.label}">
                    ${esc(rt.label)}
                  </button>
                `).join('')}
              </div>
              <form class="story-viewer__reply" id="story-reply-form">
                <label class="sr-only" for="story-reply-input">Reply to @${esc(dom.handle)}</label>
                <input type="text" class="story-viewer__reply-input" id="story-reply-input" placeholder="Reply to @${esc(dom.handle)}..." autocomplete="off" maxlength="200" enterkeyhint="send" aria-label="Reply to ${esc(dom.displayName)}" />
                <button type="submit" class="story-viewer__reply-send" aria-label="Send reply">${icon('send', 16)}</button>
              </form>
            </div>
          `}

          ${showViewerList ? `
            <div class="story-viewer__viewer-sheet" id="story-viewer-sheet" role="region" aria-labelledby="viewer-list-title">
              <div class="story-viewer__viewer-head">
                <div>
                  <div class="story-viewer__viewer-title" id="viewer-list-title">Viewers</div>
                  <div class="story-viewer__viewer-sub">${viewers.length} ${viewers.length === 1 ? 'person' : 'people'} viewed this status</div>
                </div>
                <button type="button" class="story-viewer__viewer-close" id="story-viewer-close-btn" aria-label="Close viewers list">${icon('close', 18)}</button>
              </div>
              <div class="story-viewer__viewer-body">
                ${viewerRows.length
                  ? viewerRows.map((v) => `
                      <a href="profile.html?id=${encodeURIComponent(v.id)}" class="story-viewer__viewer-row" aria-label="View ${esc(v.displayName)}'s profile">
                        ${renderAvatar(v, 36)}
                        <div style="flex:1;min-width:0;">
                          <div class="story-viewer__viewer-name"><span>${esc(v.displayName)}</span>${renderVerifiedBadge(v.isVerified)}</div>
                          <div class="story-viewer__viewer-handle">@${esc(v.handle)}</div>
                        </div>
                      </a>
                    `).join('')
                  : `<div class="story-viewer__viewer-empty">${icon('views', 24)}<p>No viewers yet</p></div>`}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    mountModalHtml(html);
    const root = getModalRoot();

    document.getElementById('story-close-btn')?.addEventListener('click', () => { clearStoryTimer(); closeModal(); });
    document.getElementById('story-edit-btn')?.addEventListener('click', () => { clearStoryTimer(); openEditStoryModal(storyId); });
    document.getElementById('story-viewers-btn')?.addEventListener('click', () => {
      showViewerList = true;
      render();
      announce(`Viewer list opened, ${viewers.length} ${viewers.length === 1 ? 'person' : 'people'}`);
    });
    document.getElementById('story-viewer-close-btn')?.addEventListener('click', () => {
      showViewerList = false;
      render();
    });

    root.querySelectorAll('[data-st-tap]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (wasHold) { e.preventDefault(); wasHold = false; return; }
        if (wasSwipe) { e.preventDefault(); wasSwipe = false; return; }
        clearStoryTimer();
        if (btn.dataset.stTap === 'left') retreat();
        else advance();
      });
    });

    const storyDialog = root.querySelector('.story-viewer');
    const keyHandler = (e) => {
      if (showViewerList) return;
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        clearStoryTimer();
        retreat();
        announce(`Panel ${currentPanelIdx} of ${panels.length}`, { delay: 30 });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        clearStoryTimer();
        advance();
      } else if (e.key === ' ') {
        if (e.target.closest('button, a[href], [role="button"], [tabindex="0"]')) return;
        e.preventDefault();
        paused = !paused;
        if (paused) {
          clearStoryTimer();
          announce('Story paused');
        } else {
          scheduleAdvance();
          announce('Story resumed');
        }
      }
    };
    storyDialog?.addEventListener('keydown', keyHandler);

    const stage = root.querySelector('#story-stage');
    const innerEl = root.querySelector('.story-viewer__inner');
    let startY = 0;
    let startX = 0;
    let swipeTracking = false;
    let swipeDeltaY = 0;

    if (stage && innerEl && !showViewerList) {
      stage.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button:not([data-st-tap])')) return;
        holdStart = Date.now();
        wasHold = false;
        wasSwipe = false;
        paused = true;
        clearStoryTimer();
        startY = e.clientY;
        startX = e.clientX;
        swipeDeltaY = 0;
        swipeTracking = true;
      });

      stage.addEventListener('pointermove', (e) => {
        if (!swipeTracking) return;
        const dy = e.clientY - startY;
        const dx = Math.abs(e.clientX - startX);
        if (dy > 20 && dy > dx) {
          wasSwipe = true;
          paused = true;
          swipeDeltaY = dy;
          innerEl.style.transition = 'none';
          innerEl.style.transform = `translateY(${dy}px) scale(${Math.max(0.9, 1 - dy / 1200)})`;
          innerEl.style.opacity = String(Math.max(0.4, 1 - dy / 400));
        }
      });

      const endPointer = () => {
        if (!swipeTracking) return;
        swipeTracking = false;
        const heldFor = holdStart ? Date.now() - holdStart : 0;
        holdStart = 0;

        if (wasSwipe) {
          if (swipeDeltaY > 100) {
            haptic('light');
            innerEl.style.transition = 'transform 220ms cubic-bezier(0.22,1,0.36,1), opacity 220ms cubic-bezier(0.22,1,0.36,1)';
            innerEl.style.transform = 'translateY(100%)';
            innerEl.style.opacity = '0';
            setTimeout(closeModal, 200);
            return;
          }
          innerEl.style.transition = 'transform 260ms cubic-bezier(0.22,1,0.36,1), opacity 260ms cubic-bezier(0.22,1,0.36,1)';
          innerEl.style.transform = '';
          innerEl.style.opacity = '';
          setTimeout(() => { innerEl.style.transition = ''; }, 280);
        } else if (heldFor > 300) {
          wasHold = true;
        }

        paused = false;
        scheduleAdvance();
      };

      stage.addEventListener('pointerup', endPointer);
      stage.addEventListener('pointercancel', endPointer);
    }

    root.querySelectorAll('[data-st-vote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearStoryTimer();
        store.voteStoryPoll(storyId, Number(btn.dataset.stVote));
        announce('Vote recorded');
        render();
      });
    });

    root.querySelectorAll('[data-st-react]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.reactToStory(storyId, btn.dataset.stReact);
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
        announce(`Reacted with ${REACTION_LABELS[btn.dataset.stReact] || btn.dataset.stReact}`);
      });
    });

    document.getElementById('story-reply-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('story-reply-input');
      const val = input?.value.trim() || '';
      if (!val) return;
      store.replyToStory(storyId, val);
      if (input) input.value = '';
      announce('Reply sent');
    });

    if (stage && !showViewerList) {
      let edgeStartX = 0;
      let edgeStartY = 0;
      let edgeDir = null;

      const onTouchStart = (e) => {
        if (e.touches.length !== 1) return;
        const x = e.touches[0].clientX;
        const w = window.innerWidth;
        if (x < 30) edgeDir = 'left';
        else if (x > w - 30) edgeDir = 'right';
        else { edgeDir = null; return; }
        edgeStartX = x;
        edgeStartY = e.touches[0].clientY;
      };

      const onTouchEnd = (e) => {
        if (!edgeDir) return;
        const touch = e.changedTouches[0];
        if (!touch) { edgeDir = null; return; }
        const dx = touch.clientX - edgeStartX;
        const dy = touch.clientY - edgeStartY;
        if (Math.abs(dy) > Math.abs(dx)) { edgeDir = null; return; }
        if (edgeDir === 'left' && dx >= 80) {
          clearStoryTimer();
          retreat();
        } else if (edgeDir === 'right' && dx <= -80) {
          clearStoryTimer();
          advance();
        }
        edgeDir = null;
      };

      stage.addEventListener('touchstart', onTouchStart, { passive: true });
      stage.addEventListener('touchend', onTouchEnd);
    }

    scheduleAdvance();
  };

  render();
}

/* ═══════════════════════════════════════════════════════════════
   QUICK COMPOSE MODAL — uses composerCore (Phase 7.9)
   ═══════════════════════════════════════════════════════════════ */

export function openQuickComposeModal(onPublished = null) {
  const state = createPostComposerState();

  const render = () => {
    const html = `
      <div class="modal-backdrop" data-modal-close="1">
        <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="quick-compose-title" aria-describedby="quick-compose-sub">
          <div class="sheet-handle" aria-hidden="true"></div>
          <div class="sheet-header">
            <div>
              <div class="sheet-header__title" id="quick-compose-title">Publish to Your Domain</div>
              <div class="sheet-header__sub" id="quick-compose-sub">Quick post — for the full studio composer, use compose.html</div>
            </div>
            <button type="button" class="icon-action-btn" data-modal-close="1" aria-label="Close publish dialog">${icon('close', 18)}</button>
          </div>

          <div class="sheet-body" style="display:flex;flex-direction:column;gap:12px;">
            ${renderPostComposerFields(state, { idPrefix: 'qc' })}
          </div>

          <div class="sheet-footer" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <a href="compose.html" class="btn-pill btn-pill--outline btn-pill--sm">Full Composer</a>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn-pill btn-pill--outline" data-modal-close="1">Cancel</button>
              <button type="button" class="btn-pill btn-pill--primary" id="qc-publish-btn">Publish</button>
            </div>
          </div>
        </div>
      </div>
    `;

    mountModalHtml(html);
    const root = getModalRoot();

    /* Close buttons */
    root.querySelectorAll('[data-modal-close="1"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target === el || e.currentTarget.tagName === 'BUTTON') closeModal();
      });
    });

    /* Bind shared composer fields (audience, territory, caption, photos,
       alt text, editorial frame, poll, resonance toggle) */
    bindPostComposerFields(root, state, {
      idPrefix: 'qc',
      onMutate: () => {
        /* Re-render the modal so conditional blocks (frame, poll, photos)
           reflect the current state. State is preserved on the same object. */
        render();
      },
    });

    /* Publish */
    document.getElementById('qc-publish-btn')?.addEventListener('click', () => {
      if (!isPostComposerValid(state)) {
        store.toast('Write a post or attach media first');
        return;
      }
      const payload = buildPublishPayload(state);
      const created = store.publishPost({ ...payload, publicationState: 'PUBLISHED' });
      if (created) {
        closeModal();
        if (onPublished) onPublished(created);
      }
    });
  };

  render();
}

/* ═══════════════════════════════════════════════════════════════
   SHARE MODAL
   ═══════════════════════════════════════════════════════════════ */

function postShareUrl(postId) {
  return `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}post.html?id=${encodeURIComponent(postId)}`;
}

export function openShareModal(postId) {
  const post = store.getPostById(postId);
  if (!post) return;
  if (post.audienceScope === 'RESIDENTS_ONLY') {
    store.toast('Residents-only posts stay private inside the Domain');
    return;
  }
  const author = store.getDomainById(post.domainId);
  const isOwnPost = post.domainId === CURRENT_USER_DOMAIN_ID;
  const url = postShareUrl(postId);
  const text = `${(post.body || 'A dispatch').slice(0, 80)} — @${author?.handle || 'domane'} on Domane`;
  const enc = encodeURIComponent;

  const canResonate =
    !isOwnPost &&
    post.audienceScope === 'PUBLIC' &&
    post.isResonanceEligible;

  const options = [
    ...(canResonate
      ? [{ k: 'domain', t: 'Share to my Domain', s: 'Resonate with full attribution', i: 'users' }]
      : []),
    { k: 'copy', t: 'Copy link', s: 'Public Domane link', i: 'share' },
    { k: 'message', t: 'Send in Messages', s: 'Share with a Resident or Domain', i: 'messages' },
    ...(navigator.share ? [{ k: 'native', t: 'More options…', s: 'Use your device share sheet', i: 'share' }] : []),
    { k: 'whatsapp', t: 'WhatsApp', s: 'Open in WhatsApp', i: 'messages', href: `https://wa.me/?text=${enc(`${text} ${url}`)}` },
    { k: 'x', t: 'X (Twitter)', s: 'Post a link', i: 'share', href: `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}` },
    { k: 'telegram', t: 'Telegram', s: 'Send via Telegram', i: 'messages', href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
    { k: 'email', t: 'Email', s: 'Compose an email', i: 'messages', href: `mailto:?subject=${enc(`@${author?.handle || 'domane'} on Domane`)}&body=${enc(`${text}\n${url}`)}` },
  ];

  const html = `
    <div class="modal-backdrop" data-modal-close="1">
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="sheet-header">
          <div><div class="sheet-header__title" id="share-title">Share post</div>
          <div class="sheet-header__sub">@${esc(author?.handle || 'domain')} · Public</div></div>
          <button type="button" class="icon-action-btn" data-modal-close="1" aria-label="Close share dialog">${icon('close', 18)}</button>
        </div>
        <div class="sheet-body" role="menu" style="padding:6px 0 12px;">
          ${options.map((o) => `
            <${o.href ? `a href="${o.href}" target="_blank" rel="noopener noreferrer"` : 'button type="button"'} class="option-row ${o.k === 'domain' ? 'option-row--accent' : ''}" data-share="${o.k}" role="menuitem">
              <span aria-hidden="true">${icon(o.i, 20)}</span>
              <div><div class="option-row__title">${esc(o.t)}</div><div class="option-row__sub">${esc(o.s)}</div></div>
            </${o.href ? 'a' : 'button'}>`).join('')}
        </div>
      </div>
    </div>`;

  mountModalHtml(html);
  const root = getModalRoot();
  root.querySelectorAll('[data-modal-close="1"]').forEach((el) => {
    el.addEventListener('click', (e) => { if (e.target === el || e.currentTarget.tagName === 'BUTTON') closeModal(); });
  });
  root.querySelectorAll('[data-share]').forEach((el) => {
    el.addEventListener('click', async () => {
      const k = el.dataset.share;
      if (k === 'domain') { store.resonatePostToOwnDomain(postId); closeModal(); return; }
      if (k === 'copy') { store.sharePost(postId); closeModal(); return; }
      if (k === 'message') { closeModal(); window.location.href = `messages.html?share=${encodeURIComponent(postId)}`; return; }
      if (k === 'native') {
        try { await navigator.share({ title: 'Domane', text, url }); store.sharePost(postId); } catch {}
        closeModal(); return;
      }
      store.recordShareOnly?.(postId);
      closeModal();
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   PHOTO VIEWER MODAL
   ═══════════════════════════════════════════════════════════════ */

export function openPhotoViewerModal(postId, startIndex = 0) {
  const post = store.getPostById(postId);
  const images = getPostImages(post);
  if (!post || !images.length) return;
  const author = store.getDomainById(post.domainId);
  const count = images.length;
  let idx = Math.min(Math.max(0, Number(startIndex) || 0), count - 1);

  const html = `
    <div class="photo-viewer" role="dialog" aria-modal="true" aria-label="Photo viewer">
      <div class="photo-viewer__window" data-pv-window>
        <div class="photo-viewer__bar">
          <div class="photo-viewer__who">${author ? renderAvatar(author, 32) : ''}<span>@${esc(author?.handle || '')}</span></div>
          <div style="display:flex;gap:8px;align-items:center;">
            ${count > 1 ? `<span class="photo-viewer__count" data-pv-count aria-live="polite">${idx + 1} / ${count}</span>` : ''}
            <button type="button" class="photo-viewer__btn" data-pv-close aria-label="Close photo viewer">${icon('close', 20)}</button>
          </div>
        </div>
        <div class="photo-viewer__stage" data-pv-stage>
          <div class="pv-track" data-pv-track>
            ${images.map((im, i) => `<div class="pv-slide"><img src="${esc(im.src)}" alt="${esc(im.alt || post.media?.alt || `Photo ${i + 1} of ${count}`)}" draggable="false" data-pv-img /></div>`).join('')}
          </div>
          ${count > 1 ? `
            <button type="button" class="pv-nav pv-nav--prev" data-pv-prev aria-label="Previous photo">${icon('chevron-left', 22)}</button>
            <button type="button" class="pv-nav pv-nav--next" data-pv-next aria-label="Next photo">${icon('chevron-right', 22)}</button>` : ''}
        </div>
        ${count > 1 ? `<div class="pv-thumbs">${images.map((im, i) => `<button type="button" class="pv-thumb" data-pv-thumb="${i}" aria-label="Go to photo ${i + 1}"><img src="${esc(im.src)}" alt="" /></button>`).join('')}</div>` : ''}
        <div class="photo-viewer__foot">
          <p data-copy-text>${esc((post.body || '').slice(0, 240))}</p>
          <div class="photo-viewer__actions">
            <button type="button" class="photo-viewer__btn" data-pv-like aria-label="React with heart">${icon('heart', 20)}<span data-pv-like-count>${formatCompactCount(getTotalReactions(post))}</span></button>
            <button type="button" class="photo-viewer__btn" data-pv-comments aria-label="Open comments">${icon('comment', 19)}</button>
            <button type="button" class="photo-viewer__btn" data-pv-share aria-label="Share">${icon('share', 19)}<span>Share</span></button>
            <a class="photo-viewer__btn" href="post.html?id=${encodeURIComponent(postId)}">Open post</a>
          </div>
        </div>
      </div>
    </div>`;
  mountModalHtml(html);
  const root = getModalRoot();
  const pv = root.querySelector('.photo-viewer');
  const win = root.querySelector('[data-pv-window]');
  const stage = root.querySelector('[data-pv-stage]');
  const track = root.querySelector('[data-pv-track]');
  requestAnimationFrame(() => pv?.classList.add('is-open'));

  const cleanup = () => document.removeEventListener('keydown', onKey);
  const close = () => { cleanup(); closeModal(); };

  const go = (n, animate = true) => {
    idx = Math.min(count - 1, Math.max(0, n));
    if (track) {
      track.classList.toggle('is-dragging', !animate);
      track.style.transform = `translateX(${-idx * 100}%)`;
    }
    root.querySelectorAll('.pv-slide img.is-zoomed').forEach((im) => { im.classList.remove('is-zoomed'); im.style.transformOrigin = ''; });
    const c = root.querySelector('[data-pv-count]');
    if (c) c.textContent = `${idx + 1} / ${count}`;
    root.querySelectorAll('[data-pv-thumb]').forEach((t) => {
      const on = Number(t.dataset.pvThumb) === idx;
      t.classList.toggle('is-active', on);
      if (on) t.scrollIntoView?.({ block: 'nearest', inline: 'center' });
    });
    root.querySelector('[data-pv-prev]')?.classList.toggle('is-on', idx > 0);
    root.querySelector('[data-pv-next]')?.classList.toggle('is-on', idx < count - 1);
  };
  go(idx, false);

  root.querySelector('[data-pv-prev]')?.addEventListener('click', () => go(idx - 1));
  root.querySelector('[data-pv-next]')?.addEventListener('click', () => go(idx + 1));
  root.querySelectorAll('[data-pv-thumb]').forEach((t) => t.addEventListener('click', () => go(Number(t.dataset.pvThumb))));

  root.querySelectorAll('[data-pv-img]').forEach((img) => {
    img.addEventListener('dblclick', (e) => {
      const r = img.getBoundingClientRect();
      img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
      img.classList.toggle('is-zoomed');
    });
  });

  let sx = 0; let sy = 0; let dx = 0; let dy = 0; let mode = null; let down = false;
  stage?.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (e.target.closest('.is-zoomed')) return;
    down = true; mode = null; sx = e.clientX; sy = e.clientY; dx = 0; dy = 0;
  });
  stage?.addEventListener('pointermove', (e) => {
    if (!down) return;
    dx = e.clientX - sx; dy = e.clientY - sy;
    if (!mode && Math.hypot(dx, dy) > 10) mode = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (mode === 'x' && track && count > 1) {
      track.classList.add('is-dragging');
      const w = stage.clientWidth || 1;
      track.style.transform = `translateX(${(-idx * 100) + (dx / w) * 100}%)`;
    } else if (mode === 'y' && dy > 0 && win) {
      win.classList.add('is-dragging');
      win.style.transform = `translateY(${dy}px)`;
      win.style.opacity = String(Math.max(0.35, 1 - dy / 420));
    }
  });
  const endDrag = () => {
    if (!down) return;
    down = false;
    if (mode === 'x') {
      track?.classList.remove('is-dragging');
      if (dx < -50) go(idx + 1); else if (dx > 50) go(idx - 1); else go(idx);
    } else if (mode === 'y') {
      win?.classList.remove('is-dragging');
      if (dy > 110) { close(); return; }
      if (win) { win.style.transform = ''; win.style.opacity = ''; }
    }
    mode = null;
  };
  stage?.addEventListener('pointerup', endDrag);
  stage?.addEventListener('pointercancel', endDrag);
  stage?.addEventListener('click', (e) => { if (e.target === stage || e.target.classList.contains('pv-slide')) { if (!dx && !dy) close(); } });

  pv?.addEventListener('click', (e) => { if (e.target === pv) close(); });
  root.querySelector('[data-pv-close]')?.addEventListener('click', close);

  root.querySelector('[data-pv-like]')?.addEventListener('click', () => {
    const fresh = store.getPostById(postId);
    if (fresh && !fresh.userReaction) store.reactToPost(postId, 'HEART');
    const el = root.querySelector('[data-pv-like-count]');
    const latest = store.getPostById(postId);
    if (el && latest) el.textContent = formatCompactCount(getTotalReactions(latest));
    haptic('light');
  });
  root.querySelector('[data-pv-comments]')?.addEventListener('click', () => { cleanup(); openCommentsModal(postId); });
  root.querySelector('[data-pv-share]')?.addEventListener('click', () => { cleanup(); openShareModal(postId); });

  function onKey(e) {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') go(idx - 1);
    else if (e.key === 'ArrowRight') go(idx + 1);
  }
  document.addEventListener('keydown', onKey);
}