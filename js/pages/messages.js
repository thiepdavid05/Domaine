/* ============================================================================
   DOMANE MESSAGES — WhatsApp/Instagram-style chat layout
   ════════════════════════════════════════════════════════════════════════════
   PHASE 7.8 — complete chat rewrite:
     ✓ Peer bar: back + avatar + name/handle + voice/video/info actions
     ✓ Message bubbles with asymmetric corner (tail)
     ✓ Timestamps INSIDE bubble (bottom-right), edited marker
     ✓ Date separators (Today / Yesterday / date)
     ✓ Long-press → action sheet with emoji row + actions
     ✓ Swipe-left → reply (with arrow indicator)
     ✓ Double-tap → quick-react ❤️
     ✓ Floating reaction badge on bubble if reacted
     ✓ Reply preview bar above composer with cancel
     ✓ Composer: attach → input (auto-resize) → mic/send toggle
     ✓ Attachment preview with filename + remove
     ✓ Inline edit with attachment replace/remove (preserved)
     ✓ Share to Domain preserved
     ✓ Store integration: reacts/edits/deletes unchanged
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { esc, getParam, readAttachmentFile } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { icon, renderAttachmentHtml, renderAvatar, renderVerifiedBadge } from '../components/icons.js';
import { renderEmptyState } from '../components/emptyState.js';
import { initSwipeBack, haptic } from '../components/gestures.js';
import {
  renderFileAttachButton,
  renderFileAttachInput,
  bindFileAttach,
} from '../components/fileAttach.js';
import { announce } from '../core/a11y.js';

/* ═══════════════════════════════════════════════════════════════
   STATE
   ═══════════════════════════════════════════════════════════════ */

let filterTab = 'ALL';
let openThreadId = getParam('thread', null);
let editingMessageId = null;
let pendingAttachment = null;
let editAttachment = null;
let editRemoveAttachment = false;
let replyQuote = null;
let swipeBack = null;

/* Press / swipe / double-tap tracking */
let pressState = null;
let lastTapTime = 0;
const LONG_PRESS_MS = 420;
const DOUBLE_TAP_MS = 300;
const SWIPE_TRIGGER = 50;

/* Action sheet state — appended to body */
let actionSheetMsgId = null;
let actionSheetEl = null;

const EMOJI_LIST = ['❤️', '👍', '😂', '😮', '😢', '🙏'];

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */

function getThread() {
  return store.getState().messageThreads.find((t) => t.id === openThreadId) || null;
}

function getMessage(msgId) {
  const thread = getThread();
  return thread?.messages?.find((m) => m.id === msgId) || null;
}

function formatMessageTime(msg) {
  if (msg.createdAt) {
    const d = new Date(msg.createdAt);
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  return msg.timestamp || '';
}

function getDateKey(msg) {
  if (msg.createdAt) return new Date(msg.createdAt).toDateString();
  return 'Unknown';
}

function formatDateSeparator(dateKey) {
  if (dateKey === 'Unknown') return 'Earlier';
  const d = new Date(dateKey);
  const now = new Date();
  const today = now.toDateString();
  const yesterday = new Date(now.getTime() - 86400000).toDateString();
  if (dateKey === today) return 'Today';
  if (dateKey === yesterday) return 'Yesterday';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function groupMessagesByDate(messages) {
  const groups = [];
  let currentGroup = null;
  let currentKey = null;
  for (const msg of messages) {
    const key = getDateKey(msg);
    if (key !== currentKey) {
      currentGroup = { dateKey: key, messages: [] };
      groups.push(currentGroup);
      currentKey = key;
    }
    currentGroup.messages.push(msg);
  }
  return groups;
}

/* ═══════════════════════════════════════════════════════════════
   ACTION SHEET
   ═══════════════════════════════════════════════════════════════ */

function openMessageActionsSheet(msgId) {
  closeMessageActionsSheet();

  const msg = getMessage(msgId);
  if (!msg) return;

  actionSheetMsgId = msgId;

  const el = document.createElement('div');
  el.className = 'chat-action-sheet-backdrop';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Message actions');

  const currentReaction = msg.reaction || null;

  el.innerHTML = `
    <div class="chat-action-sheet" role="document">
      <div class="chat-action-emoji-row" role="group" aria-label="React to this message">
        ${EMOJI_LIST.map((emoji) => `
          <button type="button" class="chat-action-emoji ${currentReaction === emoji ? 'is-active' : ''}"
            data-react-emoji="${esc(emoji)}"
            aria-label="React with ${emoji}"
            aria-pressed="${currentReaction === emoji}">
            ${emoji}
          </button>
        `).join('')}
      </div>

      <div class="chat-action-list" role="menu">
        <button type="button" class="chat-action-item" data-msg-action="reply" role="menuitem">
          ${icon('comment', 18)}<span>Reply</span>
        </button>
        <button type="button" class="chat-action-item" data-msg-action="copy" role="menuitem">
          ${icon('link', 18)}<span>Copy text</span>
        </button>
        <button type="button" class="chat-action-item" data-msg-action="share" role="menuitem">
          ${icon('share', 18)}<span>Share to Domain</span>
        </button>
        ${msg.isFromMe ? `
          <button type="button" class="chat-action-item" data-msg-action="edit" role="menuitem">
            ${icon('settings', 18)}<span>Edit message</span>
          </button>
          <button type="button" class="chat-action-item chat-action-item--danger" data-msg-action="delete" role="menuitem">
            ${icon('trash', 18)}<span>Unsend</span>
          </button>
        ` : `
          <button type="button" class="chat-action-item chat-action-item--danger" data-msg-action="report" role="menuitem">
            ${icon('flag', 18)}<span>Report message</span>
          </button>
        `}
      </div>

      <button type="button" class="chat-action-cancel" data-msg-action="cancel" aria-label="Cancel">
        Cancel
      </button>
    </div>
  `;

  document.body.appendChild(el);
  actionSheetEl = el;

  /* Animate in */
  requestAnimationFrame(() => el.classList.add('is-open'));

  /* Wire handlers */
  el.addEventListener('click', (e) => {
    if (e.target === el) { closeMessageActionsSheet(); return; }
  });

  el.querySelectorAll('[data-react-emoji]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const thread = getThread();
      if (thread) {
        const emoji = btn.dataset.reactEmoji;
        const isSame = msg.reaction === emoji;
        store.reactToMessage(thread.id, msgId, emoji);
        haptic('light');
        announce(isSame ? 'Reaction removed' : `Reacted with ${emoji}`);
      }
      closeMessageActionsSheet();
      render();
    });
  });

  el.querySelectorAll('[data-msg-action]').forEach((btn) => {
    btn.addEventListener('click', () => handleMessageAction(btn.dataset.msgAction, msgId));
  });

  /* Escape to close */
  document.addEventListener('keydown', actionSheetKeyHandler);
}

function actionSheetKeyHandler(e) {
  if (e.key === 'Escape') closeMessageActionsSheet();
}

function closeMessageActionsSheet() {
  document.removeEventListener('keydown', actionSheetKeyHandler);
  if (!actionSheetEl) return;
  const el = actionSheetEl;
  actionSheetEl = null;
  actionSheetMsgId = null;
  el.classList.remove('is-open');
  setTimeout(() => el.remove(), 200);
}

function handleMessageAction(action, msgId) {
  const thread = getThread();
  if (!thread) { closeMessageActionsSheet(); return; }
  const msg = getMessage(msgId);
  if (!msg) { closeMessageActionsSheet(); return; }

  if (action === 'cancel') {
    closeMessageActionsSheet();
    return;
  }

  if (action === 'reply') {
    const senderHandle = msg.isFromMe ? store.getOwnDomain()?.handle : thread.peerHandle;
    const senderName = msg.isFromMe ? (store.getOwnDomain()?.displayName || 'You') : thread.peerName;
    replyQuote = {
      msgId,
      senderName,
      senderHandle,
      snippet: (msg.text || (msg.attachment ? `[${msg.attachment.kind}]` : '(message)')).slice(0, 100),
    };
    closeMessageActionsSheet();
    render();
    document.getElementById('chat-msg-input')?.focus();
    return;
  }

  if (action === 'copy') {
    const text = msg.text || '';
    if (text) {
      navigator.clipboard?.writeText(text).catch(() => {});
      store.toast('Message copied');
    }
    closeMessageActionsSheet();
    return;
  }

  if (action === 'share') {
    const created = store.shareMessageToDomain(thread.id, msgId);
    if (created) store.toast('Shared to your Domain feed');
    closeMessageActionsSheet();
    return;
  }

  if (action === 'edit' && msg.isFromMe) {
    editingMessageId = msgId;
    editAttachment = null;
    editRemoveAttachment = false;
    closeMessageActionsSheet();
    render();
    setTimeout(() => document.getElementById(`msg-edit-input-${msgId}`)?.focus(), 80);
    return;
  }

  if (action === 'delete' && msg.isFromMe) {
    store.deleteMessage(thread.id, msgId);
    closeMessageActionsSheet();
    render();
    return;
  }

  if (action === 'report' && !msg.isFromMe) {
    store.toast('Message reported for review');
    closeMessageActionsSheet();
    return;
  }

  closeMessageActionsSheet();
}

/* ═══════════════════════════════════════════════════════════════
   MESSAGE LIST RENDER
   ═══════════════════════════════════════════════════════════════ */

function renderMessage(msg, isGroupedWithPrev, isGroupedWithNext) {
  const isEditing = editingMessageId === msg.id;
  const currentEditAtt = editRemoveAttachment ? null : editAttachment || msg.attachment;
  const editFileInputId = `msg-edit-file-${esc(msg.id)}`;
  const timeLabel = formatMessageTime(msg);

  /* Grouping corner handling: hide the tail corner if grouped */
  const peerCornerTop = isGroupedWithPrev ? '16px' : '16px';
  const peerCornerBottom = '4px';
  const meCornerTop = '16px';
  const meCornerBottom = '4px';

  const sideClass = msg.isFromMe ? 'chat-msg-group--me' : 'chat-msg-group--peer';
  const bubbleClass = msg.isFromMe ? 'chat-bubble--me' : 'chat-bubble--peer';

  if (isEditing) {
    return `
      <div class="chat-msg-group ${sideClass} chat-msg-group--editing" data-msg-id="${esc(msg.id)}">
        <div class="chat-msg-edit-card">
          <div class="t-micro" style="margin-bottom:6px;font-weight:700;">Editing message</div>
          <label class="sr-only" for="msg-edit-input-${esc(msg.id)}">Edit message</label>
          <textarea class="chat-msg-edit-input" id="msg-edit-input-${esc(msg.id)}" rows="1">${esc(msg.text || '')}</textarea>
          ${currentEditAtt ? renderAttachmentHtml(currentEditAtt) : ''}
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px;">
            ${renderFileAttachButton({
              id: editFileInputId,
              label: currentEditAtt ? 'Replace attachment' : 'Attach file',
              className: 'chip-pill',
              iconName: 'attach',
              iconSize: 13,
              text: currentEditAtt ? 'Replace' : 'Attach',
            })}
            ${renderFileAttachInput({
              id: editFileInputId,
              accept: 'image/*,.gif,.pdf,.txt,*',
            })}
            ${currentEditAtt ? `<button type="button" class="chip-pill" id="msg-edit-rm-att">Remove file</button>` : ''}
          </div>
          <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:8px;">
            <button type="button" class="btn-pill btn-pill--outline btn-pill--sm" data-m-cancel="1">Cancel</button>
            <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" data-m-save="${esc(msg.id)}">Save</button>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="chat-msg-group ${sideClass}" data-msg-id="${esc(msg.id)}" data-msg-mine="${msg.isFromMe}">
      <div class="chat-msg-swipe-icon" aria-hidden="true">${icon('back', 16)}</div>
      <div class="chat-bubble ${bubbleClass} ${isGroupedWithPrev ? 'is-grouped-top' : ''} ${isGroupedWithNext ? 'is-grouped-bottom' : ''}">
        ${msg.replyToSnippet ? `<div class="chat-quote-pill">${esc(msg.replyToSnippet)}</div>` : ''}
        ${msg.text ? `<div class="chat-msg-text">${esc(msg.text)}</div>` : ''}
        ${msg.attachment ? renderAttachmentHtml(msg.attachment) : ''}
        <div class="chat-msg-meta">
          <span class="chat-msg-time">${esc(timeLabel)}</span>
          ${msg.isEdited ? '<span class="chat-msg-edited">· Edited</span>' : ''}
        </div>
      </div>
      ${msg.reaction ? `<div class="chat-msg-reactions"><span class="chat-reaction-badge">${esc(msg.reaction)}</span></div>` : ''}
    </div>
  `;
}

function renderMessagesList(thread) {
  const messages = thread.messages || [];

  if (!messages.length) {
    return renderEmptyState({
      illustration: 'no-comments',
      title: 'Start the conversation',
      message: `Send the first message to @${esc(thread.peerHandle)}.`,
      size: 'sm',
      inCard: false,
    });
  }

  const groups = groupMessagesByDate(messages);
  const parts = [];

  for (const group of groups) {
    parts.push(`<div class="chat-date-sep"><span>${esc(formatDateSeparator(group.dateKey))}</span></div>`);
    group.messages.forEach((msg, idx) => {
      const prev = group.messages[idx - 1];
      const next = group.messages[idx + 1];
      const isGroupedWithPrev = Boolean(prev && prev.isFromMe === msg.isFromMe);
      const isGroupedWithNext = Boolean(next && next.isFromMe === msg.isFromMe);
      parts.push(renderMessage(msg, isGroupedWithPrev, isGroupedWithNext));
    });
  }

  return parts.join('');
}

/* ═══════════════════════════════════════════════════════════════
   CHAT VIEW RENDER
   ═══════════════════════════════════════════════════════════════ */

function renderChatView(root, thread) {
  const peerDom = store.getDomainById(thread.peerDomainId) || {
    displayName: thread.peerName,
    initials: thread.peerInitials,
    isOwnDomain: false,
    isVerified: thread.peerVerified,
    handle: thread.peerHandle,
  };

  const chatFileInputId = 'chat-file-input';

  root.innerHTML = `
    <section class="messages-shell chat-view" id="chat-view-shell">
      <div class="chat-peer-bar">
        <button type="button" class="icon-action-btn" id="chat-back-btn" aria-label="Back to inbox">${icon('back', 20)}</button>
        <a href="profile.html?id=${encodeURIComponent(thread.peerDomainId)}" class="chat-peer-avatar">${renderAvatar(peerDom, 36)}</a>
        <a href="profile.html?id=${encodeURIComponent(thread.peerDomainId)}" class="chat-peer-info">
          <span class="chat-peer-name">
            ${esc(thread.peerName)}
            ${renderVerifiedBadge(thread.peerVerified)}
          </span>
          <span class="chat-peer-status">@${esc(thread.peerHandle)} · ${thread.isRequest ? 'Message request' : 'Message'}</span>
        </a>
        <div class="chat-peer-actions">
          ${thread.isRequest ? `
            <button type="button" class="btn-pill btn-pill--primary btn-pill--sm" id="accept-req-btn">Accept</button>
          ` : `
            <button type="button" class="chat-peer-action" data-peer-action="voice" aria-label="Voice call (coming soon)">${icon('messages', 18)}</button>
            <button type="button" class="chat-peer-action" data-peer-action="video" aria-label="Video call (coming soon)">${icon('camera', 18)}</button>
            <button type="button" class="chat-peer-action" data-peer-action="info" aria-label="View profile">${icon('info', 18)}</button>
          `}
        </div>
      </div>

      <div class="chat-messages" id="chat-messages" role="log" aria-label="Conversation with ${esc(thread.peerName)}">
        ${renderMessagesList(thread)}
      </div>

      ${replyQuote ? `
        <div class="chat-reply-preview" role="status">
          <div class="chat-reply-preview__bar" aria-hidden="true"></div>
          <div class="chat-reply-preview__body">
            <div class="chat-reply-preview__name">Replying to ${esc(replyQuote.senderName)}</div>
            <div class="chat-reply-preview__text">${esc(replyQuote.snippet)}</div>
          </div>
          <button type="button" class="chat-reply-preview__close" id="chat-cancel-reply" aria-label="Cancel reply">${icon('close', 16)}</button>
        </div>
      ` : ''}

      ${pendingAttachment ? `
        <div class="att-preview-bar">
          ${(pendingAttachment.kind === 'image' || pendingAttachment.kind === 'gif') && pendingAttachment.dataUrl
            ? `<img src="${pendingAttachment.dataUrl}" alt="${esc(pendingAttachment.name)}" class="att-preview-thumb" />`
            : `<span>${icon('attach', 18)}</span>`}
          <div style="flex:1;min-width:0;">
            <div class="t-label t-ellipsis">${esc(pendingAttachment.name)}</div>
            <div class="t-micro">${pendingAttachment.kind.toUpperCase()} · ${esc(pendingAttachment.sizeLabel)}</div>
          </div>
          <button type="button" class="btn-pill btn-pill--subtle btn-pill--sm" id="chat-rm-att">Remove</button>
        </div>
      ` : ''}

      <form class="chat-composer" id="chat-send-form">
        <div class="chat-composer__row">
          ${renderFileAttachButton({
            id: chatFileInputId,
            label: 'Attach file',
            className: 'chat-composer__attach',
            iconName: 'attach',
            iconSize: 22,
          })}
          ${renderFileAttachInput({
            id: chatFileInputId,
            accept: 'image/*,.gif,.pdf,.txt,*',
          })}
          <textarea
            class="chat-composer__input"
            id="chat-msg-input"
            rows="1"
            placeholder="Message"
            autocomplete="off"
            enterkeyhint="send"
            aria-label="Message"
          ></textarea>
          <button type="button" class="chat-composer__mic" id="chat-mic-btn" aria-label="Voice message (coming soon)">
            ${icon('messages', 20)}
          </button>
          <button type="submit" class="chat-composer__send" id="chat-send-btn" aria-label="Send message" hidden>
            ${icon('send', 18)}
          </button>
        </div>
      </form>
    </section>
  `;

  bindFileAttach(root);
  bindChatViewHandlers(root, thread);

  /* Auto-scroll to bottom */
  requestAnimationFrame(() => {
    const messagesEl = document.getElementById('chat-messages');
    if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
  });
}

/* ═══════════════════════════════════════════════════════════════
   CHAT HANDLERS
   ═══════════════════════════════════════════════════════════════ */

function bindChatViewHandlers(root, thread) {
  /* Back */
  document.getElementById('chat-back-btn')?.addEventListener('click', () => {
    openThreadId = null;
    editingMessageId = null;
    pendingAttachment = null;
    editAttachment = null;
    editRemoveAttachment = false;
    replyQuote = null;
    closeMessageActionsSheet();
    render();
  });

  /* Accept request */
  document.getElementById('accept-req-btn')?.addEventListener('click', () => {
    store.acceptMessageRequest(thread.id);
  });

  /* Peer bar actions */
  root.querySelectorAll('[data-peer-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.peerAction;
      if (action === 'voice') store.toast('Voice calls coming soon');
      else if (action === 'video') store.toast('Video calls coming soon');
      else if (action === 'info') {
        window.location.href = `profile.html?id=${encodeURIComponent(thread.peerDomainId)}`;
      }
    });
  });

  /* Reply cancel */
  document.getElementById('chat-cancel-reply')?.addEventListener('click', () => {
    replyQuote = null;
    render();
  });

  /* Attachment remove */
  document.getElementById('chat-rm-att')?.addEventListener('click', () => {
    pendingAttachment = null;
    render();
  });

  /* File input */
  document.getElementById('chat-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      pendingAttachment = await readAttachmentFile(file);
      render();
    } catch (err) {
      store.toast(err.message || 'Could not attach file');
    }
  });

  /* Composer input — auto-resize + send/mic toggle */
  const input = document.getElementById('chat-msg-input');
  const sendBtn = document.getElementById('chat-send-btn');
  const micBtn = document.getElementById('chat-mic-btn');

  const updateComposerButton = () => {
    const hasText = input && input.value.trim().length > 0;
    const hasAttachment = Boolean(pendingAttachment);
    if (sendBtn) sendBtn.hidden = !hasText && !hasAttachment;
    if (micBtn) micBtn.hidden = hasText || hasAttachment;
  };

  input?.addEventListener('input', () => {
    /* Auto-resize textarea */
    input.style.height = 'auto';
    const newH = Math.min(input.scrollHeight, 120);
    input.style.height = `${newH}px`;
    updateComposerButton();
  });

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      document.getElementById('chat-send-form')?.requestSubmit?.();
    }
  });

  updateComposerButton();

  /* Mic button */
  micBtn?.addEventListener('click', () => {
    store.toast('Voice messages coming soon');
  });

  /* Form submit */
  document.getElementById('chat-send-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = input?.value.trim() || '';
    if (!val && !pendingAttachment) return;
    const snippet = replyQuote
      ? `@${replyQuote.senderHandle}: ${replyQuote.snippet}`
      : null;
    store.sendMessage(thread.id, val, pendingAttachment, snippet);
    replyQuote = null;
    pendingAttachment = null;
    if (input) input.value = '';
    render();
  });

  /* Inline edit — save / cancel */
  root.querySelector('[data-m-cancel]')?.addEventListener('click', () => {
    editingMessageId = null;
    editAttachment = null;
    editRemoveAttachment = false;
    render();
  });

  document.getElementById('msg-edit-rm-att')?.addEventListener('click', () => {
    editAttachment = null;
    editRemoveAttachment = true;
    render();
  });

  if (editingMessageId) {
    document.getElementById(`msg-edit-file-${editingMessageId}`)?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        editAttachment = await readAttachmentFile(file);
        editRemoveAttachment = false;
        render();
      } catch (err) {
        store.toast(err.message || 'Could not attach file');
      }
    });

    /* Auto-resize the edit textarea on open */
    const editInput = document.getElementById(`msg-edit-input-${editingMessageId}`);
    if (editInput) {
      editInput.style.height = 'auto';
      editInput.style.height = `${Math.min(editInput.scrollHeight, 120)}px`;
      editInput.addEventListener('input', () => {
        editInput.style.height = 'auto';
        editInput.style.height = `${Math.min(editInput.scrollHeight, 120)}px`;
      });
    }
  }

  root.querySelectorAll('[data-m-save]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mid = btn.dataset.mSave;
      const val = document.getElementById(`msg-edit-input-${mid}`)?.value || '';
      store.editMessage(thread.id, mid, val, {
        attachment: editAttachment,
        removeAttachment: editRemoveAttachment,
      });
      editingMessageId = null;
      editAttachment = null;
      editRemoveAttachment = false;
      render();
    });
  });

  /* Message interactions: long-press / swipe-left / double-tap */
  const messagesEl = document.getElementById('chat-messages');
  if (messagesEl) {
    bindMessageInteractions(messagesEl);
  }

  /* Swipe-back to inbox */
  if (swipeBack) {
    swipeBack.destroy();
    swipeBack = null;
  }
  swipeBack = initSwipeBack({
    container: root.querySelector('.chat-view'),
    onBack: () => {
      openThreadId = null;
      editingMessageId = null;
      pendingAttachment = null;
      editAttachment = null;
      editRemoveAttachment = false;
      replyQuote = null;
      closeMessageActionsSheet();
      render();
    },
  });
}

/* ═══════════════════════════════════════════════════════════════
   MESSAGE INTERACTIONS — long-press, swipe, double-tap
   ═══════════════════════════════════════════════════════════════ */

function bindMessageInteractions(container) {
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const msgGroupEl = e.target.closest('[data-msg-id]');
    if (!msgGroupEl) return;
    if (e.target.closest('button, a, input, textarea, .chat-msg-edit-card, .chat-msg-reactions')) return;
    if (msgGroupEl.classList.contains('chat-msg-group--editing')) return;

    const msgId = msgGroupEl.dataset.msgId;

    pressState = {
      msgGroupEl,
      msgId,
      startX: e.clientX,
      startY: e.clientY,
      offset: 0,
      swiped: false,
      timer: setTimeout(() => {
        if (pressState && pressState.msgId === msgId) {
          pressState.timer = null;
          haptic('light');
          openMessageActionsSheet(msgId);
          pressState = null;
        }
      }, LONG_PRESS_MS),
    };
  };

  const onPointerMove = (e) => {
    if (!pressState) return;
    const dx = e.clientX - pressState.startX;
    const dy = e.clientY - pressState.startY;

    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;

    /* Cancel long-press on movement */
    if (pressState.timer) {
      clearTimeout(pressState.timer);
      pressState.timer = null;
    }

    /* Detect horizontal-left swipe */
    if (Math.abs(dx) > Math.abs(dy) && dx < 0) {
      if (!pressState.swiped) pressState.swiped = true;
      const clamped = Math.max(-80, dx);
      pressState.offset = clamped;
      pressState.msgGroupEl.style.transition = 'none';
      pressState.msgGroupEl.style.transform = `translateX(${clamped}px)`;
      const iconEl = pressState.msgGroupEl.querySelector('.chat-msg-swipe-icon');
      if (iconEl) {
        iconEl.style.opacity = String(Math.min(1, Math.abs(clamped) / 40));
      }
    }
  };

  const endPress = () => {
    if (!pressState) return;
    const ps = pressState;
    pressState = null;

    if (ps.timer) {
      clearTimeout(ps.timer);
      ps.timer = null;
    }

    if (ps.swiped) {
      /* Animate back */
      ps.msgGroupEl.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
      ps.msgGroupEl.style.transform = '';
      const iconEl = ps.msgGroupEl.querySelector('.chat-msg-swipe-icon');
      if (iconEl) iconEl.style.opacity = '0';
      setTimeout(() => {
        ps.msgGroupEl.style.transition = '';
      }, 220);

      /* Trigger reply if past threshold */
      if (ps.offset < -SWIPE_TRIGGER) {
        handleSwipeReply(ps.msgId);
      }
      return;
    }

    /* Double-tap detection */
    const now = Date.now();
    if (now - lastTapTime < DOUBLE_TAP_MS) {
      handleQuickReact(ps.msgId);
      lastTapTime = 0;
    } else {
      lastTapTime = now;
    }
  };

  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', endPress);
  container.addEventListener('pointercancel', endPress);
}

function handleQuickReact(msgId) {
  const thread = getThread();
  if (!thread) return;
  const msg = getMessage(msgId);
  if (!msg) return;
  const emoji = '❤️';
  const isSame = msg.reaction === emoji;
  store.reactToMessage(thread.id, msgId, emoji);
  haptic('light');
  announce(isSame ? 'Reaction removed' : `Reacted with ${emoji}`);
  render();
}

function handleSwipeReply(msgId) {
  const thread = getThread();
  if (!thread) return;
  const msg = getMessage(msgId);
  if (!msg) return;
  const senderHandle = msg.isFromMe ? (store.getOwnDomain()?.handle || 'you') : thread.peerHandle;
  const senderName = msg.isFromMe ? (store.getOwnDomain()?.displayName || 'You') : thread.peerName;
  replyQuote = {
    msgId,
    senderName,
    senderHandle,
    snippet: (msg.text || (msg.attachment ? `[${msg.attachment.kind}]` : '(message)')).slice(0, 100),
  };
  haptic('light');
  announce('Reply started');
  render();
  document.getElementById('chat-msg-input')?.focus();
}

/* ═══════════════════════════════════════════════════════════════
   INBOX RENDER
   ═══════════════════════════════════════════════════════════════ */

function renderInbox(root, state) {
  const threads = state.messageThreads.filter((t) => {
    if (filterTab === 'DIRECT') return !t.isRequest;
    if (filterTab === 'REQUESTS') return t.isRequest;
    return true;
  });

  const requestCount = state.messageThreads.filter((t) => t.isRequest).length;

  let threadsHtml = '';
  if (threads.length) {
    threadsHtml = threads.map((t) => {
      const peerDom = store.getDomainById(t.peerDomainId) || {
        displayName: t.peerName,
        initials: t.peerInitials,
        isOwnDomain: false,
      };
      const last = t.messages[t.messages.length - 1];
      const lastSummary = last
        ? last.text || (last.attachment ? `Sent ${last.attachment.kind}: ${last.attachment.name}` : '')
        : 'No messages yet';
      return `
        <button type="button" class="thread-row ${t.unreadCount > 0 ? 'is-unread' : ''}" data-open-thread="${esc(t.id)}">
          ${renderAvatar(peerDom, 44)}
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:5px;">
              <span class="t-label t-ellipsis">${esc(t.peerName)}</span>
              ${renderVerifiedBadge(t.peerVerified)}
              <span class="audience-pill ${t.isRequest ? 'audience-pill--residents' : 'audience-pill--public'}" style="margin-left:auto;">${esc(t.contextLabel)}</span>
            </div>
            <div class="t-body-sm t-ellipsis" style="margin-top:3px;">${esc(lastSummary)}</div>
          </div>
          ${t.unreadCount > 0 ? `<span class="thread-unread-dot">${t.unreadCount}</span>` : ''}
        </button>
      `;
    }).join('');
  } else if (filterTab === 'REQUESTS') {
    threadsHtml = renderEmptyState({
      illustration: 'no-messages',
      title: 'No message requests',
      message: "Requests from Domains you don't follow will appear here.",
      size: 'lg',
      inCard: false,
    });
  } else {
    threadsHtml = renderEmptyState({
      illustration: 'no-messages',
      title: 'Your inbox is empty',
      message: 'Start a conversation from any Domain profile.',
      cta: { label: 'Explore Domains', href: 'explore.html' },
      size: 'lg',
      inCard: false,
    });
  }

  root.innerHTML = `
    <section class="messages-shell">
      <div class="mode-tabs" role="tablist">
        ${[
          { key: 'ALL', label: 'All' },
          { key: 'DIRECT', label: 'Direct' },
          { key: 'REQUESTS', label: requestCount > 0 ? `Requests (${requestCount})` : 'Requests' },
        ].map((t) => `
          <button type="button" class="mode-tab ${filterTab === t.key ? 'is-active' : ''}" data-msg-tab="${t.key}">
            <span>${t.label}</span><span class="mode-tab__bar"></span>
          </button>
        `).join('')}
      </div>
      ${threads.length ? threadsHtml : `<div style="padding:4px 16px;">${threadsHtml}</div>`}
    </section>
  `;

  root.querySelectorAll('[data-msg-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterTab = btn.dataset.msgTab;
      render();
    });
  });

  root.querySelectorAll('[data-open-thread]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openThreadId = btn.dataset.openThread;
      store.openThread(openThreadId);
      render();
    });
  });
}

/* ═══════════════════════════════════════════════════════════════
   MAIN RENDER
   ═══════════════════════════════════════════════════════════════ */

function render() {
  closeMessageActionsSheet();

  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();

  /* Cleanup previous swipe-back */
  if (swipeBack) {
    swipeBack.destroy();
    swipeBack = null;
  }

  if (openThreadId) {
    const thread = state.messageThreads.find((t) => t.id === openThreadId);
    if (!thread) {
      openThreadId = null;
      render();
      return;
    }
    renderChatView(root, thread);
    return;
  }

  renderInbox(root, state);
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

if (openThreadId) store.openThread(openThreadId);

initAppShell({
  onRefresh: render,
  onHeaderAction: {
    compose: () => {
      window.location.href = 'search.html';
    },
  },
});

render();
store.subscribe(render);