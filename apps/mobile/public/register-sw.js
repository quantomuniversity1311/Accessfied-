// Installs the service worker, which keeps only public, fingerprinted files for faster starts.
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {
      // The app works the same without it.
    });
  });
}
