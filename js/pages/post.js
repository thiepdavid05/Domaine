/* ============================================================================
   DOMANE POST DETAIL — telemetry + full discussion thread
   ════════════════════════════════════════════════════════════════════════════
   PHASE 4 CHANGES:
     ✓ File inputs use renderFileAttachButton + renderFileAttachInput
     ✓ Comment list has no aria-live — announce() fires on submit only
     ✓ bindFileAttach(root) called after render
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { CURRENT_USER_DOMAIN_ID } from '../data/seed.js';
import {
  esc,
  formatCompactCount,
  getParam,
  getTotalReactions,
  getTotalCommentsCount,
  readAttachmentFile,
} from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { icon, renderAttachmentHtml, renderAvatar, renderVerifiedBadge } from '../components/icons.js';
import { renderPostCard, bindPostCardDelegation } from '../components/postCard.js';
import { openEditPostModal } from '../components/modals.js';
import { renderEmptyState } from '../components/emptyState.js';
import { initSwipeBack } from '../components/gestures.js';
import { renderRichText, makeDomainResolver } from '../core/richText.js';
import {
  renderFileAttachButton,
  renderFileAttachInput,
  bindFileAttach,
} from '../components/fileAttach.js';
import { announce } from '../core/a11y.js';

let openReactionPostId = null;
let replyTo = null;
let editingCommentId = null;
let openMenuCommentId = null;
let pendingAttachment = null;
let editAttachment = null;
let editRemoveAttachment = false;
let swipeBack = null;

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();
  const postId = getParam('id', null);
  const post = postId ? store.getPostById(postId) : null;

  if (swipeBack) {
    swipeBack.destroy();
    swipeBack = null;
  }

  if (!post) {
    root.innerHTML = `
      <div class="post-detail-shell">
        ${renderEmptyState({
          illustration: 'no-search',
          title: "We couldn't find that post",
          message: 'It may have been deleted, or the link might be incomplete.',
          cta: { label: 'Back to your feed', href: 'index.html' },
          size: 'lg',
        })}
      </div>
    `;
    return;
  }

  const author = store.getDomainById(post.domainId);

  if (!store.canViewPost(post)) {
    root.innerHTML = `
      <div class="post-detail-shell">
        <div class="restricted-post-state surface-card">
          <div class="restricted-post-state__icon">${icon('lock', 32)}</div>
          <h2 class="t-h2">Residents-only post</h2>
          <p class="t-body-sm">This is visible only to Residents of @${esc(author?.handle || 'this Domain')}.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:8px;">
            <a href="profile.html?id=${encodeURIComponent(post.domainId)}" class="btn-pill btn-pill--outline">Visit Domain</a>
            ${author && !author.isCurrentUserResident ? `<button type="button" class="btn-pill btn-pill--primary" id="restricted-join-btn">Join @${esc(author.handle)}</button>` : ''}
          </div>
        </div>
      </div>
    `;
    document.getElementById('restricted-join-btn')?.addEventListener('click', () => {
      if (author) store.toggleResident(author.id);
    });
    return;
  }

  const isOwnPost = post.domainId === CURRENT_USER_DOMAIN_ID;
  const me = store.getOwnDomain();
  const totalReactions = getTotalReactions(post);
  const totalComments = getTotalCommentsCount(post);
  const resolver = makeDomainResolver(state.domains);

  const renderCommentNode = (c, isNested = false) => {
    const canEdit = c.authorDomainId === CURRENT_USER_DOMAIN_ID;
    const dom = store.getDomainById(c.authorDomainId) || {
      initials: c.authorInitials,
      isOwnDomain: canEdit,
    };
    const isEditing = editingCommentId === c.id;
    const isMenuOpen = openMenuCommentId === c.id;
    const currentEditAtt = editRemoveAttachment ? null : editAttachment || c.attachment;
    const commentBodyHtml = renderRichText(c.text, { resolveHandle: resolver });
    const editFileInputId = `pc-edit-file-${esc(c.id)}`;

    return `
      <div class="comment-row ${isNested ? 'comment-row--nested' : ''}" role="article" aria-label="Comment by ${esc(c.authorName)}">
        ${renderAvatar(dom, isNested ? 28 : 34)}
        <div class="comment-row__body">
          <div class="comment-row__meta">
            <span class="comment-row__author">${esc(c.authorName)}</span>
            ${renderVerifiedBadge(c.authorVerified)}
            <span class="comment-row__time">${esc(c.timestamp)}${c.isEdited ? ' · Edited' : ''}</span>
            <button type="button" class="comment-more-btn" data-pc-menu="${esc(c.id)}" aria-label="Comment options" aria-expanded="${isMenuOpen}" aria-haspopup="menu">${icon('dots', 15)}</button>
          </div>
          ${isEditing ? `
            <div class="comment-edit-box">
              <label class="sr-only" for="pc-edit-input-${esc(c.id)}">Edit comment</label>
              <input type="text" class="soft-input" id="pc-edit-input-${esc(c.id)}" value="${esc(c.text)}" aria-label="Edit comment" />
              ${currentEditAtt ? renderAttachmentHtml(currentEditAtt) : ''}
              <div style="display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap;">
                <div style="display:flex;gap:6px;align-items:center;">
                  ${renderFileAttachButton({
                    id: editFileInputId,
                    label: currentEditAtt ? 'Replace attachment' : 'Attach file',
                    className: 'chip-pill',
                    iconName: 'attach',
                    iconSize: 13,
                    text: currentEditAtt ? 'Replace file' : 'Attach file',
                  })}
                  ${renderFileAttachInput({
                    id: editFileInputId,
                    accept: 'image/*,.gif,.pdf,.txt,*',
                  })}
                  ${currentEditAtt ? `<button type="button" class="chip-pill" id="pc-edit-rm-att">Remove file</button>` : ''}
                </div>
                <div style="display:flex;gap:8px;">
                  <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" data-pc-edit-cancel="1">Cancel</button>
                  <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" data-pc-edit-save="${esc(c.id)}">Save</button>
                </div>
              </div>
            </div>
          ` : `
            ${c.text ? `<div class="comment-row__text">${commentBodyHtml}</div>` : ''}
            ${c.attachment ? renderAttachmentHtml(c.attachment) : ''}
          `}
          ${isMenuOpen ? `
            <div class="comment-inline-menu" role="menu" aria-label="Comment actions">
              ${canEdit
                ? `<button type="button" class="chip-pill" data-pc-act="edit" data-cid="${esc(c.id)}" role="menuitem">Edit</button>
                   <button type="button" class="chip-pill" data-pc-act="delete" data-cid="${esc(c.id)}" role="menuitem">Delete</button>`
                : `${!isNested ? `<button type="button" class="chip-pill" data-pc-act="reply" data-cid="${esc(c.id)}" data-handle="${esc(c.authorHandle)}" role="menuitem">Reply</button>` : ''}
                   <button type="button" class="chip-pill" data-pc-act="report" data-cid="${esc(c.id)}" role="menuitem">Report</button>`}
              <button type="button" class="chip-pill" data-pc-act="copy" data-ctext="${esc(c.text)}" role="menuitem">Copy</button>
            </div>
          ` : ''}
          <div class="comment-row__actions">
            <button type="button" class="comment-row__like ${c.isLiked ? 'is-liked' : ''}" data-pc-act="like" data-cid="${esc(c.id)}" aria-pressed="${c.isLiked}" aria-label="${c.isLiked ? 'Unlike' : 'Like'} comment, ${c.likesCount || 0} likes">
              ${c.isLiked ? 'Liked' : 'Like'}${c.likesCount > 0 ? ` · ${c.likesCount}` : ''}
            </button>
            ${!isNested ? `<button type="button" data-pc-act="reply" data-cid="${esc(c.id)}" data-handle="${esc(c.authorHandle)}" aria-label="Reply to @${esc(c.authorHandle)}">Reply</button>` : ''}
            ${canEdit ? `<button type="button" data-pc-act="edit" data-cid="${esc(c.id)}" aria-label="Edit comment">Edit</button>` : ''}
            ${canEdit ? `<button type="button" data-pc-act="delete" data-cid="${esc(c.id)}" aria-label="Delete comment">Delete</button>` : ''}
          </div>
          ${!isNested && Array.isArray(c.replies) ? c.replies.map((r) => renderCommentNode(r, true)).join('') : ''}
        </div>
      </div>
    `;
  };

  const composerFileInputId = 'pc-file-input';

  /* Phase 4 fix: no aria-live on comment list (was announcing every render) */
  const commentsHtml = post.comments.length
    ? `<div class="comment-list">${post.comments.map((c) => renderCommentNode(c, false)).join('')}</div>`
    : renderEmptyState({
        illustration: 'no-comments',
        title: 'No comments yet',
        message: 'Be the first to reply to this post.',
        size: 'sm',
        inCard: false,
      });

  root.innerHTML = `
    <div class="post-detail-shell" id="post-detail-shell">
      <div style="display:flex;align-items:center;gap:8px;padding:4px 4px 0;flex-wrap:wrap;">
        <a href="index.html" class="btn-pill btn-pill--outline btn-pill--sm">${icon('back', 15)}<span>Feed</span></a>
        <a href="profile.html?id=${encodeURIComponent(post.domainId)}" class="btn-pill btn-pill--subtle btn-pill--sm">Visit @${esc(author?.handle || 'domain')}</a>
        ${isOwnPost ? `<button type="button" class="btn-pill btn-pill--primary btn-pill--sm" id="post-detail-edit-btn" style="margin-left:auto;">Edit post</button>` : ''}
      </div>

      <div id="post-detail-card-wrap">
        ${renderPostCard(post, author, { openReactionPostId, showOpenPostLink: false, domains: state.domains })}
      </div>

      <section class="post-analytics-card">
        <h2 class="t-title" style="margin-bottom:10px;">Post Telemetry</h2>
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-card__label">Views</div><div class="kpi-card__value">${formatCompactCount(post.viewCount)}</div></div>
          <div class="kpi-card"><div class="kpi-card__label">Qualified Reach</div><div class="kpi-card__value">${formatCompactCount(post.qualifiedReach)}</div></div>
          <div class="kpi-card"><div class="kpi-card__label">Reactions</div><div class="kpi-card__value">${formatCompactCount(totalReactions)}</div></div>
          <div class="kpi-card kpi-card--accent"><div class="kpi-card__label">Echoes / Saves</div><div class="kpi-card__value">${post.resonanceCount || 0} / ${formatCompactCount(post.savesCount)}</div></div>
        </div>
      </section>

      <section class="post-comments-card">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <h2 class="t-title">Discussion (${totalComments})</h2>
          <span class="t-micro">${post.audienceScope === 'RESIDENTS_ONLY' ? 'Residents-only' : 'Public thread'}</span>
        </div>
        ${commentsHtml}
        ${replyTo ? `<div class="reply-banner" role="status" style="border-radius:var(--radius-sm);"><span>Replying to @${esc(replyTo.handle)}</span><button type="button" id="pc-cancel-reply" style="font-weight:700;">Cancel</button></div>` : ''}
        ${pendingAttachment ? `
          <div class="att-preview-bar" style="border-radius:var(--radius-sm);border:1px solid var(--hairline);" aria-live="polite">
            ${(pendingAttachment.kind === 'image' || pendingAttachment.kind === 'gif') && pendingAttachment.dataUrl
              ? `<img src="${pendingAttachment.dataUrl}" alt="Preview of ${esc(pendingAttachment.name)}" class="att-preview-thumb" />`
              : `<span aria-hidden="true">${icon('attach', 18)}</span>`}
            <div style="flex:1;min-width:0;"><div class="t-label t-ellipsis">${esc(pendingAttachment.name)}</div><div class="t-micro">${pendingAttachment.kind.toUpperCase()} · ${esc(pendingAttachment.sizeLabel)}</div></div>
            <button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" id="pc-rm-att" aria-label="Remove attachment">Remove</button>
          </div>
        ` : ''}
        <form class="comment-compose-bar" id="pc-compose-form">
          ${renderAvatar(me, 34)}
          ${renderFileAttachButton({
            id: composerFileInputId,
            label: 'Attach file to comment',
            className: 'icon-action-btn',
            iconName: 'attach',
            iconSize: 19,
          })}
          ${renderFileAttachInput({
            id: composerFileInputId,
            accept: 'image/*,.gif,.pdf,.txt,*',
          })}
          <label class="sr-only" for="pc-input">Write a comment</label>
          <input type="text" class="soft-input" id="pc-input" placeholder="${replyTo ? `Reply to @${esc(replyTo.handle)}...` : 'Write a comment or attach a file...'}" autocomplete="off" enterkeyhint="send" aria-label="${replyTo ? `Reply to @${esc(replyTo.handle)}` : 'Write a comment'}" />
          <button type="submit" class="btn-pill btn-pill--primary btn-pill--sm">${icon('send', 15)}<span>Post</span></button>
        </form>
      </section>
    </div>
  `;

  bindFileAttach(root);

  document.getElementById('post-detail-edit-btn')?.addEventListener('click', () => openEditPostModal(post.id));

  const cardWrap = document.getElementById('post-detail-card-wrap');
  if (cardWrap) {
    bindPostCardDelegation(cardWrap, (opts) => {
      openReactionPostId = opts.openReactionPostId ?? null;
      render();
    });
  }

  root.querySelectorAll('[data-pc-menu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.pcMenu;
      openMenuCommentId = openMenuCommentId === cid ? null : cid;
      render();
    });
  });

  root.querySelector('[data-pc-edit-cancel]')?.addEventListener('click', () => {
    editingCommentId = null;
    editAttachment = null;
    editRemoveAttachment = false;
    render();
  });

  document.getElementById('pc-edit-rm-att')?.addEventListener('click', () => {
    editAttachment = null;
    editRemoveAttachment = true;
    render();
  });

  if (editingCommentId) {
    document.getElementById(`pc-edit-file-${editingCommentId}`)?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        editAttachment = await readAttachmentFile(file);
        editRemoveAttachment = false;
        render();
      } catch (err) {
        store.toast(err.message || "Couldn't attach that file");
      }
    });
  }

  root.querySelectorAll('[data-pc-edit-save]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.pcEditSave;
      const val = document.getElementById(`pc-edit-input-${cid}`)?.value || '';
      store.editComment(post.id, cid, val, { attachment: editAttachment, removeAttachment: editRemoveAttachment });
      editingCommentId = null;
      openMenuCommentId = null;
      editAttachment = null;
      editRemoveAttachment = false;
    });
  });

  root.querySelectorAll('[data-pc-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.pcAct;
      const cid = btn.dataset.cid;
      if (act === 'like') store.toggleCommentLike(post.id, cid);
      else if (act === 'reply') {
        replyTo = { id: cid, handle: btn.dataset.handle };
        openMenuCommentId = null;
        render();
        document.getElementById('pc-input')?.focus();
      } else if (act === 'edit') {
        editingCommentId = cid;
        editAttachment = null;
        editRemoveAttachment = false;
        openMenuCommentId = null;
        render();
        document.getElementById(`pc-edit-input-${cid}`)?.focus();
      } else if (act === 'delete') {
        store.deleteComment(post.id, cid);
        openMenuCommentId = null;
      } else if (act === 'copy') {
        navigator.clipboard?.writeText(btn.dataset.ctext || '').catch(() => {});
        store.toast('Copied to clipboard');
        openMenuCommentId = null;
        render();
      } else if (act === 'report') {
        store.toast("Flagged for review — we'll take a look");
        openMenuCommentId = null;
        render();
      }
    });
  });

  document.getElementById('pc-cancel-reply')?.addEventListener('click', () => {
    replyTo = null;
    render();
  });

  document.getElementById('pc-rm-att')?.addEventListener('click', () => {
    pendingAttachment = null;
    render();
  });

  document.getElementById('pc-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      pendingAttachment = await readAttachmentFile(file);
      render();
    } catch (err) {
      store.toast(err.message || "Couldn't attach that file");
    }
  });

  document.getElementById('pc-compose-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = document.getElementById('pc-input')?.value.trim() || '';
    if (!val && !pendingAttachment) return;
    store.addComment(post.id, val, replyTo ? replyTo.id : null, pendingAttachment);
    /* Phase 4 fix: targeted announce instead of aria-live on the list. */
    announce(replyTo ? 'Reply posted' : 'Comment posted');
    replyTo = null;
    pendingAttachment = null;
  });

  swipeBack = initSwipeBack({
    container: document.getElementById('post-detail-shell'),
    onBack: () => {
      if (window.history.length > 1) window.history.back();
      else window.location.href = 'index.html';
    },
  });
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

const initialPostId = getParam('id', null);

initAppShell({
  pageContext: { postId: initialPostId },
  onHeaderAction: {
    share: () => {
      if (!initialPostId) return;
      import('../components/modals.js').then((m) => m.openShareModal(initialPostId));
    },
    more: () => {
      if (!initialPostId) return;
      import('../components/modals.js').then((m) => m.openPostOptionsModal(initialPostId));
    },
  },
});

render();
store.subscribe(render);