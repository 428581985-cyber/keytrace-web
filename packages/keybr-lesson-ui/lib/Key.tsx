import { type LessonKey } from "@keybr/lesson";
import { type MouseProps } from "@keybr/widget";
import { clsx } from "clsx";
import * as styles from "./styles.module.less";
import { useKeyStyles } from "./styles.ts";

export const Key = ({
  lessonKey,
  mergedPartner,
  isSelectable = false,
  isCurrent = false,
  size = "normal",
  title,
  ...props
}: {
  lessonKey: LessonKey;
  mergedPartner?: LessonKey;
  isSelectable?: boolean;
  isCurrent?: boolean;
  size?: "normal" | "large" | "announcement";
  title?: string;
} & MouseProps) => {
  const { keyStyles } = useKeyStyles();
  const isMerged = mergedPartner != null;
  const primary =
    mergedPartner != null && mergedPartner.isFocused && !lessonKey.isFocused
      ? mergedPartner
      : lessonKey;
  const codePoint = primary.letter.codePoint;
  const label =
    mergedPartner != null
      ? `${lessonKey.letter.label}/${mergedPartner.letter.label}`
      : lessonKey.letter.label;
  const isIncluded =
    mergedPartner != null
      ? lessonKey.isIncluded || mergedPartner.isIncluded
      : lessonKey.isIncluded;
  const isFocused =
    mergedPartner != null
      ? lessonKey.isFocused || mergedPartner.isFocused
      : lessonKey.isFocused;
  const isForced =
    mergedPartner != null
      ? lessonKey.isForced || mergedPartner.isForced
      : lessonKey.isForced;
  const confidence =
    mergedPartner != null
      ? lessonKey.confidence != null && mergedPartner.confidence != null
        ? (lessonKey.confidence + mergedPartner.confidence) / 2
        : (lessonKey.confidence ?? mergedPartner.confidence)
      : lessonKey.confidence;
  return (
    <span
      {...props}
      ref={Key.attach(primary)}
      key={codePoint}
      className={clsx(
        styles.lessonKey,
        size === "normal" && styles.lessonKey_normal,
        size === "large" && styles.lessonKey_large,
        size === "announcement" && styles.lessonKey_announcement,
        isMerged && styles.lessonKey_merged,
        isIncluded ? styles.lessonKey_included : styles.lessonKey_excluded,
        isIncluded && confidence == null && styles.lessonKey_uncalibrated,
        isIncluded && isFocused && styles.lessonKey_focused,
        isIncluded && isForced && styles.lessonKey_forced,
        isSelectable && styles.lessonKey_selectable,
        isCurrent && styles.lessonKey_current,
      )}
      style={keyStyles(true, confidence)}
      title={title}
      data-code-point={codePoint}
      data-fuzzy-merged={isMerged ? "true" : undefined}
    >
      {label}
      {isIncluded || (
        <svg viewBox="0 0 100 100" className={styles.cross}>
          <path d="M 0 100 L 100 0" />
        </svg>
      )}
    </span>
  );
};

const attachment = Symbol();

Key.attach = (key: LessonKey) => {
  return (target: Element | null): void => {
    if (target != null) {
      (target as any)[attachment] = key;
    }
  };
};

Key.attached = (target: Element | null): LessonKey | null => {
  return (target as any)?.[attachment] ?? null;
};
