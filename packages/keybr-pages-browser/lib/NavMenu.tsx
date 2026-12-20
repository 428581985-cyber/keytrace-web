import { lessonProps } from "@keybr/lesson";
import { type PageInfo, Pages, usePageData } from "@keybr/pages-shared";
import { SettingsContext } from "@keybr/settings";
import { Icon } from "@keybr/widget";
import {
  mdiCommentAlertOutline,
  mdiDownloadOutline,
  mdiGithub,
  mdiTranslate,
  mdiWeb,
} from "@mdi/js";
import { clsx } from "clsx";
import { type ReactNode, useContext, useEffect, useState } from "react";
import { useIntl } from "react-intl";
import { NavLink } from "react-router";
import { ChangelogButton } from "./ChangelogButton.tsx";
import * as styles from "./NavMenu.module.less";
import { ThemeSwitcher } from "./themes/ThemeSwitcher.tsx";

// 本地双语版 / 纯网页版：保留练习页、个人统计、按需显示的键盘监控（无监控时提供桌面监控升级入口）、帮助、主题切换、中/英双语切换以及官网/Issue/GitHub 互链。
export function NavMenu({ currentPath }: { readonly currentPath: string }) {
  const { keytraceAvailable } = usePageData();
  const settingsContext = useContext(SettingsContext);
  const keytraceMode =
    settingsContext?.settings.get(lessonProps.keytraceMode) ?? "auto";
  const showKeytrace =
    Boolean(keytraceAvailable) && keytraceMode !== "standalone";

  return (
    <div className={styles.root}>
      <MenuItem>
        <ThemeSwitcher />
      </MenuItem>

      <MenuItem>
        <MenuItemLink page={Pages.practice} />
      </MenuItem>

      <MenuItem>
        <MenuItemLink page={Pages.profile} />
      </MenuItem>

      {showKeytrace ? (
        <MenuItem>
          <MenuItemLink page={Pages.keytrace} badge={<KeyTraceStatusDot />} />
        </MenuItem>
      ) : (
        <UpgradeDesktopMenuItem />
      )}

      <MenuItem>
        <MenuItemLink page={Pages.help} />
      </MenuItem>

      <MenuItem>
        <LanguageToggle currentPath={currentPath} />
      </MenuItem>

      <MenuItem>
        <WebsiteLink />
      </MenuItem>

      <MenuItem>
        <IssueFeedbackLink />
      </MenuItem>

      <MenuItem>
        <GitHubLink />
      </MenuItem>

      <MenuItem>
        <ChangelogButton />
      </MenuItem>
    </div>
  );
}

function KeyTraceStatusDot(): ReactNode {
  const [active, setActive] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const res = await fetch("/_/keytrace/summary?days=1", {
          cache: "no-store",
        });
        if (!res.ok) {
          return;
        }
        const json = (await res.json()) as {
          readonly status?: { readonly active?: boolean };
        };
        if (alive) {
          setActive(Boolean(json.status?.active));
        }
      } catch {
        // Ignore offline/test errors.
      }
    };
    void check();
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void check();
      }
    }, 30000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  if (active == null) {
    return null;
  }

  return (
    <span
      style={{
        display: "inline-block",
        inlineSize: "6px",
        blockSize: "6px",
        borderRadius: "999px",
        marginInlineStart: "6px",
        verticalAlign: "middle",
        backgroundColor: active
          ? "var(--LessonKey--hit__color, #7fae8f)"
          : "var(--Name-color, #888)",
      }}
    />
  );
}

function MenuItem({ children }: { readonly children: ReactNode }) {
  return <div className={styles.item}>{children}</div>;
}

function LanguageToggle({ currentPath }: { readonly currentPath: string }) {
  const { locale } = useIntl();
  const targetLocale = locale === "en" ? "zh-hans" : "en";
  const label = targetLocale === "en" ? "English" : "简体中文";
  return (
    <a className={styles.link} href={Pages.intlPath(currentPath, targetLocale)}>
      <Icon className={styles.icon} shape={mdiTranslate} />
      <span className={styles.label}>{label}</span>
    </a>
  );
}

const DESKTOP_INSTALLED_KEY = "keybr.desktopSuiteInstalled";
const LOCAL_SUITE_URL = "http://localhost:18300/";
const RELEASES_FALLBACK_URL =
  "https://github.com/428581985-cyber/keytrace-web/releases/latest";
const LATEST_RELEASE_API =
  "https://api.github.com/repos/428581985-cyber/keytrace-web/releases/latest";

export function isWindowsDevice(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  const ua = navigator.userAgent ?? "";
  const platform = navigator.platform ?? "";
  return /Win(?:dows|32|64)|WOW64/i.test(ua) || /^Win/i.test(platform);
}

function readDesktopInstalled(): boolean {
  try {
    return window.localStorage.getItem(DESKTOP_INSTALLED_KEY) === "1";
  } catch {
    return false;
  }
}

function markDesktopInstalled(): void {
  try {
    window.localStorage.setItem(DESKTOP_INSTALLED_KEY, "1");
  } catch {
    // Ignore storage quota or private mode restrictions.
  }
}

async function probeLocalSuiteRunning(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 350);
  try {
    await fetch(`${LOCAL_SUITE_URL}favicon.ico`, {
      mode: "no-cors",
      cache: "no-store",
      signal: controller.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveLatestExeUrl(): Promise<string> {
  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) {
      return RELEASES_FALLBACK_URL;
    }
    const data = (await res.json()) as {
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const exe =
      assets.find(
        (a) =>
          typeof a.name === "string" &&
          /^KeyTrace-Suite-Setup-.*-win-x64\.exe$/i.test(a.name),
      ) ??
      assets.find(
        (a) =>
          typeof a.name === "string" && a.name.toLowerCase().endsWith(".exe"),
      );
    return exe?.browser_download_url || RELEASES_FALLBACK_URL;
  } catch {
    return RELEASES_FALLBACK_URL;
  }
}

function UpgradeDesktopMenuItem() {
  if (!isWindowsDevice()) {
    return null;
  }
  return (
    <MenuItem>
      <UpgradeDesktopLink />
    </MenuItem>
  );
}

function UpgradeDesktopLink() {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const [installed, setInstalled] = useState<boolean>(() =>
    readDesktopInstalled(),
  );
  const [resolving, setResolving] = useState(false);

  if (installed) {
    return (
      <a
        className={clsx(styles.link, styles.upgradeLink)}
        href={LOCAL_SUITE_URL}
        target="_blank"
        rel="noopener noreferrer"
        title={
          isZh
            ? "已检测到本地桌面版，点击直接打开本地监控练习页。"
            : "KeyTrace Desktop detected — click to open the local trainer."
        }
      >
        <Icon className={styles.icon} shape={mdiDownloadOutline} />
        <span className={styles.label}>
          {isZh ? "打开本地桌面版" : "Open Desktop App"}
        </span>
      </a>
    );
  }

  const handleClick = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (resolving) {
      return;
    }
    setResolving(true);
    try {
      const running = await probeLocalSuiteRunning();
      if (running) {
        markDesktopInstalled();
        setInstalled(true);
        window.open(LOCAL_SUITE_URL, "_blank", "noopener,noreferrer");
        return;
      }
      const exeUrl = await resolveLatestExeUrl();
      markDesktopInstalled();
      setInstalled(true);
      window.location.assign(exeUrl);
    } finally {
      setResolving(false);
    }
  };

  return (
    <a
      className={clsx(styles.link, styles.upgradeLink)}
      href={RELEASES_FALLBACK_URL}
      onClick={(event) => {
        void handleClick(event);
      }}
      title={
        isZh
          ? "下载 KeyTrace Windows 安装包 (.exe)，解锁日常真实打字监控与弱键闭环训练。"
          : "Download KeyTrace Windows installer (.exe) to track real-world daily typing."
      }
    >
      <Icon className={styles.icon} shape={mdiDownloadOutline} />
      <span className={styles.label}>
        {resolving
          ? isZh
            ? "正在获取安装包…"
            : "Fetching installer…"
          : isZh
            ? "升级桌面监控"
            : "Upgrade Desktop"}
      </span>
    </a>
  );
}

function WebsiteLink() {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  return (
    <a
      className={styles.link}
      href="https://keytrace.me/"
      target="_blank"
      rel="noopener noreferrer"
      title={
        isZh
          ? "访问 KeyTrace 官方网站。"
          : "Visit the official KeyTrace website."
      }
    >
      <Icon className={styles.icon} shape={mdiWeb} />
      <span className={styles.label}>{isZh ? "官方网站" : "Website"}</span>
    </a>
  );
}

function IssueFeedbackLink() {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  return (
    <a
      className={styles.link}
      href="https://github.com/428581985-cyber/keytrace-web/issues/new"
      target="_blank"
      rel="noopener noreferrer"
      title={
        isZh
          ? "前往 GitHub Issues 提交建议或反馈问题。"
          : "Report a bug or suggest a feature on GitHub Issues."
      }
    >
      <Icon className={styles.icon} shape={mdiCommentAlertOutline} />
      <span className={styles.label}>{isZh ? "反馈 Issue" : "Feedback"}</span>
    </a>
  );
}

function GitHubLink() {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  return (
    <a
      className={clsx(styles.link, styles.starLink)}
      href="https://github.com/428581985-cyber/keytrace-web"
      target="_blank"
      rel="noopener noreferrer"
      title={
        isZh
          ? "在 GitHub 上给 KeyTrace 点个 Star 支持开源。"
          : "Star KeyTrace on GitHub."
      }
    >
      <Icon className={styles.icon} shape={mdiGithub} />
      <span className={styles.label}>{isZh ? "点个 Star" : "Star GitHub"}</span>
    </a>
  );
}

function MenuItemLink({
  page: {
    path,
    link: { label, title, icon },
  },
  badge,
}: {
  readonly page: PageInfo;
  readonly badge?: ReactNode;
}) {
  const { formatMessage, locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const displayLabel =
    path === Pages.keytrace.path && isZh ? "键盘监控" : formatMessage(label);
  const displayTitle =
    path === Pages.keytrace.path && isZh
      ? "查看本地 KeyTrace 日常打字监控详情与弱键分析。"
      : title && formatMessage(title);
  return (
    <NavLink
      className={({ isActive }) =>
        clsx(styles.link, isActive && styles.isActive)
      }
      to={path}
      title={displayTitle}
    >
      <Icon className={styles.icon} shape={icon ?? ""} />
      <span className={styles.label}>
        {displayLabel}
        {badge}
      </span>
    </NavLink>
  );
}
