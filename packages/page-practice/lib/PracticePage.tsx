import { useSettings } from "@keybr/settings";
import { ViewSwitch } from "@keybr/widget";
import { useEffect, useRef } from "react";
import { applyUrlModeEntry } from "./practice/url-mode-entry.ts";
import { views } from "./views.tsx";

export function PracticePage() {
  const { settings, updateSettings } = useSettings();
  const appliedRef = useRef(false);

  useEffect(() => {
    if (appliedRef.current || typeof window === "undefined") {
      return;
    }
    appliedRef.current = true;
    const res = applyUrlModeEntry(settings, window.location.search);
    if (res.changed) {
      updateSettings(res.settings);
    }
    if (res.hadParams) {
      try {
        const nextUrl = `${window.location.pathname}${res.cleanSearch}${window.location.hash}`;
        window.history.replaceState(null, "", nextUrl);
      } catch {
        // Ignore history errors in restricted environments.
      }
    }
  }, [settings, updateSettings]);

  return <ViewSwitch views={views} />;
}
