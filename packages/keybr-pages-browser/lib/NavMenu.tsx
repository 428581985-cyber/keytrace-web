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
        <MenuItem>
          <UpgradeDesktopLink />
        </MenuItem>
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

function UpgradeDesktopLink() {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  return (
    <a
      className={clsx(styles.link, styles.upgradeLink)}
      href="https://keytrace.me/#download"
      target="_blank"
      rel="noopener noreferrer"
      title={
        isZh
          ? "升级 KeyTrace 桌面端，解锁日常真实打字监控与弱键闭环训练。"
          : "Upgrade to KeyTrace Desktop to track real-world daily typing and sync weak keys."
      }
    >
      <Icon className={styles.icon} shape={mdiDownloadOutline} />
      <span className={styles.label}>
        {isZh ? "升级桌面监控" : "Upgrade Desktop"}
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
