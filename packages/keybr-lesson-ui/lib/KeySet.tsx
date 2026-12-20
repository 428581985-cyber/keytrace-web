import { type LessonKey, type LessonKeys } from "@keybr/lesson";
import { type ClassName } from "@keybr/widget";
import { useRef } from "react";
import { Key } from "./Key.tsx";

export const KeySet = ({
  id,
  className,
  lessonKeys,
  fuzzyPairs,
  getKeyTitle,
  onKeyHoverIn,
  onKeyHoverOut,
  onKeyClick,
}: {
  id?: string;
  className?: ClassName;
  lessonKeys: LessonKeys;
  fuzzyPairs?: readonly (readonly [number, number])[];
  getKeyTitle?: (key: LessonKey) => string | undefined;
  onKeyHoverIn?: (key: LessonKey, elem: Element) => void;
  onKeyHoverOut?: (key: LessonKey, elem: Element) => void;
  onKeyClick?: (key: LessonKey, elem: Element) => void;
}) => {
  const ref = useRef<HTMLElement>(null);
  const allKeys = [...lessonKeys];
  const byCodePoint = new Map<number, LessonKey>();
  for (const k of allKeys) {
    byCodePoint.set(k.letter.codePoint, k);
  }
  const partnerMap = new Map<number, LessonKey>();
  const folded = new Set<number>();
  if (fuzzyPairs != null) {
    for (const [a, b] of fuzzyPairs) {
      if (a === b || folded.has(a) || folded.has(b)) {
        continue;
      }
      const keyA = byCodePoint.get(a);
      const keyB = byCodePoint.get(b);
      if (keyA != null && keyB != null) {
        const idxA = allKeys.indexOf(keyA);
        const idxB = allKeys.indexOf(keyB);
        if (idxA <= idxB) {
          partnerMap.set(a, keyB);
          folded.add(b);
        } else {
          partnerMap.set(b, keyA);
          folded.add(a);
        }
      }
    }
  }
  return (
    <span
      ref={ref}
      id={id}
      className={className}
      onMouseOver={(event) => {
        relayEvent(ref.current!, event, onKeyHoverIn);
      }}
      onMouseOut={(event) => {
        relayEvent(ref.current!, event, onKeyHoverOut);
      }}
      onClick={(event) => {
        relayEvent(ref.current!, event, onKeyClick);
      }}
    >
      {allKeys
        .filter((lessonKey) => !folded.has(lessonKey.letter.codePoint))
        .map((lessonKey) => {
          const partner = partnerMap.get(lessonKey.letter.codePoint);
          const mergedTitle =
            partner != null
              ? [getKeyTitle?.(lessonKey), getKeyTitle?.(partner)]
                  .filter(Boolean)
                  .join(" ↔ ") || undefined
              : getKeyTitle?.(lessonKey);
          return (
            <Key
              key={lessonKey.letter.codePoint}
              lessonKey={lessonKey}
              mergedPartner={partner}
              title={mergedTitle}
            />
          );
        })}
    </span>
  );
};

function relayEvent(
  root: Element,
  { target }: { target: any },
  handler?: (key: LessonKey, elem: Element) => void,
) {
  while (
    handler != null &&
    target instanceof Element &&
    root.contains(target)
  ) {
    const key = Key.attached(target);
    if (key) {
      handler(key, target);
      return;
    }
    target = target.parentElement;
  }
}
