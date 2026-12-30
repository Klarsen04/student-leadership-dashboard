// Loaded after hydration by the app and the installation page. Client-side
// navigation can mount either page after the document load event has fired.
if ("serviceWorker" in navigator) {
  const register = () => navigator.serviceWorker.register("/sw.js").catch(() => {
    // The site still works online when browser storage is disabled.
  });
  if ("requestIdleCallback" in window) window.requestIdleCallback(register, { timeout: 2000 });
  else setTimeout(register, 0);
}
