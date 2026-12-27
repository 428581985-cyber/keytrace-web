import { type PageInfo, Pages } from "@keybr/pages-shared";
import { useEffect } from "react";
import { useIntl } from "react-intl";

const BRAND_SUFFIX = "KeyTrace";
const APP_BASE_URL = "https://app.keytrace.me";

const NOINDEX_PATHS = new Set<string>([
  Pages.profile.path,
  Pages.keytrace.path,
  Pages.account.path,
]);

export function resolvePageTitle(
  page: PageInfo,
  locale: string,
  fallbackTitle: string,
): string {
  const isZh = locale.startsWith("zh");
  switch (page.path) {
    case Pages.practice.path:
      return isZh
        ? `在线打字练习 - ${BRAND_SUFFIX}`
        : `Adaptive Online Typing Practice - ${BRAND_SUFFIX}`;
    case Pages.help.path:
      return isZh
        ? `打字练习使用指南 - ${BRAND_SUFFIX}`
        : `Typing Practice Guide - ${BRAND_SUFFIX}`;
    case Pages.profile.path:
      return isZh
        ? `练习记录 - ${BRAND_SUFFIX}`
        : `Typing Profile & Stats - ${BRAND_SUFFIX}`;
    case Pages.keytrace.path:
      return isZh
        ? `日常打字统计 - ${BRAND_SUFFIX}`
        : `Daily Typing Monitor - ${BRAND_SUFFIX}`;
    default:
      return fallbackTitle.includes(BRAND_SUFFIX)
        ? fallbackTitle
        : `${fallbackTitle} - ${BRAND_SUFFIX}`;
  }
}

export function resolvePageSeoMeta(
  page: PageInfo,
  locale: string,
): {
  readonly canonical: string | null;
  readonly description: string | null;
} {
  const isZh = locale.startsWith("zh");
  if (NOINDEX_PATHS.has(page.path)) {
    return { canonical: null, description: null };
  }
  switch (page.path) {
    case Pages.practice.path:
      return {
        canonical: isZh ? `${APP_BASE_URL}/` : `${APP_BASE_URL}/en/`,
        description: isZh
          ? "免登录即开即练：支持中文全拼、双拼声韵解耦、英文盲打、13 门编程语言代码符号与数字练习。练习进度保存在浏览器本地，可选搭配 Windows 桌面端同步日常薄弱键位。"
          : "Start adaptive touch typing immediately with zero sign-up: Chinese Pinyin & Shuangpin, English, 13 code languages, and numbers. Practice progress is stored locally in your browser, with optional Windows desktop sync.",
      };
    case Pages.help.path:
      return {
        canonical: isZh ? `${APP_BASE_URL}/help` : `${APP_BASE_URL}/en/help`,
        description: isZh
          ? "了解 KeyTrace 自适应打字练习算法、标准指法分区与渐进式键位解锁说明。"
          : "Learn how KeyTrace adaptive typing lessons, finger placement zones, and progressive key unlocking work.",
      };
    default:
      return { canonical: null, description: null };
  }
}

export function Title({ page }: { readonly page: PageInfo }) {
  const { formatMessage, locale } = useIntl();
  const title = resolvePageTitle(page, locale, formatMessage(page.title));
  const shouldNoindex = NOINDEX_PATHS.has(page.path);
  const { canonical, description } = resolvePageSeoMeta(page, locale);

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }
    const existingRobots = document.head.querySelector('meta[name="robots"]');
    if (shouldNoindex) {
      if (existingRobots) {
        existingRobots.setAttribute("content", "noindex, nofollow");
      } else {
        const meta = document.createElement("meta");
        meta.setAttribute("name", "robots");
        meta.setAttribute("content", "noindex, nofollow");
        document.head.appendChild(meta);
      }
    } else if (existingRobots) {
      existingRobots.remove();
    }

    const existingCanonical = document.head.querySelector(
      'link[rel="canonical"]',
    );
    if (canonical != null) {
      if (existingCanonical) {
        existingCanonical.setAttribute("href", canonical);
      } else {
        const link = document.createElement("link");
        link.setAttribute("rel", "canonical");
        link.setAttribute("href", canonical);
        document.head.appendChild(link);
      }
    } else if (existingCanonical) {
      existingCanonical.remove();
    }

    if (description != null) {
      const existingDesc = document.head.querySelector(
        'meta[name="description"]',
      );
      if (existingDesc) {
        existingDesc.setAttribute("content", description);
      } else {
        const meta = document.createElement("meta");
        meta.setAttribute("name", "description");
        meta.setAttribute("content", description);
        document.head.appendChild(meta);
      }
    }
  }, [shouldNoindex, canonical, description]);

  return null;
}
