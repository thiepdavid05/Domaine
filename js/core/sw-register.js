export function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const updateOfflineBanner = () => {
    const banner = document.getElementById('offline-banner');
    if (!banner) return;
    banner.classList.toggle('is-visible', !navigator.onLine);
  };

  window.addEventListener('online', updateOfflineBanner);
  window.addEventListener('offline', updateOfflineBanner);
  updateOfflineBanner();
}
