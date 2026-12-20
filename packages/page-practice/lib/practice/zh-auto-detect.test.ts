import { deepEqual, equal, ok } from "node:assert/strict";
import test from "node:test";
import { Layout } from "@keybr/keyboard";
import { Settings } from "@keybr/settings";
import { splitStyledText, textInputProps } from "@keybr/textinput";
import {
  dismissFuzzyPair,
  dismissImeSuggestion,
  ZhAutoDetector,
} from "./zh-auto-detect.ts";

test("detects Shuangpin input while in Quanpin mode and respects permanent ignore", () => {
  window.localStorage.clear();
  const detector = new ZhAutoDetector();
  const settings = new Settings();
  // Quanpin words: cheng (ch->i), nong (ong->s), huang (uang->l in xiaohe)
  const chars = splitStyledText([{ text: "cheng nong huang" }]);

  equal(
    detector.observeMismatch({
      layout: Layout.ZH_QP,
      chars,
      pos: 0, // 'c' of cheng -> typed 'i' (ch in xiaohe/zrm/ms/sg)
      typedCodePoint: "i".codePointAt(0)!,
      settings,
    }),
    null,
  );
  equal(
    detector.observeMismatch({
      layout: Layout.ZH_QP,
      chars,
      pos: 7, // 'o' of nong -> typed 's' (ong in xiaohe/zrm/ms/sg)
      typedCodePoint: "s".codePointAt(0)!,
      settings,
    }),
    null,
  );
  const suggestion = detector.observeMismatch({
    layout: Layout.ZH_QP,
    chars,
    pos: 12, // 'u' of huang -> typed 'l' (uang in xiaohe)
    typedCodePoint: "l".codePointAt(0)!,
    settings,
  });
  ok(suggestion != null);
  deepEqual(suggestion, { kind: "shuangpin", recommendedSchemeId: "zh-sp" });

  // Once dismissed, never suggests again.
  dismissImeSuggestion();
  const afterDismiss = new ZhAutoDetector();
  for (let i = 0; i < 4; i++) {
    equal(
      afterDismiss.observeMismatch({
        layout: Layout.ZH_QP,
        chars,
        pos: 0,
        typedCodePoint: "i".codePointAt(0)!,
        settings,
      }),
      null,
    );
  }
});

test("detects fuzzy-pinyin confusion in Shuangpin mode and respects permanent ignore", () => {
  window.localStorage.clear();
  const detector = new ZhAutoDetector();
  const settings = new Settings();
  // Shuangpin word: "if" (cheng: i=ch, f=en) -> user types 'c' at pos 0 instead of 'i'
  const chars = splitStyledText([{ text: "if if if" }]);

  equal(
    detector.observeMismatch({
      layout: Layout.ZH_SP,
      chars,
      pos: 0,
      typedCodePoint: "c".codePointAt(0)!,
      settings,
    }),
    null,
  );
  equal(
    detector.observeMismatch({
      layout: Layout.ZH_SP,
      chars,
      pos: 3,
      typedCodePoint: "c".codePointAt(0)!,
      settings,
    }),
    null,
  );
  const fuzzy = detector.observeMismatch({
    layout: Layout.ZH_SP,
    chars,
    pos: 6,
    typedCodePoint: "c".codePointAt(0)!,
    settings,
  });
  ok(fuzzy != null);
  equal(fuzzy.kind, "fuzzy");
  if (fuzzy.kind === "fuzzy") {
    equal(fuzzy.pair.id, "chC");
    equal(fuzzy.pair.prop, textInputProps.fuzzy.chC);
  }

  // After ignoring chC, never prompts for chC again.
  dismissFuzzyPair("chC");
  const d2 = new ZhAutoDetector();
  for (const pos of [0, 3, 6]) {
    equal(
      d2.observeMismatch({
        layout: Layout.ZH_SP,
        chars,
        pos,
        typedCodePoint: "c".codePointAt(0)!,
        settings,
      }),
      null,
    );
  }
});
