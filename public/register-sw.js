if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const register = () => navigator.serviceWorker.register("/sw.js").catch(() => {
      // The site still works online when browser storage is disabled.
    });
    if ("requestIdleCallback" in window) window.requestIdleCallback(register, {timeout: 2000});
    else setTimeout(register, 0);
  }, { once: true });
}
