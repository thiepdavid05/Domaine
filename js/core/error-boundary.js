/* ============================================================================
   DOMANE ERROR BOUNDARY — global error handler with recovery UI
   ════════════════════════════════════════════════════════════════════════════
   Catches window errors + unhandled promise rejections and shows a self-
   contained recovery UI. Deduplicates rapid-fire errors. Preserves data
   export path so users don't lose their Domain.
   ============================================================================ */

let boundaryInstalled = false;
let errorShown = false;
let lastErrorAt = 0;
const ERROR_COOLDOWN_MS = 3000;

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatError(err) {
  if (!err) return 'Unknown error';
  if (err instanceof Error) {
    return `${err.name || 'Error'}: ${err.message || '(no message)'}\n\n${err.stack || ''}`;
  }
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err, null, 2);
  } catch {
    return String(err);
  }
}

function showErrorUI(error, type = 'error') {
  if (typeof document === 'undefined') return;
  if (document.getElementById('domane-error-boundary')) return;
  if (errorShown) return;

  errorShown = true;
  lastErrorAt = Date.now();

  const errorText = formatError(error);
  const errorSummary = error instanceof Error
    ? error.message
    : type === 'promise'
    ? 'A background operation failed'
    : 'An unexpected error occurred';

  const overlay = document.createElement('div');
  overlay.id = 'domane-error-boundary';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'eb-title');

  /* Inline styles so it works even if CSS fails */
  overlay.style.cssText = `
    position:fixed;
    inset:0;
    z-index:99999;
    display:flex;
    align-items:center;
    justify-content:center;
    padding:20px;
    background:#0A0A0A;
    color:#F8F8F8;
    font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
    -webkit-font-smoothing:antialiased;
  `;

  overlay.innerHTML = `
    <div style="max-width:420px;width:100%;text-align:center;">
      <div style="width:72px;height:72px;margin:0 auto 20px;border-radius:50%;background:rgba(227,91,98,0.15);display:flex;align-items:center;justify-content:center;">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#E35B62" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/>
        </svg>
      </div>
      <h1 id="eb-title" style="font-size:1.375rem;font-weight:700;letter-spacing:-0.02em;margin:0 0 10px;color:#FFFFFF;">Something went wrong</h1>
      <p style="font-size:0.9375rem;line-height:1.5;color:rgba(248,248,248,0.72);margin:0 0 24px;">
        ${escapeHtml(errorSummary)}.<br/>
        Your data is safe locally. Try reloading — or export it first.
      </p>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button
          id="eb-reload"
          type="button"
          style="min-height:48px;border-radius:9999px;background:#1F5BFF;color:#FFFFFF;font-weight:600;font-size:0.9375rem;border:none;cursor:pointer;box-shadow:0 6px 20px rgba(31,91,255,0.3);"
        >
          Reload
        </button>
        <button
          id="eb-export"
          type="button"
          style="min-height:48px;border-radius:9999px;background:transparent;color:#F8F8F8;font-weight:600;font-size:0.9375rem;border:1px solid rgba(255,255,255,0.2);cursor:pointer;"
        >
          Export my data
        </button>
      </div>
      <details style="margin-top:20px;text-align:left;font-size:0.75rem;color:rgba(248,248,248,0.5);">
        <summary style="cursor:pointer;user-select:none;">Technical details</summary>
        <pre style="white-space:pre-wrap;word-break:break-word;overflow:auto;max-height:200px;padding:12px;background:rgba(255,255,255,0.06);border-radius:10px;margin-top:10px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:0.7rem;line-height:1.4;color:rgba(248,248,248,0.7);">${escapeHtml(errorText)}</pre>
      </details>
    </div>
  `;

  document.body.appendChild(overlay);

  /* Focus reload button */
  requestAnimationFrame(() => {
    document.getElementById('eb-reload')?.focus();
  });

  /* Reload handler */
  document.getElementById('eb-reload')?.addEventListener('click', () => {
    window.location.reload();
  });

  /* Export handler */
  document.getElementById('eb-export')?.addEventListener('click', () => {
    try {
      const STORAGE_KEY = 'domane_mpa_state_v1';
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        alert('No local data found to export.');
        return;
      }
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `domane-emergency-export-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Could not export data: ' + (err?.message || 'unknown'));
    }
  });
}

/**
 * Install global error boundary. Idempotent — safe to call on every page.
 */
export function initErrorBoundary() {
  if (typeof window === 'undefined') return;
  if (boundaryInstalled) return;
  boundaryInstalled = true;

  window.addEventListener('error', (event) => {
    /* Ignore resource load errors (images, etc.) — those are handled inline */
    if (event.target && event.target !== window && event.target.tagName) return;
    /* Cooldown */
    if (Date.now() - lastErrorAt < ERROR_COOLDOWN_MS) return;

    console.error('[Domane] Caught error:', event.error || event.message);
    showErrorUI(event.error || event.message || 'Unknown error', 'error');
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (Date.now() - lastErrorAt < ERROR_COOLDOWN_MS) return;

    /* Ignore benign rejections from dynamic imports that self-recover */
    const reason = event.reason;
    if (reason && typeof reason === 'object' && reason.message) {
      /* Ignore AbortError */
      if (reason.name === 'AbortError') return;
      /* Ignore some benign browser noise */
      if (String(reason.message).includes('play() failed')) return;
    }

    console.error('[Domane] Unhandled rejection:', reason);
    showErrorUI(reason, 'promise');
  });
}