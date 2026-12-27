import { type PageInfo, Pages } from "@keybr/pages-shared";
import { useEffect } from "react";
import { useIntl } from "react-intl";

const BRAND_SUFFIX = "KeyTrace";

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

export function Title({ page }: { readonly page: PageInfo }) {
  const { formatMessage, locale } = useIntl();
  const title = resolvePageTitle(page, locale, formatMessage(page.title));
  const shouldNoindex = NOINDEX_PATHS.has(page.path);

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }
    const existing = document.head.querySelector('meta[name="robots"]');
    if (shouldNoindex) {
      if (existing) {
        existing.setAttribute("content", "noindex, nofollow");
      } else {
        const meta = document.createElement("meta");
        meta.setAttribute("name", "robots");
        meta.setAttribute("content", "noindex, nofollow");
        document.head.appendChild(meta);
      }
    } else if (existing) {
      existing.remove();
    }
  }, [shouldNoindex]);

  return null;
}
