import { Icon } from "@keybr/widget";
import {
  mdiCheckCircleOutline,
  mdiClockOutline,
  mdiHistory,
  mdiProgressWrench,
  mdiStarOutline,
} from "@mdi/js";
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
  getUnnotifiedStageIssues,
  ISSUES_BASE_URL,
  ISSUES_REPO_URL,
  loadTrackedIssues,
  markIssuesNotified,
  removeTrackedIssue,
  seedDemoResolvedIssueIfRequested,
  shouldAutoSyncTrackedIssues,
  subscribeTrackedIssues,
  syncTrackedIssuesStatus,
  type TrackedFeedbackIssue,
  type TrackedIssueStage,
} from "./feedback-tracker.ts";
import { getBottomRightToastContainer } from "./toast-stack.ts";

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
): { readonly label: string; readonly stage: TrackedIssueStage } {
  switch (issue.stage) {
    case "todo":
      return { label: isZh ? "待办中" : "Todo", stage: "todo" };
    case "in_progress":
      return { label: isZh ? "正在处理" : "In progress", stage: "in_progress" };
    case "completed":
      return { label: isZh ? "已解决" : "Completed", stage: "completed" };
    case "closed":
      return { label: isZh ? "已关闭" : "Closed", stage: "closed" };
    case "submitted":
    default:
      return { label: isZh ? "已提交" : "Submitted", stage: "submitted" };
  }
}

function getToastCopy(
  primary: TrackedFeedbackIssue,
  totalCount: number,
  isZh: boolean,
): {
  readonly icon: string;
  readonly heading: string;
  readonly subtext: string;
  readonly showStarCta: boolean;
} {
  if (primary.stage === "completed") {
    return {
      icon: mdiCheckCircleOutline,
      heading:
        totalCount > 1
          ? isZh
            ? `你关注的 ${totalCount} 条反馈有新进展（已解决）`
            : `${totalCount} tracked issues updated (Completed)`
          : isZh
            ? "你反馈的问题已解决"
            : "Your tracked issue is completed",
      subtext: isZh
        ? "该反馈已处理完成，欢迎刷新体验！如果帮到了你，点个 Star 就是最大的鼓励。"
        : "This issue is done — refresh to try it out! If KeyTrace helps you, a GitHub Star means a lot.",
      showStarCta: true,
    };
  }
  if (primary.stage === "in_progress") {
    return {
      icon: mdiProgressWrench,
      heading:
        totalCount > 1
          ? isZh
            ? `你关注的 ${totalCount} 条反馈正在处理中`
            : `${totalCount} tracked issues in progress`
          : isZh
            ? "你关注的反馈正在处理中"
            : "Your tracked issue is in progress",
      subtext: isZh
        ? "开发者正在积极处理该问题，完成后会第一时间再次提醒你。"
        : "This issue is actively being worked on — we'll let you know once it's done.",
      showStarCta: false,
    };
  }
  return {
    icon: mdiClockOutline,
    heading:
      totalCount > 1
        ? isZh
          ? `你关注的 ${totalCount} 条反馈已加入待办`
          : `${totalCount} tracked issues added to Todo`
        : isZh
          ? "你关注的反馈已加入待办"
          : "Your tracked issue is in Todo",
    subtext: isZh
      ? "该反馈已排入开发待办列表，进入处理或完成后会自动提示最新状态。"
      : "Queued in the roadmap — we'll notify you as its latest status advances.",
    showStarCta: false,
  };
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

  // Only show the latest unnotified stage (completed takes visual priority if multiple changed).
  const unnotifiedIssues = useMemo(() => {
    const list = getUnnotifiedStageIssues(trackedIssues);
    if (list.length <= 1) {
      return list;
    }
    const rank = (s: TrackedIssueStage) =>
      s === "completed" ? 3 : s === "in_progress" ? 2 : 1;
    return [...list].sort((a, b) => rank(b.stage) - rank(a.stage));
  }, [trackedIssues]);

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

  const markVisibleStagesAsNotified = useCallback(() => {
    const ids = getUnnotifiedStageIssues(loadTrackedIssues()).map(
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
        markVisibleStagesAsNotified();
        const real = loadTrackedIssues().filter((item) => !item.isDemo);
        if (real.length > 0) {
          void runSync(undefined, false);
        }
      }
    },
    [markVisibleStagesAsNotified, runSync],
  );

  const handleOpenButton = () => {
    const initialTab: DialogTab =
      unnotifiedIssues.length > 0 ? "feedback" : "changelog";
    openDialog(initialTab);
  };

  const handleSelectTab = (tab: DialogTab) => {
    setActiveTab(tab);
    setFeedbackNotice(null);
    if (tab === "feedback") {
      markVisibleStagesAsNotified();
    }
  };

  const handleAddManualIssue = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const num = addManualTrackedIssue(manualInput);
    if (num == null) {
      setFeedbackNotice({
        text: isZh
          ? "请输入有效的 Issue 编号（例如 #5 或 5）。"
          : "Enter a valid issue number (e.g. #5 or 5).",
        isError: true,
      });
      return;
    }
    setManualInput("");
    setFeedbackNotice(null);
    await runSync([num], false);
  };

  const hasUnreadDot = hasUnreadVersion || unnotifiedIssues.length > 0;
  const primaryUpdate = unnotifiedIssues[0] ?? null;
  const toastCopy =
    primaryUpdate != null
      ? getToastCopy(primaryUpdate, unnotifiedIssues.length, isZh)
      : null;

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

      {primaryUpdate != null &&
        toastCopy != null &&
        !open &&
        typeof document !== "undefined" &&
        createPortal(
          <aside
            className={clsx(
              styles.resolvedToast,
              primaryUpdate.stage === "in_progress" && styles.toastInProgress,
              primaryUpdate.stage === "todo" && styles.toastTodo,
            )}
            data-resolved-issue-toast="true"
            data-toast-stage={primaryUpdate.stage}
            role="status"
            aria-live="polite"
          >
            <div className={styles.toastHeader}>
              <span className={styles.toastTitle}>
                <Icon
                  className={clsx(
                    styles.toastIcon,
                    primaryUpdate.stage === "in_progress" &&
                      styles.toastIconInProgress,
                    primaryUpdate.stage === "todo" && styles.toastIconTodo,
                  )}
                  shape={toastCopy.icon}
                />
                {toastCopy.heading}
                {primaryUpdate.isDemo && (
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
                onClick={markVisibleStagesAsNotified}
              >
                ×
              </button>
            </div>
            <p className={styles.toastIssueLine}>
              <a
                className={styles.issueLink}
                href={primaryUpdate.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={markVisibleStagesAsNotified}
              >
                #{primaryUpdate.number}
              </a>{" "}
              <span className={styles.toastIssueTitle}>
                {primaryUpdate.title}
              </span>
            </p>
            <p className={styles.toastSubtext}>{toastCopy.subtext}</p>
            <div className={styles.toastActions}>
              {toastCopy.showStarCta && (
                <a
                  className={styles.toastStarButton}
                  data-resolved-toast-star="true"
                  href={ISSUES_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={markVisibleStagesAsNotified}
                >
                  <Icon className={styles.starIcon} shape={mdiStarOutline} />
                  {isZh ? "点个 Star" : "Star on GitHub"}
                </a>
              )}
              <button
                type="button"
                className={styles.toastPrimaryButton}
                data-resolved-toast-view="true"
                onClick={() => {
                  openDialog("feedback");
                }}
              >
                {isZh ? "查看追踪列表" : "View tracked"}
              </button>
              <a
                className={styles.toastLink}
                href={primaryUpdate.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={markVisibleStagesAsNotified}
              >
                {isZh ? "GitHub 详情 →" : "GitHub →"}
              </a>
              <button
                type="button"
                className={styles.toastDismissButton}
                data-resolved-toast-dismiss="true"
                onClick={markVisibleStagesAsNotified}
              >
                {isZh ? "知道了" : "Got it"}
              </button>
            </div>
          </aside>,
          getBottomRightToastContainer(),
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
                  {unnotifiedIssues.length > 0 && (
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
                      ? "你提交的反馈或手动输入编号关注的 Issue 都会自动追踪最新状态（待办中 → 正在处理 → 已解决），状态推进时只提示一次最新进展，绝不重复打扰。"
                      : "Issues you submit or track by number below automatically monitor their latest status (Todo → In progress → Completed) and only notify you once per new stage."}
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
                            ? "输入 Issue 编号追踪（如 #5）"
                            : "Track issue # (e.g. #5)"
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
                        ? "当前还没有追踪中的反馈。点击左侧「反馈建议」提交后会自动收录，也可以在上方输入 #5 等编号关注实时进展。"
                        : "No tracked feedback yet. Submit via Feedback in the sidebar to auto-track, or enter an issue number like #5 above."}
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
                            data-issue-stage={issue.stage}
                          >
                            <div className={styles.issueCardHead}>
                              <div className={styles.issueCardMeta}>
                                <span
                                  className={clsx(
                                    styles.statusBadge,
                                    badge.stage === "completed" &&
                                      styles.statusResolved,
                                    badge.stage === "in_progress" &&
                                      styles.statusInProgress,
                                    badge.stage === "todo" && styles.statusTodo,
                                    badge.stage === "submitted" &&
                                      styles.statusSubmitted,
                                    badge.stage === "closed" &&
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
