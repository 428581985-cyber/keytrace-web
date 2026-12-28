import {
  isZhLanguage,
  isZhLayout,
  KeyboardOptions,
  type Language,
  type Layout,
} from "@keybr/keyboard";
import { speedToTime } from "@keybr/result";
import { type NumberProp, type Settings } from "@keybr/settings";
import { LessonType } from "./lessontype.ts";
import { isAsciiOnlyLessonType, lessonProps } from "./settings.ts";

function isExplicitZh(languageOrLayout?: Language | Layout): boolean {
  if (languageOrLayout == null) {
    return false;
  }
  return "language" in languageOrLayout
    ? isZhLayout(languageOrLayout)
    : isZhLanguage(languageOrLayout);
}

export function isZhTargetContext(
  settings: Settings,
  languageOrLayout?: Language | Layout,
): boolean {
  if (languageOrLayout != null) {
    return isExplicitZh(languageOrLayout);
  }
  if (isAsciiOnlyLessonType(settings.get(lessonProps.type))) {
    return false;
  }
  const options = KeyboardOptions.from(settings);
  return isZhLanguage(options.language) || isZhLayout(options.layout);
}

export function isCodeTargetContext(
  settings: Settings,
  languageOrLayout?: Language | Layout,
): boolean {
  if (isExplicitZh(languageOrLayout)) {
    return false;
  }
  return settings.get(lessonProps.type) === LessonType.CODE;
}

export function isMarkdownTargetContext(
  settings: Settings,
  languageOrLayout?: Language | Layout,
): boolean {
  if (isExplicitZh(languageOrLayout)) {
    return false;
  }
  return settings.get(lessonProps.type) === LessonType.MARKDOWN;
}

export function getTargetSpeedProp(
  settings: Settings,
  languageOrLayout?: Language | Layout,
): NumberProp {
  if (isZhTargetContext(settings, languageOrLayout)) {
    return lessonProps.zhTargetSpeed;
  }
  if (isCodeTargetContext(settings, languageOrLayout)) {
    return lessonProps.codeTargetSpeed;
  }
  if (isMarkdownTargetContext(settings, languageOrLayout)) {
    return lessonProps.markdownTargetSpeed;
  }
  return lessonProps.targetSpeed;
}

export class Target {
  readonly targetSpeed: number;

  constructor(settings: Settings, languageOrLayout?: Language | Layout) {
    this.targetSpeed = settings.get(
      getTargetSpeedProp(settings, languageOrLayout),
    );
  }

  confidence(timeToType: number): number;
  confidence(timeToType: null): null;
  confidence(timeToType: number | null): number | null;
  confidence(timeToType: number | null): number | null {
    if (timeToType == null) {
      return null;
    }
    if (!Number.isFinite(timeToType) || timeToType === 0) {
      throw new Error();
    }
    return speedToTime(this.targetSpeed) / timeToType;
  }
}
