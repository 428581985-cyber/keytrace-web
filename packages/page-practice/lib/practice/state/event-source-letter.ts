import { GuidedLesson, type Lesson, type LessonKey } from "@keybr/lesson";
import { type Letter } from "@keybr/phonetic-model";
import { type KeyStatsMap, type Result } from "@keybr/result";
import {
  type LessonEventListener,
  type LessonEventSource,
} from "./event-types.ts";

function isRegressedReviewKey(key: LessonKey): boolean {
  return (key.bestConfidence ?? 0) >= 1 && (key.confidence ?? 1) < 1;
}

export class LetterEvents implements LessonEventSource {
  readonly #lesson: Lesson;
  readonly #keyStatsMap: KeyStatsMap;
  readonly #included: Set<Letter>;
  readonly #includedRoleSlots: Set<number>;
  #focus: Letter | null;
  #focusRoleSlot: number | null;

  constructor(lesson: Lesson, keyStatsMap: KeyStatsMap) {
    this.#lesson = lesson;
    this.#keyStatsMap = keyStatsMap;
    this.#included = new Set();
    this.#includedRoleSlots = new Set();
    const lessonKeys = this.#lesson.update(this.#keyStatsMap, {
      persistFocus: false,
    });
    for (const lessonKey of lessonKeys.findIncludedKeys()) {
      if (!this.#included.has(lessonKey.letter)) {
        this.#included.add(lessonKey.letter);
      }
    }
    this.#focus = lessonKeys.findFocusedKey()?.letter ?? null;

    const roleState =
      this.#lesson instanceof GuidedLesson
        ? this.#lesson.shuangpinRoleState
        : null;
    if (roleState != null) {
      for (const rk of roleState.roleLessonKeys.findIncludedKeys()) {
        this.#includedRoleSlots.add(rk.letter.codePoint);
      }
      this.#focusRoleSlot = roleState.focusedRole?.slotCodePoint ?? null;
    } else {
      this.#focusRoleSlot = null;
    }
  }

  append(result: Result, listener: LessonEventListener): void {
    const lessonKeys = this.#lesson.update(this.#keyStatsMap, {
      persistFocus: false,
    });
    const roleState =
      this.#lesson instanceof GuidedLesson
        ? this.#lesson.shuangpinRoleState
        : null;

    if (roleState != null) {
      const unlockedRoleSlots = new Set<number>();
      for (const rk of roleState.roleLessonKeys.findIncludedKeys()) {
        const slotCp = rk.letter.codePoint;
        if (!this.#includedRoleSlots.has(slotCp)) {
          this.#includedRoleSlots.add(slotCp);
          unlockedRoleSlots.add(slotCp);
          const phys = lessonKeys.find(
            roleState.focusedRole?.slotCodePoint === slotCp
              ? roleState.focusedRole.asciiCodePoint
              : rk.letter.codePoint,
          );
          listener({ type: "new-letter", lessonKey: phys ?? rk });
        }
      }
      for (const lessonKey of lessonKeys.findIncludedKeys()) {
        this.#included.add(lessonKey.letter);
      }

      const nextRole = roleState.focusedRole;
      const nextPhysFocus = lessonKeys.findFocusedKey();
      this.#focus = nextPhysFocus?.letter ?? null;
      if (nextRole == null) {
        this.#focusRoleSlot = null;
      } else if (nextRole.slotCodePoint !== this.#focusRoleSlot) {
        this.#focusRoleSlot = nextRole.slotCodePoint;
        if (!unlockedRoleSlots.has(nextRole.slotCodePoint)) {
          const displayKey = nextPhysFocus ?? nextRole.lessonKey;
          listener({
            type: isRegressedReviewKey(nextRole.lessonKey)
              ? "review-letter"
              : "focus-letter",
            lessonKey: displayKey,
          });
        }
      }
      return;
    }

    const unlockedNow = new Set<Letter>();
    for (const lessonKey of lessonKeys.findIncludedKeys()) {
      if (!this.#included.has(lessonKey.letter)) {
        this.#included.add(lessonKey.letter);
        unlockedNow.add(lessonKey.letter);
        listener({ type: "new-letter", lessonKey });
      }
    }
    const nextFocus = lessonKeys.findFocusedKey();
    if (nextFocus == null) {
      this.#focus = null;
    } else if (nextFocus.letter !== this.#focus) {
      this.#focus = nextFocus.letter;
      if (!unlockedNow.has(nextFocus.letter)) {
        listener({
          type: isRegressedReviewKey(nextFocus)
            ? "review-letter"
            : "focus-letter",
          lessonKey: nextFocus,
        });
      }
    }
  }
}
