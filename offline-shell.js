// If offline setup fails the normal online page still works and live alerts are never cached
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("home-worker.js").catch(() => {});
  }, {once:true});
}
