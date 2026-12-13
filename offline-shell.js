// A failed installation (for example when device storage is full) leaves the
// normal online page usable. Never use a service-worker cache for live alerts.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("home-worker.js").catch(() => {});
  }, {once:true});
}
