import { useTheme } from "@keybr/themes";
import { Icon, IconButton } from "@keybr/widget";
import {
  mdiArrowCollapseAll,
  mdiArrowExpandAll,
  mdiThemeLightDark,
} from "@mdi/js";
import { useRef, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { defineMessage, useIntl } from "react-intl";
import * as styles from "./ThemeSwitcher.module.less";

const darkColorSchemeQuery = "(prefers-color-scheme: dark)";
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const THEME_TRANSITION_DURATION_MS = 500;
const THEME_TRANSITION_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

function resolveColorIsDark(color: string, prefersDark: boolean): boolean {
  return (
    color === "dark" ||
    color === "chocolate" ||
    (color === "system" && prefersDark)
  );
}

function getOriginPoint(
  trigger: Element | null,
  event?: { readonly clientX: number; readonly clientY: number },
): { readonly x: number; readonly y: number } {
  if (trigger != null && typeof trigger.getBoundingClientRect === "function") {
    const rect = trigger.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }
  if (event != null && (event.clientX !== 0 || event.clientY !== 0)) {
    return {
      x: event.clientX,
      y: event.clientY,
    };
  }
  return {
    x: typeof window !== "undefined" ? window.innerWidth / 2 : 0,
    y: typeof window !== "undefined" ? window.innerHeight / 2 : 0,
  };
}

function subscribePrefersDark(listener: () => void): () => void {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return () => {};
  }
  const media = window.matchMedia(darkColorSchemeQuery);
  media.addEventListener("change", listener);
  return () => {
    media.removeEventListener("change", listener);
  };
}

function getPrefersDarkSnapshot(): boolean {
  return typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
    ? window.matchMedia(darkColorSchemeQuery).matches
    : false;
}

function getPrefersDarkServerSnapshot(): boolean {
  return false;
}

function usePrefersDark(): boolean {
  return useSyncExternalStore(
    subscribePrefersDark,
    getPrefersDarkSnapshot,
    getPrefersDarkServerSnapshot,
  );
}

export function ThemeSwitcher() {
  const { formatMessage } = useIntl();
  const { color, switchColor } = useTheme();
  const prefersDark = usePrefersDark();
  const isDark = resolveColorIsDark(color, prefersDark);
  const pendingColorRef = useRef<string | null>(null);
  const transitionSeqRef = useRef(0);

  return (
    <div className={styles.root}>
      <IconButton
        icon={<Icon shape={mdiThemeLightDark} />}
        title={formatMessage(
          isDark
            ? defineMessage({
                id: "t_theme_Switch_to_light_",
                defaultMessage: "Switch to light theme.",
              })
            : defineMessage({
                id: "t_theme_Switch_to_dark_",
                defaultMessage: "Switch to dark theme.",
              }),
        )}
        onClick={(event) => {
          const activeColor = pendingColorRef.current ?? color;
          const nextColor = resolveColorIsDark(activeColor, prefersDark)
            ? "light"
            : "dark";
          const prefersReducedMotion =
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function"
              ? window.matchMedia(reducedMotionQuery).matches
              : false;

          if (
            prefersReducedMotion ||
            typeof document === "undefined" ||
            typeof document.startViewTransition !== "function"
          ) {
            transitionSeqRef.current += 1;
            pendingColorRef.current = null;
            switchColor(nextColor);
            return;
          }

          const seq = ++transitionSeqRef.current;
          pendingColorRef.current = nextColor;
          const { x, y } = getOriginPoint(event.currentTarget, event);
          const vw = typeof window !== "undefined" ? window.innerWidth : 0;
          const vh = typeof window !== "undefined" ? window.innerHeight : 0;
          const endRadius = Math.hypot(
            Math.max(x, vw - x),
            Math.max(y, vh - y),
          );

          const transition = document.startViewTransition(() => {
            if (transitionSeqRef.current !== seq) {
              return;
            }
            flushSync(() => {
              switchColor(nextColor);
            });
            if (transitionSeqRef.current === seq) {
              pendingColorRef.current = null;
            }
          });

          transition.ready
            .then(() => {
              if (
                transitionSeqRef.current !== seq ||
                typeof document.documentElement.animate !== "function"
              ) {
                return;
              }
              document.documentElement.animate(
                {
                  clipPath: [
                    `circle(0px at ${x}px ${y}px)`,
                    `circle(${endRadius}px at ${x}px ${y}px)`,
                  ],
                },
                {
                  duration: THEME_TRANSITION_DURATION_MS,
                  easing: THEME_TRANSITION_EASING,
                  pseudoElement: "::view-transition-new(root)",
                },
              );
            })
            .catch(() => {});
          transition.updateCallbackDone?.catch(() => {});
          transition.finished
            ?.catch(() => {})
            .finally(() => {
              if (transitionSeqRef.current === seq) {
                pendingColorRef.current = null;
              }
            });
        }}
      />
      <FullscreenButton />
    </div>
  );
}

function FullscreenButton() {
  const { formatMessage } = useIntl();
  const theme = useTheme();
  switch (theme.fullscreenState) {
    case true:
      return (
        <IconButton
          icon={<Icon shape={mdiArrowCollapseAll} />}
          title={formatMessage(
            defineMessage({
              id: "t_theme_Exit_fullscreen_",
              defaultMessage: "Exit full-screen mode.",
            }),
          )}
          onClick={() => {
            theme.toggleFullscreen();
          }}
        />
      );
    case false:
      return (
        <IconButton
          icon={<Icon shape={mdiArrowExpandAll} />}
          title={formatMessage(
            defineMessage({
              id: "t_theme_Enter_fullscreen_",
              defaultMessage: "Enter full-screen mode.",
            }),
          )}
          onClick={() => {
            theme.toggleFullscreen();
          }}
        />
      );
    default:
      return <IconButton icon={<Icon shape={mdiArrowExpandAll} />} />;
  }
}
