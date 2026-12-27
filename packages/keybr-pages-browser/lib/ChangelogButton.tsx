import { Icon } from "@keybr/widget";
import { mdiCheckCircleOutline, mdiHistory } from "@mdi/js";
import { clsx } from "clsx";
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useIntl } from "react-intl";
import { APP_VERSION, CHANGELOG_ENTRIES } from "./changelog.ts";
import * as styles from "./ChangelogButton.module.less";
import {
  addManualTrackedIssue,
  getUnnotifiedResolvedIssues,
  isIssueResolved,
  ISSUES_BASE_URL,
  loadTrackedIssues,
  markIssuesNotified,
  removeTrackedIssue,
  seedDemoResolvedIssueIfRequested,
  shouldAutoSyncTrackedIssues,
  subscribeTrackedIssues,
  syncTrackedIssuesStatus,
  type TrackedFeedbackIssue,
} from "./feedback-tracker.ts";

const LAST_SEEN_VERSION_KEY = "keybr.lastSeenVersion";
const ISSUE_REF_RE = /(#\d+)/g;

type DialogTab = "changelog" | "feedback";

function renderChangelogText(text: string): ReactNode {
  const parts = text.split(ISSUE_REF_RE);
  if (parts.length === 1) {
    return text;
  }
  return parts.map((part, index) => {
    if (/^#\d+$/.test(part)) {
      const issueNumber = part.slice(1);
      return (
        <a
          key={`${part}-${index}`}
          className={styles.issueLink}
          href={`${ISSUES_BASE_URL}${issueNumber}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {part}
        </a>
      );
    }
    return part;
  });
}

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

function formatIssueDate(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getStatusBadge(
  issue: TrackedFeedbackIssue,
  isZh: boolean,
): { readonly label: string; readonly kind: "open" | "resolved" | "closed" } {
  if (issue.state === "open") {
    return { label: isZh ? "处理中" : "Open", kind: "open" };
  }
  if (isIssueResolved(issue)) {
    return { label: isZh ? "已解决" : "Resolved", kind: "resolved" };
  }
  return { label: isZh ? "已关闭" : "Closed", kind: "closed" };
}

export function ChangelogButton(): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DialogTab>("changelog");
  const [hasUnreadVersion, setHasUnreadVersion] = useState(
    () =>
      typeof window !== "undefined" && readLastSeenVersion() !== APP_VERSION,
  );
  const [trackedIssues, setTrackedIssues] = useState<
    readonly TrackedFeedbackIssue[]
  >(() => {
    seedDemoResolvedIssueIfRequested();
    return loadTrackedIssues();
  });
  const [syncing, setSyncing] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [feedbackNotice, setFeedbackNotice] = useState<{
    readonly text: string;
    readonly isError: boolean;
  } | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    const unsubscribe = subscribeTrackedIssues(() => {
      if (aliveRef.current) {
        setTrackedIssues(loadTrackedIssues());
      }
    });
    return () => {
      aliveRef.current = false;
      unsubscribe();
    };
  }, []);

  const unnotifiedResolved = useMemo(
    () => getUnnotifiedResolvedIssues(trackedIssues),
    [trackedIssues],
  );

  const runSync = useCallback(
    async (targetNumbers?: readonly number[], silent = false) => {
      if (!aliveRef.current) {
        return;
      }
      if (!silent) {
        setSyncing(true);
        setFeedbackNotice(null);
      }
      try {
        const res = await syncTrackedIssuesStatus(targetNumbers);
        if (!aliveRef.current) {
          return;
        }
        if (!silent) {
          if (res.failed) {
            setFeedbackNotice({
              text: isZh
                ? "暂时无法连接 GitHub 查询状态，请稍后重试。"
                : "Could not reach GitHub to refresh status — please retry later.",
              isError: true,
            });
          } else if (res.notFound.length > 0) {
            const list = res.notFound.map((n) => `#${n}`).join("、");
            setFeedbackNotice({
              text: isZh
                ? `未找到 Issue ${list}，请确认编号是否正确。`
                : `Issue ${list} not found — please check the number.`,
              isError: true,
            });
          } else if (res.updated > 0) {
            setFeedbackNotice({
              text: isZh
                ? `已刷新 ${res.updated} 条反馈的最新状态。`
                : `Refreshed status for ${res.updated} issue(s).`,
              isError: false,
            });
          }
        }
      } finally {
        if (aliveRef.current && !silent) {
          setSyncing(false);
        }
      }
    },
    [isZh],
  );

  // Silent background status check only when the user actually has tracked issues.
  useEffect(() => {
    const checkIfNeeded = () => {
      const current = loadTrackedIssues();
      if (shouldAutoSyncTrackedIssues(current)) {
        void runSync(undefined, true);
      }
    };
    checkIfNeeded();
    window.addEventListener("focus", checkIfNeeded);
    return () => {
      window.removeEventListener("focus", checkIfNeeded);
    };
  }, [runSync]);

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

  const markVisibleResolvedAsNotified = useCallback(() => {
    const ids = getUnnotifiedResolvedIssues(loadTrackedIssues()).map(
      (item) => item.number,
    );
    if (ids.length > 0) {
      markIssuesNotified(ids);
    }
  }, []);

  const openDialog = useCallback(
    (tab: DialogTab) => {
      setActiveTab(tab);
      setOpen(true);
      setHasUnreadVersion(false);
      setFeedbackNotice(null);
      writeLastSeenVersion(APP_VERSION);
      if (tab === "feedback") {
        markVisibleResolvedAsNotified();
        const real = loadTrackedIssues().filter((item) => !item.isDemo);
        if (real.length > 0) {
          void runSync(undefined, false);
        }
      }
    },
    [markVisibleResolvedAsNotified, runSync],
  );

  const handleOpenButton = () => {
    const initialTab: DialogTab =
      unnotifiedResolved.length > 0 ? "feedback" : "changelog";
    openDialog(initialTab);
  };

  const handleSelectTab = (tab: DialogTab) => {
    setActiveTab(tab);
    setFeedbackNotice(null);
    if (tab === "feedback") {
      markVisibleResolvedAsNotified();
    }
  };

  const handleAddManualIssue = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const num = addManualTrackedIssue(manualInput);
    if (num == null) {
      setFeedbackNotice({
        text: isZh
          ? "请输入有效的 Issue 编号（例如 #3 或 3）。"
          : "Enter a valid issue number (e.g. #3 or 3).",
        isError: true,
      });
      return;
    }
    setManualInput("");
    setFeedbackNotice(null);
    await runSync([num], false);
  };

  const hasUnreadDot = hasUnreadVersion || unnotifiedResolved.length > 0;
  const primaryResolved = unnotifiedResolved[0] ?? null;

  return (
    <>
      <button
        type="button"
        className={styles.button}
        data-changelog-button="true"
        title={
          isZh
            ? `当前版本 ${APP_VERSION} · 查看更新日志与我的反馈状态`
            : `Version ${APP_VERSION} · View changelog & my feedback status`
        }
        onClick={handleOpenButton}
      >
        <Icon className={styles.icon} shape={mdiHistory} />
        <span className={styles.label}>{APP_VERSION}</span>
        {hasUnreadDot && (
          <span
            className={styles.unreadDot}
            data-changelog-unread="true"
            aria-hidden="true"
          />
        )}
      </button>

      {primaryResolved != null &&
        !open &&
        typeof document !== "undefined" &&
        createPortal(
          <aside
            className={styles.resolvedToast}
            data-resolved-issue-toast="true"
            role="status"
            aria-live="polite"
          >
            <div className={styles.toastHeader}>
              <span className={styles.toastTitle}>
                <Icon
                  className={styles.toastIcon}
                  shape={mdiCheckCircleOutline}
                />
                {unnotifiedResolved.length > 1
                  ? isZh
                    ? `你反馈的 ${unnotifiedResolved.length} 个问题已解决`
                    : `${unnotifiedResolved.length} of your issues were resolved`
                  : isZh
                    ? "你反馈的问题已解决"
                    : "Your reported issue is resolved"}
                {primaryResolved.isDemo && (
                  <span className={styles.demoTag}>
                    {isZh ? "本地模拟" : "Demo"}
                  </span>
                )}
              </span>
              <button
                type="button"
                className={styles.toastClose}
                data-resolved-toast-close="true"
                aria-label={isZh ? "关闭提醒" : "Dismiss notification"}
                onClick={markVisibleResolvedAsNotified}
              >
                ×
              </button>
            </div>
            <p className={styles.toastIssueLine}>
              <a
                className={styles.issueLink}
                href={primaryResolved.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={markVisibleResolvedAsNotified}
              >
                #{primaryResolved.number}
              </a>{" "}
              <span className={styles.toastIssueTitle}>
                {primaryResolved.title}
              </span>
            </p>
            <p className={styles.toastSubtext}>
              {isZh
                ? "该问题已处理完成，欢迎更新体验或查看详情。"
                : "This issue has been fixed — feel free to try it out or view details."}
            </p>
            <div className={styles.toastActions}>
              <button
                type="button"
                className={styles.toastPrimaryButton}
                data-resolved-toast-view="true"
                onClick={() => {
                  openDialog("feedback");
                }}
              >
                {isZh ? "在版本面板查看" : "View in version panel"}
              </button>
              <a
                className={styles.toastLink}
                href={primaryResolved.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={markVisibleResolvedAsNotified}
              >
                {isZh ? "GitHub 详情 →" : "GitHub details →"}
              </a>
              <button
                type="button"
                className={styles.toastDismissButton}
                data-resolved-toast-dismiss="true"
                onClick={markVisibleResolvedAsNotified}
              >
                {isZh ? "知道了" : "Got it"}
              </button>
            </div>
          </aside>,
          document.body,
        )}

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
              aria-label={
                isZh ? "更新日志与反馈进度" : "Changelog & Feedback Status"
              }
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

              <div className={styles.tabs} role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "changelog"}
                  data-changelog-tab="changelog"
                  className={clsx(
                    styles.tabButton,
                    activeTab === "changelog" && styles.tabButtonActive,
                  )}
                  onClick={() => {
                    handleSelectTab("changelog");
                  }}
                >
                  {isZh ? "更新日志" : "Changelog"}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "feedback"}
                  data-changelog-tab="feedback"
                  className={clsx(
                    styles.tabButton,
                    activeTab === "feedback" && styles.tabButtonActive,
                  )}
                  onClick={() => {
                    handleSelectTab("feedback");
                  }}
                >
                  <span>{isZh ? "我的反馈" : "My Feedback"}</span>
                  {trackedIssues.length > 0 && (
                    <span className={styles.tabCount}>
                      {trackedIssues.length}
                    </span>
                  )}
                  {unnotifiedResolved.length > 0 && (
                    <span className={styles.unreadDot} aria-hidden="true" />
                  )}
                </button>
              </div>

              {activeTab === "changelog" ? (
                <div>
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
                          <li key={item}>{renderChangelogText(item)}</li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              ) : (
                <div
                  className={styles.feedbackPane}
                  data-feedback-tracker-pane="true"
                >
                  <p className={styles.feedbackIntro}>
                    {isZh
                      ? "你通过应用内「反馈建议」提交的问题会自动记录在此。问题解决后，仅向你本人弹出一次提醒；也可手动输入 Issue 编号追踪进度。"
                      : "Issues you submit via in-app Feedback are tracked here automatically. Only your browser gets notified when they are resolved — or track any issue number manually below."}
                  </p>

                  <div className={styles.trackerControls}>
                    <form
                      className={styles.manualForm}
                      onSubmit={(event) => {
                        void handleAddManualIssue(event);
                      }}
                    >
                      <input
                        type="text"
                        className={styles.manualInput}
                        data-track-issue-input="true"
                        value={manualInput}
                        onChange={(event) => {
                          setManualInput(event.target.value);
                        }}
                        placeholder={
                          isZh
                            ? "输入 Issue 编号追踪（如 #3）"
                            : "Track issue # (e.g. #3)"
                        }
                      />
                      <button
                        type="submit"
                        className={styles.actionButton}
                        data-track-issue-submit="true"
                        disabled={syncing}
                      >
                        {isZh ? "追踪" : "Track"}
                      </button>
                    </form>
                    <button
                      type="button"
                      className={styles.actionButton}
                      data-track-issue-refresh="true"
                      disabled={
                        syncing ||
                        trackedIssues.every((item) => Boolean(item.isDemo))
                      }
                      onClick={() => {
                        void runSync(undefined, false);
                      }}
                    >
                      {syncing
                        ? isZh
                          ? "刷新中…"
                          : "Refreshing…"
                        : isZh
                          ? "刷新状态"
                          : "Refresh"}
                    </button>
                  </div>

                  {feedbackNotice != null && (
                    <p
                      className={clsx(
                        styles.feedbackNotice,
                        feedbackNotice.isError && styles.feedbackNoticeError,
                      )}
                      role={feedbackNotice.isError ? "alert" : "status"}
                    >
                      {feedbackNotice.text}
                    </p>
                  )}

                  {trackedIssues.length === 0 ? (
                    <div className={styles.emptyState}>
                      {isZh
                        ? "当前还没有追踪中的反馈。点击左侧「反馈建议」提交后会自动收录，也可以在上方输入 #3 等编号查看实时进展。"
                        : "No tracked feedback yet. Submit via Feedback in the sidebar to auto-track, or enter an issue number like #3 above."}
                    </div>
                  ) : (
                    <ul className={styles.issueCards}>
                      {trackedIssues.map((issue) => {
                        const badge = getStatusBadge(issue, isZh);
                        const dateLabel = formatIssueDate(
                          issue.closedAt ?? issue.updatedAt ?? issue.createdAt,
                        );
                        return (
                          <li
                            key={issue.number}
                            className={styles.issueCard}
                            data-tracked-issue={issue.number}
                          >
                            <div className={styles.issueCardHead}>
                              <div className={styles.issueCardMeta}>
                                <span
                                  className={clsx(
                                    styles.statusBadge,
                                    badge.kind === "resolved" &&
                                      styles.statusResolved,
                                    badge.kind === "open" && styles.statusOpen,
                                    badge.kind === "closed" &&
                                      styles.statusClosed,
                                  )}
                                >
                                  {badge.label}
                                </span>
                                <a
                                  className={styles.issueLink}
                                  href={issue.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  #{issue.number}
                                </a>
                                {issue.isDemo && (
                                  <span className={styles.demoTag}>
                                    {isZh ? "本地模拟" : "Demo"}
                                  </span>
                                )}
                                {dateLabel != null && (
                                  <span className={styles.issueDate}>
                                    {dateLabel}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                className={styles.removeButton}
                                data-remove-tracked-issue={issue.number}
                                title={isZh ? "取消追踪" : "Stop tracking"}
                                aria-label={
                                  isZh
                                    ? `取消追踪 #${issue.number}`
                                    : `Stop tracking #${issue.number}`
                                }
                                onClick={() => {
                                  removeTrackedIssue(issue.number);
                                }}
                              >
                                ×
                              </button>
                            </div>
                            <a
                              className={styles.issueCardTitle}
                              href={issue.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {issue.title}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
