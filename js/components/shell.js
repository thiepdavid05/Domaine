/* ============================================================================
   DOMANE APP SHELL
   ═══════════════════════════════════════════════════════════════════════════
   POLISH PASS 3:
     • Home page uses `header: 'brand'` (solid header with logo + title).
     • NO profile avatar in header chrome — avatar lives in bottom nav.
     • `.top-header--minimal` variant removed entirely.
     • Pill nav: Home · Messages · [+] · Alerts · Avatar (5 slots).
     • Menu dropdown now includes Search (was missing).
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { registerServiceWorker } from '../core/sw-register.js';
import { esc, formatCompactCount, computeDgiScore, formatRankBadge } from '../core/utils.js';
import { icon, renderAvatar, renderVerifiedBadge } from './icons.js';
import { openQuickComposeModal } from './modals.js';
import { initLongPress, showComposeMenu } from './gestures.js';
import { initErrorBoundary } from '../core/error-boundary.js';
import { ensureSkipLink, initKeyboardShortcuts, announce } from '../core/a11y.js';
import { setPageTitle } from '../core/page-title.js';
import { initLogoEasterEgg } from '../core/celebrations.js';
import { initPullToRefresh } from './pullToRefresh.js';

/* ═══════════════════════════════════════════════════════════════
   PAGE CONFIG
   ═══════════════════════════════════════════════════════════════ */

const PAGE_CONFIG = {
  home:          { header: 'brand',   title: 'Home',        actions: ['compose', 'alerts', 'menu'],  nav: 'bottom', ptr: true,  auth: true,  sidebar: 'home' },
  explore:       { header: 'brand',   title: 'Explore',     actions: ['search', 'menu'],             nav: 'bottom', ptr: true,  auth: true,  sidebar: 'explore' },
  search:        { header: 'back',    title: 'Search',      actions: [],                             nav: 'bottom', ptr: false, auth: true,  sidebar: 'explore' },
  rankings:      { header: 'back',    title: 'Top 100',     actions: ['info', 'menu'],               nav: 'bottom', ptr: true,  auth: true,  sidebar: 'rankings' },
  expansion:     { header: 'back',    title: 'Expansion',   actions: ['info'],                       nav: 'bottom', ptr: true,  auth: true,  sidebar: 'expansion' },
  studio:        { header: 'back',    title: 'Studio',      actions: ['export', 'menu'],             nav: 'bottom', ptr: true,  auth: true,  sidebar: 'studio' },
  messages:      { header: 'back',    title: 'Messages',    actions: ['compose'],                    nav: 'none',   ptr: true,  auth: true,  sidebar: 'messages' },
  notifications: { header: 'back',    title: 'Notifications', actions: ['mark-read'],                nav: 'bottom', ptr: true,  auth: true,  sidebar: 'notifications' },
  post:          { header: 'back',    title: 'Post',        actions: ['share', 'more'],              nav: 'bottom', ptr: false, auth: true,  sidebar: 'home' },
  profile:       { header: 'auto',    title: 'Domain',      actions: 'dynamic',                      nav: 'bottom', ptr: true,  auth: true,  sidebar: 'profile' },
  compose:       { header: 'close',   title: 'Compose',     actions: ['publish'],                    nav: 'none',   ptr: false, auth: true,  sidebar: 'home' },
  stories:       { header: 'back',    title: 'Statuses',    actions: ['compose'],                    nav: 'bottom', ptr: true,  auth: true,  sidebar: 'home' },
  saved:         { header: 'back',    title: 'Saved',       actions: ['filter'],                     nav: 'bottom', ptr: true,  auth: true,  sidebar: 'profile' },
  residents:     { header: 'back',    title: 'Residents',   actions: ['filter'],                     nav: 'bottom', ptr: true,  auth: true,  sidebar: 'profile' },
  settings:      { header: 'back',    title: 'Settings',    actions: [],                             nav: 'none',   ptr: false, auth: true,  sidebar: 'profile' },
  about:         { header: 'back',    title: 'About',       actions: [],                             nav: 'none',   ptr: false, auth: false, sidebar: 'profile' },
  insights:      { redirect: true },
  onboarding:    { chrome: false },
  signup:        { chrome: false },
};

const PUBLIC_PAGES = new Set(['about', 'onboarding', 'signup', 'insights']);

const SIDEBAR_ITEMS = [
  { key: 'home',          label: 'Home',          href: 'index.html',         icon: 'home' },
  { key: 'explore',       label: 'Explore',       href: 'explore.html',       icon: 'explore' },
  { key: 'rankings',      label: 'Top 100',       href: 'rankings.html',      icon: 'rankings' },
  { key: 'expansion',     label: 'Expansion',     href: 'expansion.html',     icon: 'expansion' },
  { key: 'studio',        label: 'Studio',        href: 'studio.html',        icon: 'studio' },
  { key: 'messages',      label: 'Messages',      href: 'messages.html',      icon: 'messages',     badgeKey: 'messages' },
  { key: 'notifications', label: 'Notifications', href: 'notifications.html', icon: 'alerts',       badgeKey: 'alerts' },
  { key: 'profile',       label: 'Domain',        href: 'profile.html',       icon: 'users' },
];

/* ═══════════════════════════════════════════════════════════════
   PILL NAV — 5 slots with raised center +
   ═══════════════════════════════════════════════════════════════ */

const PILL_NAV_ITEMS = [
  { key: 'home',          href: 'index.html',         icon: 'home',      label: 'Home',          slot: 'left-1' },
  { key: 'messages',      href: 'messages.html',      icon: 'messages',  label: 'Messages',      slot: 'left-2' },
  { key: 'rankings',      href: 'rankings.html',      icon: 'rankings',  label: 'Top 100',       slot: 'right-1' },
  { key: 'profile',       href: 'profile.html',       icon: 'users',     label: 'Profile',       slot: 'right-2' },
];

/* ═══════════════════════════════════════════════════════════════
   MODULE STATE
   ═══════════════════════════════════════════════════════════════ */

let headerMenuOpen = false;
let headerScrollListenerAttached = false;
let avatarLoadHandlersAttached = false;
let prevUnreadMsgs = null;
let prevUnreadAlerts = null;
let currentPage = null;
let currentPageContext = {};
let currentOnHeaderAction = {};
let currentOnRefresh = null;
let activePullToRefresh = null;

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */

function detectPageFromUrl() {
  const file = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
  return file === 'index' ? 'home' : file;
}

function isSignedInAndOnboarded() {
  try {
    const onboarded = localStorage.getItem('domane_onboarded_v1') === '1';
    if (!onboarded) return false;
    const raw = localStorage.getItem('domane_mpa_state_v1');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.session?.signedIn === true;
  } catch {
    return false;
  }
}

function requiresAuth(page) {
  return !PUBLIC_PAGES.has(page);
}

function smartBack(fallback = 'index.html') {
  let sameOrigin = false;
  try {
    sameOrigin = document.referrer && new URL(document.referrer).origin === location.origin;
  } catch {}
  if (sameOrigin && history.length > 1) history.back();
  else location.href = fallback;
}

/* ═══════════════════════════════════════════════════════════════
   ACTION FACTORY
   ═══════════════════════════════════════════════════════════════ */

function buildAction(actionKey, ctx) {
  const { onRefresh, pageContext } = ctx;
  const custom = currentOnHeaderAction[actionKey];

  switch (actionKey) {
    case 'back':
      return { key: 'back', icon: 'back', label: 'Back', onClick: () => smartBack(pageContext.backFallback || 'index.html') };
    case 'close':
      return { key: 'close', icon: 'close', label: 'Close', onClick: () => smartBack(pageContext.closeFallback || 'index.html') };
    case 'menu':
      if (custom) return { key: 'menu', icon: 'menu', label: 'Menu', onClick: custom };
      return {
        key: 'menu',
        icon: headerMenuOpen ? 'close' : 'menu',
        label: 'Menu',
        onClick: () => {
          headerMenuOpen = !headerMenuOpen;
          renderChrome(currentPage, { pageContext: currentPageContext, onRefresh: currentOnRefresh });
        },
      };
    case 'compose':
      return { key: 'compose', icon: 'plus', label: 'Publish', onClick: custom || (() => openQuickComposeModal(onRefresh)) };
    case 'search':
      return { key: 'search', icon: 'search', label: 'Search', href: 'search.html' };
    case 'alerts':
      return { key: 'alerts', icon: 'alerts', label: 'Notifications', href: 'notifications.html', badge: store.getUnreadNotificationsCount() };
    case 'edit':
      return custom ? { key: 'edit', icon: 'settings', label: 'Edit', onClick: custom } : null;
    case 'message':
      return custom ? { key: 'message', icon: 'messages', label: 'Message', onClick: custom } : null;
    case 'join': {
      const domainId = pageContext?.domainId;
      const domain = domainId ? store.getDomainById(domainId) : null;
      const isResident = Boolean(domain?.isCurrentUserResident);
      return {
        key: 'join',
        icon: isResident ? 'check' : 'users',
        label: isResident ? 'Resident' : 'Join Domain',
        onClick: custom || (() => { if (domainId) store.toggleResident(domainId); }),
      };
    }
    case 'share':
      return { key: 'share', icon: 'share', label: 'Share', onClick: custom || (() => store.toast('Share not available here')) };
    case 'more':
      return { key: 'more', icon: 'dots', label: 'More', onClick: custom || (() => store.toast('More options not available')) };
    case 'info':
      return { key: 'info', icon: 'info', label: 'Info', onClick: custom || (() => store.toast('Info coming from page context')) };
    case 'filter':
      return { key: 'filter', icon: 'menu', label: 'Filter', onClick: custom || (() => store.toast('Filter coming from page context')) };
    case 'mark-read': {
      const unread = store.getUnreadNotificationsCount();
      if (unread === 0 && !custom) return null;
      return { key: 'mark-read', icon: 'check', label: unread > 0 ? `Mark ${unread} as read` : 'Mark all read', onClick: custom || (() => store.markAllNotificationsRead()) };
    }
    case 'export':
      return { key: 'export', icon: 'link', label: 'Export', onClick: custom || (() => store.toast('Export not available')) };
    case 'publish':
      return { key: 'publish', icon: 'check', label: 'Publish', onClick: custom || (() => store.toast('Publish not available')) };
    default:
      return null;
  }
}

function resolveHeaderActions(config, ctx) {
  if (config.actions === 'dynamic') {
    const isOwnProfile = Boolean(ctx.pageContext?.isOwnProfile);
    return isOwnProfile ? ['edit', 'share', 'menu'] : ['message', 'join', 'menu'];
  }
  return Array.isArray(config.actions) ? config.actions : [];
}

/* ═══════════════════════════════════════════════════════════════
   RENDER: HEADER
   ═══════════════════════════════════════════════════════════════ */

function renderAction(action) {
  if (!action) return '';
  const inner = `
    ${icon(action.icon, 20)}
    ${action.badge && action.badge > 0 ? `<span class="icon-badge" aria-hidden="true">${action.badge > 9 ? '9+' : action.badge}</span>` : ''}
  `;
  if (action.href) return `<a href="${esc(action.href)}" class="icon-action-btn" aria-label="${esc(action.label)}">${inner}</a>`;
  return `<button type="button" class="icon-action-btn" data-hdr-action="${esc(action.key)}" aria-label="${esc(action.label)}">${inner}</button>`;
}

function renderHeader(config, ctx) {
  if (!config || config.header === 'none') return;
  const headerEl = document.getElementById('shell-header');
  if (!headerEl) return;

  const mode = config.header;
  const title = ctx.pageContext?.titleOverride || config.title || 'Domane';
  const me = store.getOwnDomain();

  headerEl.classList.toggle('top-header--sub', mode === 'back' || mode === 'close');
  headerEl.dataset.mode = mode;

  const actionKeys = resolveHeaderActions(config, ctx);
  const actions = actionKeys.map((key) => buildAction(key, ctx)).filter(Boolean);
  const actionsHtml = actions.map(renderAction).join('');

  let brandHtml = '';
  if (mode === 'brand') {
    brandHtml = `
      <a href="index.html" class="top-header__logo" aria-label="Domane Home">
        <img src="assets/images/domane-logo.png" alt="" />
      </a>
      <span class="top-header__title">${esc(title)}</span>
    `;
  } else if (mode === 'back') {
    brandHtml = `
      <button type="button" class="hdr-back" data-hdr-action="back" aria-label="Back">${icon('back', 20)}</button>
      <div class="top-header__titlewrap"><span class="top-header__title">${esc(title)}</span></div>
    `;
  } else if (mode === 'close') {
    brandHtml = `
      <button type="button" class="hdr-back" data-hdr-action="close" aria-label="Close">${icon('close', 20)}</button>
      <div class="top-header__titlewrap"><span class="top-header__title">${esc(title)}</span></div>
    `;
  } else if (mode === 'auto') {
    const isOwn = Boolean(ctx.pageContext?.isOwnProfile);
    brandHtml = isOwn
      ? `<a href="index.html" class="top-header__logo" aria-label="Domane Home"><img src="assets/images/domane-logo.png" alt="" /></a>
         <div class="top-header__titlewrap"><span class="top-header__title">${esc(title)}</span></div>`
      : `<button type="button" class="hdr-back" data-hdr-action="back" aria-label="Back">${icon('back', 20)}</button>
         <div class="top-header__titlewrap"><span class="top-header__title">${esc(title)}</span></div>`;
  }

  headerEl.innerHTML = `
    <div class="offline-banner" id="offline-banner" role="status" aria-live="polite">
      Offline mode — Cached Domains and local changes remain available.
    </div>
    <div class="top-header__inner">
      <div class="top-header__brand">${brandHtml}</div>
      <div class="top-header__actions">${actionsHtml}</div>
    </div>
    ${headerMenuOpen && !ctx.onHeaderAction?.menu ? renderHeaderMenu(me) : ''}
  `;

  headerEl.querySelectorAll('[data-hdr-action]').forEach((el) => {
    const key = el.getAttribute('data-hdr-action');
    const action = actions.find((a) => a.key === key) || buildAction(key, ctx);
    if (!action) return;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (action.onClick) action.onClick();
    });
  });

  const logoEl = headerEl.querySelector('.top-header__logo');
  if (logoEl) initLogoEasterEgg(logoEl);

  if (headerMenuOpen) {
    headerEl.querySelector('#hdr-theme-btn')?.addEventListener('click', () => {
      store.toggleTheme();
      renderChrome(currentPage, { pageContext: currentPageContext, onRefresh: currentOnRefresh });
    });
  }
}

function renderHeaderMenu(me) {
  const state = store.getState();
  const signedIn = store.isSignedIn();
  if (!signedIn) {
    return `
      <div class="hdr-menu" id="hdr-menu" role="menu" aria-label="Menu">
        <a class="hdr-menu__item" href="signup.html?mode=signin" role="menuitem">${icon('users', 19)}<span>Sign in</span></a>
        <a class="hdr-menu__item" href="onboarding.html" role="menuitem">${icon('info', 19)}<span>Start the intro</span></a>
        <div class="hdr-menu__sep"></div>
        <a class="hdr-menu__item" href="about.html" role="menuitem">${icon('info', 19)}<span>About Domane</span></a>
      </div>
    `;
  }
  return `
    <div class="hdr-menu" id="hdr-menu" role="menu" aria-label="Menu">
      <a href="profile.html" class="hdr-menu__me" role="menuitem">
        ${renderAvatar(me, 40)}
        <div style="min-width:0;">
          <div class="t-label t-ellipsis">${esc(me?.displayName || 'Your Domain')}</div>
          <div class="t-micro t-ellipsis">@${esc(me?.handle || 'domain')}</div>
        </div>
      </a>
      <a class="hdr-menu__item" href="search.html" role="menuitem">${icon('search', 19)}<span>Search</span></a>
      <a class="hdr-menu__item" href="saved.html" role="menuitem">${icon('bookmark', 19)}<span>Saved</span></a>
      <a class="hdr-menu__item" href="residents.html" role="menuitem">${icon('users', 19)}<span>Residents</span></a>
      <a class="hdr-menu__item" href="stories.html" role="menuitem">${icon('story', 19)}<span>24h Status</span></a>
      <a class="hdr-menu__item" href="studio.html" role="menuitem">${icon('studio', 19)}<span>Studio</span></a>
      <a class="hdr-menu__item" href="rankings.html" role="menuitem">${icon('rankings', 19)}<span>Top 100</span></a>
      <a class="hdr-menu__item" href="expansion.html" role="menuitem">${icon('expansion', 19)}<span>Expansion</span></a>
      <div class="hdr-menu__sep"></div>
      <button type="button" class="hdr-menu__item" id="hdr-theme-btn" role="menuitem" aria-pressed="${state.isDarkMode}">
        ${icon(state.isDarkMode ? 'sun' : 'moon', 19)}<span>${state.isDarkMode ? 'Light mode' : 'Dark mode'}</span>
      </button>
      <a class="hdr-menu__item" href="settings.html" role="menuitem">${icon('settings', 19)}<span>Settings</span></a>
      <a class="hdr-menu__item" href="about.html" role="menuitem">${icon('info', 19)}<span>About Domane</span></a>
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   RENDER: SIDEBAR
   ═══════════════════════════════════════════════════════════════ */

function renderSidebar(config, ctx) {
  const sidebarEl = document.getElementById('shell-sidebar');
  if (!sidebarEl) return;

  const sidebarKey = config?.sidebar || 'home';
  const me = store.getOwnDomain();
  const unreadMsgs = store.getUnreadMessagesCount();
  const unreadAlerts = store.getUnreadNotificationsCount();
  const signedIn = store.isSignedIn();

  sidebarEl.innerHTML = `
    <nav class="sidebar-nav" aria-label="Primary navigation">
      ${SIDEBAR_ITEMS.map((item) => {
        const count = item.badgeKey === 'messages' ? unreadMsgs : item.badgeKey === 'alerts' ? unreadAlerts : 0;
        const isActive = sidebarKey === item.key;
        return `
          <a href="${item.href}"
             class="sidebar-nav__item ${isActive ? 'is-active' : ''}"
             title="${esc(item.label)}"
             aria-current="${isActive ? 'page' : 'false'}"
             ${count > 0 ? `aria-label="${esc(item.label)}, ${count} unread"` : ''}>
            ${icon(isActive && item.icon === 'home' ? 'home-filled' : item.icon, 21)}
            <span class="sidebar-label">${esc(item.label)}</span>
            ${count > 0 ? `<span class="sidebar-nav__badge" aria-hidden="true">${count}</span>` : ''}
          </a>
        `;
      }).join('')}
    </nav>
    <div class="sidebar-footer">
      ${signedIn ? `
        <button type="button" class="sidebar-cta" id="sidebar-compose-btn" aria-label="New Post">
          ${icon('plus', 18)}<span class="sidebar-label">New Post</span>
        </button>
        <a href="profile.html" class="sidebar-nav__item" title="Your Domain" aria-current="${sidebarKey === 'profile' ? 'page' : 'false'}">
          ${renderAvatar(me, 30)}
          <div class="sidebar-label" style="min-width:0;">
            <div class="t-label t-ellipsis">${esc(me?.displayName || 'Your Domain')}</div>
            <div class="t-micro t-ellipsis">@${esc(me?.handle || 'domain')}</div>
          </div>
        </a>
      ` : `<a href="signup.html?mode=signin" class="sidebar-cta" aria-label="Sign in">${icon('users', 18)}<span class="sidebar-label">Sign in</span></a>`}
    </div>
  `;

  const composeBtn = document.getElementById('sidebar-compose-btn');
  if (composeBtn) {
    composeBtn.addEventListener('click', () => openQuickComposeModal(ctx.onRefresh));
    initLongPress({
      container: composeBtn,
      delay: 420,
      onTrigger: () => {
        showComposeMenu({
          anchorEl: composeBtn,
          onSelect: (opt) => { if (opt?.href) window.location.href = opt.href; },
        });
      },
    });
  }
}

/* ═══════════════════════════════════════════════════════════════
   RENDER: RIGHT RAIL
   ═══════════════════════════════════════════════════════════════ */

function renderRightRail() {
  const railEl = document.getElementById('shell-right-rail');
  if (!railEl) return;

  const state = store.getState();
  const me = store.getOwnDomain();
  const topDomains = [...state.domains]
    .filter((d) => !d.isBlocked && d.rankPosition >= 1 && d.rankPosition <= 100)
    .sort((a, b) => a.rankPosition - b.rankPosition)
    .slice(0, 4);
  const dgiScore = computeDgiScore(me?.dgi);
  const ownRank = me?.rankPosition;
  const ownRankBadge = formatRankBadge(ownRank);

  railEl.innerHTML = `
    <section class="right-card" aria-labelledby="rail-pulse-title">
      <div class="right-card__head">
        <span class="right-card__title" id="rail-pulse-title">Your Domain Pulse</span>
        <a href="studio.html" class="right-card__link">Studio</a>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;">
        <div>
          <div class="t-metric" style="font-size:1.4rem;color:${ownRank ? 'var(--brand-blue)' : 'var(--text-secondary)'};">${ownRankBadge}</div>
          <div class="t-micro">Private Rank ${ownRank ? `(+${me?.rankDelta || 0})` : '· not yet ranked'}</div>
        </div>
        <div style="text-align:right;">
          <div class="t-metric" style="font-size:1.15rem;">${dgiScore}</div>
          <div class="t-micro">DGI · ${formatCompactCount(me?.residentCount || 0)} Residents</div>
        </div>
      </div>
    </section>

    <section class="right-card" aria-labelledby="rail-movers-title">
      <div class="right-card__head">
        <span class="right-card__title" id="rail-movers-title">Top Movers · Top 100</span>
        <a href="rankings.html" class="right-card__link">Full Board</a>
      </div>
      ${topDomains.map((d) => `
        <a href="profile.html?id=${encodeURIComponent(d.id)}" class="rail-domain-row">
          ${renderAvatar(d, 34)}
          <div class="rail-domain-meta">
            <div class="rail-domain-name">
              <span class="t-ellipsis">${esc(d.displayName)}</span>
              ${renderVerifiedBadge(d.isVerified)}
            </div>
            <div class="rail-domain-sub">${formatRankBadge(d.rankPosition)} · ${esc(d.category)} · ${formatCompactCount(d.residentCount)}</div>
          </div>
          <span class="t-label" style="color:var(--brand-blue);">${computeDgiScore(d.dgi)}</span>
        </a>
      `).join('')}
    </section>

    <section class="right-card" aria-labelledby="rail-spaces-title">
      <div class="right-card__head">
        <span class="right-card__title" id="rail-spaces-title">Quick Spaces</span>
      </div>
      <div class="rail-links-grid">
        ${[
          { label: 'Compose', href: 'compose.html' },
          { label: 'Search', href: 'search.html' },
          { label: 'Saved', href: 'saved.html' },
          { label: 'Residents', href: 'residents.html' },
          { label: '24h Status', href: 'stories.html' },
          { label: 'Settings', href: 'settings.html' },
          { label: 'About', href: 'about.html' },
        ].map((l) => `<a href="${l.href}" class="rail-mini-link">${esc(l.label)}</a>`).join('')}
      </div>
    </section>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   RENDER: PILL NAV (5 slots with raised center +)
   ═══════════════════════════════════════════════════════════════ */

function renderPillNav(config, ctx) {
  const navEl = document.getElementById('shell-pill-nav');
  if (!navEl) return;

  if (config?.nav === 'none') {
    navEl.innerHTML = '';
    navEl.style.display = 'none';
    document.body.classList.add('no-bottom-nav');
    return;
  }

  document.body.classList.remove('no-bottom-nav');
  navEl.style.display = '';

  const sidebarKey = config?.sidebar || 'home';
  const me = store.getOwnDomain();
  const signedIn = store.isSignedIn();
  const unreadMsgs = store.getUnreadMessagesCount();
  const unreadAlerts = store.getUnreadNotificationsCount();

  const navBtn = (item) => {
    const isActive = sidebarKey === item.key;
    const count = item.key === 'messages' ? unreadMsgs : item.key === 'notifications' ? unreadAlerts : 0;

    if (item.key === 'profile') {
      return `
        <a href="${item.href}"
           class="pill-nav__btn pill-nav__avatar-btn ${isActive ? 'is-active' : ''}"
           aria-label="${esc(item.label)}"
           aria-current="${isActive ? 'page' : 'false'}">
          ${signedIn ? renderAvatar(me, 30) : icon('users', 22)}
        </a>
      `;
    }

    return `
      <a href="${item.href}"
         class="pill-nav__btn ${isActive ? 'is-active' : ''}"
         aria-label="${esc(item.label)}"
         aria-current="${isActive ? 'page' : 'false'}">
        ${icon(item.icon, 22)}
        ${count > 0 ? `<span class="icon-badge" aria-hidden="true">${count > 9 ? '9+' : count}</span>` : ''}
      </a>
    `;
  };

  navEl.innerHTML = `
    <nav class="pill-nav" aria-label="Bottom Navigation">
      ${navBtn(PILL_NAV_ITEMS[0])}
      ${navBtn(PILL_NAV_ITEMS[1])}
      <button type="button" class="pill-nav__cta" id="pill-nav-cta" aria-label="Create a post">
        <span class="pill-nav__cta-inner">${icon('plus', 22)}</span>
      </button>
      ${navBtn(PILL_NAV_ITEMS[2])}
      ${navBtn(PILL_NAV_ITEMS[3])}
    </nav>
  `;

  document.getElementById('pill-nav-cta')?.addEventListener('click', () => {
    openQuickComposeModal(ctx.onRefresh);
  });
}

/* ═══════════════════════════════════════════════════════════════
   CHROME ORCHESTRATOR
   ═══════════════════════════════════════════════════════════════ */

function renderChrome(page, ctx) {
  const config = PAGE_CONFIG[page];
  if (!config || config.chrome === false) return;

  const unreadAlerts = store.getUnreadNotificationsCount();
  const unreadMsgs = store.getUnreadMessagesCount();

  if (prevUnreadMsgs !== null && unreadMsgs > prevUnreadMsgs) {
    const delta = unreadMsgs - prevUnreadMsgs;
    announce(`${delta} new message${delta === 1 ? '' : 's'}`);
  }
  if (prevUnreadAlerts !== null && unreadAlerts > prevUnreadAlerts) {
    const delta = unreadAlerts - prevUnreadAlerts;
    announce(`${delta} new alert${delta === 1 ? '' : 's'}`);
  }
  prevUnreadMsgs = unreadMsgs;
  prevUnreadAlerts = unreadAlerts;

  renderHeader(config, ctx);
  renderSidebar(config, ctx);
  renderRightRail(config);
  renderPillNav(config, ctx);

  const mainEl = document.getElementById('page-main');
  if (mainEl) {
    const widePages = ['studio', 'rankings', 'explore', 'search', 'messages', 'expansion', 'residents', 'stories', 'saved', 'notifications', 'about'];
    if (widePages.includes(page)) mainEl.classList.add('app-main--wide');
    else mainEl.classList.remove('app-main--wide');
  }
}

/* ═══════════════════════════════════════════════════════════════
   SCROLL LISTENER
   ═══════════════════════════════════════════════════════════════ */

function installScrollListener() {
  if (headerScrollListenerAttached) return;
  headerScrollListenerAttached = true;

  let lastY = window.scrollY;
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    const pillWrap = document.getElementById('shell-pill-nav');
    if (pillWrap && pillWrap.style.display !== 'none') {
      if (y < 40) pillWrap.classList.remove('is-hidden');
      else if (y - lastY > 10) pillWrap.classList.add('is-hidden');
      else if (lastY - y > 10) pillWrap.classList.remove('is-hidden');
    }
    lastY = y;
  }, { passive: true });
}

/* ═══════════════════════════════════════════════════════════════
   AVATAR + TOAST + GLOBAL HANDLERS
   ═══════════════════════════════════════════════════════════════ */

function installAvatarHandlers() {
  if (avatarLoadHandlersAttached) return;
  avatarLoadHandlersAttached = true;

  document.addEventListener('load', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLImageElement)) return;
    if (!target.matches?.('[data-avatar-img]')) return;
    target.classList.add('is-loaded');
  }, true);

  document.addEventListener('error', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLImageElement)) return;
    if (!target.matches?.('[data-avatar-img]')) return;
    const parent = target.parentElement;
    if (!parent) return;
    target.style.display = 'none';
    if (!parent.querySelector('.avatar-fallback')) {
      const initials = parent.getAttribute('data-avatar-initials') || '?';
      const fallback = document.createElement('span');
      fallback.className = 'avatar-fallback';
      fallback.textContent = initials;
      parent.appendChild(fallback);
    }
  }, true);
}

function installToastStack() {
  let toastContainer = document.getElementById('domane-toast-stack');
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.id = 'domane-toast-stack';
    toastContainer.className = 'toast-stack';
    toastContainer.setAttribute('aria-live', 'polite');
    toastContainer.setAttribute('aria-atomic', 'false');
    toastContainer.setAttribute('role', 'region');
    toastContainer.setAttribute('aria-label', 'Notifications');
    document.body.appendChild(toastContainer);
  }

  store.onToast((payload) => {
    const { message, action, duration, type } = typeof payload === 'string'
      ? { message: payload, action: null, duration: 2600, type: 'default' }
      : payload;

    const item = document.createElement('div');
    item.className = `toast-item ${type && type !== 'default' ? `toast-item--${type}` : ''}`;
    item.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const msgEl = document.createElement('span');
    msgEl.className = 'toast-item__message';
    msgEl.textContent = message;
    item.appendChild(msgEl);

    if (action && typeof action.onClick === 'function') {
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'toast-item__action';
      actionBtn.textContent = action.label || 'Action';
      actionBtn.addEventListener('click', () => {
        try { action.onClick(); } finally { dismissToast(item); }
      });
      item.appendChild(actionBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-item__close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => dismissToast(item));
    item.appendChild(closeBtn);

    const timerEl = document.createElement('div');
    timerEl.className = 'toast-item__timer';
    timerEl.style.animationDuration = `${duration}ms`;
    item.appendChild(timerEl);

    toastContainer.appendChild(item);

    while (toastContainer.children.length > 3) {
      const oldest = toastContainer.firstElementChild;
      if (oldest) { oldest.classList.add('is-leaving'); const toRemove = oldest; setTimeout(() => toRemove.remove(), 200); }
    }

    let dismissTimer = setTimeout(() => dismissToast(item), duration);
    item.addEventListener('pointerenter', () => clearTimeout(dismissTimer));
    item.addEventListener('pointerleave', () => {
      clearTimeout(dismissTimer);
      dismissTimer = setTimeout(() => dismissToast(item), 1200);
    });

    function dismissToast(el) {
      clearTimeout(dismissTimer);
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 200);
    }
  });
}

function installGlobalHandlers() {
  document.addEventListener('click', (e) => {
    if (!headerMenuOpen) return;
    if (e.target.closest('#hdr-menu, [data-hdr-action="menu"]')) {
      if (e.target.closest('#hdr-menu a')) headerMenuOpen = false;
      return;
    }
    headerMenuOpen = false;
    renderChrome(currentPage, { pageContext: currentPageContext, onRefresh: currentOnRefresh });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && headerMenuOpen) {
      headerMenuOpen = false;
      renderChrome(currentPage, { pageContext: currentPageContext, onRefresh: currentOnRefresh });
    }
  });
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

export function initAppShell({
  page = null,
  activeNav = null,
  onRefresh = null,
  pageContext = {},
  onHeaderAction = {},
} = {}) {
  const resolvedPage = page || activeNav || detectPageFromUrl();
  const config = PAGE_CONFIG[resolvedPage];

  if (!config || config.chrome === false) return;
  if (config.redirect) { window.location.replace('studio.html?tab=performance'); return; }

  if (requiresAuth(resolvedPage) && !isSignedInAndOnboarded()) {
    try { window.location.replace('onboarding.html'); } catch {}
    return;
  }

  const appRoot = document.getElementById('app-shell');
  if (!appRoot) return;

  currentPage = resolvedPage;
  currentPageContext = pageContext;
  currentOnHeaderAction = onHeaderAction;
  currentOnRefresh = onRefresh;

  initErrorBoundary();
  ensureSkipLink();
  initKeyboardShortcuts();

  const headerTitle = pageContext?.titleOverride || config.title || 'Domane';
  setPageTitle(headerTitle);

  registerServiceWorker();
  installAvatarHandlers();
  installToastStack();
  installGlobalHandlers();
  installScrollListener();

  const pageRootEl = document.getElementById('page-root');
  if (pageRootEl) pageRootEl.setAttribute('data-print-title', headerTitle);

  const ctx = { onRefresh, pageContext, onHeaderAction };
  renderChrome(resolvedPage, ctx);

  const unsub = store.subscribe(() => renderChrome(resolvedPage, ctx));

  if (config.ptr !== false && typeof onRefresh === 'function') {
    if (activePullToRefresh) {
      try { activePullToRefresh.destroy(); } catch {}
      activePullToRefresh = null;
    }
    activePullToRefresh = initPullToRefresh({
      container: document.getElementById('page-main'),
      onRefresh: async () => {
        try { await onRefresh(); } catch (e) { console.error(e); }
      },
    });
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.documentElement.classList.add('domane-hydrated');
    });
  });

  return { unsubscribe: unsub };
}

export { renderChrome, PAGE_CONFIG, PILL_NAV_ITEMS };