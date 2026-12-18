import { Icon } from "@keybr/widget";
import { mdiHistory } from "@mdi/js";
import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useIntl } from "react-intl";
import { APP_VERSION, CHANGELOG_ENTRIES } from "./changelog.ts";
import * as styles from "./ChangelogButton.module.less";

const LAST_SEEN_VERSION_KEY = "keybr.lastSeenVersion";

function readLastSeenVersion(): string | null {
  try {
    return window.localStorage.getItem(LAST_SEEN_VERSION_KEY);
  } catch {
    return null;
  }
}

function writeLastSeenVersion(version: string): void {
  try {
    window.localStorage.setItem(LAST_SEEN_VERSION_KEY, version);
  } catch {
    // Ignore storage access errors.
  }
}

export function ChangelogButton(): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const [open, setOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(
    () =>
      typeof window !== "undefined" && readLastSeenVersion() !== APP_VERSION,
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleOpen = () => {
    setOpen(true);
    setHasUnread(false);
    writeLastSeenVersion(APP_VERSION);
  };

  return (
    <>
      <button
        type="button"
        className={styles.button}
        data-changelog-button="true"
        title={
          isZh
            ? `当前版本 ${APP_VERSION} · 点击查看更新日志`
            : `Version ${APP_VERSION} · View changelog`
        }
        onClick={handleOpen}
      >
        <Icon className={styles.icon} shape={mdiHistory} />
        <span className={styles.label}>{APP_VERSION}</span>
        {hasUnread && (
          <span
            className={styles.unreadDot}
            data-changelog-unread="true"
            aria-hidden="true"
          />
        )}
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className={styles.backdrop}
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setOpen(false);
              }
            }}
          >
            <div
              className={styles.dialog}
              role="dialog"
              aria-modal="true"
              aria-label={isZh ? "更新日志" : "Changelog"}
            >
              <div className={styles.header}>
                <h2 className={styles.title}>
                  {isZh
                    ? `更新日志（${APP_VERSION}）`
                    : `Changelog (${APP_VERSION})`}
                </h2>
                <button
                  type="button"
                  className={styles.closeButton}
                  onClick={() => {
                    setOpen(false);
                  }}
                >
                  {isZh ? "关闭" : "Close"}
                </button>
              </div>
              {CHANGELOG_ENTRIES.map((entry) => (
                <section key={entry.version} className={styles.release}>
                  <div className={styles.releaseHead}>
                    <span className={styles.releaseVersion}>
                      {entry.version}
                    </span>
                    <span className={styles.releaseDate}>{entry.date}</span>
                  </div>
                  <ul className={styles.list}>
                    {(isZh ? entry.zh : entry.en).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
