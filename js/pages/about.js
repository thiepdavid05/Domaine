/* ============================================================================
   DOMANE ABOUT — product vision, how it works, DGI, safety, technical
   ════════════════════════════════════════════════════════════════════════════
   PHASE 7 RESPONSE 2 CHANGES (over Phase 2 migration):
     ✓ Leads with product vision ("One person. One Domain.")
     ✓ Explains the 4 core concepts — Domain, Residents, Resonance, Rankings
     ✓ DGI weights framed explicitly as "current starting hypothesis"
     ✓ Technical details moved into collapsed <details> accordion
     ✓ Removes developer jargon from the primary view
     ✓ Every claim is now accurate to the current implementation
       (no aspirational guarantees that aren't actually enforced)
     ✓ Keeps accessibility: all sections labelled, all icons aria-hidden
   ═══════════════════════════════════════════════════════════════════════════ */

import { initAppShell } from '../components/shell.js';
import { icon } from '../components/icons.js';
import { esc } from '../core/utils.js';

function render() {
  const root = document.getElementById('page-root');
  if (!root) return;

  root.innerHTML = `
    <div class="about-stack">

      <!-- ═══════════════════════════════════════════════════════
           HERO — product promise
           ═══════════════════════════════════════════════════════ -->
      <section class="about-card about-card--hero" style="padding:32px 24px;text-align:left;">
        <div class="t-micro" style="color:var(--brand-blue);font-weight:700;text-transform:uppercase;letter-spacing:.1em;font-size:.7rem;margin-bottom:10px;">About Domane</div>
        <h1 class="t-h1" style="font-size:clamp(1.75rem, 5vw, 2.5rem);line-height:1.1;letter-spacing:-.03em;margin:0 0 12px;">One person. One Domain.</h1>
        <p class="t-body" style="font-size:1.0625rem;line-height:1.55;color:var(--text-secondary);margin:0 0 16px;max-width:52ch;">
          Domane is a social network built around a single idea: every person gets one personal Domain — a public home for the posts, photos, stories and Residents that make up their presence on Domane.
        </p>
        <p class="t-body" style="font-size:.9375rem;line-height:1.55;color:var(--text-secondary);margin:0;max-width:52ch;">
          <em>Build your Domain. Grow your Residents. Expand your influence. Become discoverable across Domane.</em>
        </p>
      </section>

      <!-- ═══════════════════════════════════════════════════════
           HOW IT WORKS — 4 core concepts
           ═══════════════════════════════════════════════════════ -->
      <section class="about-card" aria-labelledby="about-how-title">
        <h2 class="t-title" id="about-how-title" style="margin:0 0 4px;font-size:1.125rem;">How Domane works</h2>
        <p class="t-body-sm" style="color:var(--text-secondary);margin:0 0 16px;">Four building blocks that shape every interaction.</p>

        <div class="about-rule-item" style="margin-bottom:10px;">
          <span class="about-rule-dot" aria-hidden="true"></span>
          <div>
            <div class="t-label">Your Domain is yours</div>
            <div class="t-body-sm">You own exactly one Domain. Only you publish inside it — original posts, stories, and statuses always carry your name. Nobody else can post in your Domain on your behalf.</div>
          </div>
        </div>

        <div class="about-rule-item" style="margin-bottom:10px;">
          <span class="about-rule-dot" aria-hidden="true"></span>
          <div>
            <div class="t-label">Residents, not followers</div>
            <div class="t-body-sm">People join your Domain as Residents to see your Residents-only content and stay closer to what you publish. You can be a Resident of as many Domains as you want — while still owning one Domain of your own.</div>
          </div>
        </div>

        <div class="about-rule-item" style="margin-bottom:10px;">
          <span class="about-rule-dot" aria-hidden="true"></span>
          <div>
            <div class="t-label">Resonance, with consent</div>
            <div class="t-body-sm">A public post of yours can travel to another Domain through Resonance — but only when you've allowed it, and always with your original handle and a link back to your post. You can revoke permission at any time and every derived placement disappears.</div>
          </div>
        </div>

        <div class="about-rule-item">
          <span class="about-rule-dot" aria-hidden="true"></span>
          <div>
            <div class="t-label">Transparent rankings</div>
            <div class="t-body-sm">The Top 100 shows the highest-scoring Domains under the Domane Global Index. Domains ranked #101 and below only see their own position on their own profile — never anyone else's, and never in the feed, Explore, or search.</div>
          </div>
        </div>
      </section>

      <!-- ═══════════════════════════════════════════════════════
           DGI — framed as hypothesis
           ═══════════════════════════════════════════════════════ -->
      <section class="about-card" aria-labelledby="about-dgi-title">
        <h2 class="t-title" id="about-dgi-title" style="margin:0 0 4px;font-size:1.125rem;">How rankings work</h2>
        <p class="t-body-sm" style="color:var(--text-secondary);margin:0 0 14px;">
          Domane calculates a composite score called the <strong>Domane Global Index (DGI)</strong> that combines five weighted signals. It's not a raw follower count — it's designed to reward reach, engagement quality, and cross-Domain contribution.
        </p>

        <div style="background:var(--subtle-fill);border-radius:var(--radius-sm);padding:12px 14px;margin-bottom:12px;">
          <div class="t-label" style="margin-bottom:6px;">Current starting weights</div>
          <ul style="margin:0;padding-left:18px;font-size:.85rem;color:var(--text-secondary);line-height:1.6;">
            <li>Resident Strength — <strong>25%</strong></li>
            <li>Engagement Quality — <strong>30%</strong></li>
            <li>Audience Reach — <strong>20%</strong></li>
            <li>Growth Momentum — <strong>15%</strong></li>
            <li>Cross-Domain Influence — <strong>10%</strong></li>
          </ul>
        </div>

        <p class="t-micro" style="color:var(--text-muted);line-height:1.55;">
          These weights are a starting hypothesis, not a final formula. They will be validated through simulation, abuse testing, creator research, and controlled experimentation before they become final.
        </p>
      </section>

      <!-- ═══════════════════════════════════════════════════════
           SAFETY & PRIVACY — accurate current state
           ═══════════════════════════════════════════════════════ -->
      <section class="about-card" aria-labelledby="about-safety-title">
        <h2 class="t-title" id="about-safety-title" style="margin:0 0 4px;font-size:1.125rem;">Safety &amp; privacy</h2>
        <p class="t-body-sm" style="color:var(--text-secondary);margin:0 0 14px;">The rules that hold everywhere on Domane.</p>

        <div class="about-rule-item" style="margin-bottom:10px;">
          <span class="about-rule-dot" aria-hidden="true"></span>
          <div>
            <div class="t-label">Residents-only means truly private</div>
            <div class="t-body-sm">Residents-only posts and statuses appear only to your current Residents — never in Explore, search, external link previews, or public URLs.</div>
          </div>
        </div>

        <div class="about-rule-item" style="margin-bottom:10px;">
          <span class="about-rule-dot" aria-hidden="true"></span>
          <div>
            <div class="t-label">Rankings can't be bought</div>
            <div class="t-body-sm">No payment, sponsorship, or promotion influences your DGI score or your position on the Top 100. Paid reach — if ever introduced — will be labelled and excluded from organic ranking.</div>
          </div>
        </div>

        <div class="about-rule-item" style="margin-bottom:10px;">
          <span class="about-rule-dot" aria-hidden="true"></span>
          <div>
            <div class="t-label">Your rank is yours alone</div>
            <div class="t-body-sm">Only you see your exact rank. Other people see a Top 100 badge if you've made it, or nothing. Your own profile always shows your exact position if you've enabled it in Settings.</div>
          </div>
        </div>

        <div class="about-rule-item">
          <span class="about-rule-dot" aria-hidden="true"></span>
          <div>
            <div class="t-label">Your data stays in your browser</div>
            <div class="t-body-sm">In this prototype, everything you publish, join, or save is stored locally in your browser. No tracking scripts, no third-party analytics, no data leaves your device.</div>
          </div>
        </div>
      </section>

      <!-- ═══════════════════════════════════════════════════════
           TECHNICAL — collapsed by default
           ═══════════════════════════════════════════════════════ -->
      <section class="about-card" aria-labelledby="about-tech-title">
        <h2 class="t-title" id="about-tech-title" style="margin:0 0 12px;font-size:1.125rem;">Under the hood</h2>
        <details style="padding:0;">
          <summary class="t-label" style="cursor:pointer;color:var(--brand-blue);list-style:none;display:flex;align-items:center;gap:6px;padding:8px 0;">
            ${icon('chevron-right', 14)}
            <span>Technical details</span>
          </summary>
          <div style="padding:12px 0 0;display:flex;flex-direction:column;gap:10px;">
            <div>
              <div class="t-label" style="margin-bottom:4px;">Stack</div>
              <div class="t-body-sm">HTML5 · CSS3+ · ES6 modules · no build step, no bundler. Everything runs directly in the browser.</div>
            </div>
            <div>
              <div class="t-label" style="margin-bottom:4px;">Storage</div>
              <div class="t-body-sm">Local-first using browser <code>localStorage</code>. Data persists across page reloads and browser restarts. Nothing is uploaded to a server.</div>
            </div>
            <div>
              <div class="t-label" style="margin-bottom:4px;">Offline support</div>
              <div class="t-body-sm">A Service Worker caches the app so it can launch without a network connection. Previously visited pages remain accessible offline.</div>
            </div>
            <div>
              <div class="t-label" style="margin-bottom:4px;">Accessibility</div>
              <div class="t-body-sm">Built with WCAG AA targets — semantic HTML, focus management, keyboard navigation, reduced-motion respect, screen-reader testing, and forced-colors support.</div>
            </div>
            <div>
              <div class="t-label" style="margin-bottom:4px;">Version</div>
              <div class="t-body-sm">Domane Product &amp; Technical Blueprint v1.1 · Demo prototype · December 2026.</div>
            </div>
          </div>
        </details>
      </section>

      <!-- ═══════════════════════════════════════════════════════
           FOOTER CTA
           ═══════════════════════════════════════════════════════ -->
      <section class="about-card" style="text-align:center;padding:24px;">
        <p class="t-body" style="margin:0 0 12px;color:var(--text-secondary);">Ready to build yours?</p>
        <a href="compose.html" class="btn-pill btn-pill--primary">Publish your first dispatch</a>
      </section>

    </div>
  `;

  /* `<details>` needs `list-style:none` cross-browser including Safari */
  const summary = root.querySelector('summary');
  if (summary) {
    summary.style.setProperty('-webkit-details-marker', 'none');
  }
}

/* ═══════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════ */

initAppShell({ onRefresh: render });

render();