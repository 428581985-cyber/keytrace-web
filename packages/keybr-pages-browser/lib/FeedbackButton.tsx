import { isZhLanguage, KeyboardOptions, keyboardProps } from "@keybr/keyboard";
import { lessonProps, LessonType } from "@keybr/lesson";
import { probeKeyTraceBridge } from "@keybr/result-loader";
import { type Settings, SettingsContext } from "@keybr/settings";
import { Icon } from "@keybr/widget";
import { mdiCommentAlertOutline } from "@mdi/js";
import { clsx } from "clsx";
import {
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useIntl } from "react-intl";
import { APP_VERSION } from "./changelog.ts";
import {
  deriveFeedbackTitle,
  recordSubmittedIssue,
} from "./feedback-tracker.ts";
import * as styles from "./FeedbackButton.module.less";

const FEEDBACK_ENDPOINT = "https://keytrace.me/api/feedback";
const GITHUB_ISSUES_URL =
  "https://github.com/428581985-cyber/keytrace-web/issues/new";
const FEEDBACK_TIP_DISMISSED_KEY = "keybr.feedbackTipDismissed.v1";

function readFeedbackTipDismissed(): boolean {
  try {
    return window.localStorage.getItem(FEEDBACK_TIP_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeFeedbackTipDismissed(): void {
  try {
    window.localStorage.setItem(FEEDBACK_TIP_DISMISSED_KEY, "1");
  } catch {
    // Ignore storage access errors.
  }
}

const BODY_MIN_LENGTH = 4;
const BODY_MAX_LENGTH = 3000;
const CONTACT_MAX_LENGTH = 120;

type Category = "bug" | "feature" | "ux" | "other";
type Area =
  | "zh-ime"
  | "en"
  | "numbers"
  | "code"
  | "markdown"
  | "desktop-monitor"
  | "profile"
  | "settings-backup"
  | "appearance"
  | "other";

const CATEGORIES: readonly Category[] = ["bug", "feature", "ux", "other"];
const AREAS: readonly Area[] = [
  "zh-ime",
  "en",
  "numbers",
  "code",
  "markdown",
  "desktop-monitor",
  "profile",
  "settings-backup",
  "appearance",
  "other",
];

const CATEGORY_LABELS: Readonly<
  Record<Category, { readonly zh: string; readonly en: string }>
> = {
  bug: { zh: "Bug 报告", en: "Bug report" },
  feature: { zh: "功能建议", en: "Feature request" },
  ux: { zh: "体验与界面", en: "UX & UI" },
  other: { zh: "其他", en: "Other" },
};

const AREA_LABELS: Readonly<
  Record<Area, { readonly zh: string; readonly en: string }>
> = {
  "zh-ime": { zh: "中文与双拼", en: "Chinese & Shuangpin" },
  "en": { zh: "英文练习", en: "English" },
  "numbers": { zh: "数字练习", en: "Numbers" },
  "code": { zh: "代码练习", en: "Code" },
  "markdown": { zh: "Markdown 练习", en: "Markdown" },
  "desktop-monitor": { zh: "桌面监控端", en: "Desktop Monitor" },
  "profile": { zh: "统计与图表", en: "Stats & Charts" },
  "settings-backup": { zh: "设置与备份", en: "Settings & Backup" },
  "appearance": { zh: "外观", en: "Appearance" },
  "other": { zh: "其他", en: "Other" },
};

function defaultAreasForContext(
  currentPath: string,
  settings: Settings | null | undefined,
): readonly Area[] {
  const path = typeof currentPath === "string" ? currentPath : "";
  const normalized = path.replace(/^\/(zh-hans|en)(?=\/|$)/, "") || "/";
  if (normalized === "/keytrace" || normalized.startsWith("/keytrace/")) {
    return ["desktop-monitor"];
  }
  if (normalized === "/profile" || normalized.startsWith("/profile/")) {
    return ["profile"];
  }
  if (normalized === "/" || normalized.startsWith("/practice")) {
    try {
      if (settings != null && typeof settings.get === "function") {
        const type = settings.get(lessonProps.type);
        if (type === LessonType.CODE) {
          return ["code"];
        }
        if (type === LessonType.MARKDOWN) {
          return ["markdown"];
        }
        if (type === LessonType.NUMBERS) {
          return ["numbers"];
        }
        if (isZhLanguage(KeyboardOptions.from(settings).language)) {
          return ["zh-ime"];
        }
        return ["en"];
      }
    } catch {
      // Fallback safely.
    }
    return ["zh-ime"];
  }
  return ["other"];
}

function parsePlatform(): string {
  if (typeof navigator === "undefined") {
    return "unknown";
  }
  const ua = navigator.userAgent ?? "";
  let os = "Unknown OS";
  if (/Windows NT 10\.0/i.test(ua)) os = "Windows 10+";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Mac OS X/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  let browser = "Unknown Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\//i.test(ua)) browser = "Opera";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Chrome\//i.test(ua)) browser = "Chrome";
  else if (/Safari\//i.test(ua)) browser = "Safari";

  return `${os} · ${browser}`;
}

function parseViewport(): string {
  if (typeof window === "undefined") {
    return "unknown";
  }
  return `${window.innerWidth}x${window.innerHeight}`;
}

function errorMessageFor(code: string, isZh: boolean): string | null {
  switch (code) {
    case "invalid_body":
      return isZh
        ? "反馈内容长度不符合要求，请补充 4-3000 字的详细描述后重试。"
        : "The description length is invalid — please write 4-3000 characters and try again.";
    case "rate_limited":
      return isZh
        ? "提交过于频繁，请稍等一会儿再试，或直接前往 GitHub 提交。"
        : "Too many submissions — please wait a moment, or submit directly on GitHub.";
    case "server_not_configured":
      return isZh
        ? "服务端暂未配置反馈接口，请先前往 GitHub 提交反馈。"
        : "The feedback endpoint is not configured on the server yet — please use GitHub instead.";
    default:
      return null;
  }
}

export function FeedbackButton({
  currentPath,
  bridgeAvailable,
}: {
  readonly currentPath: string;
  readonly bridgeAvailable: boolean;
}): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const settingsContext = useContext(SettingsContext);

  const [open, setOpen] = useState(false);
  const [tipVisible, setTipVisible] = useState(
    () => typeof window !== "undefined" && !readFeedbackTipDismissed(),
  );
  const [category, setCategory] = useState<Category>("bug");
  const [areas, setAreas] = useState<readonly Area[]>(() =>
    defaultAreasForContext(currentPath, settingsContext?.settings),
  );
  const [body, setBody] = useState("");
  const [contact, setContact] = useState("");
  const [website, setWebsite] = useState("");
  const [desktopVersion, setDesktopVersion] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    readonly issueNumber: number | null;
    readonly url: string;
    readonly contactStored: boolean;
  } | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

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

  const dismissTip = useCallback(() => {
    setTipVisible(false);
    writeFeedbackTipDismissed();
  }, []);

  const handleOpen = useCallback(() => {
    dismissTip();
    setOpen(true);
    setAreas(defaultAreasForContext(currentPath, settingsContext?.settings));
    setError(null);
    setSuccess(null);
    setCategory("bug");
    setBody("");
    setContact("");
    setWebsite("");
    setDesktopVersion(null);
    void probeKeyTraceBridge()
      .catch(() => null)
      .then((health) => {
        if (!aliveRef.current) {
          return;
        }
        setDesktopVersion(health?.version ?? null);
      });
  }, [currentPath, dismissTip, settingsContext?.settings]);

  const handleToggleArea = useCallback((target: Area) => {
    setAreas((prev) => {
      if (prev.includes(target)) {
        return prev.length > 1 ? prev.filter((item) => item !== target) : prev;
      }
      return [...prev, target];
    });
  }, []);

  const envInfo = useMemo<EnvInfo>(() => {
    return {
      desktopStatus:
        desktopVersion != null
          ? `connected (${desktopVersion})`
          : bridgeAvailable
            ? "connected"
            : "disconnected",
      source:
        typeof window !== "undefined"
          ? window.location.host || "app.keytrace.me"
          : "app.keytrace.me",
      pagePath: currentPath,
      appVersion: APP_VERSION,
      mode: resolveMode(locale, settingsContext),
      platform: parsePlatform(),
      viewport: parseViewport(),
    };
  }, [desktopVersion, bridgeAvailable, currentPath, locale, settingsContext]);

  const trimmedBody = body.trim();
  const bodyValid =
    trimmedBody.length >= BODY_MIN_LENGTH &&
    trimmedBody.length <= BODY_MAX_LENGTH;
  const contactValid = contact.trim().length <= CONTACT_MAX_LENGTH;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    if (!bodyValid) {
      setError(
        isZh
          ? `请填写 ${BODY_MIN_LENGTH}-${BODY_MAX_LENGTH} 字的反馈描述。`
          : `Please write a description of ${BODY_MIN_LENGTH}-${BODY_MAX_LENGTH} characters.`,
      );
      return;
    }
    if (!contactValid) {
      setError(
        isZh
          ? `联系方式不能超过 ${CONTACT_MAX_LENGTH} 个字符。`
          : `Contact must be at most ${CONTACT_MAX_LENGTH} characters.`,
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          area: areas[0] ?? "other",
          areas,
          body: trimmedBody,
          contact: contact.trim(),
          envInfo,
          website,
          locale: isZh ? "zh" : "en",
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        issueNumber?: number;
        issueUrl?: string | null;
        url?: string;
        contactProvided?: boolean;
        contactSaved?: boolean;
      } | null;
      if (!res.ok || data?.ok === false) {
        const code = typeof data?.error === "string" ? data.error : "";
        setError(
          errorMessageFor(code, isZh) ??
            (isZh
              ? "提交失败，请稍后重试，或直接前往 GitHub 提交。"
              : "Submission failed — please retry later or use GitHub directly."),
        );
        return;
      }
      if (!aliveRef.current) {
        return;
      }
      const resolvedUrl =
        typeof data?.issueUrl === "string" && data.issueUrl
          ? data.issueUrl
          : typeof data?.url === "string" && data.url
            ? data.url
            : GITHUB_ISSUES_URL;
      const issueNumber =
        typeof data?.issueNumber === "number" ? data.issueNumber : null;
      if (issueNumber != null) {
        recordSubmittedIssue({
          number: issueNumber,
          title: deriveFeedbackTitle(trimmedBody),
          url: resolvedUrl,
        });
      }
      setSuccess({
        issueNumber,
        url: resolvedUrl,
        contactStored: Boolean(data?.contactProvided && data?.contactSaved),
      });
    } catch {
      if (aliveRef.current) {
        setError(
          isZh
            ? "网络异常，提交失败。请稍后重试，或直接前往 GitHub 提交。"
            : "Network error — submission failed. Please retry later or use GitHub directly.",
        );
      }
    } finally {
      if (aliveRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleChangeBody = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setBody(event.target.value);
  };
  const handleChangeContact = (event: ChangeEvent<HTMLInputElement>) => {
    setContact(event.target.value);
  };

  return (
    <div className={styles.anchor}>
      <button
        type="button"
        className={styles.button}
        data-feedback-button="true"
        title={
          isZh
            ? "无需 GitHub 账号，直接在应用内提交问题或建议。"
            : "Submit a bug or feature suggestion without a GitHub account."
        }
        onClick={handleOpen}
      >
        <Icon className={styles.icon} shape={mdiCommentAlertOutline} />
        <span className={styles.label}>{isZh ? "反馈建议" : "Feedback"}</span>
        {tipVisible && (
          <span
            className={styles.tipDot}
            data-feedback-tip-dot="true"
            aria-hidden="true"
          />
        )}
      </button>
      {tipVisible && !open && (
        <aside
          className={styles.tipPopover}
          data-feedback-tip="true"
          role="note"
          aria-label={
            isZh ? "无需 GitHub 也能反馈了" : "Feedback without GitHub"
          }
        >
          <div className={styles.tipHeader}>
            <span className={styles.tipTitle}>
              <span className={styles.tipBadge} aria-hidden="true" />
              {isZh ? "无需 GitHub 也能反馈了" : "No GitHub needed"}
            </span>
            <button
              type="button"
              className={styles.tipClose}
              data-feedback-tip-close="true"
              aria-label={isZh ? "关闭提示" : "Dismiss tip"}
              onClick={dismissTip}
            >
              ×
            </button>
          </div>
          <p className={styles.tipBody}>
            {isZh
              ? "点这里就能直接提建议或报 Bug，联系方式仅作者可见。"
              : "Send ideas or bugs right here — your contact stays private."}
          </p>
          <button
            type="button"
            className={styles.tipAction}
            onClick={handleOpen}
          >
            {isZh ? "试试看 →" : "Try it →"}
          </button>
        </aside>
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
              aria-label={isZh ? "反馈建议" : "Feedback"}
            >
              <div className={styles.header}>
                <h2 className={styles.title}>
                  {isZh ? "反馈建议" : "Feedback"}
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
              {success ? (
                <div
                  className={styles.successPanel}
                  data-feedback-success="true"
                >
                  <p className={styles.successText}>
                    {isZh
                      ? "感谢反馈！已创建公开 Issue："
                      : "Thanks for your feedback! Public issue created: "}
                    {success.issueNumber != null ? (
                      <a
                        className={styles.link}
                        href={success.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        #{success.issueNumber}
                      </a>
                    ) : (
                      <a
                        className={styles.link}
                        href={success.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {isZh ? "查看 Issue" : "View issue"}
                      </a>
                    )}
                  </p>
                  {success.issueNumber != null && (
                    <p className={styles.note}>
                      {isZh
                        ? `已自动加入版本号（${APP_VERSION}）面板的「我的反馈」中，待办、处理中或解决时都会同步提醒你最新状态。`
                        : `Added to "My Feedback" inside the ${APP_VERSION} version panel — you'll get notified as its status progresses.`}
                    </p>
                  )}
                  {success.contactStored && (
                    <p className={styles.note}>
                      {isZh
                        ? "你填写的联系方式已私密保存，仅开发者可见，不会公开在 Issue 中。"
                        : "Your contact info was stored privately (maintainer only) and is never shown in the public issue."}
                    </p>
                  )}
                  <button
                    type="button"
                    className={styles.submitButton}
                    onClick={() => {
                      setOpen(false);
                    }}
                  >
                    {isZh ? "完成" : "Done"}
                  </button>
                </div>
              ) : (
                <form
                  className={styles.form}
                  onSubmit={handleSubmit}
                  noValidate={true}
                >
                  <fieldset className={styles.field}>
                    <legend className={styles.legend}>
                      {isZh ? "反馈类型" : "Feedback type"}
                    </legend>
                    <div className={styles.options}>
                      {CATEGORIES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={clsx(
                            styles.optionButton,
                            category === c && styles.optionButtonActive,
                          )}
                          aria-pressed={category === c}
                          data-feedback-category={c}
                          onClick={() => {
                            setCategory(c);
                          }}
                        >
                          {isZh ? CATEGORY_LABELS[c].zh : CATEGORY_LABELS[c].en}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  <fieldset className={styles.field}>
                    <legend className={styles.legend}>
                      {isZh
                        ? "涉及模块（可多选）"
                        : "Related modules (multi-select)"}
                    </legend>
                    <div className={styles.options}>
                      {AREAS.map((a) => {
                        const selected = areas.includes(a);
                        return (
                          <button
                            key={a}
                            type="button"
                            className={clsx(
                              styles.optionButton,
                              selected && styles.optionButtonActive,
                            )}
                            aria-pressed={selected}
                            data-feedback-area={a}
                            onClick={() => {
                              handleToggleArea(a);
                            }}
                          >
                            {selected && (
                              <span
                                className={styles.checkMark}
                                aria-hidden="true"
                              >
                                ✓
                              </span>
                            )}
                            {isZh ? AREA_LABELS[a].zh : AREA_LABELS[a].en}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <div className={styles.field}>
                    <label
                      className={styles.fieldLabel}
                      htmlFor="feedback-body"
                    >
                      {isZh ? "问题描述" : "Description"}
                    </label>
                    <textarea
                      id="feedback-body"
                      className={styles.textarea}
                      value={body}
                      onChange={handleChangeBody}
                      maxLength={BODY_MAX_LENGTH}
                      rows={6}
                      required={true}
                      placeholder={
                        isZh
                          ? "请描述你遇到的问题或想要的功能…"
                          : "Describe the problem or feature you want…"
                      }
                    />
                    <p className={styles.note}>
                      {isZh
                        ? "问题内容将公开至 GitHub Issues，请勿在描述中填写个人隐私。"
                        : "Issue descriptions are posted publicly on GitHub Issues — please avoid personal details."}
                    </p>
                  </div>

                  <div className={styles.field}>
                    <label
                      className={styles.fieldLabel}
                      htmlFor="feedback-contact"
                    >
                      {isZh
                        ? "联系方式（选填 · 仅开发者私密可见）"
                        : "Contact (optional · maintainer only)"}
                    </label>
                    <input
                      id="feedback-contact"
                      className={styles.input}
                      type="text"
                      value={contact}
                      onChange={handleChangeContact}
                      maxLength={CONTACT_MAX_LENGTH}
                      placeholder={
                        isZh
                          ? "邮箱 / 微信 / QQ 等"
                          : "Email / WeChat / QQ, etc."
                      }
                    />
                    <p className={styles.note}>
                      {isZh
                        ? "绝不会公开在 GitHub Issue 中，仅用于开发者联系回复你。"
                        : "Never shown in the public GitHub Issue — stored privately for follow-up only."}
                    </p>
                  </div>

                  <div
                    className={styles.honeypot}
                    aria-hidden="true"
                    data-feedback-honeypot="true"
                  >
                    <label htmlFor="feedback-website">
                      Website
                      <input
                        id="feedback-website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={website}
                        onChange={(event) => {
                          setWebsite(event.target.value);
                        }}
                      />
                    </label>
                  </div>

                  <p className={styles.envNote} data-feedback-env-note="true">
                    {isZh
                      ? "将自动附带非隐私环境信息（当前板块、版本、桌面端连接状态与浏览器），不含任何打字内容。"
                      : "Automatically attaches non-personal environment info (page, version, desktop status, browser) — zero typing content."}
                  </p>

                  {error != null && (
                    <p className={styles.error} role="alert">
                      {error}
                    </p>
                  )}

                  <div className={styles.actions}>
                    <button
                      type="submit"
                      className={styles.submitButton}
                      disabled={submitting}
                    >
                      {submitting
                        ? isZh
                          ? "提交中…"
                          : "Submitting…"
                        : isZh
                          ? "提交反馈"
                          : "Submit"}
                    </button>
                    <a
                      className={styles.link}
                      href={GITHUB_ISSUES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {isZh ? "去 GitHub 提交" : "Open on GitHub"}
                    </a>
                  </div>
                </form>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

type EnvInfo = {
  readonly desktopStatus: string;
  readonly source: string;
  readonly pagePath: string;
  readonly appVersion: string;
  readonly mode: string;
  readonly platform: string;
  readonly viewport: string;
};

function resolveMode(
  locale: string,
  settingsContext: { readonly settings: Settings } | null | undefined,
): string {
  let zhScheme = "unknown";
  let layout = "unknown";
  try {
    const settings = settingsContext?.settings;
    if (settings != null && typeof settings.get === "function") {
      const schemeValue = settings.get(keyboardProps.zhScheme, null);
      if (schemeValue != null && typeof schemeValue === "object") {
        const id = (schemeValue as { readonly id?: unknown }).id;
        if (typeof id === "string") {
          zhScheme = id;
        }
      } else if (typeof schemeValue === "string") {
        zhScheme = schemeValue;
      }
      const layoutValue = settings.get(keyboardProps.layout, null);
      if (layoutValue != null && typeof layoutValue === "object") {
        const id = (layoutValue as { readonly id?: unknown }).id;
        if (typeof id === "string") {
          layout = id;
        }
      } else if (typeof layoutValue === "string") {
        layout = layoutValue;
      }
    }
  } catch {
    // Settings are optional when building env info.
  }
  return `${locale} / layout=${layout} / zhScheme=${zhScheme}`;
}
