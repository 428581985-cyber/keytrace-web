import { Syntax } from "@keybr/code";
import { keyboardProps, Layout, resolveZhScheme } from "@keybr/keyboard";
import { lessonProps, switchPracticeMode } from "@keybr/lesson";
import { type Settings } from "@keybr/settings";

const SCHEME_ALIASES: Readonly<Record<string, Layout>> = {
  // Human-readable slugs
  "xiaohe": Layout.ZH_SP,
  "ziranma": Layout.ZH_SP_ZRM,
  "microsoft": Layout.ZH_SP_MS,
  "ms": Layout.ZH_SP_MS,
  "sogou": Layout.ZH_SP_SG,
  "shoudao": Layout.ZH_SP_SD,
  "abc": Layout.ZH_SP_ABC,
  "ziguang": Layout.ZH_SP_ZG,
  "pinyinpp": Layout.ZH_SP_JJ,
  "pyjj": Layout.ZH_SP_JJ,
  "quanpin": Layout.ZH_QP,
  "custom": Layout.ZH_SP_CUSTOM,
  // Exact layout IDs
  "zh-sp": Layout.ZH_SP,
  "zh-sp-zrm": Layout.ZH_SP_ZRM,
  "zh-sp-ms": Layout.ZH_SP_MS,
  "zh-sp-sg": Layout.ZH_SP_SG,
  "zh-sp-sd": Layout.ZH_SP_SD,
  "zh-sp-abc": Layout.ZH_SP_ABC,
  "zh-sp-zg": Layout.ZH_SP_ZG,
  "zh-sp-jj": Layout.ZH_SP_JJ,
  "zh-sp-custom": Layout.ZH_SP_CUSTOM,
  "zh-qp": Layout.ZH_QP,
};

function resolveSchemeParam(raw: string | null): Layout | null {
  if (!raw) {
    return null;
  }
  return SCHEME_ALIASES[raw.trim().toLowerCase()] ?? null;
}

function resolveCodeSyntaxParam(raw: string | null): Syntax | null {
  if (!raw) {
    return null;
  }
  const key = raw.trim().toLowerCase();
  if (!key) {
    return null;
  }
  const aliasMap: Record<string, string> = {
    "js": "javascript",
    "ts": "typescript",
    "py": "python",
    "cs": "csharp",
    "c#": "csharp",
    "c++": "cpp",
    "rb": "ruby",
    "sh": "bash",
  };
  const targetId = aliasMap[key] ?? key;
  return (
    Syntax.MAINSTREAM.find(
      (item) =>
        item.id.toLowerCase() === targetId ||
        item.name.toLowerCase() === targetId,
    ) ?? null
  );
}

export type UrlModeEntryResult = {
  readonly settings: Settings;
  readonly changed: boolean;
  readonly hadParams: boolean;
  readonly cleanSearch: string;
};

/**
 * Applies one-shot URL mode entry query parameters (e.g. `?mode=shuangpin&scheme=shoudao`,
 * `?mode=quanpin`, `?mode=code&lang=python`, `?mode=numbers`, `?mode=en`) onto user settings
 * and returns a cleaned query string with the consumed parameters stripped.
 */
export function applyUrlModeEntry(
  settings: Settings,
  search: string,
): UrlModeEntryResult {
  if (!search || !search.includes("=")) {
    return {
      settings,
      changed: false,
      hadParams: false,
      cleanSearch: search,
    };
  }

  const params = new URLSearchParams(search);
  const rawMode = params.get("mode");
  const rawScheme = params.get("scheme");
  const rawLang = params.get("lang");
  const hadParams = rawMode != null || rawScheme != null || rawLang != null;

  if (!hadParams) {
    return {
      settings,
      changed: false,
      hadParams: false,
      cleanSearch: search,
    };
  }

  params.delete("mode");
  params.delete("scheme");
  params.delete("lang");
  const remaining = params.toString();
  const cleanSearch = remaining ? `?${remaining}` : "";

  const mode = rawMode?.trim().toLowerCase() ?? "";
  const schemeLayout = resolveSchemeParam(rawScheme);
  let next = settings;

  if (schemeLayout != null) {
    next = switchPracticeMode(next, "zh")
      .set(keyboardProps.zhScheme, schemeLayout)
      .set(keyboardProps.layout, schemeLayout);
  } else if (mode === "quanpin") {
    next = switchPracticeMode(next, "zh")
      .set(keyboardProps.zhScheme, Layout.ZH_QP)
      .set(keyboardProps.layout, Layout.ZH_QP);
  } else if (mode === "shuangpin") {
    next = switchPracticeMode(next, "zh");
    if (resolveZhScheme(next) === Layout.ZH_QP) {
      next = next
        .set(keyboardProps.zhScheme, Layout.ZH_SP)
        .set(keyboardProps.layout, Layout.ZH_SP);
    }
  } else if (mode === "zh" || mode === "chinese") {
    next = switchPracticeMode(next, "zh");
  } else if (mode === "en" || mode === "english") {
    next = switchPracticeMode(next, "en");
  } else if (mode === "numbers") {
    next = switchPracticeMode(next, "numbers");
  } else if (mode === "markdown" || mode === "md") {
    next = switchPracticeMode(next, "markdown");
  } else if (mode === "code") {
    next = switchPracticeMode(next, "code");
    const syntax = resolveCodeSyntaxParam(rawLang);
    if (syntax != null) {
      next = next
        .set(lessonProps.code.syntax, syntax)
        .set(lessonProps.code.syntaxChosen, true);
    }
  }

  return {
    settings: next,
    changed: next !== settings,
    hadParams: true,
    cleanSearch,
  };
}
