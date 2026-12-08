/* ============================================================================
   DOMANE SKELETON + INFINITE SCROLL
   ════════════════════════════════════════════════════════════════════════════
   PHASE 7 CHANGES (over Phase 2 baseline):
     ✓ Infinite scroll now single-flight via module-level `loadingMore` flag
       → prevents cascade where one scroll at bottom triggers all loads at once
       (batch 10 §3 bug)
     ✓ Listener teardown via returned { disconnect } so pages can stop
       observing when tearing down
     ✓ The flag automatically releases after the promise chain resolves
       + a small grace period (300ms) so the next sentinel is in place before
       the observer becomes eligible again
   ═══════════════════════════════════════════════════════════════════════════ */

export function renderFeedSkeletonHtml(count = 2) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="skel-card">
        <div class="skel-row">
          <div class="skel skel--circle" style="width:40px;height:40px;"></div>
          <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
            <div class="skel skel--pill" style="width:45%;height:12px;"></div>
            <div class="skel skel--pill" style="width:28%;height:10px;"></div>
          </div>
        </div>
        <div class="skel skel--pill" style="width:92%;height:12px;"></div>
        <div class="skel skel--rect" style="width:100%;height:190px;"></div>
      </div>
    `
    )
    .join('<div class="section-break"></div>');
}

export function renderScrollFooter({ hasMore, totalShown, itemLabel = 'posts' }) {
  if (hasMore) {
    return `
      <div class="scroll-footer" id="scroll-sentinel">
        <div class="skel-card" style="margin-bottom:10px;">
          <div class="skel-row">
            <div class="skel skel--circle" style="width:36px;height:36px;"></div>
            <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
              <div class="skel skel--pill" style="width:50%;height:11px;"></div>
              <div class="skel skel--pill" style="width:30%;height:10px;"></div>
            </div>
          </div>
          <div class="skel skel--rect" style="width:100%;height:76px;"></div>
        </div>
        <div class="scroll-footer__card">
          <span class="scroll-footer__title">Loading more ${itemLabel}...</span>
          <span class="scroll-footer__sub">Showing ${totalShown} so far</span>
        </div>
      </div>
    `;
  }
  return `
    <div class="scroll-footer">
      <div class="scroll-footer__card">
        <span class="scroll-footer__title">You're all caught up</span>
        <span class="scroll-footer__sub">Reached end of ${totalShown} ${itemLabel}</span>
      </div>
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════════
   INFINITE SCROLL — single-flight, teardown-safe
   ═══════════════════════════════════════════════════════════════ */

const LOADING_GRACE_MS = 300;
let loadingMore = false;

/**
 * Attach an IntersectionObserver to a scroll sentinel.
 * Only triggers `onLoadMore` once per "loading session" — the sentinel
 * must be torn down and re-created (which happens on every render) before
 * another load can fire.
 *
 * The returned object exposes:
 *   - disconnect(): stop observing + release the loading flag immediately
 *     (use on page teardown)
 *   - observer:      the raw IntersectionObserver (rarely needed)
 *
 * @param {string} sentinelId
 * @param {() => void|Promise<void>} onLoadMore
 * @returns {{ disconnect: () => void, observer: IntersectionObserver }|null}
 */
export function attachInfiniteScroll(sentinelId, onLoadMore) {
  if (typeof IntersectionObserver === 'undefined') return null;
  if (loadingMore) return null;

  const el = document.getElementById(sentinelId);
  if (!el) return null;

  let triggered = false;

  const obs = new IntersectionObserver(
    (entries) => {
      if (triggered || loadingMore) return;
      if (!entries.some((entry) => entry.isIntersecting)) return;

      triggered = true;
      loadingMore = true;
      obs.disconnect();

      Promise.resolve()
        .then(() => onLoadMore())
        .catch((err) => {
          console.warn('[skeleton] onLoadMore error', err);
        })
        .finally(() => {
          /* Grace period so the next sentinel has time to mount + observe
             before the flag releases — prevents the same tick from triggering
             a fresh load */
          setTimeout(() => { loadingMore = false; }, LOADING_GRACE_MS);
        });
    },
    { rootMargin: '160px' }
  );

  obs.observe(el);

  return {
    observer: obs,
    disconnect() {
      triggered = true;
      loadingMore = false;
      obs.disconnect();
    },
  };
}

/**
 * Reset the module-level loading flag. Call from a fresh render to unblock
 * subsequent infinite-scroll loads after a manual refresh or navigation.
 */
export function resetInfiniteScrollState() {
  loadingMore = false;
}