import { Syntax } from "@keybr/code";
import { Book } from "@keybr/content";
import {
  KeyboardOptions,
  Language,
  Layout,
  switchPracticeLanguage,
} from "@keybr/keyboard";
import {
  type AnyProp,
  booleanProp,
  flagsProp,
  itemProp,
  numberProp,
  type Settings,
  stringProp,
} from "@keybr/settings";
import {
  textDisplayProps,
  type TextDisplaySettings,
  textInputProps,
  type TextInputSettings,
  toTextDisplaySettings,
  toTextInputSettings,
} from "@keybr/textinput";
import { LessonType } from "./lessontype.ts";

export const DEFAULT_CODE_FLAGS = [
  "defs",
  "numbers",
  "strings",
  "types",
] as const satisfies readonly string[];

export const MARKDOWN_FLAGS = [
  "basic",
  "links",
  "lists",
  "codeTable",
  "extended",
] as const satisfies readonly string[];

export type MarkdownFlag = (typeof MARKDOWN_FLAGS)[number];

export const DEFAULT_MARKDOWN_FLAGS = [
  "basic",
  "links",
  "lists",
  "codeTable",
] as const satisfies readonly MarkdownFlag[];

export const DEFAULT_ZH_CUSTOM_TEXT =
  "银行 行长 重庆 重新 人工智能 机器学习\n" +
  "长风破浪会有时，直挂云帆济沧海。";

export type KeytraceMode = "auto" | "keytrace" | "standalone";
export type PracticeMode = "keytrace" | "standalone";
export type ReviewMode = "none" | "auto" | "strict";

const KEYTRACE_MODES: readonly KeytraceMode[] = [
  "auto",
  "keytrace",
  "standalone",
];

const REVIEW_MODES: readonly ReviewMode[] = ["none", "auto", "strict"];

function isReviewMode(value: unknown): value is ReviewMode {
  return (
    typeof value === "string" &&
    (REVIEW_MODES as readonly string[]).includes(value)
  );
}

const reviewModeProp: AnyProp<ReviewMode> = {
  key: "lesson.guided.reviewMode",
  defaultValue: "none",
  toJson(value: ReviewMode): unknown {
    return isReviewMode(value) ? value : "none";
  },
  fromJson(value: unknown, defaultValue: ReviewMode = "none"): ReviewMode {
    return isReviewMode(value) ? value : defaultValue;
  },
};

function isKeytraceMode(value: unknown): value is KeytraceMode {
  return (
    typeof value === "string" &&
    (KEYTRACE_MODES as readonly string[]).includes(value)
  );
}

const keytraceModeProp: AnyProp<KeytraceMode> = {
  key: "lesson.keytraceMode",
  defaultValue: "auto",
  toJson(value: KeytraceMode): unknown {
    return isKeytraceMode(value) ? value : "auto";
  },
  fromJson(value: unknown, defaultValue: KeytraceMode = "auto"): KeytraceMode {
    return isKeytraceMode(value) ? value : defaultValue;
  },
};

export const lessonProps = {
  type: itemProp("lesson.type", LessonType.ALL, LessonType.GUIDED),
  lastTextType: itemProp(
    "lesson.lastTextType",
    LessonType.ALL,
    LessonType.GUIDED,
  ),
  length: numberProp("lesson.length", 0, { min: 0, max: 1 }),
  guided: {
    naturalWords: booleanProp("lesson.guided.naturalWords", true),
    keyboardOrder: booleanProp("lesson.guided.keyboardOrder", false),
    alphabetSize: numberProp("lesson.guided.alphabetSize", 0, {
      min: 0,
      max: 1,
    }),
    recoverKeys: booleanProp("lesson.guided.recoverKeys", false),
    reviewMode: reviewModeProp,
    reviewThreshold: numberProp("lesson.guided.reviewThreshold", 0.8, {
      min: 0.5,
      max: 0.95,
    }),
    fastWarmup: booleanProp("lesson.guided.fastWarmup", true),
  } as const,
  wordList: {
    wordListSize: numberProp("lesson.wordList.wordListSize", 1000, {
      min: 10,
      max: 1000,
    }),
    longWordsOnly: booleanProp("lesson.wordList.longWordsOnly", false),
  } as const,
  books: {
    book: itemProp("lesson.books.book", Book.ALL, Book.EN_ALICE_WONDERLAND),
    paragraphIndex: numberProp("lesson.books.paragraphIndex", 0, {
      min: 0,
      max: 1000,
    }),
    lettersOnly: booleanProp("lesson.books.lettersOnly", false),
    lowercase: booleanProp("lesson.books.lowercase", false),
  },
  customText: {
    content: stringProp(
      "lesson.customText.content",
      "The quick brown fox jumps over the lazy dog.",
      { maxLength: 10_000 },
    ),
    zhContent: stringProp(
      "lesson.customText.zhContent",
      DEFAULT_ZH_CUSTOM_TEXT,
      { maxLength: 10_000 },
    ),
    lettersOnly: booleanProp("lesson.customText.lettersOnly", true),
    lowercase: booleanProp("lesson.customText.lowercase", true),
    randomize: booleanProp("lesson.customText.randomize", false),
    zhPolyphoneTolerance: textInputProps.zhPolyphoneTolerance,
  } as const,
  numbers: {
    benford: booleanProp("lesson.numbers.benford", false),
  } as const,
  code: {
    syntax: itemProp("lesson.code.syntax", Syntax.ALL, Syntax.PYTHON),
    flags: flagsProp("lesson.code.flags", Syntax.FLAGS, DEFAULT_CODE_FLAGS),
    syntaxChosen: booleanProp("lesson.code.syntaxChosen", false),
  } as const,
  markdown: {
    flags: flagsProp(
      "lesson.markdown.flags",
      MARKDOWN_FLAGS,
      DEFAULT_MARKDOWN_FLAGS,
    ),
    progressive: booleanProp("lesson.markdown.progressive", true),
    minimal: booleanProp("lesson.markdown.minimal", false),
    showPreview: booleanProp("lesson.markdown.showPreview", false),
    inlineFormat: booleanProp("lesson.markdown.inlineFormat", true),
  } as const,
  capitals: numberProp("lesson.capitals", 0, { min: 0, max: 1 }),
  // 中文双拼专用：成语在词表里占多少（0 = 全用普通词，1 = 全成语）
  idioms: numberProp("lesson.idioms", 0.3, { min: 0, max: 1 }),
  punctuators: numberProp("lesson.punctuators", 0, { min: 0, max: 1 }),
  repeatWords: numberProp("lesson.repeatWords", 1, { min: 1, max: 10 }),
  targetSpeed: numberProp("lesson.targetSpeed", 175, { min: 75, max: 750 }),
  zhTargetSpeed: numberProp("lesson.zhTargetSpeed", 125, {
    min: 50,
    max: 750,
  }),
  codeTargetSpeed: numberProp("lesson.codeTargetSpeed", 125, {
    min: 50,
    max: 750,
  }),
  markdownTargetSpeed: numberProp("lesson.markdownTargetSpeed", 100, {
    min: 50,
    max: 750,
  }),
  keytraceMode: keytraceModeProp,
  dailyGoal: numberProp("lesson.dailyGoal", 30, { min: 0, max: 120 }),
} as const;

export function resolvePracticeMode({
  settings,
  keytraceAvailable = false,
  hasKeyTraceData = false,
}: {
  readonly settings: Settings;
  readonly keytraceAvailable?: boolean;
  readonly hasKeyTraceData?: boolean;
}): PracticeMode {
  const mode = settings.get(lessonProps.keytraceMode);
  if (mode === "standalone") {
    return "standalone";
  }
  if (mode === "keytrace") {
    return "keytrace";
  }
  return keytraceAvailable || hasKeyTraceData ? "keytrace" : "standalone";
}

export type PracticeQuickMode = "zh" | "en" | "numbers" | "code" | "markdown";

export function isAsciiOnlyLessonType(type: LessonType): boolean {
  return (
    type === LessonType.CODE ||
    type === LessonType.NUMBERS ||
    type === LessonType.MARKDOWN
  );
}

export function isTextLessonType(type: LessonType): boolean {
  return type === LessonType.GUIDED || type === LessonType.CUSTOM;
}

export function resolveLastTextLessonType(settings: Settings): LessonType {
  return settings.get(lessonProps.lastTextType) === LessonType.CUSTOM
    ? LessonType.CUSTOM
    : LessonType.GUIDED;
}

export function resolveEffectiveKeyboardOptions(
  settings: Settings,
): KeyboardOptions {
  const current = KeyboardOptions.from(settings);
  if (isAsciiOnlyLessonType(settings.get(lessonProps.type))) {
    return current
      .withLanguage(Language.EN)
      .withLayout(Layout.EN_US)
      .withGeometry(current.geometry)
      .withZones(current.zones);
  }
  return current;
}

export function resolveEffectiveLayout(settings: Settings): Layout {
  return resolveEffectiveKeyboardOptions(settings).layout;
}

export function switchPracticeMode(
  settings: Settings,
  target: PracticeQuickMode,
): Settings {
  const currentType = settings.get(lessonProps.type);
  if (target === "numbers" || target === "code" || target === "markdown") {
    let next = settings;
    if (isTextLessonType(currentType)) {
      next = next.set(lessonProps.lastTextType, currentType);
    }
    return next.set(
      lessonProps.type,
      target === "numbers"
        ? LessonType.NUMBERS
        : target === "code"
          ? LessonType.CODE
          : LessonType.MARKDOWN,
    );
  }
  const next = switchPracticeLanguage(settings, target);
  if (!isTextLessonType(currentType)) {
    return next.set(lessonProps.type, resolveLastTextLessonType(next));
  }
  return next;
}

export function toLessonTextInputSettings(
  settings: Settings,
): TextInputSettings {
  const base = toTextInputSettings(settings);
  if (isAsciiOnlyLessonType(settings.get(lessonProps.type))) {
    return {
      ...base,
      zhShuangpin: false,
      zhQuanpin: false,
      zhScheme: undefined,
      zhPolyphoneTolerance: false,
    };
  }
  return base;
}

export function toLessonTextDisplaySettings(
  settings: Settings,
): TextDisplaySettings {
  const lessonType = settings.get(lessonProps.type);
  if (lessonType === LessonType.NUMBERS) {
    return {
      ...toTextDisplaySettings(settings, "numbers"),
      language: Language.EN,
      layout: Layout.EN_US,
    };
  }
  if (lessonType === LessonType.CODE) {
    return {
      ...toTextDisplaySettings(settings, "code"),
      language: Language.EN,
      layout: Layout.EN_US,
    };
  }
  if (lessonType === LessonType.MARKDOWN) {
    return {
      ...toTextDisplaySettings(settings, "markdown"),
      language: Language.EN,
      layout: Layout.EN_US,
    };
  }
  return toTextDisplaySettings(settings);
}
