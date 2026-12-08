/* ============================================================================
   DOMANE HOME — Discover-style feed
   ═══════════════════════════════════════════════════════════════════════════
   POLISH PASS 3:
     • Hero title is "Discover •" (header already shows "Home" — avoid duplicate)
     • Featured row label is "Featured"
     • Featured story cards scroll horizontally, tap to open story/domain
     • Mode tabs (For You / Residents) + filter chips (All / Public / Residents / Polls)
     • Full-width mobile post cards (via post-card.css media query)
     • 3-button actions + views badge (via postCard.js)
     • Modern poll (via postCard.js + post-card.css)
     • Everything else preserved (pull-to-refresh, infinite scroll, mode persistence)
   ═══════════════════════════════════════════════════════════════════════════ */

import { store } from '../core/store.js';
import { CURRENT_USER_DOMAIN_ID } from '../data/seed.js';
import { esc } from '../core/utils.js';
import { initAppShell } from '../components/shell.js';
import { icon, renderAvatar } from '../components/icons.js';
import { renderPostCard, bindPostCardDelegation } from '../components/postCard.js';
import { openStoryViewerModal } from '../components/modals.js';
import { renderFeedSkeletonHtml, renderScrollFooter, attachInfiniteScroll } from '../components/skeleton.js';
import { renderEmptyState, bindEmptyStateActions } from '../components/emptyState.js';
import { announce } from '../core/a11y.js';

const MODE_KEY = 'domane_home_feed_mode_v1';

let feedMode = (() => {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    if (stored === 'FOLLOWING' || stored === 'FOR_YOU') return stored;
  } catch {}
  return 'FOR_YOU';
})();
let filterScope = 'ALL';
let visibleCount = 6;
let openReactionPostId = null;
let initialSkeleton = true;
let lastAnnouncedCount = null;

/* ═══════════════════════════════════════════════════════════════
   DATA HELPERS
   ═══════════════════════════════════════════════════════════════ */

function labelToSeconds(label) {
  if (!label) return Number.MAX_SAFE_INTEGER;
  const s = String(label).toLowerCase().trim();
  if (s === 'just now' || s === 'now') return 0;
  const m = s.match(/^(\d+)\s*(m|h|d|w)$/);
  if (!m) return Number.MAX_SAFE_INTEGER;
  const n = Number(m[1]);
  const unit = m[2];
  if (unit === 'm') return n * 60;
  if (unit === 'h') return n * 3600;
  if (unit === 'd') return n * 86400;
  if (unit === 'w') return n * 604800;
  return Number.MAX_SAFE_INTEGER;
}

function getFilteredPosts(state) {
  const domMap = new Map(state.domains.map((d) => [d.id, d]));
  let posts = state.posts.filter((p) => {
    if (p.isHiddenByUser) return false;
    if (!store.canViewPost(p)) return false;
    const author = domMap.get(p.domainId);
    if (!author || author.isBlocked || author.isMuted) return false;
    return true;
  });

  if (feedMode === 'FOLLOWING') {
    posts = posts.filter((p) => {
      const author = domMap.get(p.domainId);
      return author && (author.isOwnDomain || author.isCurrentUserResident);
    });
    posts.sort((a, b) => labelToSeconds(a.createdAtLabel) - labelToSeconds(b.createdAtLabel));
  }

  return posts.filter((p) => {
    if (filterScope === 'PUBLIC' && p.audienceScope !== 'PUBLIC') return false;
    if (filterScope === 'RESIDENTS' && p.audienceScope !== 'RESIDENTS_ONLY') return false;
    if (filterScope === 'POLLS' && p.postType !== 'POLL') return false;
    return true;
  });
}

/* ═══════════════════════════════════════════════════════════════
   FEATURED STORY CARDS
   ═══════════════════════════════════════════════════════════════ */

function renderFeaturedCard(st, dom, isOwnStory = false) {
  if (!dom) return '';

  const hasStory = Boolean(st);
  const isPrivate = hasStory && st.audienceScope === 'RESIDENTS_ONLY';
  const isViewed = hasStory && st.isViewed;
  const coverSrc = dom.coverUri || dom.avatarUri || null;
  const firstName = (dom.displayName || 'Domain').split(' ')[0];

  const badgeText = isOwnStory ? 'You' : (isPrivate ? 'Residents' : 'Public');
  const badgeClass = isOwnStory
    ? 'story-tile__badge--public'
    : (isPrivate ? 'story-tile__badge--residents' : 'story-tile__badge--public');

  const mediaHtml = coverSrc
    ? `<img src="${esc(coverSrc)}" alt="" loading="lazy" />`
    : `<div style="width:56px;height:56px;">${renderAvatar(dom, 56)}</div>`;

  const metaAvatar = renderAvatar(dom, 22);

  return `
    <button type="button"
            role="listitem" class="story-tile ${!hasStory ? 'story-tile--all' : ''} ${isViewed ? 'is-viewed' : 'is-unread'}"
            data-story-id="${hasStory ? esc(st.id) : ''}"
            data-story-domain="${esc(dom.id)}"
            aria-label="${isOwnStory
              ? (hasStory ? 'Open your story' : 'Create your story')
              : (hasStory ? `Open ${esc(dom.displayName)}'s story` : `Open ${esc(dom.displayName)}'s Domain`)}">
      <div class="story-tile__media ${coverSrc ? '' : 'story-tile__media--fallback'}">
        ${mediaHtml}
        <span class="story-tile__badge ${badgeClass}">${badgeText}</span>
        ${isOwnStory ? `<span class="story-tile__add-badge" aria-hidden="true">${icon('plus', 13)}</span>` : ''}
      </div>
      <div class="story-tile__meta">
        ${metaAvatar}
        <span class="story-tile__name">${esc(firstName)}</span>
      </div>
    </button>
  `;
}

let trayScrollLeft = 0;

function bindStoryTrayScroll() {
  const tray = document.getElementById('home-featured');
  const scroller = document.getElementById('home-featured-scroll');
  if (!tray || !scroller) return;

  // restore position across re-renders (reacting to a post re-renders the page)
  scroller.scrollLeft = trayScrollLeft;

  const update = () => {
    const max = scroller.scrollWidth - scroller.clientWidth;
    trayScrollLeft = scroller.scrollLeft;
    tray.classList.toggle('has-left', scroller.scrollLeft > 4);
    tray.classList.toggle('has-right', scroller.scrollLeft < max - 4);
  };
  update();
  requestAnimationFrame(update);
  scroller.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update, { passive: true });

  const step = () => Math.max(160, Math.round(scroller.clientWidth * 0.8));
  document.getElementById('story-nav-prev')?.addEventListener('click', () => scroller.scrollBy({ left: -step(), behavior: 'smooth' }));
  document.getElementById('story-nav-next')?.addEventListener('click', () => scroller.scrollBy({ left: step(), behavior: 'smooth' }));

  scroller.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); scroller.scrollBy({ left: 150, behavior: 'smooth' }); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); scroller.scrollBy({ left: -150, behavior: 'smooth' }); }
  });

  // vertical wheel -> horizontal scroll while hovering the tray (desktop)
  scroller.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const max = scroller.scrollWidth - scroller.clientWidth;
    if (max <= 0) return;
    const atStart = scroller.scrollLeft <= 0 && e.deltaY < 0;
    const atEnd = scroller.scrollLeft >= max - 1 && e.deltaY > 0;
    if (atStart || atEnd) return;
    e.preventDefault();
    scroller.scrollLeft += e.deltaY;
  }, { passive: false });

  // mouse drag-to-scroll (touch uses native scrolling)
  let down = false, startX = 0, startLeft = 0, moved = false;
  scroller.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    down = true; moved = false; startX = e.clientX; startLeft = scroller.scrollLeft;
  });
  window.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) > 5) { moved = true; scroller.classList.add('is-dragging'); }
    if (moved) scroller.scrollLeft = startLeft - dx;
  });
  const end = () => {
    if (!down) return;
    down = false;
    if (moved) {
      scroller.dataset.justDragged = '1';
      setTimeout(() => { delete scroller.dataset.justDragged; scroller.classList.remove('is-dragging'); }, 60);
    }
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

/* ═══════════════════════════════════════════════════════════════
   RENDER
   ═══════════════════════════════════════════════════════════════ */

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;
  const state = store.getState();
  const me = store.getOwnDomain();
  const domMap = new Map(state.domains.map((d) => [d.id, d]));

  const ownStories = store.getActiveStories().filter((st) => st.domainId === CURRENT_USER_DOMAIN_ID);
  const otherStories = store.getActiveStories().filter((st) => {
    if (st.domainId === CURRENT_USER_DOMAIN_ID) return false;
    const dom = domMap.get(st.domainId);
    return dom && !dom.isBlocked;
  });

  const ownStory = ownStories[0] || null;
  const featuredOtherStories = otherStories;
  const joinedDomains = state.domains.filter(
    (d) => !d.isOwnDomain && !d.isBlocked && d.isCurrentUserResident
  );

  const filteredPosts = getFilteredPosts(state);
  const slice = filteredPosts.slice(0, visibleCount);
  const hasMore = visibleCount < filteredPosts.length;

  let feedHtml = '';
  if (initialSkeleton) {
    feedHtml = renderFeedSkeletonHtml(2);
  } else if (slice.length) {
    feedHtml = slice
      .map((p) => renderPostCard(p, domMap.get(p.domainId), { openReactionPostId }))
      .join('');
  } else if (filterScope !== 'ALL') {
    const filterLabel = { PUBLIC: 'Public', RESIDENTS: 'Residents-only', POLLS: 'Poll' }[filterScope] || 'matching';
    const message = filterScope === 'RESIDENTS'
      ? 'Residents-only content is visible only in Domains you own or are a Resident of. None of those Domains have posted Residents-only content recently.'
      : feedMode === 'FOLLOWING'
        ? `None of the Domains you're a Resident of have posted ${filterLabel.toLowerCase()} content recently.`
        : `Nothing matched the ${filterLabel.toLowerCase()} filter. Try clearing it.`;
    feedHtml = renderEmptyState({
      illustration: 'no-results',
      title: `No ${filterLabel} posts`,
      message,
      cta: { label: 'Clear filter', actionId: 'clear-filter' },
    });
  } else if (feedMode === 'FOLLOWING') {
    if (joinedDomains.length === 0) {
      feedHtml = renderEmptyState({
        illustration: 'no-residents',
        title: "You haven't joined any Domains",
        message: 'Discover Domains worth joining from the featured cards above.',
        cta: { label: 'Explore Domains', href: 'explore.html' },
        size: 'lg',
      });
    } else {
      feedHtml = renderEmptyState({
        illustration: 'no-posts',
        title: 'Your joined Domains are quiet',
        message: `You're a Resident of ${joinedDomains.length} ${joinedDomains.length === 1 ? 'Domain' : 'Domains'}, but none have posted recently.`,
        cta: { label: 'Switch to For You', actionId: 'switch-to-for-you' },
        size: 'lg',
      });
    }
  } else {
    feedHtml = renderEmptyState({
      illustration: 'no-posts',
      title: 'Your feed is quiet',
      message: 'Discover Domains to find creators worth following, or publish something yourself.',
      cta: { label: 'Explore Domains', href: 'explore.html' },
      size: 'lg',
    });
  }

  const ownFeaturedCard = renderFeaturedCard(ownStory, me, true);
  const featuredCards = featuredOtherStories
    .map((st) => renderFeaturedCard(st, domMap.get(st.domainId), false))
    .join('');

  const modeTabsHtml = `
    <div class="home-mode-tabs" role="tablist" aria-label="Feed mode">
      <button type="button" class="home-mode-tab ${feedMode === 'FOR_YOU' ? 'is-active' : ''}" data-feed-mode="FOR_YOU" role="tab" aria-selected="${feedMode === 'FOR_YOU'}">For You</button>
      <button type="button" class="home-mode-tab ${feedMode === 'FOLLOWING' ? 'is-active' : ''}" data-feed-mode="FOLLOWING" role="tab" aria-selected="${feedMode === 'FOLLOWING'}">Residents</button>
    </div>
  `;

  const filterStripHtml = `
    <div class="home-filter-strip" role="radiogroup" aria-label="Post filter">
      ${[
        { key: 'ALL', label: 'All' },
        { key: 'PUBLIC', label: 'Public' },
        { key: 'RESIDENTS', label: 'Residents' },
        { key: 'POLLS', label: 'Polls' },
      ]
        .map(
          (chip) => `
          <button type="button" class="chip-pill ${filterScope === chip.key ? 'is-active' : ''}" data-scope="${chip.key}" role="radio" aria-checked="${filterScope === chip.key}">
            ${esc(chip.label)}
          </button>
        `
        )
        .join('')}
    </div>
  `;

  const followingHint = feedMode === 'FOLLOWING'
    ? `<div class="home-mode-hint">${icon('info', 13)}<span>Newest first · Domains you're a Resident of</span></div>`
    : '';

  const feedLabel = `${feedMode === 'FOR_YOU' ? 'For You' : 'Residents'} · ${filterScope === 'ALL' ? 'all posts' : filterScope === 'PUBLIC' ? 'Public posts' : filterScope === 'RESIDENTS' ? 'Residents-only posts' : 'polls'}`;

  root.innerHTML = `
    <div class="home-shell">
      <section class="home-hero" aria-labelledby="home-title">
        <div class="home-hero__titlewrap">
          <h1 class="home-hero__title" id="home-title">Discover</h1>
          <span class="home-hero__dot" aria-hidden="true"></span>
        </div>
      </section>

      <section class="home-featured story-tray" id="home-featured" aria-label="Stories from your Domains">
        <div class="home-featured__head">
          <span class="home-featured__title">Stories</span>
          <a href="explore.html" class="home-featured__link">See all</a>
        </div>
        <div class="story-tray__frame">
          <button type="button" class="story-tray__nav story-tray__nav--prev" id="story-nav-prev" aria-label="Scroll stories left">${icon('chevron-left', 18)}</button>
          <div class="story-tray__scroll" id="home-featured-scroll" role="list" tabindex="0" aria-label="Stories, scroll horizontally">
            ${ownFeaturedCard}
            ${featuredCards}
          </div>
          <button type="button" class="story-tray__nav story-tray__nav--next" id="story-nav-next" aria-label="Scroll stories right">${icon('chevron-right', 18)}</button>
        </div>
      </section>

      ${modeTabsHtml}
      ${filterStripHtml}
      ${followingHint}

      <section class="home-feed-list" id="home-feed-list" role="feed" aria-label="${esc(feedLabel)}" aria-busy="${initialSkeleton}" aria-live="polite">
        ${feedHtml}
      </section>

      ${!initialSkeleton && slice.length ? renderScrollFooter({ hasMore, totalShown: slice.length, itemLabel: 'posts' }) : ''}
    </div>
  `;

  if (!initialSkeleton) {
    if (lastAnnouncedCount !== null && filteredPosts.length !== lastAnnouncedCount) {
      if (filteredPosts.length === 0) announce('No posts match this filter');
      else announce(`${filteredPosts.length} ${filteredPosts.length === 1 ? 'post' : 'posts'} found`);
    }
    lastAnnouncedCount = filteredPosts.length;
  }

  bindEmptyStateActions(root, {
    'clear-filter': () => {
      filterScope = 'ALL';
      visibleCount = 6;
      announce('Filter cleared, showing all posts');
      render();
    },
    'switch-to-for-you': () => {
      feedMode = 'FOR_YOU';
      try { localStorage.setItem(MODE_KEY, feedMode); } catch {}
      filterScope = 'ALL';
      visibleCount = 6;
      openReactionPostId = null;
      announce('Switched to For You feed');
      render();
    },
  });

  root.querySelectorAll('[data-feed-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      feedMode = btn.dataset.feedMode;
      try { localStorage.setItem(MODE_KEY, feedMode); } catch {}
      visibleCount = 6;
      openReactionPostId = null;
      announce(`Switched to ${feedMode === 'FOR_YOU' ? 'For You' : 'Residents'} feed`);
      render();
    });
  });

  root.querySelectorAll('[data-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterScope = btn.dataset.scope;
      visibleCount = 6;
      const label = { ALL: 'all posts', PUBLIC: 'Public', RESIDENTS: 'Residents-only', POLLS: 'polls' }[filterScope];
      announce(`Filter: ${label}`);
      render();
    });
  });

  root.querySelectorAll('[data-story-domain]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      if (document.getElementById('home-featured-scroll')?.dataset.justDragged) { ev.preventDefault(); return; }
      const storyId = btn.dataset.storyId;
      const domainId = btn.dataset.storyDomain;
      if (storyId) {
        openStoryViewerModal(storyId, 0);
      } else if (domainId === CURRENT_USER_DOMAIN_ID) {
        window.location.href = 'compose.html?mode=story';
      } else if (domainId) {
        window.location.href = `profile.html?id=${encodeURIComponent(domainId)}`;
      }
    });
  });

  bindStoryTrayScroll();

  const feedEl = document.getElementById('home-feed-list');
  if (feedEl) {
    bindPostCardDelegation(feedEl, (opts) => {
      openReactionPostId = opts.openReactionPostId ?? null;
      render();
    });
  }

  if (!initialSkeleton && hasMore) {
    attachInfiniteScroll('scroll-sentinel', () => {
      visibleCount += 3;
      render();
    });
  }
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({ onRefresh: render });

render();
store.subscribe(render);

setTimeout(() => {
  initialSkeleton = false;
  render();
}, 240);