import { test } from "node:test";
import { Layout, loadKeyboard, type ZhSchemeId } from "@keybr/keyboard";
import { FakePhoneticModel, Letter } from "@keybr/phonetic-model";
import { LCG } from "@keybr/rand";
import { makeKeyStatsMap, ResultFaker, TextType } from "@keybr/result";
import { Settings } from "@keybr/settings";
import { equal, isTrue } from "rich-assert";
import { GuidedLesson } from "./guided.ts";
import { lessonProps } from "./settings.ts";
import {
  orderZhLetters,
  ZH_CURRICULUM_ORDER,
  ZH_KEYBOARD_ORDER,
} from "./zh-curriculum.ts";

const SCHEMES: readonly {
  readonly id: ZhSchemeId;
  readonly layout: Layout;
  readonly usesSemicolon: boolean;
}[] = [
  { id: "zh-sp", layout: Layout.ZH_SP, usesSemicolon: false },
  { id: "zh-sp-zrm", layout: Layout.ZH_SP_ZRM, usesSemicolon: false },
  { id: "zh-sp-ms", layout: Layout.ZH_SP_MS, usesSemicolon: true },
  { id: "zh-sp-sg", layout: Layout.ZH_SP_SG, usesSemicolon: true },
  { id: "zh-sp-sd", layout: Layout.ZH_SP_SD, usesSemicolon: false },
  { id: "zh-sp-abc", layout: Layout.ZH_SP_ABC, usesSemicolon: false },
  { id: "zh-sp-zg", layout: Layout.ZH_SP_ZG, usesSemicolon: true },
  { id: "zh-sp-jj", layout: Layout.ZH_SP_JJ, usesSemicolon: false },
  { id: "zh-sp-custom", layout: Layout.ZH_SP_CUSTOM, usesSemicolon: false },
  { id: "zh-qp", layout: Layout.ZH_QP, usesSemicolon: false },
];

test("ZH curriculum orders are exact permutations of each scheme alphabet", () => {
  for (const { id, usesSemicolon } of SCHEMES) {
    const expected = usesSemicolon
      ? "abcdefghijklmnopqrstuvwxyz;"
      : "abcdefghijklmnopqrstuvwxyz";
    for (const seq of [ZH_CURRICULUM_ORDER[id], ZH_KEYBOARD_ORDER[id]]) {
      equal(seq.length, expected.length);
      equal([...seq].sort().join(""), [...expected].sort().join(""));
    }
  }
});

test("orderZhLetters follows scheme order and places semicolon at stage 24 for MS/SG", () => {
  const letters = [..."abcdefghijklmnopqrstuvwxyz;"].map(
    (ch) => new Letter(ch.codePointAt(0)!, ch === ";" ? 0.025 : 0, ch),
  );

  const msOrder = orderZhLetters(Layout.ZH_SP_MS, letters, false)
    .map((l) => String.fromCodePoint(l.codePoint))
    .join("");
  equal(msOrder, ZH_CURRICULUM_ORDER["zh-sp-ms"]);
  equal(msOrder.indexOf(";"), 23); // 24th key (0-indexed 23), never #1

  const qpOrder = orderZhLetters(
    Layout.ZH_QP,
    letters.filter((l) => l.codePoint !== 0x003b),
    false,
  )
    .map((l) => String.fromCodePoint(l.codePoint))
    .join("");
  equal(qpOrder, ZH_CURRICULUM_ORDER["zh-qp"]);

  const qpKbOrder = orderZhLetters(
    Layout.ZH_QP,
    letters.filter((l) => l.codePoint !== 0x003b),
    true,
  )
    .map((l) => String.fromCodePoint(l.codePoint))
    .join("");
  equal(qpKbOrder, ZH_KEYBOARD_ORDER["zh-qp"]);
});

test("GuidedLesson attaches zhAlts for Shuangpin & Quanpin when zhPolyphoneTolerance is enabled", () => {
  const spLayout = Layout.ZH_SP;
  const spKeyboard = loadKeyboard(spLayout);
  const spModel = new FakePhoneticModel(["gsbukemo"]);
  Object.defineProperty(spModel, "language", { value: spLayout.language });

  const spStrict = new GuidedLesson(
    new Settings()
      .set(lessonProps.idioms, 1)
      .set(lessonProps.guided.alphabetSize, 1),
    spKeyboard,
    spModel,
    ["gsbukemo"],
  );
  const spStrictText = spStrict.generate(
    spStrict.update(makeKeyStatsMap(spStrict.letters, [])),
    LCG(1),
  );
  equal(typeof spStrictText, "string");

  const spTol = new GuidedLesson(
    new Settings()
      .set(lessonProps.idioms, 1)
      .set(lessonProps.guided.alphabetSize, 1)
      .set(lessonProps.customText.zhPolyphoneTolerance, true),
    spKeyboard,
    spModel,
    ["gsbukemo"],
  );
  const spTolText = spTol.generate(
    spTol.update(makeKeyStatsMap(spTol.letters, [])),
    LCG(1),
  );
  isTrue(Array.isArray(spTolText));
  const spSpans = (spTolText as readonly unknown[]).filter(
    (
      x,
    ): x is {
      readonly text: string;
      readonly zhHanzi?: string;
      readonly zhAlts?: readonly string[];
    } => typeof x === "object" && x != null,
  );
  const moSpan = spSpans.find((s) => s.zhHanzi === "没");
  isTrue(moSpan != null);
  equal(moSpan!.text, "mo");
  isTrue((moSpan!.zhAlts ?? []).includes("mw"));

  const allLetters = [..."abcdefghijklmnopqrstuvwxyz"].map(
    (ch) => new Letter(ch.codePointAt(0)!, 1 / 26, ch.toUpperCase()),
  );
  const qpLayout = Layout.ZH_QP;
  const qpKeyboard = loadKeyboard(qpLayout);
  const qpModel = new FakePhoneticModel(["yizhenjianxue"]);
  Object.defineProperty(qpModel, "language", { value: qpLayout.language });
  Object.defineProperty(qpModel, "letters", { value: allLetters });
  const qpTol = new GuidedLesson(
    new Settings()
      .set(lessonProps.idioms, 1)
      .set(lessonProps.guided.alphabetSize, 1)
      .set(lessonProps.customText.zhPolyphoneTolerance, true),
    qpKeyboard,
    qpModel,
    ["yizhenjianxue"],
  );
  const qpFaker = new ResultFaker({
    letters: qpTol.letters,
    layout: qpLayout,
    textType: TextType.GENERATED,
  });
  const qpStats = makeKeyStatsMap(qpTol.letters, [
    qpFaker.nextResult(
      qpTol.letters.map((l) => ({
        codePoint: l.codePoint,
        hitCount: 10,
        missCount: 0,
        timeToType: 150,
      })),
    ),
    qpFaker.nextResult(
      qpTol.letters.map((l) => ({
        codePoint: l.codePoint,
        hitCount: 10,
        missCount: 0,
        timeToType: 150,
      })),
    ),
  ]);
  const qpTolText = qpTol.generate(qpTol.update(qpStats), LCG(1));
  isTrue(Array.isArray(qpTolText));
  const qpSpans = (qpTolText as readonly unknown[]).filter(
    (
      x,
    ): x is {
      readonly text: string;
      readonly zhHanzi?: string;
      readonly zhAlts?: readonly string[];
    } => typeof x === "object" && x != null,
  );
  const xueSpan = qpSpans.find((s) => s.zhHanzi === "血");
  isTrue(xueSpan != null);
  equal(xueSpan!.text, "xue");
  isTrue((xueSpan!.zhAlts ?? []).includes("xie"));
});
