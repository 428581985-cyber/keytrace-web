import {
  getZhSchemeFromLayout,
  isZhLanguage,
  isZhQuanpin,
  isZhShuangpin,
  KeyboardOptions,
  Language,
  type Layout,
  type ZhInputScheme,
} from "@keybr/keyboard";
import {
  booleanProp,
  enumProp,
  itemProp,
  type Settings,
  stringProp,
} from "@keybr/settings";
import { type CSSProperties } from "react";
import { Font } from "./font.ts";

/**
 * Fuzzy pinyin settings for Chinese Shuangpin and Quanpin modes.
 */
export type FuzzyPinyinSettings = {
  readonly enEng: boolean;
  readonly anAng: boolean;
  readonly inIng: boolean;
  readonly ianIang: boolean;
  readonly uanUang?: boolean;
  readonly zhZ: boolean;
  readonly chC: boolean;
  readonly shS: boolean;
  readonly lN: boolean;
  readonly fH?: boolean;
  readonly rL?: boolean;
  readonly veUe?: boolean;
};

/**
 * Text input settings.
 */
export type TextInputSettings = {
  /**
   * If enabled then text input stops advancing until the right key
   * at the cursor position is pressed, no delete key is used.
   * If disabled all errors will be accumulated in the garbage field
   * and must be cleared with the delete key.
   */
  readonly stopOnError: boolean;
  /**
   * Enabling this option makes text input forgive some kind of errors,
   * like typing a wrong character or skipping a character.
   */
  readonly forgiveErrors: boolean;
  /**
   * If enabled then the space key skips all characters of a current word
   * to the first character of a next word.
   */
  readonly spaceSkipsWords: boolean;
  /**
   * Fuzzy pinyin options for Chinese Shuangpin and Quanpin modes.
   */
  readonly fuzzy?: FuzzyPinyinSettings;
  /**
   * Whether Chinese Shuangpin mode is active.
   */
  readonly zhShuangpin?: boolean;
  /**
   * Whether Chinese Quanpin (Full Pinyin) mode is active.
   */
  readonly zhQuanpin?: boolean;
  /**
   * Active Chinese input scheme layout id.
   */
  readonly zhScheme?: ZhInputScheme;
  /**
   * When enabled in Chinese custom text mode, accept any valid heteronym
   * reading for polyphonic characters at runtime.
   */
  readonly zhPolyphoneTolerance?: boolean;
};

export const textInputSettings = {
  stopOnError: true,
  forgiveErrors: true,
  spaceSkipsWords: true,
} as const satisfies TextInputSettings;

export const textInputProps = {
  stopOnError: booleanProp("textInput.stopOnError", true),
  forgiveErrors: booleanProp("textInput.forgiveErrors", true),
  spaceSkipsWords: booleanProp("textInput.spaceSkipsWords", false),
  zhPolyphoneTolerance: booleanProp(
    "lesson.customText.zhPolyphoneTolerance",
    false,
  ),
  fuzzy: {
    enEng: booleanProp("textInput.fuzzy.enEng", false),
    anAng: booleanProp("textInput.fuzzy.anAng", false),
    inIng: booleanProp("textInput.fuzzy.inIng", false),
    ianIang: booleanProp("textInput.fuzzy.ianIang", false),
    uanUang: booleanProp("textInput.fuzzy.uanUang", false),
    zhZ: booleanProp("textInput.fuzzy.zhZ", false),
    chC: booleanProp("textInput.fuzzy.chC", false),
    shS: booleanProp("textInput.fuzzy.shS", false),
    lN: booleanProp("textInput.fuzzy.lN", false),
    fH: booleanProp("textInput.fuzzy.fH", false),
    rL: booleanProp("textInput.fuzzy.rL", false),
    veUe: booleanProp("textInput.fuzzy.veUe", false),
  } as const,
} as const;

export function toTextInputSettings(settings: Settings): TextInputSettings {
  const { language, layout } = KeyboardOptions.from(settings);
  return {
    stopOnError: settings.get(textInputProps.stopOnError),
    forgiveErrors: settings.get(textInputProps.forgiveErrors),
    spaceSkipsWords: settings.get(textInputProps.spaceSkipsWords),
    zhShuangpin: isZhShuangpin(language),
    zhQuanpin: isZhQuanpin(language),
    zhScheme: getZhSchemeFromLayout(layout) ?? undefined,
    zhPolyphoneTolerance: settings.get(textInputProps.zhPolyphoneTolerance),
    fuzzy: {
      enEng: settings.get(textInputProps.fuzzy.enEng),
      anAng: settings.get(textInputProps.fuzzy.anAng),
      inIng: settings.get(textInputProps.fuzzy.inIng),
      ianIang: settings.get(textInputProps.fuzzy.ianIang),
      uanUang: settings.get(textInputProps.fuzzy.uanUang),
      zhZ: settings.get(textInputProps.fuzzy.zhZ),
      chC: settings.get(textInputProps.fuzzy.chC),
      shS: settings.get(textInputProps.fuzzy.shS),
      lN: settings.get(textInputProps.fuzzy.lN),
      fH: settings.get(textInputProps.fuzzy.fH),
      rL: settings.get(textInputProps.fuzzy.rL),
      veUe: settings.get(textInputProps.fuzzy.veUe),
    },
  };
}

export type PracticeFontMode = "zh" | "en" | "numbers" | "code" | "markdown";

export type TextDisplaySettings = {
  readonly font: Font;
  readonly customFontCss?: CSSProperties;
  readonly caretShapeStyle: CaretShapeStyle;
  readonly caretMovementStyle: CaretMovementStyle;
  readonly whitespaceStyle: WhitespaceStyle;
  readonly language: Language;
  readonly layout?: Layout;
  readonly zhShowCode?: boolean;
};

export enum CaretShapeStyle {
  Block = 1,
  Box = 2,
  Line = 3,
  Underline = 4,
}

export enum CaretMovementStyle {
  Jumping = 1,
  Smooth = 2,
}

export enum WhitespaceStyle {
  Space = 1,
  Bar = 2,
  Bullet = 3,
}

export const textDisplaySettings = {
  font: Font.default,
  caretShapeStyle: CaretShapeStyle.Underline,
  caretMovementStyle: CaretMovementStyle.Smooth,
  whitespaceStyle: WhitespaceStyle.Bullet,
  language: Language.EN,
} as const satisfies TextDisplaySettings;

export const textDisplayProps = {
  font: itemProp("textDisplay.font", Font.ALL, Font.default),
  modeFont: {
    zh: stringProp("textDisplay.font.zh", "", { maxLength: 160 }),
    en: stringProp("textDisplay.font.en", "", { maxLength: 160 }),
    numbers: stringProp("textDisplay.font.numbers", "", { maxLength: 160 }),
    code: stringProp("textDisplay.font.code", "", { maxLength: 160 }),
    markdown: stringProp("textDisplay.font.markdown", "", { maxLength: 160 }),
  } as const,
  zhShowSpCode: booleanProp("textDisplay.zhShowSpCode", true),
  zhShowQpCode: booleanProp("textDisplay.zhShowQpCode", true),
  caretShapeStyle: enumProp(
    "textDisplay.caretShapeStyle",
    CaretShapeStyle,
    CaretShapeStyle.Underline,
  ),
  caretMovementStyle: enumProp(
    "textDisplay.caretMovementStyle",
    CaretMovementStyle,
    CaretMovementStyle.Smooth,
  ),
  whitespaceStyle: enumProp(
    "textDisplay.whitespaceStyle",
    WhitespaceStyle,
    WhitespaceStyle.Bullet,
  ),
} as const;

export type ParsedModeFont =
  | { readonly kind: "default" }
  | { readonly kind: "preset"; readonly id: string }
  | { readonly kind: "custom"; readonly family: string };

export function encodePresetFontValue(fontId: string): string {
  return `preset:${fontId}`;
}

export function encodeCustomFontValue(family: string): string {
  return `custom:${family}`;
}

export function parseModeFontValue(raw: string): ParsedModeFont {
  if (raw.startsWith("preset:")) {
    const id = raw.slice("preset:".length).trim();
    return id !== "" ? { kind: "preset", id } : { kind: "default" };
  }
  if (raw.startsWith("custom:")) {
    return { kind: "custom", family: raw.slice("custom:".length) };
  }
  return { kind: "default" };
}

export function sanitizeCustomFontName(raw: string): string {
  return raw
    .replace(/[;{}<>\\]/g, "")
    .replace(/["']/g, "")
    .trim();
}

export function formatCustomFontCss(
  rawFamily: string,
  mode: PracticeFontMode,
): CSSProperties | undefined {
  const cleaned = sanitizeCustomFontName(rawFamily);
  if (cleaned === "") {
    return undefined;
  }
  const parts = cleaned
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (/[\s]/.test(part) ? `"${part}"` : part));
  if (parts.length === 0) {
    return undefined;
  }
  const fallback =
    mode === "code" || mode === "numbers" ? "monospace" : "sans-serif";
  return Object.freeze({
    fontFamily: `whitespace, ${parts.join(", ")}, ${fallback}`,
    fontWeight: "normal",
    fontStyle: "normal",
  });
}

export function getModeDefaultFont(mode: PracticeFontMode): Font {
  if (mode === "zh") {
    return Font.select(Language.ZH_SP).at(0);
  }
  const latinFonts = Font.select(Language.EN);
  if (mode === "code" || mode === "numbers") {
    const mono = [...latinFonts].find((f) =>
      String(f.cssProperties.fontFamily ?? "").includes("monospace"),
    );
    if (mono != null) {
      return mono;
    }
  }
  return Font.find(latinFonts, Font.default);
}

export function resolveModeFont(
  settings: Settings,
  mode: PracticeFontMode,
): {
  readonly font: Font;
  readonly customFontCss?: CSSProperties;
  readonly customFamily: string;
  readonly isCustom: boolean;
} {
  const language = mode === "zh" ? Language.ZH_SP : Language.EN;
  const fonts = Font.select(language);
  const raw = settings.get(textDisplayProps.modeFont[mode]);
  const parsed = parseModeFontValue(raw);

  if (parsed.kind === "custom") {
    const customFontCss = formatCustomFontCss(parsed.family, mode);
    return {
      font: getModeDefaultFont(mode),
      customFontCss,
      customFamily: parsed.family,
      isCustom: true,
    };
  }
  if (parsed.kind === "preset") {
    const matched = Font.ALL.find((item) => item.id === parsed.id);
    if (matched != null && fonts.has(matched)) {
      return {
        font: matched,
        customFamily: "",
        isCustom: false,
      };
    }
  }

  // Backward compatibility: respect legacy global textDisplay.font for ZH/EN/MD when set.
  if (mode === "zh" || mode === "en" || mode === "markdown") {
    const legacy = settings.get(textDisplayProps.font);
    if (fonts.has(legacy)) {
      return {
        font: legacy,
        customFamily: "",
        isCustom: false,
      };
    }
  }

  return {
    font: getModeDefaultFont(mode),
    customFamily: "",
    isCustom: false,
  };
}

export function resolveTextFontCss(
  settings: TextDisplaySettings,
): CSSProperties {
  return settings.customFontCss ?? settings.font.cssProperties;
}

export function toTextDisplaySettings(
  settings: Settings,
  mode?: PracticeFontMode,
): TextDisplaySettings {
  const caretShapeStyle = settings.get(textDisplayProps.caretShapeStyle);
  const caretMovementStyle = settings.get(textDisplayProps.caretMovementStyle);
  const whitespaceStyle = settings.get(textDisplayProps.whitespaceStyle);
  const { language, layout } = KeyboardOptions.from(settings);
  const resolvedMode: PracticeFontMode =
    mode ?? (isZhLanguage(language) ? "zh" : "en");
  const { font, customFontCss } = resolveModeFont(settings, resolvedMode);
  const zhShowCode = isZhLanguage(language)
    ? isZhQuanpin(language)
      ? settings.get(textDisplayProps.zhShowQpCode)
      : settings.get(textDisplayProps.zhShowSpCode)
    : undefined;
  return {
    font,
    ...(customFontCss != null ? { customFontCss } : null),
    caretShapeStyle,
    caretMovementStyle,
    whitespaceStyle,
    language,
    layout,
    ...(zhShowCode !== undefined ? { zhShowCode } : null),
  };
}
