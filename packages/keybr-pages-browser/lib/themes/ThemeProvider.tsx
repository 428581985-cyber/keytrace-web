import { Cookie, SetCookie } from "@fastr/headers";
import {
  applyTheme,
  clearTheme,
  readTheme,
  ThemeContext,
  ThemePrefs,
  usePreferredColorScheme,
} from "@keybr/themes";
import { useFullscreen } from "@keybr/widget";
import { type ReactNode, useEffect, useRef, useState } from "react";

export function ThemeProvider({ children }: { readonly children: ReactNode }) {
  const fullscreenTarget =
    document.querySelector("[fullscreen-target]") ??
    document.querySelector("main") ??
    document.documentElement;

  const [fullscreenState, toggleFullscreen] = useFullscreen(fullscreenTarget);
  const [prefs, setPrefs] = useState(() => readPrefs());
  const { color, font } = prefs;
  const prefsRef = useRef(prefs);
  const [hash, setHash] = useState(0);
  usePreferredColorScheme();

  useEffect(() => {
    prefsRef.current = prefs;
    switchTheme(prefs);
  }, [prefs]);

  useEffect(() => {
    if (color === "custom") {
      readTheme()
        .then(({ theme }) => {
          applyTheme(theme);
        })
        .catch((err) => {
          console.error(err);
        });
    } else {
      clearTheme();
    }
  }, [color]);

  return (
    <ThemeContext.Provider
      value={{
        fullscreenState,
        color,
        font,
        hash,
        toggleFullscreen,
        switchColor: (id) => {
          const prefs = new ThemePrefs({
            color: id,
            font: prefsRef.current.font,
          });
          prefsRef.current = prefs;
          if (id !== "custom") {
            clearTheme();
          }
          switchTheme(prefs);
          setPrefs(prefs);
          setHash((prev) => prev + 1);
          storePrefs(prefs);
        },
        switchFont: (id) => {
          const prefs = new ThemePrefs({
            color: prefsRef.current.color,
            font: id,
          });
          prefsRef.current = prefs;
          switchTheme(prefs);
          setPrefs(prefs);
          setHash((prev) => prev + 1);
          storePrefs(prefs);
        },
        refresh: () => {
          setHash((prev) => prev + 1);
        },
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

function switchTheme(prefs: ThemePrefs) {
  ((elem) => {
    elem.setAttribute(ThemePrefs.colorAttrName, prefs.color);
    elem.setAttribute(ThemePrefs.fontAttrName, prefs.font);
  })(document.documentElement);
}

function readPrefs() {
  return ThemePrefs.deserialize(
    Cookie.parse(document.cookie).get(ThemePrefs.cookieKey),
  );
}

function storePrefs(prefs: ThemePrefs) {
  document.cookie = String(
    new SetCookie(ThemePrefs.cookieKey, ThemePrefs.serialize(prefs), {
      path: "/",
      maxAge: 100 * 24 * 60 * 60,
      sameSite: "Lax",
    }),
  );
}
