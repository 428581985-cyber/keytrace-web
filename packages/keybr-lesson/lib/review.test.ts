import { describe, it } from "node:test";
import {
  encodeShuangpinSlotCodePoint,
  getShuangpinRoleSlots,
  Layout,
  loadKeyboard,
} from "@keybr/keyboard";
import { FakePhoneticModel, Letter } from "@keybr/phonetic-model";
import {
  type KeySample,
  makeKeyStatsMap,
  ResultFaker,
  TextType,
} from "@keybr/result";
import { Settings } from "@keybr/settings";
import { Histogram } from "@keybr/textinput";
import { equal, isFalse, isTrue } from "rich-assert";
import { GuidedLesson } from "./guided.ts";
import { LessonType } from "./lessontype.ts";
import { MarkdownLesson } from "./markdown.ts";
import {
  applyReviewMode,
  hasConsecutiveSpeedDrop,
  needsAutoReview,
  resolveReviewMode,
  resolveReviewThreshold,
} from "./review.ts";
import { lessonProps } from "./settings.ts";

function makeSamples(filteredTimes: readonly number[]): KeySample[] {
  return filteredTimes.map((t, index) => ({
    index,
    timeStamp: 1_700_000_000_000 + index * 60_000,
    hitCount: 5,
    missCount: 0,
    timeToType: t,
    filteredTimeToType: t,
  }));
}

function makeFakeLessonKey(filteredTimes: readonly number[], targetMs = 480) {
  const samples = makeSamples(filteredTimes);
  const last = filteredTimes[filteredTimes.length - 1];
  const best = Math.min(...filteredTimes);
  return {
    samples,
    timeToType: last,
    confidence: targetMs / last,
    bestConfidence: targetMs / best,
  };
}

describe("review mode resolution & consecutive drop detection", () => {
  it("defaults to none and stays backward-compatible with legacy recoverKeys", () => {
    const def = new Settings();
    equal(resolveReviewMode(def), "none");

    const legacyOn = new Settings().set(lessonProps.guided.recoverKeys, true);
    equal(resolveReviewMode(legacyOn), "strict");

    const auto = applyReviewMode(new Settings(), "auto");
    equal(resolveReviewMode(auto), "auto");
    equal(auto.get(lessonProps.guided.recoverKeys), false);

    const strict = applyReviewMode(new Settings(), "strict");
    equal(resolveReviewMode(strict), "strict");
    equal(strict.get(lessonProps.guided.recoverKeys), true);

    const backToNone = applyReviewMode(strict, "none");
    equal(resolveReviewMode(backToNone), "none");
    equal(backToNone.get(lessonProps.guided.recoverKeys), false);
  });

  it("enforces dual-threshold hysteresis (default 80% trigger / 100% exit) and custom thresholds", () => {
    // Target = 480ms -> 80% trigger threshold = 600ms (480 / 0.8).
    // 1) Normal dip staying inside 80%..100% band (480..600ms) even across 3 drops: does NOT trigger.
    const mildDip = makeFakeLessonKey([400, 460, 510, 560], 480);
    isTrue(hasConsecutiveSpeedDrop(mildDip));
    isFalse(needsAutoReview(mildDip, 0.8));

    // Same dip triggers if user raises custom threshold to 90% (480 / 0.9 = 533ms).
    isTrue(needsAutoReview(mildDip, 0.9));
    // Stays ignored if user lowers custom threshold to 70% (480 / 0.7 = 686ms).
    isFalse(needsAutoReview(mildDip, 0.7));

    // 2) 3 consecutive drops crossing below 80% (> 600ms): triggers auto-review.
    const dropped = makeFakeLessonKey([420, 490, 560, 640], 480);
    isTrue(needsAutoReview(dropped, 0.8));

    // 3) Improves back into 80%..100% band (540ms) but still < 100% target (480ms): holds review until 100%!
    const recovering = makeFakeLessonKey([420, 490, 560, 640, 540], 480);
    isFalse(hasConsecutiveSpeedDrop(recovering));
    isTrue(needsAutoReview(recovering, 0.8));

    // 4) Recovers to >= 100% target (470ms <= 480ms): exits review immediately.
    const recovered = makeFakeLessonKey([420, 490, 560, 640, 540, 470], 480);
    isFalse(needsAutoReview(recovered, 0.8));

    // 5) Single isolated slip after recovery (630ms): old streak is cleared, does NOT false-trigger.
    const singleSlipAfterRecovery = makeFakeLessonKey(
      [420, 490, 560, 640, 540, 470, 630],
      480,
    );
    isFalse(needsAutoReview(singleSlipAfterRecovery, 0.8));

    // 6) Prolonged stall (3 consecutive rounds stuck below 80% without strict monotonic drops): triggers review.
    const stalled = makeFakeLessonKey([420, 650, 630, 640], 480);
    isFalse(hasConsecutiveSpeedDrop(stalled));
    isTrue(needsAutoReview(stalled, 0.8));

    // Default reviewThreshold is 0.8 (80%).
    equal(resolveReviewThreshold(new Settings()), 0.8);
  });
});

describe("Shuangpin (zh-sp-sd) reviewMode integration", () => {
  const layout = Layout.ZH_SP_SD;
  const keyboard = loadKeyboard(layout);
  const slots = getShuangpinRoleSlots("zh-sp-sd");
  const allAsciiLetters = [
    ...new Map(
      slots.map((s) => [
        s.asciiCodePoint,
        new Letter(s.asciiCodePoint, 1 / 26, s.key.toUpperCase()),
      ]),
    ).values(),
  ];

  const zhWords = [
    "de",
    "le",
    "ge",
    "he",
    "me",
    "ne",
    "bu",
    "ji",
    "qi",
    "xi",
    "zi",
    "ci",
    "si",
    "ri",
    "fa",
    "ta",
    "ka",
    "pa",
    "wa",
    "ya",
    "uo",
    "vy",
    "ou",
    "ai",
  ];
  const sharedModel = new FakePhoneticModel(zhWords);
  Object.defineProperty(sharedModel, "language", { value: layout.language });
  const sharedPhysicalLetters = sharedModel.letters;

  function buildShuangpinLesson(settings: Settings) {
    return new GuidedLesson(settings, keyboard, sharedModel, zhWords);
  }

  function buildShuangpinSeries({
    targetSlotCp,
    targetTimes,
    otherInitialsPassed,
    otherFinalsPassed,
  }: {
    readonly targetSlotCp: number;
    readonly targetTimes: readonly number[];
    readonly otherInitialsPassed: readonly number[];
    readonly otherFinalsPassed: readonly number[];
  }) {
    const roleLetters = slots.map(
      (s) => new Letter(s.slotCodePoint, 1 / slots.length, s.key.toUpperCase()),
    );
    const faker = new ResultFaker({
      letters: roleLetters,
      layout,
      textType: TextType.GENERATED,
    });
    const results = [];
    for (let i = 0; i < targetTimes.length; i++) {
      const entries = [
        {
          codePoint: targetSlotCp,
          hitCount: 6,
          missCount: 0,
          timeToType: targetTimes[i],
        },
        ...otherInitialsPassed.map((codePoint) => ({
          codePoint,
          hitCount: 6,
          missCount: 0,
          timeToType: 220,
        })),
        ...otherFinalsPassed.map((codePoint) => ({
          codePoint,
          hitCount: 6,
          missCount: 0,
          timeToType: 220,
        })),
      ];
      results.push(
        faker.nextResult({
          timeStamp: 1_700_000_000_000 + i * 60_000,
          histogram: new Histogram(entries),
        }),
      );
    }
    return makeKeyStatsMap(sharedPhysicalLetters, results, {
      fastWarmup: true,
    });
  }

  it("fixes recoverKeys=true (strict) in Shuangpin: reviews regressed unlocked role instead of unlocking new role", () => {
    // Get initial 6 initials & 6 finals by updating with empty stats first.
    const probeLesson = buildShuangpinLesson(new Settings());
    probeLesson.update(makeKeyStatsMap(sharedPhysicalLetters, []), {
      persistFocus: false,
    });
    const baseInitials = probeLesson
      .shuangpinRoleState!.initialLessonKeys.findIncludedKeys()
      .map((k) => k.letter.codePoint);
    const baseFinals = probeLesson
      .shuangpinRoleState!.finalLessonKeys.findIncludedKeys()
      .map((k) => k.letter.codePoint);
    equal(baseInitials.length, 6);
    equal(baseFinals.length, 6);

    const regressedCp = baseInitials[0];
    // Target speed for ZH default is 125 cpm -> 480ms.
    // First 2 rounds fast (220ms -> everPassed), then 1 slow round pushing filtered time > 480ms.
    const stats = buildShuangpinSeries({
      targetSlotCp: regressedCp,
      targetTimes: [220, 220, 2200],
      otherInitialsPassed: baseInitials.slice(1),
      otherFinalsPassed: baseFinals,
    });

    // Under default ("none"): unlocks a 7th role because all base 12 have everPassed.
    const noneLesson = buildShuangpinLesson(new Settings());
    noneLesson.update(stats, { persistFocus: false });
    const noneIncludedCount =
      noneLesson.shuangpinRoleState!.roleLessonKeys.findIncludedKeys().length;
    equal(noneIncludedCount, 13);

    // Under legacy recoverKeys=true ("strict"): pauses unlocking (stays at 12) and focuses regressedCp!
    const strictLesson = buildShuangpinLesson(
      new Settings().set(lessonProps.guided.recoverKeys, true),
    );
    strictLesson.update(stats, { persistFocus: false });
    const strictState = strictLesson.shuangpinRoleState!;
    equal(strictState.roleLessonKeys.findIncludedKeys().length, 12);
    equal(strictState.focusedRole?.slotCodePoint, regressedCp);

    // Under "auto" with only a SINGLE slow round (not 3 consecutive drops): does NOT pause unlocking.
    const autoSingleDropLesson = buildShuangpinLesson(
      applyReviewMode(new Settings(), "auto"),
    );
    autoSingleDropLesson.update(stats, { persistFocus: false });
    equal(
      autoSingleDropLesson.shuangpinRoleState!.roleLessonKeys.findIncludedKeys()
        .length,
      13,
    );
  });

  it("triggers auto-review in Shuangpin when an unlocked role drops speed 3 consecutive times below target", () => {
    const probeLesson = buildShuangpinLesson(new Settings());
    probeLesson.update(makeKeyStatsMap(sharedPhysicalLetters, []), {
      persistFocus: false,
    });
    const baseInitials = probeLesson
      .shuangpinRoleState!.initialLessonKeys.findIncludedKeys()
      .map((k) => k.letter.codePoint);
    const baseFinals = probeLesson
      .shuangpinRoleState!.finalLessonKeys.findIncludedKeys()
      .map((k) => k.letter.codePoint);

    const regressedCp = baseFinals[0];
    // Fast start (everPassed), then 3 consecutive slower rounds pulling filteredTimeToType past 80% trigger (600ms).
    const stats = buildShuangpinSeries({
      targetSlotCp: regressedCp,
      targetTimes: [240, 240, 900, 1600, 2600],
      otherInitialsPassed: baseInitials,
      otherFinalsPassed: baseFinals.slice(1),
    });

    const autoLesson = buildShuangpinLesson(
      applyReviewMode(new Settings(), "auto"),
    );
    autoLesson.update(stats, { persistFocus: false });
    const autoState = autoLesson.shuangpinRoleState!;
    equal(autoState.roleLessonKeys.findIncludedKeys().length, 12);
    equal(autoState.focusedRole?.slotCodePoint, regressedCp);

    // Verify the exact same regressed slot codePoint is valid in zh-sp-sd.
    isTrue(
      encodeShuangpinSlotCodePoint(
        autoState.focusedRole!.asciiCodePoint,
        autoState.focusedRole!.role,
      ) === regressedCp,
    );
  });
});

describe("Markdown progressive mode shares unified reviewMode logic", () => {
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel();

  function buildMdStats(firstSymTimes: readonly number[], otherBaseTime = 200) {
    const faker = new ResultFaker({
      letters: Letter.markdown,
      textType: TextType.MARKDOWN,
    });
    const results = [];
    for (let i = 0; i < firstSymTimes.length; i++) {
      const entries = [
        {
          codePoint: Letter.markdown[0].codePoint,
          hitCount: 5,
          missCount: 0,
          timeToType: firstSymTimes[i],
        },
        ...[1, 2, 3].map((j) => ({
          codePoint: Letter.markdown[j].codePoint,
          hitCount: 5,
          missCount: 0,
          timeToType: otherBaseTime,
        })),
      ];
      results.push(
        faker.nextResult({
          timeStamp: 1_700_000_000_000 + i * 60_000,
          histogram: new Histogram(entries),
        }),
      );
    }
    return makeKeyStatsMap(Letter.markdown, results, { fastWarmup: true });
  }

  it("respects none / auto / strict review modes in Markdown progressive unlock", () => {
    // Markdown default targetSpeed is 100 cpm -> 600ms; 80% trigger threshold -> 750ms.
    // Base 4 symbols all pass early; symbol[0] then slows down 3 consecutive times past 750ms.
    const stats = buildMdStats([260, 260, 1100, 1900, 3200]);

    const noneSettings = new Settings()
      .set(lessonProps.type, LessonType.MARKDOWN)
      .set(lessonProps.markdown.progressive, true);
    const noneKeys = new MarkdownLesson(noneSettings, keyboard, model).update(
      stats,
    );
    // Unlocks 5th symbol under "none".
    equal(noneKeys.findIncludedKeys().length, 5);
    equal(
      noneKeys.findFocusedKey()?.letter.codePoint,
      Letter.markdown[4].codePoint,
    );

    // Under "auto": pauses unlocking at 4 symbols and focuses symbol[0] for review.
    const autoSettings = applyReviewMode(noneSettings, "auto");
    const autoKeys = new MarkdownLesson(autoSettings, keyboard, model).update(
      stats,
    );
    equal(autoKeys.findIncludedKeys().length, 4);
    equal(
      autoKeys.findFocusedKey()?.letter.codePoint,
      Letter.markdown[0].codePoint,
    );

    // Under "strict" with a single drop: also pauses at 4 and focuses symbol[0].
    const singleDropStats = buildMdStats([260, 260, 2600]);
    const strictSettings = applyReviewMode(noneSettings, "strict");
    const strictKeys = new MarkdownLesson(
      strictSettings,
      keyboard,
      model,
    ).update(singleDropStats);
    equal(strictKeys.findIncludedKeys().length, 4);
    equal(
      strictKeys.findFocusedKey()?.letter.codePoint,
      Letter.markdown[0].codePoint,
    );

    // Under "auto" with only a single drop: unlocks 5th symbol without false trigger.
    const autoSingleKeys = new MarkdownLesson(
      autoSettings,
      keyboard,
      model,
    ).update(singleDropStats);
    equal(autoSingleKeys.findIncludedKeys().length, 5);
  });
});
