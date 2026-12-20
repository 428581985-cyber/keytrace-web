import "./entry.less";
import { main } from "./App.tsx";

main();

if ("serviceWorker" in navigator && window.isSecureContext) {
  // The initial route and its word lists can load before the first worker takes control.
  if (!navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => {
        const urls = new Set(
          performance.getEntriesByType("resource").map((entry) => entry.name),
        );
        for (const url of urls) {
          if (url.startsWith(window.location.origin + "/assets/")) {
            void fetch(url, { cache: "force-cache" }).catch(() => {});
          }
        }
      },
      { once: true },
    );
  }
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Ignore registration errors in restricted or offline environments.
    });
  });
}
