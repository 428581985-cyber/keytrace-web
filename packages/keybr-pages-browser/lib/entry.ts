import "./entry.less";
import { main } from "./App.tsx";

main();

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Ignore registration errors in restricted or offline environments.
    });
  });
}
