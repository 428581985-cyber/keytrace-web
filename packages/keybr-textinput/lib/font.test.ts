import { test } from "node:test";
import { Language } from "@keybr/keyboard";
import { equal, isNotNull, isTrue } from "rich-assert";
import { Font } from "./font.ts";

test("select fonts for each language", () => {
  for (const language of Language.ALL) {
    const fonts = Font.select(language);
    isTrue(fonts.size > 0);
    for (const font of Font.ALL) {
      isNotNull(Font.find(fonts, font));
    }
  }
});

test("select Chinese fonts for zh-sp with YaHei default and Songti preserved", () => {
  const fonts = Font.select(Language.ZH_SP);
  equal(fonts.size, 7);
  equal(fonts.at(0).name, "微软雅黑");
  isTrue([...fonts].some((font) => font.name === "宋体"));
  for (const font of fonts) {
    isTrue(font.scripts.includes("han"));
  }
});

test("select Chinese fonts for zh-qp with YaHei default and Songti preserved", () => {
  const fonts = Font.select(Language.ZH_QP);
  equal(fonts.size, 7);
  equal(fonts.at(0).name, "微软雅黑");
  isTrue([...fonts].some((font) => font.name === "宋体"));
  for (const font of fonts) {
    isTrue(font.scripts.includes("han"));
  }
});

test("uses Nunito as English default font and fallback when switching from Chinese font", () => {
  equal(Font.default.name, "Nunito");
  const enFonts = Font.select(Language.EN);
  equal(Font.find(enFonts, Font.default).name, "Nunito");
  const zhFonts = Font.select(Language.ZH_SP);
  const zhDefault = zhFonts.at(0);
  equal(Font.find(zhFonts, Font.default).name, "微软雅黑");
  equal(Font.find(enFonts, zhDefault).name, "Nunito");
});
