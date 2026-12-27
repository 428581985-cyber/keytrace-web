import { test } from "node:test";
import { Syntax } from "@keybr/code";
import { keyboardProps, Layout, resolveZhScheme } from "@keybr/keyboard";
import { lessonProps, LessonType } from "@keybr/lesson";
import { Settings } from "@keybr/settings";
import { equal } from "rich-assert";
import { applyUrlModeEntry } from "./url-mode-entry.ts";

test("applyUrlModeEntry switches to specific Shuangpin scheme via mode+scheme", () => {
  const initial = new Settings();
  const res = applyUrlModeEntry(initial, "?mode=shuangpin&scheme=shoudao");
  equal(res.changed, true);
  equal(res.hadParams, true);
  equal(res.cleanSearch, "");
  equal(resolveZhScheme(res.settings), Layout.ZH_SP_SD);
  equal(res.settings.get(keyboardProps.layout), Layout.ZH_SP_SD);
});

test("applyUrlModeEntry supports bare ?scheme=xiaohe and preserves unrelated params", () => {
  const initial = new Settings().set(lessonProps.type, LessonType.CODE);
  const res = applyUrlModeEntry(initial, "?scheme=xiaohe&foo=bar");
  equal(res.changed, true);
  equal(res.cleanSearch, "?foo=bar");
  equal(resolveZhScheme(res.settings), Layout.ZH_SP);
  equal(res.settings.get(lessonProps.type), LessonType.GUIDED);
});

test("applyUrlModeEntry switches to Quanpin on ?mode=quanpin", () => {
  const initial = new Settings()
    .set(keyboardProps.zhScheme, Layout.ZH_SP)
    .set(keyboardProps.layout, Layout.ZH_SP);
  const res = applyUrlModeEntry(initial, "?mode=quanpin");
  equal(res.changed, true);
  equal(resolveZhScheme(res.settings), Layout.ZH_QP);
  equal(res.settings.get(keyboardProps.layout), Layout.ZH_QP);
});

test("applyUrlModeEntry ?mode=shuangpin upgrades Quanpin to Xiaohe but keeps existing Shuangpin", () => {
  const fromQuanpin = new Settings()
    .set(keyboardProps.zhScheme, Layout.ZH_QP)
    .set(keyboardProps.layout, Layout.ZH_QP);
  const r1 = applyUrlModeEntry(fromQuanpin, "?mode=shuangpin");
  equal(resolveZhScheme(r1.settings), Layout.ZH_SP);

  const fromZrm = new Settings()
    .set(keyboardProps.zhScheme, Layout.ZH_SP_ZRM)
    .set(keyboardProps.layout, Layout.ZH_SP_ZRM);
  const r2 = applyUrlModeEntry(fromZrm, "?mode=shuangpin");
  equal(resolveZhScheme(r2.settings), Layout.ZH_SP_ZRM);
});

test("applyUrlModeEntry switches to English, Numbers, and Code with optional lang", () => {
  const base = new Settings();

  const enRes = applyUrlModeEntry(base, "?mode=en");
  equal(enRes.settings.get(keyboardProps.layout), Layout.EN_US);

  const numRes = applyUrlModeEntry(base, "?mode=numbers");
  equal(numRes.settings.get(lessonProps.type), LessonType.NUMBERS);

  const codeRes = applyUrlModeEntry(base, "?mode=code&lang=python");
  equal(codeRes.settings.get(lessonProps.type), LessonType.CODE);
  equal(codeRes.settings.get(lessonProps.code.syntax), Syntax.PYTHON);
  equal(codeRes.settings.get(lessonProps.code.syntaxChosen), true);
});

test("applyUrlModeEntry ignores empty or invalid parameters cleanly", () => {
  const base = new Settings();
  const r1 = applyUrlModeEntry(base, "");
  equal(r1.changed, false);
  equal(r1.hadParams, false);

  const r2 = applyUrlModeEntry(base, "?mode=unknown&foo=1");
  equal(r2.changed, false);
  equal(r2.hadParams, true);
  equal(r2.cleanSearch, "?foo=1");
});
