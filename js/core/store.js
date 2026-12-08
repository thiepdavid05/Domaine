/* ============================================================================
   DOMANE STORE — single pub/sub singleton
   ════════════════════════════════════════════════════════════════════════════
   PHASE 6 RESPONSE 3 CHANGES (over Phase 6 Response 2):
     ✓ publishPost accepts `publicationState` + `scheduledFor` params
       → DRAFT | SCHEDULED | PUBLISHED all supported
     ✓ publishPendingPost(postId) — DRAFT/SCHEDULED → PUBLISHED
     ✓ cancelScheduledPost(postId) — SCHEDULED → DRAFT
     ✓ getDrafts() / getScheduled() — filter helpers
     ✓ moderatePost(postId, action, reason) — change moderationState + history
     ✓ getModerationHistory() — own content moderation events
     ✓ canViewPost(post, { direct }) — DRAFT/SCHEDULED blocked from feed,
       only visible via direct access to their own post detail
     ✓ moderationHistory: [] in default state
     ✓ All prior Phase 1-6 fixes preserved
   ═══════════════════════════════════════════════════════════════════════════ */

import {
  CURRENT_USER_DOMAIN_ID,
  createInitialDomains,
  createInitialPosts,
  createInitialStories,
  createInitialResonanceLineage,
  createInitialFrontiers,
  createInfluenceDimensions,
  createInitialNotifications,
  createInitialMessageThreads,
} from '../data/seed.js';
import { uid, isHandleReserved } from './utils.js';

export const STORAGE_KEY = 'domane_mpa_state_v1';
export const THEME_KEY = 'domane_theme_pref';
export const ONBOARDED_KEY = 'domane_onboarded_v1';

const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;
const VALID_PUBLICATION_STATES = ['PUBLISHED', 'DRAFT', 'SCHEDULED'];

/* ═══════════════════════════════════════════════════════════════
   DEFAULT STATE
   ═══════════════════════════════════════════════════════════════ */

function createDefaultState() {
  return {
    isDarkMode: false,
    domains: createInitialDomains(),
    posts: createInitialPosts(),
    stories: createInitialStories(),
    resonanceLineage: createInitialResonanceLineage(),
    frontiers: createInitialFrontiers(),
    influenceDimensions: createInfluenceDimensions(),
    notifications: createInitialNotifications(),
    messageThreads: createInitialMessageThreads(),
    moderationHistory: [],
    studioRange: 'DAYS_7',
    lastSavedAt: Date.now(),
    session: { signedIn: false, signedInAt: null },
    mutedStoryDomains: [],
  };
}

function normalizeHighlight(h) {
  if (!h || typeof h !== 'object') return null;
  return {
    id: h.id || uid('hl'),
    title: String(h.title || '').trim(),
    tag: String(h.tag || 'Creative').trim(),
    itemCount: Number(h.itemCount) || 0,
    postIds: Array.isArray(h.postIds) ? h.postIds.slice() : [],
    createdAt: Number(h.createdAt) || Date.now(),
  };
}

function normalizeHighlights(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map(normalizeHighlight).filter(Boolean);
}

/* ═══════════════════════════════════════════════════════════════
   STORE CLASS
   ═══════════════════════════════════════════════════════════════ */

class DomaneStore {
  constructor() {
    this.listeners = new Set();
    this.toastListeners = new Set();
    this.state = this.loadState();
    this.applyTheme(this.state.isDarkMode);
    this.undoBuffer = null;
    this.undoTimer = null;

    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY || e.key === THEME_KEY) {
          this.state = this.loadState();
          this.applyTheme(this.state.isDarkMode);
          this.emit();
        }
      });
    }
  }

  /* ── Persistence ─────────────────────────────────────────── */

  loadState() {
    const def = createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const themePref = localStorage.getItem(THEME_KEY);
        if (themePref === 'dark') def.isDarkMode = true;
        return def;
      }
      const parsed = JSON.parse(raw);
      const merged = {
        ...def,
        ...parsed,
        domains: Array.isArray(parsed.domains) && parsed.domains.length ? parsed.domains : def.domains,
        posts: Array.isArray(parsed.posts) ? parsed.posts : def.posts,
        stories: Array.isArray(parsed.stories) ? parsed.stories : def.stories,
        resonanceLineage: Array.isArray(parsed.resonanceLineage) ? parsed.resonanceLineage : def.resonanceLineage,
        frontiers: Array.isArray(parsed.frontiers) ? parsed.frontiers : def.frontiers,
        influenceDimensions: Array.isArray(parsed.influenceDimensions) ? parsed.influenceDimensions : def.influenceDimensions,
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : def.notifications,
        messageThreads: Array.isArray(parsed.messageThreads) ? parsed.messageThreads : def.messageThreads,
        moderationHistory: Array.isArray(parsed.moderationHistory) ? parsed.moderationHistory : def.moderationHistory,
        session:
          parsed.session && typeof parsed.session === 'object'
            ? { signedIn: Boolean(parsed.session.signedIn), signedInAt: parsed.session.signedInAt || null }
            : def.session,
        mutedStoryDomains: Array.isArray(parsed.mutedStoryDomains) ? parsed.mutedStoryDomains : def.mutedStoryDomains,
      };
      merged.domains = merged.domains.map((d) =>
        d && Array.isArray(d.highlights) ? { ...d, highlights: normalizeHighlights(d.highlights) } : d
      );
      return merged;
    } catch {
      return def;
    }
  }

  persist() {
    this.state.lastSavedAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      localStorage.setItem(THEME_KEY, this.state.isDarkMode ? 'dark' : 'light');
    } catch {
      this.toast('Storage is nearly full — try removing a large uploaded photo.');
    }
  }

  applyTheme(isDark) {
    if (typeof document === 'undefined') return;
    if (isDark) document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onToast(fn) {
    this.toastListeners.add(fn);
    return () => this.toastListeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) {
      try { fn(this.state); } catch (err) { console.error(err); }
    }
  }

  toast(message, options = {}) {
    const { action = null, duration, type = 'default' } = options;
    const finalDuration = typeof duration === 'number' ? duration : action ? 4000 : 2600;
    const payload = { message: String(message || ''), action, duration: finalDuration, type };
    for (const fn of this.toastListeners) {
      try { fn(payload); } catch (err) { console.error(err); }
    }
  }

  commit(mutator, toastMsg = null) {
    mutator(this.state);
    this.persist();
    this.applyTheme(this.state.isDarkMode);
    this.emit();
    if (toastMsg) this.toast(toastMsg);
  }

  /* ── Undo ────────────────────────────────────────────────── */

  queueUndo({ label, toastMessage, restoreFn }) {
    if (!label || typeof restoreFn !== 'function') return;
    this.undoBuffer = { label, restoreFn };
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.undoTimer = setTimeout(() => {
      this.undoBuffer = null;
      this.undoTimer = null;
    }, 4000);
    this.toast(toastMessage || `${label} · Undo`, {
      action: { label: 'Undo', onClick: () => this.performUndo() },
      duration: 4000,
    });
  }

  performUndo() {
    if (!this.undoBuffer) return;
    const buf = this.undoBuffer;
    this.undoBuffer = null;
    if (this.undoTimer) {
      clearTimeout(this.undoTimer);
      this.undoTimer = null;
    }
    try {
      buf.restoreFn();
      this.toast(`Undone — ${buf.label}`, { type: 'success' });
    } catch {
      this.toast('Could not undo');
    }
  }

  _clearUndo() {
    if (this.undoTimer) {
      clearTimeout(this.undoTimer);
      this.undoTimer = null;
    }
    this.undoBuffer = null;
  }

  /* ══════════════════════════════════════════════════════════════
     GETTERS
     ══════════════════════════════════════════════════════════════ */

  getState() { return this.state; }
  getDomainById(id) { return this.state.domains.find((d) => d.id === id) || null; }
  getOwnDomain() { return this.getDomainById(CURRENT_USER_DOMAIN_ID) || this.state.domains[0]; }
  getPostById(id) { return this.state.posts.find((p) => p.id === id) || null; }
  getUnreadNotificationsCount() { return this.state.notifications.filter((n) => !n.isRead).length; }
  getUnreadMessagesCount() { return this.state.messageThreads.reduce((sum, t) => sum + (t.unreadCount || 0), 0); }

  getDrafts() {
    return this.state.posts.filter(
      (p) => p.domainId === CURRENT_USER_DOMAIN_ID && p.publicationState === 'DRAFT'
    );
  }

  getScheduled() {
    return this.state.posts.filter(
      (p) => p.domainId === CURRENT_USER_DOMAIN_ID && p.publicationState === 'SCHEDULED'
    );
  }

  getModerationHistory() {
    const minePostIds = new Set(
      this.state.posts
        .filter((p) => p.domainId === CURRENT_USER_DOMAIN_ID)
        .map((p) => p.id)
    );
    return (this.state.moderationHistory || []).filter((m) => minePostIds.has(m.postId));
  }

  /* ══════════════════════════════════════════════════════════════
     AUTH & AUDIENCE HELPERS
     ══════════════════════════════════════════════════════════════ */

  isSignedIn() {
    return Boolean(this.state.session?.signedIn);
  }

  isOnboarded() {
    try {
      return localStorage.getItem(ONBOARDED_KEY) === '1';
    } catch {
      return false;
    }
  }

  isOwnDomain(domainId) {
    return domainId === CURRENT_USER_DOMAIN_ID;
  }

  isResidentOf(domainId) {
    const dom = this.getDomainById(domainId);
    return Boolean(dom?.isCurrentUserResident);
  }

  /**
   * Whether the current user can view this post.
   * `direct: true` is passed by post.html for URL-based access — drafts and
   * scheduled posts are visible only to their author via direct access.
   * Feed/profile/explore callers omit `direct`, so drafts and scheduled posts
   * never appear in social surfaces.
   */
  canViewPost(post, { direct = false } = {}) {
    if (!post) return false;
    if (post.publicationState === 'REMOVED') return false;

    const isPending = post.publicationState === 'DRAFT' || post.publicationState === 'SCHEDULED';
    if (isPending) {
      return direct && this.isOwnDomain(post.domainId);
    }

    if (post.audienceScope === 'PUBLIC') {
      const author = this.getDomainById(post.domainId);
      return Boolean(author && !author.isBlocked);
    }
    if (post.audienceScope === 'RESIDENTS_ONLY') {
      return this.isOwnDomain(post.domainId) || this.isResidentOf(post.domainId);
    }
    return false;
  }

  /* ══════════════════════════════════════════════════════════════
     NOTIFICATIONS
     ══════════════════════════════════════════════════════════════ */

  _pushNotification({
    recipientDomainId, category = 'SOCIAL', title = '', detail = '',
    targetPostId = null, targetDomainId = null, type = 'GENERIC',
  }) {
    if (!recipientDomainId) return;
    if (recipientDomainId === CURRENT_USER_DOMAIN_ID) return;
    const exists = this.state.domains.some((d) => d.id === recipientDomainId);
    if (!exists) return;
    this.commit((s) => {
      s.notifications.unshift({
        id: uid('notif'),
        recipientDomainId, category, title, detail,
        targetPostId, targetDomainId, type,
        isRead: false,
        createdAt: Date.now(),
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     RESONANCE CASCADE
     ══════════════════════════════════════════════════════════════ */

  _cascadeResonanceInvalidation(postId, reason = 'removed') {
    if (!postId) return;
    this.commit((s) => {
      s.posts = s.posts.filter(
        (p) => !(p.postType === 'RESONANCE_CARD' && p.resonatedFromPostId === postId)
      );
      s.resonanceLineage = s.resonanceLineage.map((e) =>
        e.postId === postId ? { ...e, isRevoked: true, revokedReason: reason } : e
      );
    });
  }

  /* ══════════════════════════════════════════════════════════════
     THEME / STUDIO
     ══════════════════════════════════════════════════════════════ */

  toggleTheme() {
    this.commit(
      (s) => { s.isDarkMode = !s.isDarkMode; },
      this.state.isDarkMode ? 'Switched to Light Mode' : 'Switched to Dark Mode'
    );
  }

  setStudioRange(range) {
    this.commit((s) => { s.studioRange = range; });
  }

  /* ══════════════════════════════════════════════════════════════
     SESSION
     ══════════════════════════════════════════════════════════════ */

  getSession() { return { ...this.state.session }; }

  completeOnboarding() {
    this.commit((s) => { s.session = { signedIn: true, signedInAt: Date.now() }; });
  }

  signIn({ email = '', password = '' } = {}) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      this.toast('Enter a valid email address');
      return { ok: false, reason: 'invalid_email' };
    }
    if (!password || password.length < 4) {
      this.toast('Enter a password with at least 4 characters');
      return { ok: false, reason: 'invalid_password' };
    }
    this.commit((s) => { s.session = { signedIn: true, signedInAt: Date.now() }; });
    this.toast('Signed in');
    return { ok: true };
  }

  signUp({ handle, displayName, category, bio = '', avatarUri = null } = {}) {
    const cleanHandle = String(handle || '').trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase();
    const cleanName = String(displayName || '').trim();
    if (!cleanHandle || cleanHandle.length < 3) {
      this.toast('Handle must be at least 3 characters');
      return { ok: false, reason: 'invalid_handle' };
    }
    if (!/^[a-z0-9_.]+$/.test(cleanHandle)) {
      this.toast('Handle can only use lowercase letters, numbers, dots, underscores');
      return { ok: false, reason: 'invalid_handle_chars' };
    }
    if (isHandleReserved(cleanHandle)) {
      this.toast('That handle is reserved');
      return { ok: false, reason: 'handle_reserved' };
    }
    if (!cleanName) {
      this.toast('Add a display name for your Domain');
      return { ok: false, reason: 'invalid_name' };
    }
    const taken = this.state.domains.some(
      (d) => d.id !== CURRENT_USER_DOMAIN_ID && d.handle === cleanHandle
    );
    if (taken) {
      this.toast('That handle is already taken');
      return { ok: false, reason: 'handle_taken' };
    }
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (me) {
        me.handle = cleanHandle;
        me.displayName = cleanName;
        me.initials =
          cleanName.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') ||
          me.initials;
        if (category && category.trim()) me.category = category.trim();
        if (bio !== undefined) me.bio = String(bio).trim();
        if (avatarUri) me.avatarUri = avatarUri;
      }
      s.session = { signedIn: true, signedInAt: Date.now() };
    }, 'Domain created');
    return { ok: true };
  }

  signOut() {
    this.commit((s) => { s.session = { signedIn: false, signedInAt: null }; }, 'Signed out');
  }

  resetSession() {
    this.commit((s) => { s.session = { signedIn: false, signedInAt: null }; });
  }

  /* ══════════════════════════════════════════════════════════════
     DOMAINS
     ══════════════════════════════════════════════════════════════ */

  toggleResident(domainId) {
    let msg = '';
    let joined = false;
    this.commit((s) => {
      const dom = s.domains.find((d) => d.id === domainId);
      if (!dom || dom.isOwnDomain) return;
      joined = !dom.isCurrentUserResident;
      dom.isCurrentUserResident = joined;
      dom.residentCount = Math.max(0, (dom.residentCount || 0) + (joined ? 1 : -1));
      msg = joined ? `Joined ${dom.displayName}'s Domain` : `Left ${dom.displayName}'s Domain`;
    }, null);
    if (msg) this.toast(msg);
    if (joined) {
      this._pushNotification({
        recipientDomainId: domainId,
        category: 'SOCIAL', type: 'RESIDENT_JOINED',
        title: 'New Resident', detail: 'A new Resident joined your Domain.',
        targetDomainId: domainId,
      });
    }
  }

  muteDomain(domainId) {
    const d = this.getDomainById(domainId);
    if (!d || d.isOwnDomain) return;
    const wasMuted = d.isMuted;
    const handle = d.handle;
    this.commit((s) => {
      const dom = s.domains.find((x) => x.id === domainId);
      if (dom) dom.isMuted = true;
    });
    this.queueUndo({
      label: `@${handle} muted`,
      toastMessage: `Muted @${handle} · Undo`,
      restoreFn: () => {
        this.commit((s) => {
          const dom = s.domains.find((x) => x.id === domainId);
          if (dom) dom.isMuted = wasMuted;
        });
      },
    });
  }

  unmuteDomain(domainId) {
    this.commit((s) => {
      const d = s.domains.find((x) => x.id === domainId);
      if (d) d.isMuted = false;
    }, 'Domain unmuted');
  }

  blockDomain(domainId) {
    const d = this.getDomainById(domainId);
    if (!d || d.isOwnDomain) return;
    const snapshot = { wasBlocked: d.isBlocked, wasResident: d.isCurrentUserResident, wasMuted: d.isMuted };
    this.commit((s) => {
      const dom = s.domains.find((x) => x.id === domainId);
      if (!dom) return;
      dom.isBlocked = true;
      dom.isCurrentUserResident = false;
    });
    this.queueUndo({
      label: `@${d.handle} blocked`,
      toastMessage: `Blocked @${d.handle} · Undo`,
      restoreFn: () => {
        this.commit((s) => {
          const dom = s.domains.find((x) => x.id === domainId);
          if (!dom) return;
          dom.isBlocked = snapshot.wasBlocked;
          dom.isCurrentUserResident = snapshot.wasResident;
          dom.isMuted = snapshot.wasMuted;
        });
      },
    });
  }

  unblockDomain(domainId) {
    this.commit((s) => {
      const d = s.domains.find((x) => x.id === domainId);
      if (d) d.isBlocked = false;
    }, 'Domain unblocked');
  }

  updateOwnAvatar(dataUrl) {
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (me) me.avatarUri = dataUrl;
    }, 'Profile avatar updated');
  }

  removeOwnAvatar() {
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (me) me.avatarUri = null;
    }, 'Profile avatar removed');
  }

  updateOwnCover(dataUrl) {
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (me) me.coverUri = dataUrl;
    }, 'Cover banner updated');
  }

  removeOwnCover() {
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (me) me.coverUri = null;
    }, 'Cover banner removed');
  }

  updateOwnDomainFull({
    displayName, handle, bio, category, region, territories,
    highlights, lifeChapters, showRankOnProfile, resonancePolicy,
  }) {
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!me) return;
      if (displayName && displayName.trim()) {
        me.displayName = displayName.trim();
        me.initials =
          me.displayName.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') ||
          me.initials;
      }
      if (handle && handle.trim()) {
        const cleanedHandle = handle.trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase();
        if (cleanedHandle && !isHandleReserved(cleanedHandle)) me.handle = cleanedHandle;
      }
      if (bio !== undefined) me.bio = bio.trim();
      if (category && category.trim()) me.category = category.trim();
      if (region && region.trim()) me.region = region.trim();
      if (Array.isArray(territories) && territories.length) me.territories = territories;
      if (Array.isArray(highlights)) me.highlights = normalizeHighlights(highlights);
      if (Array.isArray(lifeChapters)) me.lifeChapters = lifeChapters;
      if (showRankOnProfile !== undefined) me.showRankOnProfile = Boolean(showRankOnProfile);
      if (resonancePolicy) me.resonancePolicy = resonancePolicy;
    }, 'Domain profile updated');
  }

  updateOwnBio({ displayName, bio, region, category }) {
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!me) return;
      if (displayName && displayName.trim()) {
        me.displayName = displayName.trim();
        me.initials =
          me.displayName.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') ||
          me.initials;
      }
      if (bio !== undefined) me.bio = bio.trim();
      if (region !== undefined && region.trim()) me.region = region.trim();
      if (category !== undefined && category.trim()) me.category = category.trim();
    }, 'Domain profile saved');
  }

  setOwnResonancePolicy(policyKey) {
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (me) me.resonancePolicy = policyKey;
    }, 'Resonance permission policy updated');
  }

  toggleShowRankOnProfile() {
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (me) me.showRankOnProfile = !me.showRankOnProfile;
    }, 'Profile rank badge visibility updated');
  }

  /* ══════════════════════════════════════════════════════════════
     HIGHLIGHTS
     ══════════════════════════════════════════════════════════════ */

  createHighlight(title, tag = 'Creative') {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      this.toast('Highlight needs a title');
      return null;
    }
    let created = null;
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!me) return;
      if (!Array.isArray(me.highlights)) me.highlights = [];
      const hl = {
        id: uid('hl'), title: cleanTitle, tag: String(tag || 'Creative').trim(),
        itemCount: 0, postIds: [], createdAt: Date.now(),
      };
      me.highlights = [...me.highlights, hl];
      created = hl;
    }, `Highlight "${cleanTitle}" created`);
    return created;
  }

  addPostToHighlight(postId, highlightId) {
    const post = this.getPostById(postId);
    if (!post || post.domainId !== CURRENT_USER_DOMAIN_ID) {
      this.toast('You can only add your own posts to your Highlights');
      return false;
    }
    let added = false;
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!me || !Array.isArray(me.highlights)) return;
      const hl = me.highlights.find((h) => h.id === highlightId);
      if (!hl) return;
      if (!Array.isArray(hl.postIds)) hl.postIds = [];
      if (hl.postIds.includes(postId)) return;
      hl.postIds = [...hl.postIds, postId];
      hl.itemCount = hl.postIds.length;
      added = true;
    });
    return added;
  }

  removePostFromHighlight(postId, highlightId) {
    let removed = false;
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!me || !Array.isArray(me.highlights)) return;
      const hl = me.highlights.find((h) => h.id === highlightId);
      if (!hl || !Array.isArray(hl.postIds)) return;
      if (!hl.postIds.includes(postId)) return;
      hl.postIds = hl.postIds.filter((id) => id !== postId);
      hl.itemCount = hl.postIds.length;
      removed = true;
    });
    return removed;
  }

  togglePostInHighlight(postId, highlightId) {
    const me = this.getOwnDomain();
    const hl = (me?.highlights || []).find((h) => h.id === highlightId);
    if (!hl) return 'error';
    const isIn = Array.isArray(hl.postIds) && hl.postIds.includes(postId);
    if (isIn) {
      const ok = this.removePostFromHighlight(postId, highlightId);
      return ok ? 'removed' : 'error';
    }
    const ok = this.addPostToHighlight(postId, highlightId);
    return ok ? 'added' : 'error';
  }

  deleteHighlight(highlightId) {
    const me = this.getOwnDomain();
    const hl = (me?.highlights || []).find((h) => h.id === highlightId);
    if (!hl) return false;
    const snapshot = JSON.parse(JSON.stringify(hl));
    const originalIndex = (me.highlights || []).findIndex((h) => h.id === highlightId);
    this.commit((s) => {
      const dom = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!dom || !Array.isArray(dom.highlights)) return;
      dom.highlights = dom.highlights.filter((h) => h.id !== highlightId);
    });
    this.queueUndo({
      label: `Highlight "${snapshot.title}" deleted`,
      toastMessage: `Deleted "${snapshot.title}" · Undo`,
      restoreFn: () => {
        this.commit((s) => {
          const dom = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
          if (!dom) return;
          if (!Array.isArray(dom.highlights)) dom.highlights = [];
          const at = Math.max(0, Math.min(originalIndex, dom.highlights.length));
          dom.highlights.splice(at, 0, snapshot);
        });
      },
    });
    return true;
  }

  getPostHighlightIds(postId) {
    const me = this.getOwnDomain();
    if (!me || !Array.isArray(me.highlights)) return [];
    return me.highlights
      .filter((h) => Array.isArray(h.postIds) && h.postIds.includes(postId))
      .map((h) => h.id);
  }

  /* ══════════════════════════════════════════════════════════════
     POSTS
     ══════════════════════════════════════════════════════════════ */

  reactToPost(postId, reactionType) {
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post) return;
      const prev = post.userReaction;
      const next = prev === reactionType ? null : reactionType;
      const reactions = { ...(post.reactions || {}) };
      if (prev) reactions[prev] = Math.max(0, (reactions[prev] || 1) - 1);
      if (next) reactions[next] = (reactions[next] || 0) + 1;
      post.reactions = reactions;
      post.userReaction = next;
    });
  }

  toggleBookmark(postId) {
    let saved = false;
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post) return;
      saved = !post.isBookmarked;
      post.isBookmarked = saved;
      post.savesCount = Math.max(0, (post.savesCount || 0) + (saved ? 1 : -1));
    });
    this.toast(saved ? 'Saved to Bookmarks' : 'Removed from Bookmarks');
  }

  votePoll(postId, optionIndex) {
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post || !Array.isArray(post.pollOptions)) return;
      if (optionIndex < 0 || optionIndex >= post.pollOptions.length) return;
      if (post.userVotedPollIndex === optionIndex) return;
      const votes = [...(post.pollVotes || post.pollOptions.map(() => 0))];
      if (post.userVotedPollIndex != null && votes[post.userVotedPollIndex] != null) {
        votes[post.userVotedPollIndex] = Math.max(0, votes[post.userVotedPollIndex] - 1);
      }
      votes[optionIndex] = (votes[optionIndex] || 0) + 1;
      post.pollVotes = votes;
      post.userVotedPollIndex = optionIndex;
    }, 'Vote recorded');
  }

  sharePost(postId) {
    const post = this.getPostById(postId);
    if (!post) return;
    if (post.audienceScope === 'RESIDENTS_ONLY') {
      this.toast('Residents-only posts stay private inside the Domain');
      return;
    }
    if (post.publicationState !== 'PUBLISHED') {
      this.toast('Only published posts can be shared');
      return;
    }
    this.commit((s) => {
      const p = s.posts.find((x) => x.id === postId);
      if (p) p.sharesCount = (p.sharesCount || 0) + 1;
    });
    const url = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}post.html?id=${encodeURIComponent(postId)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    this.toast('Public Domane link copied');
  }

  _publishToastFor(state, audienceScope) {
    if (state === 'DRAFT') return 'Saved as draft';
    if (state === 'SCHEDULED') return 'Post scheduled';
    return audienceScope === 'RESIDENTS_ONLY' ? 'Published to Residents-only' : 'Published to Public Domain';
  }

  /**
   * Create a new post. Use `publicationState: 'DRAFT'` for drafts,
   * `'SCHEDULED'` + `scheduledFor` (future timestamp) for scheduled,
   * or omit for immediate publish.
   */
  publishPost({
    body,
    audienceScope = 'PUBLIC',
    territory = 'Creative',
    includeFrame = false,
    frameTitle = '',
    frameSubtitle = '',
    localImageUri = null,
    images = [],
    pollOptions = [],
    allowResonance = true,
    publicationState = 'PUBLISHED',
    scheduledFor = null,
  }) {
    const cleanImages = (Array.isArray(images) ? images : [])
      .filter((i) => i && i.src)
      .slice(0, 10)
      .map((i) => ({ src: i.src, w: i.w || 0, h: i.h || 0, alt: i.alt || '' }));
    if (!localImageUri && cleanImages.length) localImageUri = cleanImages[0].src;
    const cleanBody = String(body || '').trim();
    const cleanPoll = (pollOptions || []).map((o) => String(o || '').trim()).filter(Boolean);
    if (!cleanBody && !localImageUri && cleanPoll.length < 2) {
      this.toast('Write a post or attach media first');
      return null;
    }

    const state = VALID_PUBLICATION_STATES.includes(publicationState) ? publicationState : 'PUBLISHED';
    let scheduledTs = null;
    if (state === 'SCHEDULED') {
      const ts = Number(scheduledFor);
      if (!Number.isFinite(ts) || ts <= Date.now()) {
        this.toast('Pick a future date and time to schedule');
        return null;
      }
      scheduledTs = ts;
    }

    let created = null;
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!me) return;
      let postType = 'TEXT';
      if (cleanPoll.length >= 2) postType = 'POLL';
      else if (localImageUri || includeFrame) postType = 'PHOTO';

      created = {
        id: uid('post'),
        domainId: me.id,
        authorDomainId: me.id,
        ownerAccountId: 'acc_me',
        audienceScope,
        territory,
        postType,
        publicationState: state,
        scheduledFor: scheduledTs,
        publishedAt: state === 'PUBLISHED' ? Date.now() : null,
        moderationState: 'CLEARED',
        createdAt: Date.now(),
        body:
          cleanBody ||
          (localImageUri
            ? cleanImages.length > 1
              ? 'Shared a set of frames from my Domain.'
              : 'Shared a visual study from my Domain.'
            : 'Quick Domain dispatch.'),
        media: null,
        artworkSpec:
          includeFrame && !localImageUri
            ? {
                title: (frameTitle || 'DOMAIN DISPATCH · FRAME').toUpperCase(),
                subtitle: frameSubtitle || `${territory} Territory · @${me.handle}`,
                aspectRatio: 1.45,
                patternKind: Math.floor(Math.random() * 4),
                durationLabel: null,
              }
            : null,
        localImageUri: localImageUri || null,
        images: cleanImages,
        linkDomain: null,
        linkTitle: null,
        pollOptions: cleanPoll.length >= 2 ? cleanPoll : [],
        pollVotes: cleanPoll.length >= 2 ? cleanPoll.map(() => 0) : [],
        userVotedPollIndex: null,
        createdAtLabel: 'Just now',
        viewCount: state === 'PUBLISHED' ? 1 : 0,
        qualifiedReach: state === 'PUBLISHED' ? 1 : 0,
        avgWatchSeconds: null,
        reactions: {},
        userReaction: null,
        comments: [],
        sharesCount: 0,
        savesCount: 0,
        isBookmarked: false,
        isPinned: false,
        isResonanceEligible: audienceScope === 'PUBLIC' && allowResonance,
        resonanceCount: 0,
        resonatedFromDomainId: null,
        resonatedFromPostId: null,
        collaborationFormat: null,
        collaboratorHandle: null,
        isHiddenByUser: false,
      };
      s.posts = [created, ...s.posts];
    }, this._publishToastFor(state, audienceScope));
    return created;
  }

  /**
   * Transition a DRAFT or SCHEDULED post to PUBLISHED immediately.
   */
  publishPendingPost(postId) {
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post || post.domainId !== CURRENT_USER_DOMAIN_ID) return;
      if (post.publicationState !== 'DRAFT' && post.publicationState !== 'SCHEDULED') return;
      post.publicationState = 'PUBLISHED';
      post.publishedAt = Date.now();
      post.scheduledFor = null;
      post.viewCount = Math.max(1, post.viewCount || 0);
      post.qualifiedReach = Math.max(1, post.qualifiedReach || 0);
      post.createdAt = Date.now();
    }, 'Post published');
  }

  /**
   * Cancel a SCHEDULED post and move it back to DRAFT.
   */
  cancelScheduledPost(postId) {
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post || post.domainId !== CURRENT_USER_DOMAIN_ID) return;
      if (post.publicationState !== 'SCHEDULED') return;
      post.publicationState = 'DRAFT';
      post.scheduledFor = null;
    }, 'Scheduled post moved to drafts');
  }

  editPost(
    postId,
    { body, territory, audienceScope, frameTitle, frameSubtitle, localImageUri, removeImage = false, pollOptions, allowResonance }
  ) {
    let becamePrivate = false;
    let becameIneligible = false;
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post || post.domainId !== CURRENT_USER_DOMAIN_ID) return;
      if (body !== undefined && body.trim()) post.body = body.trim();
      if (territory !== undefined && territory.trim()) post.territory = territory.trim();
      if (audienceScope === 'PUBLIC' || audienceScope === 'RESIDENTS_ONLY') {
        if (audienceScope === 'RESIDENTS_ONLY' && post.audienceScope === 'PUBLIC') becamePrivate = true;
        post.audienceScope = audienceScope;
        if (audienceScope === 'RESIDENTS_ONLY') post.isResonanceEligible = false;
      }
      if (allowResonance !== undefined && post.audienceScope === 'PUBLIC') {
        const wasEligible = post.isResonanceEligible;
        post.isResonanceEligible = Boolean(allowResonance);
        if (wasEligible && !post.isResonanceEligible) becameIneligible = true;
      }
      if (removeImage) {
        post.localImageUri = null;
        post.images = [];
        if (post.media) post.media = null;
      } else if (localImageUri) {
        post.localImageUri = localImageUri;
        post.images = [{ src: localImageUri, w: 0, h: 0, alt: '' }];
      }
      if (post.artworkSpec && (frameTitle !== undefined || frameSubtitle !== undefined)) {
        post.artworkSpec = {
          ...post.artworkSpec,
          title: frameTitle !== undefined && frameTitle.trim() ? frameTitle.trim().toUpperCase() : post.artworkSpec.title,
          subtitle: frameSubtitle !== undefined && frameSubtitle.trim() ? frameSubtitle.trim() : post.artworkSpec.subtitle,
        };
      }
      if (Array.isArray(pollOptions) && post.pollOptions?.length >= 2) {
        const cleaned = pollOptions.map((o) => String(o || '').trim()).filter(Boolean);
        if (cleaned.length >= 2) {
          const prevOpts = post.pollOptions || [];
          const prevVotes = post.pollVotes || [];
          const prevChosen = post.userVotedPollIndex != null ? prevOpts[post.userVotedPollIndex] : null;
          post.pollVotes = cleaned.map((label) => {
            const at = prevOpts.indexOf(label);
            return at >= 0 ? (prevVotes[at] || 0) : 0;
          });
          post.pollOptions = cleaned;
          if (prevChosen != null) {
            const ni = cleaned.indexOf(prevChosen);
            post.userVotedPollIndex = ni >= 0 ? ni : null;
          }
        }
      }
      post.isEdited = true;
    }, 'Post updated');
    if (becamePrivate || becameIneligible) {
      this._cascadeResonanceInvalidation(postId, becamePrivate ? 'audience_private' : 'resonance_disabled');
    }
  }

  deletePost(postId) {
    const post = this.getPostById(postId);
    if (!post) return;
    const snapshot = JSON.parse(JSON.stringify(post));
    const originalIndex = this.state.posts.findIndex((p) => p.id === postId);
    this.commit((s) => {
      s.posts = s.posts.filter((p) => p.id !== postId);
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (me && Array.isArray(me.highlights)) {
        me.highlights = me.highlights.map((h) => {
          if (!Array.isArray(h.postIds) || !h.postIds.includes(postId)) return h;
          const nextIds = h.postIds.filter((id) => id !== postId);
          return { ...h, postIds: nextIds, itemCount: nextIds.length };
        });
      }
    });
    this._cascadeResonanceInvalidation(postId, 'post_deleted');
    this.queueUndo({
      label: 'Post deleted',
      toastMessage: 'Post deleted · Undo',
      restoreFn: () => {
        this.commit((s) => {
          const at = Math.max(0, Math.min(originalIndex, s.posts.length));
          s.posts.splice(at, 0, snapshot);
        });
      },
    });
  }

  hidePost(postId) {
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (post) post.isHiddenByUser = true;
    }, 'Post hidden from feed');
  }

  togglePinPost(postId) {
    let pinned = false;
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post) return;
      pinned = !post.isPinned;
      post.isPinned = pinned;
    });
    this.toast(pinned ? 'Pinned to your Domain' : 'Unpinned from Domain');
  }

  togglePostAudience(postId) {
    let scope = 'PUBLIC';
    let becamePrivate = false;
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post) return;
      scope = post.audienceScope === 'PUBLIC' ? 'RESIDENTS_ONLY' : 'PUBLIC';
      if (scope === 'RESIDENTS_ONLY') {
        becamePrivate = true;
        post.isResonanceEligible = false;
      }
      post.audienceScope = scope;
    });
    if (becamePrivate) this._cascadeResonanceInvalidation(postId, 'audience_private');
    this.toast(scope === 'PUBLIC' ? 'Post set to Public' : 'Post restricted to Residents-only');
  }

  togglePostResonanceEligibility(postId) {
    let enabled = false;
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post) return;
      if (post.audienceScope === 'RESIDENTS_ONLY') { enabled = false; return; }
      enabled = !post.isResonanceEligible;
      post.isResonanceEligible = enabled;
    });
    if (!enabled) this._cascadeResonanceInvalidation(postId, 'resonance_disabled');
    this.toast(enabled ? 'Domain Echo enabled for this post' : 'Domain Echo turned off');
  }

  /* ══════════════════════════════════════════════════════════════
     MODERATION (NEW in Phase 6 Response 3)
     ══════════════════════════════════════════════════════════════ */

  /**
   * Apply a moderation action to a post. Records history for the author.
   * In production this is invoked by platform admins; the method is
   * available here so tests can drive the flow.
   *
   * @param {string} postId
   * @param {'CLEARED'|'LIMITED'|'REMOVED'} action
   * @param {string} [reason]
   */
  moderatePost(postId, action, reason = '') {
    const validActions = ['CLEARED', 'LIMITED', 'REMOVED'];
    if (!validActions.includes(action)) {
      this.toast('Invalid moderation action');
      return;
    }
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post) return;
      post.moderationState = action;
      post.moderatedAt = Date.now();
      if (!Array.isArray(s.moderationHistory)) s.moderationHistory = [];
      s.moderationHistory.unshift({
        id: uid('mod'),
        postId,
        postDomainId: post.domainId,
        action,
        reason: String(reason || '').trim(),
        createdAt: Date.now(),
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     COMMENTS
     ══════════════════════════════════════════════════════════════ */

  addComment(postId, text, replyToCommentId = null, attachment = null) {
    const clean = String(text || '').trim();
    if (!clean && !attachment) return;
    let commentAuthor = null;
    let postAuthor = null;
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!post || !me) return;
      postAuthor = post.authorDomainId || post.domainId;
      commentAuthor = me.id;
      const newComment = {
        id: uid('c'),
        authorDomainId: me.id, authorName: me.displayName, authorHandle: me.handle,
        authorInitials: me.initials, authorVerified: me.isVerified,
        text: clean, attachment: attachment || null,
        timestamp: 'Just now', createdAt: Date.now(),
        likesCount: 0, isLiked: false, replies: [],
      };
      if (replyToCommentId) {
        const parent = post.comments.find((c) => c.id === replyToCommentId);
        if (parent) {
          parent.replies = [...(parent.replies || []), newComment];
          return;
        }
      }
      post.comments = [newComment, ...(post.comments || [])];
    }, replyToCommentId ? 'Reply posted' : 'Comment added');
    if (postAuthor && postAuthor !== commentAuthor) {
      this._pushNotification({
        recipientDomainId: postAuthor,
        category: 'SOCIAL',
        type: replyToCommentId ? 'COMMENT_REPLY' : 'COMMENT',
        title: replyToCommentId ? 'New reply' : 'New comment',
        detail: replyToCommentId ? 'Someone replied to your comment.' : 'Someone commented on your post.',
        targetPostId: postId,
      });
    }
  }

  toggleCommentLike(postId, commentId) {
    let recipientId = null;
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post) return;
      for (const c of post.comments || []) {
        if (c.id === commentId) {
          c.isLiked = !c.isLiked;
          c.likesCount = Math.max(0, (c.likesCount || 0) + (c.isLiked ? 1 : -1));
          recipientId = c.authorDomainId;
          return;
        }
        const rep = (c.replies || []).find((r) => r.id === commentId);
        if (rep) {
          rep.isLiked = !rep.isLiked;
          rep.likesCount = Math.max(0, (rep.likesCount || 0) + (rep.isLiked ? 1 : -1));
          recipientId = rep.authorDomainId;
          return;
        }
      }
    });
    if (recipientId && recipientId !== CURRENT_USER_DOMAIN_ID) {
      this._pushNotification({
        recipientDomainId: recipientId,
        category: 'SOCIAL',
        type: 'COMMENT_LIKE',
        title: 'New reaction on your comment',
        detail: 'Someone reacted to your comment.',
        targetPostId: postId,
      });
    }
  }

  editComment(postId, commentId, newText, { attachment, removeAttachment = false } = {}) {
    const clean = String(newText || '').trim();
    this.commit((s) => {
      const post = s.posts.find((p) => p.id === postId);
      if (!post) return;
      const applyEdit = (item) => {
        if (clean || item.attachment || attachment) {
          item.text = clean;
          if (removeAttachment) item.attachment = null;
          else if (attachment) item.attachment = attachment;
          item.isEdited = true;
        }
      };
      for (const c of post.comments || []) {
        if (c.id === commentId && c.authorDomainId === CURRENT_USER_DOMAIN_ID) { applyEdit(c); return; }
        const rep = (c.replies || []).find((r) => r.id === commentId && r.authorDomainId === CURRENT_USER_DOMAIN_ID);
        if (rep) { applyEdit(rep); return; }
      }
    }, 'Comment updated');
  }

  deleteComment(postId, commentId) {
    const post = this.getPostById(postId);
    if (!post) return;
    let target = null, parentId = null, originalIndex = -1;
    const topIdx = (post.comments || []).findIndex((c) => c.id === commentId);
    if (topIdx >= 0) {
      target = post.comments[topIdx];
      originalIndex = topIdx;
    } else {
      for (const c of post.comments || []) {
        const ri = (c.replies || []).findIndex((r) => r.id === commentId);
        if (ri >= 0) {
          target = c.replies[ri];
          parentId = c.id;
          originalIndex = ri;
          break;
        }
      }
    }
    if (!target) return;
    const snapshot = JSON.parse(JSON.stringify(target));
    this.commit((s) => {
      const p = s.posts.find((x) => x.id === postId);
      if (!p) return;
      if (parentId) {
        const parent = (p.comments || []).find((c) => c.id === parentId);
        if (parent) parent.replies = (parent.replies || []).filter((r) => r.id !== commentId);
      } else {
        p.comments = (p.comments || []).filter((c) => c.id !== commentId);
      }
    });
    this.queueUndo({
      label: 'Comment deleted',
      toastMessage: 'Comment deleted · Undo',
      restoreFn: () => {
        this.commit((s) => {
          const p = s.posts.find((x) => x.id === postId);
          if (!p) return;
          if (parentId) {
            const parent = (p.comments || []).find((c) => c.id === parentId);
            if (parent) {
              const replies = [...(parent.replies || [])];
              const at = Math.max(0, Math.min(originalIndex, replies.length));
              replies.splice(at, 0, snapshot);
              parent.replies = replies;
            }
          } else {
            const comments = [...(p.comments || [])];
            const at = Math.max(0, Math.min(originalIndex, comments.length));
            comments.splice(at, 0, snapshot);
            p.comments = comments;
          }
        });
      },
    });
  }

  /* ══════════════════════════════════════════════════════════════
     RESONANCE
     ══════════════════════════════════════════════════════════════ */

  resonatePostToOwnDomain(postId) {
    let resultMsg = '';
    let creatorDomainId = null;
    this.commit((s) => {
      const orig = s.posts.find((p) => p.id === postId);
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!orig || !me) return;
      const author = s.domains.find((d) => d.id === orig.domainId);
      creatorDomainId = orig.authorDomainId || orig.domainId;
      if (orig.publicationState !== 'PUBLISHED') { resultMsg = 'Only published posts can be Resonated'; return; }
      if (orig.audienceScope === 'RESIDENTS_ONLY') { resultMsg = 'Author has restricted Resonance on this post'; return; }
      if (author?.resonancePolicy === 'OFF') { resultMsg = `@${author.handle} has disabled Resonance`; return; }
      if (author?.resonancePolicy === 'APPROVAL_REQUIRED') { resultMsg = `@${author.handle} requires approval — inbox coming soon`; return; }
      if (!orig.isResonanceEligible) { resultMsg = 'Author has restricted Resonance on this post'; return; }
      const alreadyEchoed = s.posts.some((p) => p.domainId === me.id && p.resonatedFromPostId === orig.id);
      if (alreadyEchoed) { resultMsg = 'Already Resonated in your Domain'; return; }
      orig.resonanceCount = (orig.resonanceCount || 0) + 1;
      const echoPost = {
        id: uid('post'), domainId: me.id, authorDomainId: me.id, ownerAccountId: 'acc_me',
        audienceScope: 'PUBLIC', territory: orig.territory || 'Creative',
        postType: 'RESONANCE_CARD', publicationState: 'PUBLISHED', moderationState: 'CLEARED',
        publishedAt: Date.now(), createdAt: Date.now(),
        resonatedFromDomainId: orig.domainId, resonatedFromPostId: orig.id,
        resonatedFromCreatorDomainId: creatorDomainId,
        body: `Featured inside my Domain from @${author ? author.handle : 'creator'}: ${orig.body.slice(0, 140)}`,
        media: orig.media ? { ...orig.media } : null,
        artworkSpec: orig.artworkSpec ? { ...orig.artworkSpec, subtitle: `Original by @${author ? author.handle : 'creator'} · Resonated by @${me.handle}` } : null,
        localImageUri: orig.localImageUri || null,
        images: Array.isArray(orig.images) ? orig.images.map((i) => ({ ...i })) : [],
        linkDomain: orig.linkDomain || null, linkTitle: orig.linkTitle || null,
        pollOptions: [], pollVotes: [], userVotedPollIndex: null,
        createdAtLabel: 'Just now',
        viewCount: 0, qualifiedReach: 0, avgWatchSeconds: null,
        reactions: {}, userReaction: null, comments: [],
        sharesCount: 0, savesCount: 0, isBookmarked: false, isPinned: false,
        isResonanceEligible: true, resonanceCount: 0,
        collaborationFormat: null, collaboratorHandle: null, isHiddenByUser: false,
      };
      s.posts = [echoPost, ...s.posts];
      s.resonanceLineage = [
        {
          id: uid('edge'), postId: orig.id,
          sourceDomainHandle: author ? author.handle : 'creator',
          hostDomainHandle: me.handle, hostDomainName: me.displayName,
          hopDepth: 1, qualifiedViewsContributed: 0, residentConversions: 0,
          timestamp: 'Just now', createdAt: Date.now(), isRevoked: false,
        },
        ...s.resonanceLineage,
      ];
      resultMsg = `Resonated to @${me.handle} with full attribution`;
    });
    if (resultMsg) this.toast(resultMsg);
    if (creatorDomainId && creatorDomainId !== CURRENT_USER_DOMAIN_ID) {
      this._pushNotification({
        recipientDomainId: creatorDomainId,
        category: 'EXPANSION', type: 'RESONANCE_ACTIVATED',
        title: 'Your post was Resonated',
        detail: `Another Domain featured your post with attribution.`,
        targetPostId: postId,
      });
    }
  }

  toggleLineageRevoked(edgeId) {
    let revoked = false;
    let hostDomainId = null;
    let originalPostId = null;
    this.commit((s) => {
      const e = s.resonanceLineage.find((x) => x.id === edgeId);
      if (!e) return;
      revoked = !e.isRevoked;
      e.isRevoked = revoked;
      originalPostId = e.postId;
      if (revoked) {
        const hostDomain = s.domains.find((d) => d.handle === e.hostDomainHandle);
        hostDomainId = hostDomain?.id || null;
        if (hostDomain) {
          s.posts = s.posts.filter((p) => {
            if (p.domainId !== hostDomain.id) return true;
            if (p.postType !== 'RESONANCE_CARD') return true;
            if (p.resonatedFromPostId === e.postId) return false;
            return true;
          });
        }
      }
    });
    if (revoked) {
      this.toast('Placement revoked — echo removed from host Domain');
      if (hostDomainId) {
        this._pushNotification({
          recipientDomainId: hostDomainId,
          category: 'EXPANSION', type: 'RESONANCE_REVOKED',
          title: 'Resonance placement revoked',
          detail: 'A creator revoked their Resonance permission for a placement in your Domain.',
          targetPostId: originalPostId,
        });
      }
    } else {
      this.toast('Placement attribution restored');
    }
  }

  /* ══════════════════════════════════════════════════════════════
     STORIES
     ══════════════════════════════════════════════════════════════ */

  publishStory({
    headline, caption, media = null, panels = null,
    audienceScope = 'PUBLIC', isTextOnly = true,
    pollQuestion = '', pollOptionA = '', pollOptionB = '', pollExtra = [], bg = null,
  }) {
    const normalizedPanels =
      Array.isArray(panels) && panels.length
        ? panels.map((p) => ({
            headline: String(p.headline || '').trim(),
            caption: String(p.caption || '').trim(),
            media: p.media || null,
          }))
        : [{ headline: String(headline || '').trim(), caption: String(caption || '').trim(), media: media || null }];
    const firstPanel = normalizedPanels[0];
    if (!firstPanel.headline) {
      this.toast('Enter a story headline');
      return null;
    }
    let created = null;
    const now = Date.now();
    this.commit((s) => {
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!me) return;
      const hasPoll = Boolean(pollQuestion.trim() && pollOptionA.trim() && pollOptionB.trim());
      created = {
        id: uid('st'), domainId: me.id, authorDomainId: me.id,
        audienceScope, publicationState: 'PUBLISHED', moderationState: 'CLEARED',
        isTextOnly, bg: isTextOnly && bg ? String(bg) : null,
        headline: firstPanel.headline,
        caption: firstPanel.caption || '24h ephemeral update from my Domain.',
        media: firstPanel.media, panels: normalizedPanels,
        createdAtLabel: 'Just now', createdAtAt: now,
        expiresAt: now + STORY_LIFETIME_MS, expiresInLabel: '24h left',
        archivedAt: null, highlightRefs: [], viewCount: 1, isViewed: false,
        viewers: [], reactions: {}, replies: [],
        pollQuestion: hasPoll ? pollQuestion.trim() : null,
        pollOptionA: hasPoll ? pollOptionA.trim() : null,
        pollOptionB: hasPoll ? pollOptionB.trim() : null,
        pollVotesA: 0, pollVotesB: 0,
        pollExtra: hasPoll ? (pollExtra || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 4) : [],
        pollVotesExtra: hasPoll ? (pollExtra || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 4).map(() => 0) : [],
        userPollChoice: null,
      };
      s.stories = [created, ...s.stories.filter((x) => x.domainId !== CURRENT_USER_DOMAIN_ID)];
    }, '24h Status published');
    return created;
  }

  getActiveStories() {
    const now = Date.now();
    const domMap = new Map(this.state.domains.map((d) => [d.id, d]));
    return this.state.stories.filter((st) => {
      if (st.archivedAt) return false;
      if (st.publicationState === 'REMOVED') return false;
      if (st.expiresAt && st.expiresAt <= now) return false;
      const dom = domMap.get(st.domainId);
      if (!dom || dom.isBlocked) return false;
      const canView = st.audienceScope === 'PUBLIC' || dom.isOwnDomain || dom.isCurrentUserResident;
      if (!canView) return false;
      if (this.state.mutedStoryDomains.includes(st.domainId) && !dom.isOwnDomain) return false;
      return true;
    });
  }

  getArchivedStoriesFor(domainId) {
    if (domainId !== CURRENT_USER_DOMAIN_ID) return [];
    const now = Date.now();
    return this.state.stories.filter(
      (st) => st.domainId === domainId && (st.archivedAt || (st.expiresAt && st.expiresAt <= now))
    );
  }

  archiveStory(storyId) {
    this.commit((s) => {
      const st = s.stories.find((x) => x.id === storyId && x.domainId === CURRENT_USER_DOMAIN_ID);
      if (st && !st.archivedAt) st.archivedAt = Date.now();
    }, 'Story archived');
  }

  recordStoryView(storyId, viewerDomainId = CURRENT_USER_DOMAIN_ID) {
    this.commit((s) => {
      const st = s.stories.find((x) => x.id === storyId);
      if (!st) return;
      const viewers = Array.isArray(st.viewers) ? st.viewers : [];
      if (!viewers.includes(viewerDomainId)) {
        st.viewers = [...viewers, viewerDomainId];
        st.viewCount = (st.viewCount || 0) + 1;
      }
      if (!st.isViewed) st.isViewed = true;
    });
  }

  reactToStory(storyId, reactionType) {
    this.commit((s) => {
      const st = s.stories.find((x) => x.id === storyId);
      if (!st) return;
      const reactions = { ...(st.reactions || {}) };
      reactions[reactionType] = (reactions[reactionType] || 0) + 1;
      st.reactions = reactions;
    }, 'Story reaction sent');
  }

  replyToStory(storyId, text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    let ownerDomainId = null;
    this.commit((s) => {
      const st = s.stories.find((x) => x.id === storyId);
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!st || !me) return;
      ownerDomainId = st.domainId;
      st.replies = [
        ...(st.replies || []),
        {
          id: uid('sr'), authorDomainId: me.id, authorName: me.displayName,
          authorHandle: me.handle, text: clean, timestamp: 'Just now', createdAt: Date.now(),
        },
      ];
    }, 'Reply sent');
    if (ownerDomainId && ownerDomainId !== CURRENT_USER_DOMAIN_ID) {
      this._pushNotification({
        recipientDomainId: ownerDomainId,
        category: 'SOCIAL', type: 'STORY_REPLY',
        title: 'New reply to your Status',
        detail: 'Someone replied to your 24h Status.',
      });
    }
  }

  muteStoryDomain(domainId) {
    if (domainId === CURRENT_USER_DOMAIN_ID) return;
    let name = 'Domain';
    this.commit((s) => {
      const d = s.domains.find((x) => x.id === domainId);
      if (d) name = d.displayName;
      if (!s.mutedStoryDomains.includes(domainId)) s.mutedStoryDomains = [...s.mutedStoryDomains, domainId];
    });
    this.toast(`Muted ${name}'s stories`);
  }

  unmuteStoryDomain(domainId) {
    this.commit((s) => {
      s.mutedStoryDomains = s.mutedStoryDomains.filter((id) => id !== domainId);
    }, 'Stories unmuted');
  }

  isStoryMutedByDomain(domainId) {
    return this.state.mutedStoryDomains.includes(domainId);
  }

  markStoryViewed(storyId) {
    this.recordStoryView(storyId, CURRENT_USER_DOMAIN_ID);
  }

  voteStoryPoll(storyId, choiceIndex) {
    let ownerDomainId = null;
    this.commit((s) => {
      const st = s.stories.find((x) => x.id === storyId);
      if (!st || !st.pollQuestion) return;
      if (st.userPollChoice === choiceIndex) return;
      ownerDomainId = st.domainId;
      if (st.userPollChoice === 0) st.pollVotesA = Math.max(0, (st.pollVotesA || 1) - 1);
      if (st.userPollChoice === 1) st.pollVotesB = Math.max(0, (st.pollVotesB || 1) - 1);
      if (st.userPollChoice >= 2 && st.pollVotesExtra) {
        st.pollVotesExtra[st.userPollChoice - 2] = Math.max(0, (st.pollVotesExtra[st.userPollChoice - 2] || 1) - 1);
      }
      if (choiceIndex >= 2 && st.pollVotesExtra) {
        st.pollVotesExtra[choiceIndex - 2] = (st.pollVotesExtra[choiceIndex - 2] || 0) + 1;
      }
      if (choiceIndex === 0) st.pollVotesA = (st.pollVotesA || 0) + 1;
      if (choiceIndex === 1) st.pollVotesB = (st.pollVotesB || 0) + 1;
      st.userPollChoice = choiceIndex;
    }, 'Story poll vote recorded');
    if (ownerDomainId && ownerDomainId !== CURRENT_USER_DOMAIN_ID) {
      this._pushNotification({
        recipientDomainId: ownerDomainId,
        category: 'SOCIAL', type: 'STORY_POLL_VOTE',
        title: 'New vote on your Status poll',
        detail: 'Someone voted on your 24h Status poll.',
      });
    }
  }

  editStory(storyId, { headline, caption, audienceScope, pollQuestion, pollOptionA, pollOptionB, pollExtra }) {
    this.commit((s) => {
      const st = s.stories.find((x) => x.id === storyId && x.domainId === CURRENT_USER_DOMAIN_ID);
      if (!st) return;
      const cleanHead = String(headline || '').trim();
      if (cleanHead) st.headline = cleanHead;
      if (caption !== undefined) st.caption = String(caption).trim();
      if (audienceScope === 'PUBLIC' || audienceScope === 'RESIDENTS_ONLY') st.audienceScope = audienceScope;
      const pq = String(pollQuestion || '').trim();
      const pa = String(pollOptionA || '').trim();
      const pb = String(pollOptionB || '').trim();
      if (pq && pa && pb) {
        st.pollQuestion = pq;
        st.pollOptionA = pa;
        st.pollOptionB = pb;
        if (Array.isArray(pollExtra)) {
          const prev = st.pollExtra || [];
          const prevVotes = st.pollVotesExtra || [];
          const clean = pollExtra.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 4);
          st.pollVotesExtra = clean.map((label) => {
            const at = prev.indexOf(label);
            return at >= 0 ? (prevVotes[at] || 0) : 0;
          });
          st.pollExtra = clean;
          const maxChoice = 2 + clean.length;
          if (st.userPollChoice != null && st.userPollChoice >= maxChoice) st.userPollChoice = null;
        }
      } else {
        st.pollQuestion = null;
        st.pollOptionA = null;
        st.pollOptionB = null;
        st.pollExtra = [];
        st.pollVotesExtra = [];
        st.pollVotesA = 0;
        st.pollVotesB = 0;
        st.userPollChoice = null;
      }
      st.isEdited = true;
    }, '24h Status updated');
  }

  deleteStory(storyId) {
    const story = this.state.stories.find((x) => x.id === storyId && x.domainId === CURRENT_USER_DOMAIN_ID);
    if (!story) return;
    const snapshot = JSON.parse(JSON.stringify(story));
    const originalIndex = this.state.stories.findIndex((s) => s.id === storyId);
    this.commit((s) => {
      s.stories = s.stories.filter((x) => !(x.id === storyId && x.domainId === CURRENT_USER_DOMAIN_ID));
    });
    this.queueUndo({
      label: 'Status deleted',
      toastMessage: 'Status deleted · Undo',
      restoreFn: () => {
        this.commit((s) => {
          const at = Math.max(0, Math.min(originalIndex, s.stories.length));
          s.stories.splice(at, 0, snapshot);
        });
      },
    });
  }

  /* ══════════════════════════════════════════════════════════════
     FRONTIERS / NOTIFICATIONS
     ══════════════════════════════════════════════════════════════ */

  respondFrontier(frontierId, nextStatus) {
    this.commit((s) => {
      const f = s.frontiers.find((x) => x.id === frontierId);
      if (f) f.status = nextStatus;
    }, nextStatus === 'Joined' ? 'Joined Expansion opportunity' : 'Frontier invitation declined');
  }

  markNotificationRead(notifId) {
    this.commit((s) => {
      const n = s.notifications.find((x) => x.id === notifId);
      if (n) n.isRead = true;
    });
  }

  markAllNotificationsRead() {
    this.commit((s) => {
      s.notifications.forEach((n) => { n.isRead = true; });
    }, 'All notifications marked read');
  }

  /* ══════════════════════════════════════════════════════════════
     MESSAGES
     ══════════════════════════════════════════════════════════════ */

  openThread(threadId) {
    this.commit((s) => {
      const t = s.messageThreads.find((x) => x.id === threadId);
      if (t) t.unreadCount = 0;
    });
  }

  acceptMessageRequest(threadId) {
    this.commit((s) => {
      const t = s.messageThreads.find((x) => x.id === threadId);
      if (t) { t.isRequest = false; t.contextLabel = 'Direct Message'; t.unreadCount = 0; }
    }, 'Message request accepted');
  }

  sendMessage(threadId, text, attachment = null, replyToSnippet = null) {
    const clean = String(text || '').trim();
    if (!clean && !attachment) return;
    let peerDomainId = null;
    this.commit((s) => {
      const t = s.messageThreads.find((x) => x.id === threadId);
      const me = s.domains.find((d) => d.id === CURRENT_USER_DOMAIN_ID);
      if (!t || !me) return;
      peerDomainId = t.peerDomainId || null;
      t.isRequest = false;
      t.unreadCount = 0;
      t.messages = [
        ...(t.messages || []),
        {
          id: uid('m'), senderName: me.displayName, senderHandle: me.handle,
          text: clean, attachment: attachment || null,
          replyToSnippet: replyToSnippet || null,
          reaction: null, timestamp: 'Just now', createdAt: Date.now(), isFromMe: true,
        },
      ];
    });
    if (peerDomainId && peerDomainId !== CURRENT_USER_DOMAIN_ID) {
      this._pushNotification({
        recipientDomainId: peerDomainId,
        category: 'SOCIAL', type: 'MESSAGE',
        title: 'New message', detail: 'You received a new message.',
      });
    }
  }

  openOrCreateThreadForDomain(domainId) {
    let targetId = null;
    this.commit((s) => {
      const existing = s.messageThreads.find((t) => t.peerDomainId === domainId);
      if (existing) { existing.unreadCount = 0; targetId = existing.id; return; }
      const dom = s.domains.find((d) => d.id === domainId);
      if (!dom) return;
      const newThread = {
        id: uid('msg_t'), peerDomainId: dom.id, peerName: dom.displayName,
        peerHandle: dom.handle, peerInitials: dom.initials, peerVerified: dom.isVerified,
        isRequest: false, contextLabel: 'Direct Message', unreadCount: 0, messages: [],
      };
      s.messageThreads = [newThread, ...s.messageThreads];
      targetId = newThread.id;
    });
    return targetId;
  }

  reactToMessage(threadId, messageId, reactionLabel) {
    this.commit((s) => {
      const t = s.messageThreads.find((x) => x.id === threadId);
      if (!t) return;
      const m = (t.messages || []).find((msg) => msg.id === messageId);
      if (!m) return;
      m.reaction = m.reaction === reactionLabel ? null : reactionLabel;
    });
  }

  shareMessageToDomain(threadId, messageId) {
    const t = this.state.messageThreads.find((x) => x.id === threadId);
    const m = t?.messages?.find((msg) => msg.id === messageId);
    if (!m) return null;
    const isMedia = m.attachment && (m.attachment.kind === 'image' || m.attachment.kind === 'gif');
    return this.publishPost({
      body: `${m.text || 'Shared from conversation'}${m.isFromMe ? '' : ` — via @${t.peerHandle}`}`,
      audienceScope: 'PUBLIC', territory: 'Everyday',
      localImageUri: isMedia ? m.attachment.dataUrl : null,
      allowResonance: true,
    });
  }

  editMessage(threadId, messageId, newText, { attachment, removeAttachment = false } = {}) {
    const clean = String(newText || '').trim();
    this.commit((s) => {
      const t = s.messageThreads.find((x) => x.id === threadId);
      if (!t) return;
      const m = (t.messages || []).find((msg) => msg.id === messageId && msg.isFromMe);
      if (!m) return;
      if (!clean && !m.attachment && !attachment) return;
      m.text = clean;
      if (removeAttachment) m.attachment = null;
      else if (attachment) m.attachment = attachment;
      m.isEdited = true;
    }, 'Message updated');
  }

  deleteMessage(threadId, messageId) {
    this.commit((s) => {
      const t = s.messageThreads.find((x) => x.id === threadId);
      if (!t) return;
      t.messages = (t.messages || []).filter((msg) => !(msg.id === messageId && msg.isFromMe));
    }, 'Message unsent');
  }

  /* ══════════════════════════════════════════════════════════════
     RESET
     ══════════════════════════════════════════════════════════════ */

  resetDemoData() {
    this._clearUndo();
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    this.state = createDefaultState();
    this.persist();
    this.applyTheme(this.state.isDarkMode);
    this.emit();
    this.toast('Demo data restored to original seed', { type: 'success' });
  }
}

/* ═══════════════════════════════════════════════════════════════
   FACTORY + SINGLETON
   ═══════════════════════════════════════════════════════════════ */

export function createStore() {
  return new DomaneStore();
}

export const store = createStore();