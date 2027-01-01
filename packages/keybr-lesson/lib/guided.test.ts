import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, test } from "node:test";
import {
  decodeShuangpinSlotCodePoint,
  encodeShuangpinSlotCodePoint,
  type Language,
  Layout,
  loadKeyboard,
} from "@keybr/keyboard";
import { FakePhoneticModel, Filter, Letter } from "@keybr/phonetic-model";
import { LCG } from "@keybr/rand";
import {
  KEY_STATS_HALF_LIFE_MS,
  type KeyStats,
  type KeyStatsMap,
  makeKeyStatsMap,
  ResultFaker,
  speedToTime,
  TextType,
} from "@keybr/result";
import { Settings } from "@keybr/settings";
import { Histogram, type StyledText, textInputProps } from "@keybr/textinput";
import { deepEqual, equal, isTrue } from "rich-assert";
import { fakeKeyStatsMap, printLessonKeys } from "./fakes.ts";
import { GuidedLesson, stripAlphabeticalTail } from "./guided.ts";
import { LessonKey, LessonKeys } from "./key.ts";
import { lessonProps } from "./settings.ts";
import { Target } from "./target.ts";
import {
  computeKeyFrictionScore,
  computeKeyTrainingWeight,
  computeLessonKeyWeights,
  computeMedian,
  computeShrunkErrorRate,
} from "./weights.ts";

function asPlainText(value: StyledText): string {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(asPlainText).join("");
  }
  return (value as { readonly text: string }).text;
}

test("provide key set", () => {
  const settings = new Settings();
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel(["uno", "due", "tre"]);
  const lesson = new GuidedLesson(settings, keyboard, model, []);
  const lessonKeys = lesson.update(makeKeyStatsMap(lesson.letters, []));

  deepEqual(lessonKeys.findIncludedKeys(), [
    new LessonKey({
      letter: FakePhoneticModel.letter1,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: true,
      isFocused: true,
      isForced: false,
    }),
    new LessonKey({
      letter: FakePhoneticModel.letter2,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: true,
      isFocused: false,
      isForced: false,
    }),
    new LessonKey({
      letter: FakePhoneticModel.letter3,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: true,
      isFocused: false,
      isForced: false,
    }),
    new LessonKey({
      letter: FakePhoneticModel.letter4,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: true,
      isFocused: false,
      isForced: false,
    }),
    new LessonKey({
      letter: FakePhoneticModel.letter5,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: true,
      isFocused: false,
      isForced: false,
    }),
    new LessonKey({
      letter: FakePhoneticModel.letter6,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: true,
      isFocused: false,
      isForced: false,
    }),
  ]);
  deepEqual(lessonKeys.findExcludedKeys(), [
    new LessonKey({
      letter: FakePhoneticModel.letter7,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: false,
      isFocused: false,
      isForced: false,
    }),
    new LessonKey({
      letter: FakePhoneticModel.letter8,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: false,
      isFocused: false,
      isForced: false,
    }),
    new LessonKey({
      letter: FakePhoneticModel.letter9,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: false,
      isFocused: false,
      isForced: false,
    }),
    new LessonKey({
      letter: FakePhoneticModel.letter10,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: false,
      isFocused: false,
      isForced: false,
    }),
  ]);
  deepEqual(
    lessonKeys.findFocusedKey(),
    new LessonKey({
      letter: FakePhoneticModel.letter1,
      samples: [],
      timeToType: null,
      bestTimeToType: null,
      confidence: null,
      bestConfidence: null,
      isIncluded: true,
      isFocused: true,
      isForced: false,
    }),
  );
});

describe("generate text from a broken phonetic model", () => {
  const settings = new Settings();
  const keyboard = loadKeyboard(Layout.EN_US);

  it("should generate from empty words", () => {
    const model = new FakePhoneticModel([""]);
    const lesson = new GuidedLesson(settings, keyboard, model, []);
    const lessonKeys = lesson.update(makeKeyStatsMap(lesson.letters, []));

    equal(
      lesson.generate(lessonKeys, model.rng),
      "? ? ? ? ? ? ? ? ? ? " +
        "? ? ? ? ? ? ? ? ? ? " +
        "? ? ? ? ? ? ? ? ? ? " +
        "? ? ? ? ? ? ? ? ? ? " +
        "? ? ? ? ? ? ? ? ? ? " +
        "? ? ? ? ? ? ? ? ? ? " +
        "? ? ? ? ? ? ? ? ? ? " +
        "? ? ? ? ? ? ? ? ? ? " +
        "? ? ? ? ? ? ? ? ? ? " +
        "? ? ? ? ? ? ? ? ? ?",
    );
  });

  it("should generate from repeating words", () => {
    const model = new FakePhoneticModel(["x"]);
    const lesson = new GuidedLesson(settings, keyboard, model, []);
    const lessonKeys = lesson.update(makeKeyStatsMap(lesson.letters, []));

    equal(
      lesson.generate(lessonKeys, model.rng),
      "x x x x x x x x x x " +
        "x x x x x x x x x x " +
        "x x x x x x x x x x " +
        "x x x x x x x x x x " +
        "x x x x x x x x x x " +
        "x x x x x x x x x x " +
        "x x x x x x x x x x " +
        "x x x x x x x x x x " +
        "x x x x x x x x x x " +
        "x x x x x x x x x x",
    );
  });
});

test("generate text with pseudo words", () => {
  const settings = new Settings().set(lessonProps.guided.naturalWords, false);
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel(["uno", "due", "tre"]);
  const lesson = new GuidedLesson(settings, keyboard, model, []);
  const lessonKeys = lesson.update(makeKeyStatsMap(lesson.letters, []));

  equal(
    lesson.generate(lessonKeys, model.rng),
    "uno due tre " +
      "uno due tre " +
      "uno due tre " +
      "uno due tre " +
      "uno due tre " +
      "uno due tre " +
      "uno due tre " +
      "uno due tre " +
      "uno due tre " +
      "uno due tre " +
      "uno due tre " +
      "uno",
  );
});

test("generate text with natural words", () => {
  const settings = new Settings().set(lessonProps.guided.naturalWords, true);
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel(["uno", "due", "tre"]);
  const lesson = new GuidedLesson(settings, keyboard, model, [
    "abcaa",
    "abcab",
    "abcac",
    "abcad",
    "abcae",
    "abcaf",
    "abcag",
    "abcah",
    "abcai",
    "abcaj",
    "abcba",
    "abcbb",
    "abcbc",
    "abcbd",
    "abcbe",
  ]);
  const lessonKeys = lesson.update(makeKeyStatsMap(lesson.letters, []));

  equal(
    lesson.generate(lessonKeys, model.rng),
    "abcaf abcbe abcaa abcaf abcbe abcaa abcaf abcbe abcaa abcaf abcbe abcaa " +
      "abcaf abcbe abcaa abcaf abcbe abcaa abcaf abcbe",
  );
});

describe("unlock keys", () => {
  const letter1 = FakePhoneticModel.letter1;
  const letter2 = FakePhoneticModel.letter2;
  const letter3 = FakePhoneticModel.letter3;
  const letter4 = FakePhoneticModel.letter4;
  const letter5 = FakePhoneticModel.letter5;
  const letter6 = FakePhoneticModel.letter6;
  const letter7 = FakePhoneticModel.letter7;
  const letter8 = FakePhoneticModel.letter8;
  const letter9 = FakePhoneticModel.letter9;
  const letter10 = FakePhoneticModel.letter10;

  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel();

  function recoverOff(settings = new Settings()) {
    settings = settings.set(lessonProps.guided.recoverKeys, false);

    const lesson = new GuidedLesson(settings, keyboard, model, []);
    return { settings, lesson };
  }

  function recoverOn(settings = new Settings()) {
    settings = settings.set(lessonProps.guided.recoverKeys, true);
    const lesson = new GuidedLesson(settings, keyboard, model, []);
    return { settings, lesson };
  }

  describe("initial state", () => {
    it("recover off", () => {
      const { settings, lesson } = recoverOff();

      equal(
        printLessonKeys(
          lesson.update(
            fakeKeyStatsMap(settings, [
              [letter1, null, null], // A
              [letter2, null, null], // B
              [letter3, null, null], // C
              [letter4, null, null], // D
              [letter5, null, null], // E
              [letter6, null, null], // F
              [letter7, null, null], // G
              [letter8, null, null], // H
              [letter9, null, null], // I
              [letter10, null, null], // J
            ]),
          ),
        ),
        "[A]BCDEF",
      );
    });

    it("recover on", () => {
      const { settings, lesson } = recoverOn();

      equal(
        printLessonKeys(
          lesson.update(
            fakeKeyStatsMap(settings, [
              [letter1, null, null], // A
              [letter2, null, null], // B
              [letter3, null, null], // C
              [letter4, null, null], // D
              [letter5, null, null], // E
              [letter6, null, null], // F
              [letter7, null, null], // G
              [letter8, null, null], // H
              [letter9, null, null], // I
              [letter10, null, null], // J
            ]),
          ),
        ),
        "[A]BCDEF",
      );
    });
  });

  describe("the unlocked key has no confidence level", () => {
    describe("all previous keys are now above the target speed", () => {
      it("recover off", () => {
        const { settings, lesson } = recoverOff();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 1, 1], // A
                [letter2, 1, 1], // B
                [letter3, 1, 1], // C
                [letter4, 1, 1], // D
                [letter5, 1, 1], // E
                [letter6, 1, 1], // F
                [letter7, null, null], // G
                [letter8, null, null], // H
                [letter9, null, null], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "ABCDEF[G]J",
        );
      });

      it("recover on", () => {
        const { settings, lesson } = recoverOn();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 1, 1], // A
                [letter2, 1, 1], // B
                [letter3, 1, 1], // C
                [letter4, 1, 1], // D
                [letter5, 1, 1], // E
                [letter6, 1, 1], // F
                [letter7, null, null], // G
                [letter8, null, null], // H
                [letter9, null, null], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "ABCDEF[G]J",
        );
      });
    });

    describe("all previous keys were once above the target speed", () => {
      it("recover off", () => {
        const { settings, lesson } = recoverOff();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 0.9, 1], // A
                [letter2, 0.9, 1], // B
                [letter3, 0.9, 1], // C
                [letter4, 0.9, 1], // D
                [letter5, 0.9, 1], // E
                [letter6, 0.9, 1], // F
                [letter7, null, null], // G
                [letter8, null, null], // H
                [letter9, null, null], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "ABCDEF[G]J",
        );
      });

      it("recover on", () => {
        const { settings, lesson } = recoverOn();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 0.9, 1], // A
                [letter2, 0.9, 1], // B
                [letter3, 0.9, 1], // C
                [letter4, 0.9, 1], // D
                [letter5, 0.9, 1], // E
                [letter6, 0.9, 1], // F
                [letter7, null, null], // G
                [letter8, null, null], // H
                [letter9, null, null], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "[A]BCDEFJ",
        );
      });
    });
  });

  describe("the unlocked key has a low confidence level", () => {
    describe("all previous keys are now above the target speed", () => {
      it("recover off", () => {
        const { settings, lesson } = recoverOff();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 1, 1], // A
                [letter2, 1, 1], // B
                [letter3, 1, 1], // C
                [letter4, 1, 1], // D
                [letter5, 1, 1], // E
                [letter6, 1, 1], // F
                [letter7, 0.5, 0.5], // G
                [letter8, 0.5, 0.5], // H
                [letter9, null, null], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "ABCDEF[G]J",
        );
      });

      it("recover on", () => {
        const { settings, lesson } = recoverOn();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 1, 1], // A
                [letter2, 1, 1], // B
                [letter3, 1, 1], // C
                [letter4, 1, 1], // D
                [letter5, 1, 1], // E
                [letter6, 1, 1], // F
                [letter7, 0.5, 0.5], // G
                [letter8, 0.5, 0.5], // H
                [letter9, null, null], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "ABCDEF[G]J",
        );
      });
    });

    describe("all previous keys were once above the target speed", () => {
      it("recover off", () => {
        const { settings, lesson } = recoverOff();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 0.9, 1], // A
                [letter2, 0.9, 1], // B
                [letter3, 0.9, 1], // C
                [letter4, 0.9, 1], // D
                [letter5, 0.9, 1], // E
                [letter6, 0.9, 1], // F
                [letter7, 0.5, 0.5], // G
                [letter8, 0.5, 0.5], // H
                [letter9, null, null], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "ABCDEF[G]J",
        );
      });

      it("recover on", () => {
        const { settings, lesson } = recoverOn();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 0.9, 1], // A
                [letter2, 0.9, 1], // B
                [letter3, 0.9, 1], // C
                [letter4, 0.9, 1], // D
                [letter5, 0.9, 1], // E
                [letter6, 0.9, 1], // F
                [letter7, 0.5, 0.5], // G
                [letter8, 0.5, 0.5], // H
                [letter9, null, null], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "[A]BCDEFJ",
        );
      });
    });
  });

  describe("all keys are unlocked", () => {
    describe("some keys are below the target speed", () => {
      it("recover off", () => {
        const { settings, lesson } = recoverOff();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 1, 1], // A
                [letter2, 1, 1], // B
                [letter3, 1, 1], // C
                [letter4, 1, 1], // D
                [letter5, 1, 1], // E
                [letter6, 1, 1], // F
                [letter7, 1, 1], // G
                [letter8, 1, 1], // H
                [letter9, 1, 1], // I
                [letter10, 0.9, 1], // J
              ]),
            ),
          ),
          "ABCDEFGHIJ",
        );
      });

      it("recover on", () => {
        const { settings, lesson } = recoverOn();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 1, 1], // A
                [letter2, 1, 1], // B
                [letter3, 1, 1], // C
                [letter4, 1, 1], // D
                [letter5, 1, 1], // E
                [letter6, 1, 1], // F
                [letter7, 1, 1], // G
                [letter8, 1, 1], // H
                [letter9, 1, 1], // I
                [letter10, 0.9, 1], // J
              ]),
            ),
          ),
          "ABCDEFGHI[J]",
        );
      });
    });

    describe("all keys are above the target speed", () => {
      it("recover off", () => {
        const { settings, lesson } = recoverOff();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 1, 1], // A
                [letter2, 1, 1], // B
                [letter3, 1, 1], // C
                [letter4, 1, 1], // D
                [letter5, 1, 1], // E
                [letter6, 1, 1], // F
                [letter7, 1, 1], // G
                [letter8, 1, 1], // H
                [letter9, 1, 1], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "ABCDEFGHIJ",
        );
      });

      it("recover on", () => {
        const { settings, lesson } = recoverOn();

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, 1, 1], // A
                [letter2, 1, 1], // B
                [letter3, 1, 1], // C
                [letter4, 1, 1], // D
                [letter5, 1, 1], // E
                [letter6, 1, 1], // F
                [letter7, 1, 1], // G
                [letter8, 1, 1], // H
                [letter9, 1, 1], // I
                [letter10, 1, 1], // J
              ]),
            ),
          ),
          "ABCDEFGHIJ",
        );
      });
    });
  });

  describe("manually unlock keys", () => {
    describe("initial state", () => {
      it("recover off", () => {
        const { settings, lesson } = recoverOff(
          new Settings().set(lessonProps.guided.alphabetSize, 1),
        );

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, null, null], // A
                [letter2, null, null], // B
                [letter3, null, null], // C
                [letter4, null, null], // D
                [letter5, null, null], // E
                [letter6, null, null], // F
                [letter7, null, null], // G
                [letter8, null, null], // H
                [letter9, null, null], // I
                [letter10, null, null], // J
              ]),
            ),
          ),
          "[A]BCDEF!G!H!I!J",
        );
      });

      it("recover on", () => {
        const { settings, lesson } = recoverOn(
          new Settings().set(lessonProps.guided.alphabetSize, 1),
        );

        equal(
          printLessonKeys(
            lesson.update(
              fakeKeyStatsMap(settings, [
                [letter1, null, null], // A
                [letter2, null, null], // B
                [letter3, null, null], // C
                [letter4, null, null], // D
                [letter5, null, null], // E
                [letter6, null, null], // F
                [letter7, null, null], // G
                [letter8, null, null], // H
                [letter9, null, null], // I
                [letter10, null, null], // J
              ]),
            ),
          ),
          "[A]BCDEF!G!H!I!J",
        );
      });
    });
  });
});

describe("zh-sp punctuation separator", () => {
  it("uses either punctuation or space between words, never both", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = new FakePhoneticModel(["dage", "ykgo", "uiwu", "glxi"]);
    Object.defineProperty(model, "language", {
      value: keyboard.layout.language,
    });

    const words = ["dage", "ykgo", "uiwu", "glxi", "haha", "wowo"];

    const s0 = new Settings().set(lessonProps.punctuators, 0);
    const l0 = new GuidedLesson(s0, keyboard, model, words);
    const k0 = l0.update(makeKeyStatsMap(l0.letters, []));
    const text0 = asPlainText(l0.generate(k0, model.rng));
    equal(/[,.]/.test(text0), false);
    equal(/ +/.test(text0), true);

    const sHalf = new Settings().set(lessonProps.punctuators, 0.5);
    const lHalf = new GuidedLesson(sHalf, keyboard, model, words);
    const kHalf = lHalf.update(makeKeyStatsMap(lHalf.letters, []));
    const textHalf = asPlainText(lHalf.generate(kHalf, model.rng));
    equal(/[,.]\s|\s[,.]/.test(textHalf), false);
    equal(/[,.]/.test(textHalf), true);
    equal(/ /.test(textHalf), true);

    const sFull = new Settings().set(lessonProps.punctuators, 1);
    const lFull = new GuidedLesson(sFull, keyboard, model, words);
    const kFull = lFull.update(makeKeyStatsMap(lFull.letters, []));
    const textFull = asPlainText(lFull.generate(kFull, model.rng));
    equal(/ /.test(textFull), false);
    equal(/[,.]/.test(textFull), true);
    equal(/[,.]\s|\s[,.]/.test(textFull), false);
  });
});

describe("zh-sp sticky weak-key focus and word inclusion", () => {
  it("focuses weakest confidence key and switches once passing target (>= 1)", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = new FakePhoneticModel([
      "abcd",
      "abef",
      "bcef",
      "ghij",
      "cdef",
    ]);
    Object.defineProperty(model, "language", {
      value: keyboard.layout.language,
    });
    const words = ["abcd", "abef", "bcef", "ghij", "cdef"];
    const settings = new Settings().set(lessonProps.guided.recoverKeys, true);
    const lesson = new GuidedLesson(settings, keyboard, model, words);

    const makeStats = (overrides: Record<number, [number, number]>) =>
      fakeKeyStatsMap(
        settings,
        model.letters.map((letter) => {
          const entry = overrides[letter.codePoint];
          return [
            letter,
            entry != null ? entry[0] : 1.2,
            entry != null ? entry[1] : 1.2,
          ];
        }),
        keyboard.layout,
      );

    // d (letters[3]) has confidence 0.55, g (letters[6]) has confidence 0.85 (both in base 6) -> focuses weakest (d).
    const k1 = lesson.update(
      makeStats({
        [model.letters[3].codePoint]: [0.55, 1.5],
        [model.letters[6].codePoint]: [0.85, 0.9],
      }),
    );
    equal(k1.findFocusedKey()?.letter.codePoint, model.letters[3].codePoint);

    // Once d reaches confidence >= 1.0, switches immediately to next weakest (g).
    const k2 = lesson.update(
      makeStats({
        [model.letters[3].codePoint]: [1.05, 1.5],
        [model.letters[6].codePoint]: [0.5, 0.9],
      }),
    );
    equal(k2.findFocusedKey()?.letter.codePoint, model.letters[6].codePoint);
  });

  it("includes focused key in every generated word", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = new FakePhoneticModel(["abcd", "efgh", "ijab"]);
    Object.defineProperty(model, "language", {
      value: keyboard.layout.language,
    });
    const words = ["abcd", "efgh", "ghij", "abgh", "ijcd"];
    const settings = new Settings().set(lessonProps.punctuators, 0.4);
    const lesson = new GuidedLesson(settings, keyboard, model, words);

    const stats = fakeKeyStatsMap(
      settings,
      model.letters.map((letter) => [
        letter,
        letter.codePoint === model.letters[9].codePoint ? 0.2 : 1.2,
        letter.codePoint === model.letters[9].codePoint ? 0.2 : 1.2,
      ]),
      keyboard.layout,
    );
    const lessonKeys = lesson.update(stats);
    equal(
      lessonKeys.findFocusedKey()?.letter.codePoint,
      model.letters[9].codePoint,
    ); // 'j'

    const generated = asPlainText(lesson.generate(lessonKeys, model.rng));
    const generatedWords = generated.split(/[ ,.]+/).filter(Boolean);
    equal(generatedWords.length > 0, true);
    for (const word of generatedWords) {
      equal(word.includes("j"), true);
    }
  });
});

function makeFullAlphabetZhModel(language: Language): FakePhoneticModel {
  const letters: Letter[] = [];
  for (let i = 0; i < 26; i++) {
    const cp = 0x61 + i;
    letters.push(
      new Letter(cp, (26 - i) / 351, String.fromCodePoint(cp).toUpperCase()),
    );
  }
  const model = new FakePhoneticModel(["zhongguo", "fangan"]);
  Object.defineProperty(model, "language", { value: language });
  Object.defineProperty(model, "letters", { value: letters });
  return model;
}

function withMockLocalStorage(fn: (store: Map<string, string>) => void): void {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem(key: string): string | null {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
    clear(): void {
      store.clear();
    },
  };
  const prevDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  Object.defineProperty(globalThis, "localStorage", {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  try {
    fn(store);
  } finally {
    if (prevDescriptor != null) {
      Object.defineProperty(globalThis, "localStorage", prevDescriptor);
    } else {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  }
}

describe("zh-qp guided lesson", () => {
  it("partitions idioms using isQuanpinIdiom rather than 8-letter length", () => {
    const keyboard = loadKeyboard(Layout.ZH_QP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const words = [
      "zhongguo", // 8 letters, 2-char common word -> NOT idiom
      "zhuangkuang", // 11 letters, 2-char common word -> NOT idiom
      "fangan", // 6 letters, 2-char common word -> NOT idiom
      "yixinyiyi", // 9 letters, 4-char idiom -> idiom
      "jingshenwenming", // 15 letters, 4-char idiom -> idiom
    ];
    const settings = new Settings();
    const lesson = new GuidedLesson(settings, keyboard, model, words);

    deepEqual([...lesson.idioms], ["yixinyiyi", "jingshenwenming"]);
    deepEqual([...lesson.dictionary], ["zhongguo", "zhuangkuang", "fangan"]);

    // Starts with 6 keys in progressive mode.
    const lessonKeys = lesson.update(makeKeyStatsMap(lesson.letters, []));
    equal(lessonKeys.findIncludedKeys().length, 6);
    equal(
      lessonKeys.findIncludedKeys().every((k) => !k.isForced),
      true,
    );

    // Idiom ratio 1 draws exclusively from idioms when focused key is present.
    const focusIStats = fakeKeyStatsMap(
      settings,
      lesson.letters.map((letter) => [
        letter,
        letter.codePoint === "i".codePointAt(0)! ? 0.2 : 1.2,
        letter.codePoint === "i".codePointAt(0)! ? 0.2 : 1.2,
      ]),
      keyboard.layout,
    );
    const idiomOnlyLesson = new GuidedLesson(
      settings
        .set(lessonProps.idioms, 1)
        .set(lessonProps.guided.alphabetSize, 1),
      keyboard,
      model,
      ["yixinyiyi", "jingshenwenming"],
    );
    const idiomKeys = idiomOnlyLesson.update(focusIStats);
    const generated = asPlainText(idiomOnlyLesson.generate(idiomKeys, LCG(7)));
    const drawn = generated.split(/[ ,.]+/).filter(Boolean);
    equal(drawn.length > 0, true);
    for (const word of drawn) {
      equal(word === "yixinyiyi" || word === "jingshenwenming", true);
    }
  });

  it("applies recent-word cooldown window to avoid repetition on low-frequency keys like v", () => {
    const keyboard = loadKeyboard(Layout.ZH_QP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const vWords = [
      "lvyou",
      "lvse",
      "nvshi",
      "zhanlve",
      "nvedai",
      "lvxing",
      "lvshi",
      "lvcha",
      "nvyou",
      "jilv",
    ];
    const settings = new Settings()
      .set(lessonProps.idioms, 0)
      .set(lessonProps.punctuators, 0)
      .set(lessonProps.length, 0.5);
    const lesson = new GuidedLesson(settings, keyboard, model, [
      ...vWords,
      "zhongguo",
      "fangan",
    ]);

    const stats = fakeKeyStatsMap(
      settings,
      lesson.letters.map((letter) => {
        const isV = letter.codePoint === "v".codePointAt(0)!;
        return [letter, isV ? 0.2 : 1.2, isV ? 0.2 : 1.2];
      }),
      keyboard.layout,
    );
    const lessonKeys = lesson.update(stats);
    equal(lessonKeys.findFocusedKey()?.letter.codePoint, "v".codePointAt(0)!);

    const rng = LCG(12345);
    const generated = asPlainText(lesson.generate(lessonKeys, rng));
    const drawn = generated.split(" ").filter(Boolean);
    equal(drawn.length >= vWords.length, true);

    // Every generated word contains 'v'.
    for (const word of drawn) {
      equal(word.includes("v"), true);
    }
    // No back-to-back identical words.
    for (let i = 1; i < drawn.length; i++) {
      equal(drawn[i] !== drawn[i - 1], true);
    }
    // All 10 distinct words must be exhausted before any word repeats.
    const firstBatch = new Set(drawn.slice(0, vWords.length));
    equal(firstBatch.size, vWords.length);

    // With a 20-word pool, a 16-word cooldown prevents repeats across the first 16 draws
    // and keeps the start of the next lesson fresh from the tail of the prior lesson.
    const largeVPool = Array.from(
      { length: 20 },
      (_, i) => `lvword${String.fromCodePoint(0x61 + i)}`,
    );
    const largeLesson = new GuidedLesson(settings, keyboard, model, largeVPool);
    const largeKeys = largeLesson.update(stats);
    const frag1 = asPlainText(largeLesson.generate(largeKeys, LCG(99)))
      .split(" ")
      .filter(Boolean);
    const frag2 = asPlainText(largeLesson.generate(largeKeys, LCG(100)))
      .split(" ")
      .filter(Boolean);
    equal(new Set(frag1.slice(0, 16)).size, Math.min(16, frag1.length));
    const tail1 = new Set(frag1.slice(-Math.min(8, frag1.length)));
    equal(tail1.has(frag2[0]), false);
  });

  it("uses either punctuation or space between words in zh-qp, never both", () => {
    const keyboard = loadKeyboard(Layout.ZH_QP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const words = [
      "zhongguo",
      "fangan",
      "shijian",
      "wenhua",
      "yanjiu",
      "lvyou",
    ];

    const sHalf = new Settings().set(lessonProps.punctuators, 0.5);
    const lHalf = new GuidedLesson(sHalf, keyboard, model, words);
    const kHalf = lHalf.update(makeKeyStatsMap(lHalf.letters, []));
    const textHalf = asPlainText(lHalf.generate(kHalf, LCG(42)));
    equal(/[,.]\s|\s[,.]/.test(textHalf), false);
    equal(/[,.]/.test(textHalf), true);
    equal(/ /.test(textHalf), true);
  });
});

describe("zh-sp-ms semicolon key integration", () => {
  it("includes semicolon in letters and targets it as weakest key", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP_MS);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const words = ["jnx;", "mztm", "tiug", "dax;"];
    const settings = new Settings().set(lessonProps.guided.recoverKeys, false);
    const lesson = new GuidedLesson(settings, keyboard, model, words);

    const hasSemicolon = lesson.letters.some((l) => l.codePoint === 0x003b);
    equal(hasSemicolon, true);

    const stats = fakeKeyStatsMap(
      settings,
      lesson.letters.map((letter) => {
        const isSemi = letter.codePoint === 0x003b;
        return [letter, isSemi ? 0.25 : 1.2, isSemi ? 0.25 : 1.2];
      }),
      keyboard.layout,
    );
    const keys = lesson.update(stats);
    equal(keys.findFocusedKey()?.letter.codePoint, 0x003b);

    const generated = asPlainText(lesson.generate(keys, LCG(7)));
    const drawn = generated.split(/[ ,.]+/).filter(Boolean);
    equal(drawn.length > 0, true);
    equal(
      drawn.every((w) => w.includes(";")),
      true,
    );
  });
});

describe("progressive Chinese curriculum", () => {
  it("starts standalone zh-sp with 6 curriculum keys (iujdgs) and unlocks v as 7th", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const words = [
      "gssi",
      "jiuu",
      "ugij",
      "djui",
      "igui",
      "uiji",
      "ijug",
      "jiiu",
      "gsig",
      "jidi",
      "vgvi",
      "vidu",
      "vjvg",
    ];
    const settings = new Settings();
    const lesson = new GuidedLesson(settings, keyboard, model, words);

    const k0 = lesson.update(makeKeyStatsMap(lesson.letters, []));
    const inc0 = k0
      .findIncludedKeys()
      .map((k) => String.fromCodePoint(k.letter.codePoint))
      .join("");
    equal(inc0, "iujdgs");
    equal(k0.findExcludedKeys().length, 20);
    equal(
      k0.findIncludedKeys().every((k) => !k.isForced),
      true,
    );
    equal(k0.findFocusedKey()?.letter.codePoint, "i".codePointAt(0)!);

    // Generated text in stage 1 only uses the 6 unlocked keys.
    const text0 = asPlainText(lesson.generate(k0, LCG(1)));
    const drawn0 = text0.split(/[ ,.]+/).filter(Boolean);
    equal(drawn0.length > 0, true);
    const allowed0 = new Set([..."iujdgs"]);
    for (const word of drawn0) {
      equal(
        [...word].every((ch) => allowed0.has(ch)),
        true,
      );
    }

    // Once all 6 keys reach zhTargetSpeed (bestConfidence >= 1), key #7 ('v') unlocks and becomes focused.
    const stats6Ready = fakeKeyStatsMap(
      settings,
      lesson.letters.map((letter) => {
        const ch = String.fromCodePoint(letter.codePoint);
        return allowed0.has(ch) ? [letter, 1.1, 1.1] : [letter, null, null];
      }),
      keyboard.layout,
    );
    const k1 = lesson.update(stats6Ready);
    const inc1 = k1
      .findIncludedKeys()
      .map((k) => String.fromCodePoint(k.letter.codePoint))
      .join("");
    equal(inc1, "iujdgsv");
    equal(k1.findFocusedKey()?.letter.codePoint, "v".codePointAt(0)!);
  });

  it("starts standalone zh-qp with 6 curriculum keys (inagjd) and unlocks x as 7th", () => {
    const keyboard = loadKeyboard(Layout.ZH_QP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const words = [
      "jingji",
      "dajia",
      "niandai",
      "jidi",
      "jinnian",
      "jiji",
      "dangnian",
      "dangdi",
      "jinxing",
      "xianjin",
      "xinxi",
    ];
    const settings = new Settings();
    const lesson = new GuidedLesson(settings, keyboard, model, words);

    const k0 = lesson.update(makeKeyStatsMap(lesson.letters, []));
    const inc0 = k0
      .findIncludedKeys()
      .map((k) => String.fromCodePoint(k.letter.codePoint))
      .join("");
    equal(inc0, "inagjd");
    equal(k0.findExcludedKeys().length, 20);

    const allowed0 = new Set([..."inagjd"]);
    const stats6Ready = fakeKeyStatsMap(
      settings,
      lesson.letters.map((letter) => {
        const ch = String.fromCodePoint(letter.codePoint);
        return allowed0.has(ch) ? [letter, 1.1, 1.1] : [letter, null, null];
      }),
      keyboard.layout,
    );
    const k1 = lesson.update(stats6Ready);
    const inc1 = k1
      .findIncludedKeys()
      .map((k) => String.fromCodePoint(k.letter.codePoint))
      .join("");
    equal(inc1, "inagjdx");
    equal(k1.findFocusedKey()?.letter.codePoint, "x".codePointAt(0)!);
  });

  it("guards ahead-of-frontier zh auto-unlock against single-hit fuzzy noise", () => {
    const keyboard = loadKeyboard(Layout.ZH_QP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const settings = new Settings();
    const lesson = new GuidedLesson(settings, keyboard, model, [
      "jingji",
      "dajia",
    ]);
    const target = new Target(settings, keyboard.layout);
    const fastTime = speedToTime(target.targetSpeed) / 1.2;

    const buildStats = (hSampleCount: number): KeyStatsMap => {
      const map = new Map<Letter, KeyStats>(
        lesson.letters.map((letter) => {
          if (letter.codePoint === "h".codePointAt(0)!) {
            const samples = Array.from({ length: hSampleCount }, (_, i) => ({
              index: i,
              timeStamp: 1000 + i * 1000,
              hitCount: 1,
              missCount: 0,
              timeToType: fastTime,
              filteredTimeToType: fastTime,
            }));
            return [
              letter,
              {
                letter,
                samples,
                timeToType: fastTime,
                bestTimeToType: fastTime,
              },
            ];
          }
          return [
            letter,
            {
              letter,
              samples: [],
              timeToType: null,
              bestTimeToType: null,
            },
          ];
        }),
      );
      return {
        letters: [...map.keys()],
        results: [],
        get: (letter) => map.get(letter)!,
        [Symbol.iterator]: () => map.values(),
      };
    };

    // 1 sample on locked 'h' (e.g. fuzzy consumeExtra) must NOT prematurely unlock 'h'.
    const k1 = lesson.update(buildStats(1));
    equal(k1.find("h".codePointAt(0)!)?.isIncluded, false);

    // 2+ samples with bestConfidence >= 1 unlocks 'h'.
    const k2 = lesson.update(buildStats(2));
    equal(k2.find("h".codePointAt(0)!)?.isIncluded, true);
  });

  it("suppresses tiny idiom pool (< 6) in standalone zh mode to prevent repetition", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    // All 4-char commons and 8-char idioms use only the stage-1 keys iujdgs.
    const commons = ["gssi", "jiuu", "ugij", "djui", "igui", "uiji", "ijug"];
    const twoIdioms = ["gssijiuu", "ugijdjui"];
    const settings = new Settings()
      .set(lessonProps.idioms, 1)
      .set(lessonProps.punctuators, 0);

    const lessonFew = new GuidedLesson(settings, keyboard, model, [
      ...commons,
      ...twoIdioms,
    ]);
    const keysFew = lessonFew.update(makeKeyStatsMap(lessonFew.letters, []));
    const drawnFew = asPlainText(lessonFew.generate(keysFew, LCG(7)))
      .split(" ")
      .filter(Boolean);
    equal(drawnFew.length > 0, true);
    equal(
      drawnFew.every((w) => w.length === 4),
      true,
    );

    const sixIdioms = [
      "igsujiuu",
      "ugijdjui",
      "iguiuiji",
      "ijugjiiu",
      "gsigjidi",
      "jiiugssi",
    ];
    const lessonEnough = new GuidedLesson(settings, keyboard, model, [
      ...commons,
      ...sixIdioms,
    ]);
    const keysEnough = lessonEnough.update(
      makeKeyStatsMap(lessonEnough.letters, []),
    );
    const drawnEnough = asPlainText(lessonEnough.generate(keysEnough, LCG(7)))
      .split(" ")
      .filter(Boolean);
    equal(drawnEnough.length > 0, true);
    equal(
      drawnEnough.every((w) => w.length === 8),
      true,
    );
  });

  it("starts EN with 6 keys even when KeyTrace stats exist and unlocks passed keys one by one", () => {
    const keyboard = loadKeyboard(Layout.EN_US);
    const model = new FakePhoneticModel(["uno", "due", "tre"]);
    const settings = new Settings().set(lessonProps.guided.alphabetSize, 0);
    const lesson = new GuidedLesson(settings, keyboard, model, []);

    // Keys 0..5 pass, key 6 is slow, keys 7..9 have no data yet -> stops at key 6.
    const stats = fakeKeyStatsMap(
      settings,
      lesson.letters.map((letter, idx) =>
        idx < 6
          ? [letter, 1.2, 1.2]
          : idx === 6
            ? [letter, 0.4, 0.4]
            : [letter, null, null],
      ),
    );

    const keys1 = lesson.update(stats);
    equal(keys1.findIncludedKeys().length, 7);
    equal(keys1.findExcludedKeys().length, 3);
    equal(
      keys1.findFocusedKey()?.letter.codePoint,
      lesson.letters[6].codePoint,
    );
  });

  it("strips rare alphabetical tail in EN natural dictionary and falls back to pseudo words when few letters are unlocked", () => {
    const enWords: string[] = JSON.parse(
      readFileSync(
        resolve(
          import.meta.dirname,
          "../../keybr-content-words/lib/data/words-en.json",
        ),
        "utf8",
      ),
    );

    const shortSorted = Array.from({ length: 20 }, (_, i) => `word${i}`);
    equal(stripAlphabeticalTail(shortSorted).length, 20);
    equal(stripAlphabeticalTail(enWords).length, 8436);

    const keyboard = loadKeyboard(Layout.EN_US);
    const fullAlphabet = "etaoinshrdlcumwfgypbvkjxqz".split("");
    class AlphabetFakeModel extends FakePhoneticModel {
      override readonly letters: readonly Letter[];

      constructor(words: readonly string[], letters: readonly Letter[]) {
        super(words);
        this.letters = letters;
      }
    }
    const model = new AlphabetFakeModel(
      ["zaz", "zeze", "zozo"],
      fullAlphabet.map(
        (ch, idx) => new Letter(ch.codePointAt(0)!, 1 - idx * 0.01),
      ),
    );
    const lesson = new GuidedLesson(new Settings(), keyboard, model, enWords);
    const dictSet = new Set(lesson.dictionary);
    for (const rare of [
      "zonked",
      "fuzzbox",
      "gazebo",
      "kamikaze",
      "ziplock",
      "zirconium",
      "zither",
    ]) {
      equal(dictSet.has(rare), false);
    }
    for (const common of [
      "crazy",
      "size",
      "zero",
      "pizza",
      "quickly",
      "question",
    ]) {
      equal(dictSet.has(common), true);
    }

    // With only a rare 6-letter subset where <15 common words match, pseudo words top up the pool.
    const narrowLetters = ["e", "t", "a", "o", "z", "x"].map(
      (c, idx) => new Letter(c.codePointAt(0)!, 1 - idx * 0.1),
    );
    const narrowFilter = new Filter(narrowLetters, narrowLetters[4]);
    equal(lesson.dictionary.find(narrowFilter).length < 15, true);
    const smallModel = new AlphabetFakeModel(
      ["zaz", "zeze", "zozo"],
      narrowLetters,
    );
    const smallLesson = new GuidedLesson(
      new Settings(),
      keyboard,
      smallModel,
      enWords,
    );
    const smallKeys = smallLesson.update(
      makeKeyStatsMap(smallLesson.letters, []),
    );
    const text = asPlainText(smallLesson.generate(smallKeys, LCG(42)));
    equal(
      text.includes("zaz") || text.includes("zeze") || text.includes("zozo"),
      true,
    );
  });

  it("time-decays stale KeyTrace misses when computing GuidedLesson key confidence and ZH sampling weights", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const letters = [
      new Letter(0x0061, 0.9, "A"),
      new Letter(0x0065, 0.9, "E"),
      new Letter(0x0074, 0.4, "T"),
    ];
    class TinyZhModel extends FakePhoneticModel {
      override readonly language = keyboard.layout.language;
      override readonly letters = letters;
    }
    const wordList = ["aa", "ae", "ea", "te", "ta", "et"];
    const model = new TinyZhModel(wordList);
    const faker = new ResultFaker({ letters });
    const baseTs = 1_700_000_000_000;

    // 21 days ago: 't' was slow and had high KeyTrace misses.
    const oldKt = faker.nextResult({
      layout: Layout.ZH_SP,
      textType: TextType.KEYTRACE,
      timeStamp: baseTs,
      histogram: new Histogram([
        { codePoint: 0x0061, hitCount: 80, missCount: 0, timeToType: 180 },
        { codePoint: 0x0065, hitCount: 80, missCount: 0, timeToType: 180 },
        { codePoint: 0x0074, hitCount: 200, missCount: 40, timeToType: 700 },
      ]),
    });

    const settings = new Settings().set(lessonProps.targetSpeed, 175);
    const lesson = new GuidedLesson(settings, keyboard, model, wordList);

    // Without recent clean practice, 't' is focused and dominates word generation.
    const staleStats = makeKeyStatsMap(letters, [oldKt]);
    const staleKeys = lesson.update(staleStats, { persistFocus: false });
    equal(staleKeys.findFocusedKey()?.letter.codePoint, 0x0074);

    // After clean deliberate web practice 21 days later, 't' recovers confidence >= 1
    // and focus moves away so 't' no longer dominates generation.
    const cleanRecent = Array.from({ length: 4 }, (_, i) =>
      faker.nextResult({
        layout: Layout.ZH_SP,
        textType: TextType.GENERATED,
        timeStamp: baseTs + 3 * KEY_STATS_HALF_LIFE_MS + i * 60_000,
        histogram: new Histogram([
          { codePoint: 0x0061, hitCount: 30, missCount: 0, timeToType: 180 },
          { codePoint: 0x0065, hitCount: 30, missCount: 0, timeToType: 180 },
          { codePoint: 0x0074, hitCount: 40, missCount: 0, timeToType: 170 },
        ]),
      }),
    );

    const recoveredStats = makeKeyStatsMap(letters, [oldKt, ...cleanRecent]);
    const recoveredKeys = lesson.update(recoveredStats, {
      persistFocus: false,
    });
    const tConfidence = recoveredKeys.find(0x0074)?.confidence ?? 0;
    isTrue(
      tConfidence >= 1,
      `Expected 21d decay + clean sessions to restore T confidence >= 1, got ${tConfidence}`,
    );
    equal(recoveredKeys.findFocusedKey(), null);
  });
});

describe("adaptive key weighting and error-aware focus", () => {
  it("computes shrunk error rates, median, friction scores, and relative contrast weights even when all keys exceed target speed", () => {
    equal(computeShrunkErrorRate(0, 20), 0);
    equal(computeShrunkErrorRate(0.5, 0), 0);
    // 1/1 = 100% noisy miss shrinks to (1 + 0.25) / (1 + 6) = 1.25 / 7
    isTrue(Math.abs(computeShrunkErrorRate(1, 1) - 1.25 / 7) < 1e-9);
    equal(computeMedian([]), 0);
    equal(computeMedian([300, 100, 200]), 200);
    equal(computeMedian([400, 100, 300, 200]), 250);

    const letters = [
      new Letter(0x0061, 0.3, "A"),
      new Letter(0x0062, 0.3, "B"),
      new Letter(0x0063, 0.3, "C"),
      new Letter(0x0064, 0.3, "D"),
      new Letter(0x0065, 0.1, "E"),
    ];
    // Target 175 CPM (~342.86ms): all keys faster than target (confidence > 1),
    // yet 'e' (260ms) is much slower than median (150ms) and gets ~2.9x weight.
    const target = new Target(new Settings().set(lessonProps.targetSpeed, 175));
    const faker = new ResultFaker({ letters });
    const fastResult = faker.nextResult({
      layout: Layout.EN_US,
      textType: TextType.GENERATED,
      histogram: new Histogram(
        letters.map((letter) => ({
          codePoint: letter.codePoint,
          hitCount: 30,
          missCount: 0,
          timeToType: letter.codePoint === 0x0065 ? 260 : 150,
        })),
      ),
    });
    const lessonKeys = LessonKeys.includeAll(
      makeKeyStatsMap(letters, [fastResult]),
      target,
    );
    const weights = computeLessonKeyWeights(lessonKeys);
    const fastWeight = weights.get(0x0061)!;
    const slowWeight = weights.get(0x0065)!;
    equal(fastWeight, 1);
    isTrue(
      slowWeight >= 1.5 && slowWeight <= 3.5,
      `Expected relative contrast weight in [1.5, 3.5], got ${slowWeight}`,
    );
    equal(
      computeKeyFrictionScore({
        confidence: 1.3,
        relativeSlowness: 1.0,
        errorRate: 0,
        totalHits: 20,
      }),
      0,
    );
    equal(
      computeKeyTrainingWeight({
        confidence: 0.1,
        relativeSlowness: 3.0,
        errorRate: 1.0,
        totalHits: 50,
        isFocused: true,
      }),
      8,
    );
  });

  it("unlocks next key by target speed without hard error-rate gate while prioritizing high-error unpassed keys", () => {
    const keyboard = loadKeyboard(Layout.EN_US);
    const letters = FakePhoneticModel.letters;
    const model = new FakePhoneticModel(["abc", "def", "ghi"]);
    const faker = new ResultFaker({ letters });
    const settings = new Settings().set(lessonProps.targetSpeed, 175);

    // All 6 base keys exceed target speed (180ms vs 343ms target), even though 'c' has 20% error rate ->
    // key #7 ('g') unlocks immediately without being deadlocked by error rate.
    const fastWithErrors = faker.nextResult({
      layout: Layout.EN_US,
      textType: TextType.GENERATED,
      timeStamp: 1_700_000_000_000,
      histogram: new Histogram([
        { codePoint: 0x0061, hitCount: 30, missCount: 0, timeToType: 180 },
        { codePoint: 0x0062, hitCount: 30, missCount: 0, timeToType: 180 },
        { codePoint: 0x0063, hitCount: 25, missCount: 5, timeToType: 180 },
        { codePoint: 0x0064, hitCount: 25, missCount: 1, timeToType: 180 },
        ...letters.slice(4, 6).map((letter) => ({
          codePoint: letter.codePoint,
          hitCount: 30,
          missCount: 0,
          timeToType: 180,
        })),
      ]),
    });

    const lesson = new GuidedLesson(settings, keyboard, model, []);
    const unlockedKeys = lesson.update(
      makeKeyStatsMap(letters, [fastWithErrors]),
    );
    equal(unlockedKeys.findIncludedKeys().length, 7);
    equal(
      unlockedKeys.findFocusedKey()?.letter.codePoint,
      letters[6].codePoint,
    );

    // Among unpassed keys at equal slow speed (500ms), higher error rate ('c') is prioritized as focus.
    const slowComparison = faker.nextResult({
      layout: Layout.EN_US,
      textType: TextType.GENERATED,
      timeStamp: 1_700_000_120_000,
      histogram: new Histogram([
        { codePoint: 0x0061, hitCount: 30, missCount: 0, timeToType: 180 },
        { codePoint: 0x0062, hitCount: 30, missCount: 0, timeToType: 500 },
        { codePoint: 0x0063, hitCount: 30, missCount: 8, timeToType: 500 },
        ...letters.slice(3, 6).map((letter) => ({
          codePoint: letter.codePoint,
          hitCount: 30,
          missCount: 0,
          timeToType: 180,
        })),
      ]),
    });
    const focusedErrorKey = lesson.update(
      makeKeyStatsMap(letters, [slowComparison]),
    );
    equal(focusedErrorKey.findIncludedKeys().length, 6);
    equal(focusedErrorKey.findFocusedKey()?.letter.codePoint, 0x0063);
  });

  it("biases English naturalWords toward weak keys when stats exist and uses cooldown", () => {
    const keyboard = loadKeyboard(Layout.EN_US);
    const letters = [
      new Letter(0x0061, 0.2, "A"),
      new Letter(0x0065, 0.2, "E"),
      new Letter(0x0069, 0.2, "I"),
      new Letter(0x006e, 0.2, "N"),
      new Letter(0x0072, 0.2, "R"),
      new Letter(0x0073, 0.2, "S"),
      new Letter(0x0074, 0.2, "T"),
      new Letter(0x007a, 0.05, "Z"),
    ];
    class EnNaturalFakeModel extends FakePhoneticModel {
      override readonly letters = letters;
    }
    const commonWords = Array.from(
      { length: 20 },
      (_, i) => `stare${String.fromCodePoint(0x61 + (i % 5))}${"nrt"[i % 3]}`,
    );
    const zWords = [
      "zest",
      "zeta",
      "zany",
      "zinc",
      "zone",
      "zeal",
      "zaps",
      "zero",
      "zestier",
      "zenith",
      "zither",
      "zoned",
    ];
    const wordList = [...commonWords, ...zWords];
    const model = new EnNaturalFakeModel(wordList);
    const settings = new Settings()
      .set(lessonProps.guided.naturalWords, true)
      .set(lessonProps.capitals, 0)
      .set(lessonProps.punctuators, 0)
      .set(lessonProps.targetSpeed, 175)
      .set(lessonProps.length, 1);

    const faker = new ResultFaker({ letters });
    const countZWords = (text: string): number =>
      text
        .split(" ")
        .filter(Boolean)
        .filter((w) => w.includes("z")).length;

    // Neutral baseline: all keys equal fast speed, zero errors.
    const neutralResult = faker.nextResult({
      layout: Layout.EN_US,
      textType: TextType.GENERATED,
      histogram: new Histogram(
        letters.map((letter) => ({
          codePoint: letter.codePoint,
          hitCount: 30,
          missCount: 0,
          timeToType: 150,
        })),
      ),
    });
    const neutralLesson = new GuidedLesson(settings, keyboard, model, wordList);
    const neutralKeys = neutralLesson.update(
      makeKeyStatsMap(letters, [neutralResult]),
      { persistFocus: false },
    );
    let neutralZ = 0;
    for (let i = 0; i < 6; i++) {
      neutralZ += countZWords(
        asPlainText(neutralLesson.generate(neutralKeys, LCG(500 + i))),
      );
    }

    // Relative-contrast + error-weighted run: all keys still > target speed (confidence >= 1),
    // but 'z' is slower than median (280ms vs 140ms) and has errors.
    const weakZResult = faker.nextResult({
      layout: Layout.EN_US,
      textType: TextType.GENERATED,
      histogram: new Histogram(
        letters.map((letter) => ({
          codePoint: letter.codePoint,
          hitCount: 30,
          missCount: letter.codePoint === 0x007a ? 6 : 0,
          timeToType: letter.codePoint === 0x007a ? 280 : 140,
        })),
      ),
    });
    const weakLesson = new GuidedLesson(settings, keyboard, model, wordList);
    const weakKeys = weakLesson.update(
      makeKeyStatsMap(letters, [weakZResult]),
      {
        persistFocus: false,
      },
    );
    let weightedZ = 0;
    for (let i = 0; i < 6; i++) {
      weightedZ += countZWords(
        asPlainText(weakLesson.generate(weakKeys, LCG(500 + i))),
      );
    }

    isTrue(
      weightedZ > neutralZ,
      `Expected weak-key EN naturalWords to draw more 'z' words (${weightedZ}) than neutral (${neutralZ})`,
    );
  });

  it("positions Shuangpin words toward weak final Q(iu) rather than initial Q(q) in progressive mode", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const qInitWords = [
      "quba",
      "qiab",
      "quma",
      "qiba",
      "quda",
      "qida",
      "qufa",
      "qifa",
    ];
    const qFinWords = [
      "jqba",
      "lqma",
      "xqda",
      "dqfa",
      "nqma",
      "jqlq",
      "xqd q".replace(" ", ""),
      "dqba",
    ];
    const fillerWords = [
      "baba",
      "mama",
      "dada",
      "fafa",
      "bama",
      "mada",
      "fada",
      "bada",
      "mafa",
      "daba",
      "bafa",
      "maba",
    ];
    const wordList = [...fillerWords, ...qInitWords, ...qFinWords];
    const settings = new Settings()
      .set(lessonProps.punctuators, 0)
      .set(lessonProps.idioms, 0)
      .set(lessonProps.targetSpeed, 150) // 400ms target
      .set(lessonProps.length, 1);

    const qCp = "q".codePointAt(0)!;
    const qInitCp = encodeShuangpinSlotCodePoint(qCp, "initial");
    const qFinCp = encodeShuangpinSlotCodePoint(qCp, "final");
    const allLetters = [
      ...model.letters,
      ...model.letters.flatMap((l) => [
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "initial"), 0.01),
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "final"), 0.01),
      ]),
    ];
    const faker = new ResultFaker({ letters: allLetters });
    // Physical & role stats: all keys except Q final (iu) are fast and clean; Q initial is fast (110ms)
    // while Q final (iu) is very slow (700ms) with high misses -> focuses Q final (iu).
    const roleResult = faker.nextResult({
      layout: Layout.ZH_SP,
      textType: TextType.KEYTRACE,
      histogram: new Histogram([
        ...model.letters.map((l) => ({
          codePoint: l.codePoint,
          hitCount: 30,
          missCount: 0,
          timeToType: l.codePoint === qCp ? 480 : 180,
        })),
        ...model.letters.flatMap((l) => {
          const initCp = encodeShuangpinSlotCodePoint(l.codePoint, "initial");
          const finCp = encodeShuangpinSlotCodePoint(l.codePoint, "final");
          if (l.codePoint === qCp) {
            return [
              {
                codePoint: initCp,
                hitCount: 30,
                missCount: 0,
                timeToType: 110,
              },
              { codePoint: finCp, hitCount: 30, missCount: 6, timeToType: 700 },
            ];
          }
          return [
            { codePoint: initCp, hitCount: 30, missCount: 0, timeToType: 180 },
            { codePoint: finCp, hitCount: 30, missCount: 0, timeToType: 180 },
          ];
        }),
      ]),
    });
    const stats = makeKeyStatsMap(allLetters, [roleResult]);

    const lesson = new GuidedLesson(settings, keyboard, model, wordList);
    const lessonKeys = lesson.update(stats);
    const roleState = lesson.shuangpinRoleState!;
    equal(lessonKeys.findFocusedKey()?.letter.codePoint, qCp);
    equal(roleState.focusedRole?.slotCodePoint, qFinCp);
    equal(roleState.focusedRole?.role, "final");
    equal(roleState.focusedRole?.soundLabel, "iu");
    equal(roleState.focusedRole?.lessonKey.isFocused, true);
    equal(roleState.initialLessonKeys.letters.length, 23);
    equal(roleState.finalLessonKeys.letters.length, 26);
    equal(roleState.finalLessonKeys.find(qFinCp)?.letter.label, "Q");
    equal(roleState.finalLessonKeys.find(qFinCp)?.isFocused, true);
    equal(roleState.initialLessonKeys.find(qInitCp)?.letter.label, "Q");
    equal(roleState.initialLessonKeys.find(qInitCp)?.isFocused, false);
    for (const letter of [
      ...roleState.initialLessonKeys.letters,
      ...roleState.finalLessonKeys.letters,
    ]) {
      equal(/^[A-Z]$/.test(letter.label), true);
    }
    for (let i = 0; i < lessonKeys.letters.length; i++) {
      const decoded = decodeShuangpinSlotCodePoint(
        roleState.finalLessonKeys.letters[i].codePoint,
      );
      equal(decoded?.asciiCodePoint, lessonKeys.letters[i].codePoint);
    }

    // Generated words ALL have Q at odd (final) index, never as bare initial word!
    const generated = asPlainText(lesson.generate(lessonKeys, LCG(11)));
    const drawn = generated.split(/[ ,.]+/).filter(Boolean);
    equal(drawn.length > 0, true);
    for (const word of drawn) {
      let hasOddQ = false;
      for (let i = 1; i < word.length; i += 2) {
        if (word[i] === "q") {
          hasOddQ = true;
        }
      }
      equal(hasOddQ, true, `Expected odd-index 'q' in word: ${word}`);
    }
  });

  it("unlocks Shuangpin initial and final tracks independently and filters words by role track", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    // Words using initials from {i,u,j,d,g,s} and finals from {i,u,j,d,g,s,v,y,h},
    // plus a word with un-unlocked initial 'v' and another with un-unlocked final 'l'.
    const validWords = [
      "gvsi",
      "gyju",
      "ghdi",
      "jgsv",
      "djsy",
      "ugsh",
      "giju",
      "gsdi",
      "guji",
    ];
    const blockedWords = ["vgvi", "jldi"];
    const wordList = [...validWords, ...blockedWords];
    const settings = new Settings()
      .set(lessonProps.punctuators, 0)
      .set(lessonProps.idioms, 0)
      .set(lessonProps.targetSpeed, 150) // 400ms target
      .set(lessonProps.length, 1);

    const gCp = "g".codePointAt(0)!;
    const hCp = "h".codePointAt(0)!;
    const gInitCp = encodeShuangpinSlotCodePoint(gCp, "initial");
    const hFinCp = encodeShuangpinSlotCodePoint(hCp, "final");
    const allLetters = [
      ...model.letters,
      ...model.letters.flatMap((l) => [
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "initial"), 0.01),
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "final"), 0.01),
      ]),
    ];
    const faker = new ResultFaker({ letters: allLetters });
    // First 8 finals (i,u,j,d,g,s,v,y) pass cleanly (>= target -> permanently unlocked).
    // Initial 'g' is slow (700ms) -> initial track keeps 6-key seed ('iujdgs') and focuses 'g' first.
    // Once initial 'g' passes (6 initials + 8 finals all passed), the next slowest unpassed slot unlocks.
    const passedFinals = new Set([..."iujdgsvy"]);
    const passedInitials = new Set([..."iujds"]);
    const makeTrackResult = (gInitPassed: boolean, hFinalSlow: boolean) =>
      faker.nextResult({
        layout: Layout.ZH_SP,
        textType: TextType.GENERATED,
        histogram: new Histogram([
          ...model.letters.flatMap((l) => {
            const ch = String.fromCodePoint(l.codePoint);
            const initCp = encodeShuangpinSlotCodePoint(l.codePoint, "initial");
            const finCp = encodeShuangpinSlotCodePoint(l.codePoint, "final");
            const entries = [];
            if (l.codePoint === gCp) {
              entries.push({
                codePoint: initCp,
                hitCount: 30,
                missCount: gInitPassed ? 0 : 6,
                timeToType: gInitPassed ? 180 : 700,
              });
            } else if (passedInitials.has(ch)) {
              entries.push({
                codePoint: initCp,
                hitCount: 30,
                missCount: 0,
                timeToType: 180,
              });
            }
            if (passedFinals.has(ch)) {
              entries.push({
                codePoint: finCp,
                hitCount: 30,
                missCount: 0,
                timeToType: 180,
              });
            } else if (hFinalSlow && l.codePoint === hCp) {
              entries.push({
                codePoint: finCp,
                hitCount: 30,
                missCount: 0,
                timeToType: 820,
              });
            }
            return entries;
          }),
        ]),
      });
    const result = makeTrackResult(false, false);
    const stats = makeKeyStatsMap(allLetters, [result, result]);
    const lesson = new GuidedLesson(settings, keyboard, model, wordList);
    const lessonKeys = lesson.update(stats);
    const roleState = lesson.shuangpinRoleState!;

    // 8 passed finals + 6 seed initials (including unpassed initial 'g'); focuses initial 'g' first.
    equal(roleState.initialLessonKeys.findIncludedKeys().length, 6);
    equal(roleState.finalLessonKeys.findIncludedKeys().length, 8);
    equal(roleState.focusedRole?.slotCodePoint, gInitCp);
    equal(roleState.focusedRole?.role, "initial");

    // Once initial 'g' passes and final 'h' is the slowest unpassed slot (820ms),
    // ONLY final 'h' unlocks (final count becomes 9) and every drawn word contains final 'h'.
    const nextResult = makeTrackResult(true, true);
    const afterGLesson = new GuidedLesson(settings, keyboard, model, wordList);
    const afterGKeys = afterGLesson.update(
      makeKeyStatsMap(allLetters, [nextResult, nextResult]),
    );
    equal(
      afterGLesson.shuangpinRoleState?.initialLessonKeys.findIncludedKeys()
        .length,
      6,
    );
    equal(
      afterGLesson.shuangpinRoleState?.finalLessonKeys.findIncludedKeys()
        .length,
      9,
    );
    equal(afterGLesson.shuangpinRoleState?.focusedRole?.slotCodePoint, hFinCp);

    const generated = asPlainText(afterGLesson.generate(afterGKeys, LCG(5)));
    const drawn = generated.split(/[ ,.]+/).filter(Boolean);
    equal(drawn.length > 0, true);
    for (const word of drawn) {
      equal(
        blockedWords.includes(word),
        false,
        `Unexpected blocked word: ${word}`,
      );
      equal(
        word.includes("h"),
        true,
        `Expected newly unlocked slowest final 'h' in: ${word}`,
      );
    }
  });

  it("binds paired fuzzy-pinyin key (en <-> eng) into the same lesson when fuzzy is enabled", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    // All initials & finals up to 'f' are unlocked; 'g' (final eng) is weak,
    // and fuzzy enEng is enabled -> binds 'f' (final en) into the same lesson.
    const gWords = ["jgdi", "ugsi", "dgji"];
    const fWords = ["jfdi", "ufsi", "dfji"];
    const unrelated = ["jidi", "judi", "diji", "siji"];
    const wordList = [...gWords, ...fWords, ...unrelated];
    const settings = new Settings()
      .set(lessonProps.punctuators, 0)
      .set(lessonProps.idioms, 0)
      .set(lessonProps.targetSpeed, 150)
      .set(lessonProps.length, 1)
      .set(textInputProps.fuzzy.enEng, true);

    const gCp = "g".codePointAt(0)!;
    const fCp = "f".codePointAt(0)!;
    const gFinCp = encodeShuangpinSlotCodePoint(gCp, "final");
    const fFinCp = encodeShuangpinSlotCodePoint(fCp, "final");
    const allLetters = [
      ...model.letters,
      ...model.letters.flatMap((l) => [
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "initial"), 0.01),
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "final"), 0.01),
      ]),
    ];
    const faker = new ResultFaker({ letters: allLetters });
    const passed = new Set([..."iujdsvyhlzcbxmkfr"]);
    const result = faker.nextResult({
      layout: Layout.ZH_SP,
      textType: TextType.GENERATED,
      histogram: new Histogram([
        ...model.letters.flatMap((l) => {
          const ch = String.fromCodePoint(l.codePoint);
          const initCp = encodeShuangpinSlotCodePoint(l.codePoint, "initial");
          const finCp = encodeShuangpinSlotCodePoint(l.codePoint, "final");
          const entries = [
            {
              codePoint: initCp,
              hitCount: 30,
              missCount: 0,
              timeToType: 180,
            },
          ];
          if (l.codePoint === gCp) {
            entries.push({
              codePoint: finCp,
              hitCount: 30,
              missCount: 6,
              timeToType: 700,
            });
          } else if (l.codePoint === fCp || passed.has(ch)) {
            entries.push({
              codePoint: finCp,
              hitCount: 30,
              missCount: 0,
              timeToType: 180,
            });
          }
          return entries;
        }),
      ]),
    });
    const stats = makeKeyStatsMap(allLetters, [result, result]);
    const lesson = new GuidedLesson(settings, keyboard, model, wordList);
    const lessonKeys = lesson.update(stats);
    const roleState = lesson.shuangpinRoleState!;

    equal(roleState.focusedRole?.slotCodePoint, gFinCp);
    equal(roleState.focusedRole?.fuzzyPartner?.slotCodePoint, fFinCp);
    equal(roleState.focusedRole?.fuzzyPartner?.pairLabel, "en ↔ eng");

    const generated = asPlainText(lesson.generate(lessonKeys, LCG(3)));
    const drawn = generated.split(/[ ,.]+/).filter(Boolean);
    equal(drawn.length > 0, true);
    equal(
      drawn.some((w) => gWords.includes(w)),
      true,
    );
    equal(
      drawn.some((w) => fWords.includes(w)),
      true,
    );
    equal(
      drawn.every((w) => gWords.includes(w) || fWords.includes(w)),
      true,
    );
  });

  it("keeps physical focus sticky until current key reaches target confidence (>= 1)", () => {
    const settings = new Settings();
    const keyboard = loadKeyboard(Layout.EN_US);
    const model = new FakePhoneticModel([
      "uno",
      "due",
      "tre",
      "qua",
      "cin",
      "sei",
    ]);
    const lesson = new GuidedLesson(settings, keyboard, model, []);
    const letters = lesson.letters;
    const uCp = "e".codePointAt(0)!;
    const nCp = "a".codePointAt(0)!;

    const makeStats = (uConf: number, nConf: number) =>
      fakeKeyStatsMap(
        settings,
        letters.map((l) => {
          const c =
            l.codePoint === uCp ? uConf : l.codePoint === nCp ? nConf : 0.8;
          return [l, c, c];
        }),
      );

    // Round 1: 'u' is weakest (confidence 0.3 vs 0.6) -> focuses 'u'
    equal(
      lesson.update(makeStats(0.3, 0.6)).findFocusedKey()?.letter.codePoint,
      uCp,
    );

    // Round 2: 'u' improves slightly (0.7, still < 1.0), 'n' drops to 0.2 -> MUST stay on 'u'
    equal(
      lesson.update(makeStats(0.7, 0.2)).findFocusedKey()?.letter.codePoint,
      uCp,
    );

    // Round 3: 'u' reaches target confidence (1.0) -> now switches to 'n'
    equal(
      lesson.update(makeStats(1.0, 0.2)).findFocusedKey()?.letter.codePoint,
      nCp,
    );
  });

  it("keeps Shuangpin role focus sticky until current role reaches target confidence (>= 1)", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const settings = new Settings();
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const allLetters = [...model.letters];
    const wordList = ["di", "du", "gi", "gu", "si", "su", "ji", "ju"];
    const faker = new ResultFaker({ letters: allLetters });

    const dCp = "d".codePointAt(0)!;
    const gCp = "g".codePointAt(0)!;
    const dInitCp = encodeShuangpinSlotCodePoint(dCp, "initial");
    const gInitCp = encodeShuangpinSlotCodePoint(gCp, "initial");

    const buildStats = (dTime: number, gTime: number) => {
      const result = faker.nextResult({
        layout: Layout.ZH_SP,
        textType: TextType.GENERATED,
        histogram: new Histogram([
          ...allLetters.flatMap((l) => {
            const ch = String.fromCodePoint(l.codePoint);
            if (!"iujdgs".includes(ch)) {
              return [];
            }
            const initCp = encodeShuangpinSlotCodePoint(l.codePoint, "initial");
            const finCp = encodeShuangpinSlotCodePoint(l.codePoint, "final");
            const initTime =
              l.codePoint === dCp ? dTime : l.codePoint === gCp ? gTime : 180;
            // 保留韵母 's' 未达标（600ms < zhTarget 480ms），避免韵母轨道提前解锁新音素 'v' 抢占本用例的粘性锁验证
            const finTime = ch === "s" ? 600 : 180;
            return [
              {
                codePoint: initCp,
                hitCount: 30,
                missCount: 0,
                timeToType: initTime,
              },
              {
                codePoint: finCp,
                hitCount: 30,
                missCount: 0,
                timeToType: finTime,
              },
            ];
          }),
        ]),
      });
      return makeKeyStatsMap(allLetters, [result, result]);
    };

    const lesson = new GuidedLesson(settings, keyboard, model, wordList);

    // Round 1: initial 'd' is weakest -> focuses initial 'd'
    lesson.update(buildStats(700, 480));
    equal(lesson.shuangpinRoleState?.focusedRole?.slotCodePoint, dInitCp);

    // Round 2: initial 'd' improves slightly (still < target), initial 'g' is slower -> MUST stay on initial 'd'
    lesson.update(buildStats(480, 750));
    equal(lesson.shuangpinRoleState?.focusedRole?.slotCodePoint, dInitCp);

    // Round 3: initial 'd' passes target (180ms) -> switches to initial 'g'
    lesson.update(buildStats(180, 750));
    equal(lesson.shuangpinRoleState?.focusedRole?.slotCodePoint, gInitCp);
  });

  it("keeps strict Shuangpin focus even with < 6 matching words and zero idioms", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    // Only 2 common words match newly unlocked final 'h'; 0 idioms match 'h';
    // >= 6 unrelated 8-letter idioms exist on unlocked {i,u,j,d,g,s}.
    const focusCommons = ["ghdi", "ugsh"];
    const unrelatedCommons = ["jiig", "djsj", "gsji", "dugu"];
    const unrelatedIdioms = [
      "jiduijug",
      "ugsidjgi",
      "gsjidugu",
      "diugsjij",
      "sujigddu",
      "igudjsgi",
    ];
    const wordList = [...focusCommons, ...unrelatedCommons, ...unrelatedIdioms];
    const settings = new Settings()
      .set(lessonProps.punctuators, 0)
      .set(lessonProps.idioms, 1)
      .set(lessonProps.targetSpeed, 150)
      .set(lessonProps.length, 1);

    const hCp = "h".codePointAt(0)!;
    const hFinCp = encodeShuangpinSlotCodePoint(hCp, "final");
    const allLetters = [
      ...model.letters,
      ...model.letters.flatMap((l) => [
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "initial"), 0.01),
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "final"), 0.01),
      ]),
    ];
    const faker = new ResultFaker({ letters: allLetters });
    const passedFinals = new Set([..."iujdgsvy"]);
    const passedInitials = new Set([..."iujdgs"]);
    const result = faker.nextResult({
      layout: Layout.ZH_SP,
      textType: TextType.GENERATED,
      histogram: new Histogram([
        ...model.letters.flatMap((l) => {
          const ch = String.fromCodePoint(l.codePoint);
          const initCp = encodeShuangpinSlotCodePoint(l.codePoint, "initial");
          const finCp = encodeShuangpinSlotCodePoint(l.codePoint, "final");
          const entries = [];
          if (passedInitials.has(ch)) {
            entries.push({
              codePoint: initCp,
              hitCount: 30,
              missCount: 0,
              timeToType: 180,
            });
          }
          if (passedFinals.has(ch)) {
            entries.push({
              codePoint: finCp,
              hitCount: 30,
              missCount: 0,
              timeToType: 180,
            });
          } else if (ch === "h") {
            entries.push({
              codePoint: finCp,
              hitCount: 30,
              missCount: 0,
              timeToType: 760,
            });
          }
          return entries;
        }),
      ]),
    });
    const stats = makeKeyStatsMap(allLetters, [result, result]);
    const lesson = new GuidedLesson(settings, keyboard, model, wordList);
    const lessonKeys = lesson.update(stats);

    equal(lesson.shuangpinRoleState?.focusedRole?.slotCodePoint, hFinCp);
    const generated = asPlainText(lesson.generate(lessonKeys, LCG(7)));
    const drawn = generated.split(/[ ,.]+/).filter(Boolean);
    equal(drawn.length > 0, true);
    for (const word of drawn) {
      equal(
        focusCommons.includes(word),
        true,
        `Expected only focused final 'h' words (no unrelated idiom leak), got: ${word}`,
      );
    }
  });

  it("prioritizes Stage-1 unpracticed final over Stage-2 unpracticed initial in interleaved order", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const settings = new Settings().set(lessonProps.targetSpeed, 150);
    const allLetters = [
      ...model.letters,
      ...model.letters.flatMap((l) => [
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "initial"), 0.01),
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "final"), 0.01),
      ]),
    ];
    const faker = new ResultFaker({ letters: allLetters });
    // Stage-1 initials (i,u,j,d,g,s) all pass -> unlocks 7th initial 'v' (index 6, unpracticed).
    // Stage-1 finals (i,u,j,d,g) pass, while Stage-1 final 's' (index 5) is still unpracticed.
    const passedInitials = new Set([..."iujdgs"]);
    const passedFinals = new Set([..."iujdg"]);
    const result = faker.nextResult({
      layout: Layout.ZH_SP,
      textType: TextType.GENERATED,
      histogram: new Histogram([
        ...model.letters.flatMap((l) => {
          const ch = String.fromCodePoint(l.codePoint);
          const initCp = encodeShuangpinSlotCodePoint(l.codePoint, "initial");
          const finCp = encodeShuangpinSlotCodePoint(l.codePoint, "final");
          const entries = [];
          if (passedInitials.has(ch)) {
            entries.push({
              codePoint: initCp,
              hitCount: 30,
              missCount: 0,
              timeToType: 180,
            });
          }
          if (passedFinals.has(ch)) {
            entries.push({
              codePoint: finCp,
              hitCount: 30,
              missCount: 0,
              timeToType: 180,
            });
          }
          return entries;
        }),
      ]),
    });
    const stats = makeKeyStatsMap(allLetters, [result, result]);
    const lesson = new GuidedLesson(settings, keyboard, model, [
      "jisu",
      "jisi",
    ]);
    lesson.update(stats);

    const sFinCp = encodeShuangpinSlotCodePoint("s".codePointAt(0)!, "final");
    equal(lesson.shuangpinRoleState?.focusedRole?.slotCodePoint, sFinCp);
  });

  it("unlocks all passed slots permanently, picks 1 slowest unpassed slot, then focuses below-target and above-median slots", () => {
    const keyboard = loadKeyboard(Layout.ZH_SP);
    const model = makeFullAlphabetZhModel(keyboard.layout.language);
    const settings = new Settings(); // zhTargetSpeed = 125 CPM -> 480ms target
    const allLetters = [
      ...model.letters,
      ...model.letters.flatMap((l) => [
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "initial"), 0.01),
        new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "final"), 0.01),
      ]),
    ];
    const faker = new ResultFaker({ letters: allLetters });
    const pInitCp = encodeShuangpinSlotCodePoint(
      "p".codePointAt(0)!,
      "initial",
    );
    const cInitCp = encodeShuangpinSlotCodePoint(
      "c".codePointAt(0)!,
      "initial",
    );
    const fFinCp = encodeShuangpinSlotCodePoint("f".codePointAt(0)!, "final");
    const yInitCp = encodeShuangpinSlotCodePoint(
      "y".codePointAt(0)!,
      "initial",
    );
    const tFinCp = encodeShuangpinSlotCodePoint("t".codePointAt(0)!, "final");

    // --- Phase 1: Passed keys unlock immediately (and never regress when slowed);
    // among unpassed keys, ONLY the single slowest one (initial 'p' at 900ms) unlocks and stays sticky.
    const makeAllSlotResult = (
      overrides: Readonly<Record<number, number>>,
      defaultTime = 200,
    ) =>
      faker.nextResult({
        layout: Layout.ZH_SP,
        textType: TextType.KEYTRACE,
        histogram: new Histogram(
          allLetters
            .filter((l) => l.codePoint >= 0xe100)
            .map((l) => ({
              codePoint: l.codePoint,
              hitCount: 20,
              missCount: 0,
              timeToType: overrides[l.codePoint] ?? defaultTime,
            })),
        ),
      });

    // Initial 'y' passed earlier (200ms) then slowed down (620ms) -> bestConfidence >= 1, MUST stay unlocked!
    // Unpassed keys: pInit=900ms (slowest), cInit=720ms, fFin=650ms.
    const rFast = makeAllSlotResult({
      [pInitCp]: 900,
      [cInitCp]: 720,
      [fFinCp]: 650,
    });
    const rSlowY = makeAllSlotResult({
      [yInitCp]: 620,
      [pInitCp]: 900,
      [cInitCp]: 720,
      [fFinCp]: 650,
    });
    const phase1Lesson = new GuidedLesson(settings, keyboard, model, [
      "piji",
      "yiji",
    ]);
    phase1Lesson.update(makeKeyStatsMap(allLetters, [rFast, rSlowY]));
    const rs1 = phase1Lesson.shuangpinRoleState!;
    // 'y' never regresses to locked even though current speed dropped.
    equal(rs1.initialLessonKeys.find(yInitCp)?.isIncluded, true);
    // Slowest unpassed 'p' unlocks and is focused; 'c' and 'f' remain locked.
    equal(rs1.initialLessonKeys.find(pInitCp)?.isIncluded, true);
    equal(rs1.initialLessonKeys.find(cInitCp)?.isIncluded, false);
    equal(rs1.finalLessonKeys.find(fFinCp)?.isIncluded, false);
    equal(rs1.focusedRole?.slotCodePoint, pInitCp);

    // Sticky: if 'p' improves partway (still > 480ms target), it stays unlocked & focused over 'c'.
    const rPPartway = makeAllSlotResult({
      [yInitCp]: 620,
      [pInitCp]: 600,
      [cInitCp]: 720,
      [fFinCp]: 650,
    });
    phase1Lesson.update(makeKeyStatsMap(allLetters, [rPPartway]));
    equal(phase1Lesson.shuangpinRoleState?.focusedRole?.slotCodePoint, pInitCp);

    // --- Phase 2: Once ALL slots have ever passed (all unlocked):
    // Under auto review, a sustained regression below target pulls the slowest regressed
    // slot back into focus; under reviewMode="none", all slots stay in free weighted practice.
    const rAllPassedOnce = makeAllSlotResult({}, 200);
    // Repeat slow results so EMA drops yInit and fFin below 480ms target (yInit slower than fFin).
    const rDip = makeAllSlotResult({ [yInitCp]: 900, [fFinCp]: 700 }, 200);
    const phase2History = [
      rAllPassedOnce,
      ...Array.from({ length: 15 }, () => rDip),
    ];
    const autoSettings = settings.set(lessonProps.guided.reviewMode, "auto");
    const phase2AutoLesson = new GuidedLesson(autoSettings, keyboard, model, [
      "yiji",
      "jifi",
    ]);
    phase2AutoLesson.update(makeKeyStatsMap(allLetters, phase2History));
    const rs2 = phase2AutoLesson.shuangpinRoleState!;
    equal(rs2.initialLessonKeys.findExcludedKeys().length, 0);
    equal(rs2.finalLessonKeys.findExcludedKeys().length, 0);
    equal(rs2.focusedRole?.slotCodePoint, yInitCp);

    const noneSettings = settings.set(lessonProps.guided.reviewMode, "none");
    const phase2NoneLesson = new GuidedLesson(noneSettings, keyboard, model, [
      "yiji",
      "jifi",
    ]);
    phase2NoneLesson.update(makeKeyStatsMap(allLetters, phase2History));
    equal(phase2NoneLesson.shuangpinRoleState?.focusedRole, null);

    // --- Phase 3: When ALL slots currently exceed target (<= 480ms), release single-key
    // focus (focusedRole = null) and enter weighted free practice across the full pool
    // instead of chasing the median on a single locked key.
    const rAllAboveTarget = makeAllSlotResult(
      { [pInitCp]: 380, [tFinCp]: 320 },
      220,
    );
    const phase3Lesson = new GuidedLesson(settings, keyboard, model, [
      "piji",
      "jiti",
      "baba",
      "didi",
    ]);
    const phase3Keys = phase3Lesson.update(
      makeKeyStatsMap(allLetters, [rAllAboveTarget]),
    );
    equal(phase3Lesson.shuangpinRoleState?.focusedRole, null);
    equal(phase3Keys.findFocusedKey(), null);
    // Free practice includes words without p/t while still sampling all unlocked words.
    const generated = String(phase3Lesson.generate(phase3Keys, LCG(42))).split(
      " ",
    );
    isTrue(generated.includes("baba") || generated.includes("didi"));
    isTrue(generated.includes("piji"));
  });

  it("persists Shuangpin sticky role focus in localStorage across GuidedLesson recreations", () => {
    const store = new Map<string, string>();
    const prevDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      "localStorage",
    );
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });
    try {
      const keyboard = loadKeyboard(Layout.ZH_SP);
      const model = makeFullAlphabetZhModel(keyboard.layout.language);
      const settings = new Settings();
      const allLetters = [
        ...model.letters,
        ...model.letters.flatMap((l) => [
          new Letter(
            encodeShuangpinSlotCodePoint(l.codePoint, "initial"),
            0.01,
          ),
          new Letter(encodeShuangpinSlotCodePoint(l.codePoint, "final"), 0.01),
        ]),
      ];
      const faker = new ResultFaker({ letters: allLetters });
      const cInitCp = encodeShuangpinSlotCodePoint(
        "c".codePointAt(0)!,
        "initial",
      );
      const pInitCp = encodeShuangpinSlotCodePoint(
        "p".codePointAt(0)!,
        "initial",
      );
      const makeResult = (cTime: number, pTime: number) =>
        faker.nextResult({
          layout: Layout.ZH_SP,
          textType: TextType.KEYTRACE,
          histogram: new Histogram(
            allLetters
              .filter((l) => l.codePoint >= 0xe100)
              .map((l) => ({
                codePoint: l.codePoint,
                hitCount: 20,
                missCount: 0,
                timeToType:
                  l.codePoint === cInitCp
                    ? cTime
                    : l.codePoint === pInitCp
                      ? pTime
                      : 200,
              })),
          ),
        });

      // Session 1: initial 'c' (900ms) is slowest -> unlocked & focused, persisted to localStorage.
      const lesson1 = new GuidedLesson(settings, keyboard, model, [
        "ciji",
        "piji",
      ]);
      lesson1.update(makeKeyStatsMap(allLetters, [makeResult(900, 800)]));
      equal(lesson1.shuangpinRoleState?.focusedRole?.slotCodePoint, cInitCp);
      equal(store.get("keybr.stickyRoleFocus.zh-sp"), String(cInitCp));

      // Session 2 (page reload / settings toggle): 'c' improved partway to 680ms (still < target 480ms),
      // while 'p' is slower at 800ms -> new GuidedLesson instance MUST keep 'c' unlocked & focused!
      const lesson2 = new GuidedLesson(settings, keyboard, model, [
        "ciji",
        "piji",
      ]);
      lesson2.update(makeKeyStatsMap(allLetters, [makeResult(680, 800)]));
      equal(
        lesson2.shuangpinRoleState?.initialLessonKeys.find(cInitCp)?.isIncluded,
        true,
      );
      equal(lesson2.shuangpinRoleState?.focusedRole?.slotCodePoint, cInitCp);

      // Once 'c' passes target (200ms <= 480ms), 'c' stays permanently unlocked and focus moves to 'p'.
      lesson2.update(makeKeyStatsMap(allLetters, [makeResult(200, 800)]));
      equal(
        lesson2.shuangpinRoleState?.initialLessonKeys.find(cInitCp)?.isIncluded,
        true,
      );
      equal(lesson2.shuangpinRoleState?.focusedRole?.slotCodePoint, pInitCp);
      equal(store.get("keybr.stickyRoleFocus.zh-sp"), String(pInitCp));
    } finally {
      if (prevDescriptor != null) {
        Object.defineProperty(globalThis, "localStorage", prevDescriptor);
      } else {
        delete (globalThis as { localStorage?: unknown }).localStorage;
      }
    }
  });
});
