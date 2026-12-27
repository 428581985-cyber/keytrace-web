import { describe, it, test } from "node:test";
import { Settings } from "@keybr/settings";
import { deepEqual, equal, isFalse, isNull, isTrue } from "rich-assert";
import { Language } from "./language.ts";
import {
  getZhSchemeFromLayout,
  isZhLayout,
  isZhQuanpinLayout,
  isZhShuangpinLayout,
  Layout,
  layoutUsesSemicolon,
} from "./layout.ts";
import { loadKeyboard } from "./load.ts";
import {
  KeyboardOptions,
  keyboardProps,
  resolveZhScheme,
  setZhScheme,
  switchPracticeLanguage,
} from "./settings.ts";
import { getZhKeyLabelsForLayout, ZH_KEY_LABELS } from "./zhKeyLabels.ts";
import {
  createCustomShuangpinConfig,
  decodeShuangpinSlotCodePoint,
  encodePinyinSyllable,
  encodeShuangpinSlotCodePoint,
  getCustomShuangpinRevision,
  getShuangpinRoleSlots,
  getShuangpinRoleSoundLabel,
  getZhKeyLabelsForScheme,
  getZhSchemeExampleText,
  isConsonantInitialKey,
  isShuangpinSlotCodePoint,
  parseCustomShuangpinJson,
  serializeCustomShuangpinConfig,
  setActiveCustomShuangpinScheme,
} from "./zhPinyinSchemes.ts";

describe("zhPinyinSchemes encoder", () => {
  it("encodes representative syllables accurately for all 4 Shuangpin schemes", () => {
    const cases: ReadonlyArray<{
      readonly syllable: string;
      readonly expected: {
        readonly "zh-sp": string;
        readonly "zh-sp-zrm": string;
        readonly "zh-sp-ms": string;
        readonly "zh-sp-sg": string;
      };
    }> = [
      {
        syllable: "zhong",
        expected: {
          "zh-sp": "vs",
          "zh-sp-zrm": "vs",
          "zh-sp-ms": "vs",
          "zh-sp-sg": "vs",
        },
      },
      {
        syllable: "guo",
        expected: {
          "zh-sp": "go",
          "zh-sp-zrm": "go",
          "zh-sp-ms": "go",
          "zh-sp-sg": "go",
        },
      },
      {
        syllable: "jin",
        expected: {
          "zh-sp": "jb",
          "zh-sp-zrm": "jn",
          "zh-sp-ms": "jn",
          "zh-sp-sg": "jn",
        },
      },
      {
        syllable: "xing",
        expected: {
          "zh-sp": "xk",
          "zh-sp-zrm": "xy",
          "zh-sp-ms": "x;",
          "zh-sp-sg": "x;",
        },
      },
      {
        syllable: "lv",
        expected: {
          "zh-sp": "lv",
          "zh-sp-zrm": "lv",
          "zh-sp-ms": "ly",
          "zh-sp-sg": "ly",
        },
      },
      {
        syllable: "nv",
        expected: {
          "zh-sp": "nv",
          "zh-sp-zrm": "nv",
          "zh-sp-ms": "ny",
          "zh-sp-sg": "ny",
        },
      },
      {
        syllable: "lve",
        expected: {
          "zh-sp": "lt",
          "zh-sp-zrm": "lt",
          "zh-sp-ms": "lv",
          "zh-sp-sg": "lt",
        },
      },
      {
        syllable: "nve",
        expected: {
          "zh-sp": "nt",
          "zh-sp-zrm": "nt",
          "zh-sp-ms": "nv",
          "zh-sp-sg": "nt",
        },
      },
      {
        syllable: "jue",
        expected: {
          "zh-sp": "jt",
          "zh-sp-zrm": "jt",
          "zh-sp-ms": "jt",
          "zh-sp-sg": "jt",
        },
      },
      {
        syllable: "a",
        expected: {
          "zh-sp": "aa",
          "zh-sp-zrm": "aa",
          "zh-sp-ms": "oa",
          "zh-sp-sg": "oa",
        },
      },
      {
        syllable: "ai",
        expected: {
          "zh-sp": "ai",
          "zh-sp-zrm": "ai",
          "zh-sp-ms": "ol",
          "zh-sp-sg": "ol",
        },
      },
      {
        syllable: "an",
        expected: {
          "zh-sp": "an",
          "zh-sp-zrm": "an",
          "zh-sp-ms": "oj",
          "zh-sp-sg": "oj",
        },
      },
      {
        syllable: "ang",
        expected: {
          "zh-sp": "ah",
          "zh-sp-zrm": "ah",
          "zh-sp-ms": "oh",
          "zh-sp-sg": "oh",
        },
      },
      {
        syllable: "e",
        expected: {
          "zh-sp": "ee",
          "zh-sp-zrm": "ee",
          "zh-sp-ms": "oe",
          "zh-sp-sg": "oe",
        },
      },
      {
        syllable: "en",
        expected: {
          "zh-sp": "en",
          "zh-sp-zrm": "en",
          "zh-sp-ms": "of",
          "zh-sp-sg": "of",
        },
      },
      {
        syllable: "eng",
        expected: {
          "zh-sp": "eg",
          "zh-sp-zrm": "eg",
          "zh-sp-ms": "og",
          "zh-sp-sg": "og",
        },
      },
      {
        syllable: "er",
        expected: {
          "zh-sp": "er",
          "zh-sp-zrm": "er",
          "zh-sp-ms": "or",
          "zh-sp-sg": "or",
        },
      },
      {
        syllable: "o",
        expected: {
          "zh-sp": "oo",
          "zh-sp-zrm": "oo",
          "zh-sp-ms": "oo",
          "zh-sp-sg": "oo",
        },
      },
      {
        syllable: "ou",
        expected: {
          "zh-sp": "ou",
          "zh-sp-zrm": "ou",
          "zh-sp-ms": "ob",
          "zh-sp-sg": "ob",
        },
      },
      {
        syllable: "meitian".slice(0, 3),
        expected: {
          "zh-sp": "mw",
          "zh-sp-zrm": "mz",
          "zh-sp-ms": "mz",
          "zh-sp-sg": "mz",
        },
      },
    ];

    for (const { syllable, expected } of cases) {
      for (const schemeId of [
        "zh-sp",
        "zh-sp-zrm",
        "zh-sp-ms",
        "zh-sp-sg",
      ] as const) {
        equal(
          encodePinyinSyllable(syllable, schemeId),
          expected[schemeId],
          `${schemeId}:${syllable}`,
        );
      }
    }
  });
});

describe("key labels & layout helpers", () => {
  it("keeps zh-sp key labels identical to legacy ZH_KEY_LABELS", () => {
    deepEqual(getZhKeyLabelsForScheme("zh-sp"), ZH_KEY_LABELS);
    deepEqual(getZhKeyLabelsForLayout(Layout.ZH_SP), ZH_KEY_LABELS);
    isNull(getZhKeyLabelsForLayout(Layout.ZH_QP));
    isNull(getZhKeyLabelsForLayout(Layout.EN_US));
  });

  it("derives key labels for Ziranma, Microsoft, and Sogou including Semicolon", () => {
    const ms = getZhKeyLabelsForLayout(Layout.ZH_SP_MS)!;
    deepEqual(ms.Semicolon, ["ing"]);
    isTrue(ms.KeyY.includes("ü"));
    isTrue(ms.KeyV.includes("üe"));
    isFalse(ms.KeyT.includes("üe"));

    const sg = getZhKeyLabelsForLayout(Layout.ZH_SP_SG)!;
    deepEqual(sg.Semicolon, ["ing"]);
    isTrue(sg.KeyY.includes("ü"));
    isTrue(sg.KeyT.includes("üe"));
    isFalse(sg.KeyV.includes("üe"));

    const zrm = getZhKeyLabelsForLayout(Layout.ZH_SP_ZRM)!;
    equal(zrm.Semicolon, undefined);
    isTrue(zrm.KeyY.includes("ing"));
    isTrue(zrm.KeyV.includes("ü"));
  });

  it("exposes layout predicates, semicolon flags, and per-layout example text", () => {
    isTrue(isZhLayout(Layout.ZH_SP));
    isTrue(isZhLayout(Layout.ZH_SP_ZRM));
    isTrue(isZhLayout(Layout.ZH_SP_MS));
    isTrue(isZhLayout(Layout.ZH_SP_SG));
    isTrue(isZhLayout(Layout.ZH_QP));
    isFalse(isZhLayout(Layout.EN_US));

    isTrue(isZhShuangpinLayout(Layout.ZH_SP_MS));
    isFalse(isZhShuangpinLayout(Layout.ZH_QP));
    isTrue(isZhQuanpinLayout(Layout.ZH_QP));
    isFalse(isZhQuanpinLayout(Layout.ZH_SP_ZRM));

    isFalse(layoutUsesSemicolon(Layout.ZH_SP));
    isFalse(layoutUsesSemicolon(Layout.ZH_SP_ZRM));
    isTrue(layoutUsesSemicolon(Layout.ZH_SP_MS));
    isTrue(layoutUsesSemicolon(Layout.ZH_SP_SG));
    isFalse(layoutUsesSemicolon(Layout.ZH_QP));

    equal(getZhSchemeFromLayout(Layout.ZH_SP_MS), "zh-sp-ms");
    equal(
      loadKeyboard(Layout.ZH_SP_MS).getExampleText(),
      getZhSchemeExampleText("zh-sp-ms"),
    );
    equal(
      loadKeyboard(Layout.ZH_SP_ZRM).getExampleText(),
      getZhSchemeExampleText("zh-sp-zrm"),
    );
    equal(
      loadKeyboard(Layout.ZH_QP).getExampleText(),
      getZhSchemeExampleText("zh-qp"),
    );
  });
});

test("keyboard.zhScheme persistence across EN <-> ZH switches and JSON round-trip", () => {
  const initial = new Settings();
  equal(resolveZhScheme(initial), Layout.ZH_QP);

  // Fresh settings start in EN and switch to Full Pinyin when toggled to ZH.
  equal(initial.get(keyboardProps.language), Language.EN);
  equal(initial.get(keyboardProps.layout), Layout.EN_US);
  const freshToZh = switchPracticeLanguage(initial, "zh");
  equal(freshToZh.get(keyboardProps.language), Language.ZH_QP);
  equal(freshToZh.get(keyboardProps.layout), Layout.ZH_QP);

  // Xiaohe Shuangpin remains the default when selecting Shuangpin language.
  equal(Layout.selectLayout(Language.ZH_SP), Layout.ZH_SP);

  // Legacy zh-sp settings without explicit keyboard.zhScheme must inherit zh-sp.
  const legacySp = initial
    .set(keyboardProps.language, Language.ZH_SP)
    .set(keyboardProps.layout, Layout.ZH_SP);
  equal(resolveZhScheme(legacySp), Layout.ZH_SP);

  // Legacy zh-qp settings without explicit keyboard.zhScheme must inherit zh-qp.
  const legacyQp = initial
    .set(keyboardProps.language, Language.ZH_QP)
    .set(keyboardProps.layout, Layout.ZH_QP);
  equal(resolveZhScheme(legacyQp), Layout.ZH_QP);

  // Switching legacy zh-qp -> English -> Chinese preserves zh-qp across JSON round-trip!
  const toEnFromQp = switchPracticeLanguage(legacyQp, "en");
  equal(toEnFromQp.get(keyboardProps.language), Language.EN);
  equal(toEnFromQp.get(keyboardProps.layout), Layout.EN_US);
  equal(toEnFromQp.get(keyboardProps.zhScheme), Layout.ZH_QP);

  const reloadedEn = new Settings(toEnFromQp.toJSON());
  equal(resolveZhScheme(reloadedEn), Layout.ZH_QP);
  const backToZh = switchPracticeLanguage(reloadedEn, "zh");
  equal(backToZh.get(keyboardProps.language), Language.ZH_QP);
  equal(backToZh.get(keyboardProps.layout), Layout.ZH_QP);

  // Selecting Microsoft Shuangpin updates both zhScheme and active layout when on Chinese.
  const toMs = setZhScheme(backToZh, Layout.ZH_SP_MS);
  const msOpts = KeyboardOptions.from(toMs);
  equal(msOpts.language, Language.ZH_SP);
  equal(msOpts.layout, Layout.ZH_SP_MS);
  equal(toMs.get(keyboardProps.zhScheme), Layout.ZH_SP_MS);

  // Switching to EN -> reload -> selecting Sogou while on EN -> switching back to ZH activates Sogou!
  const msToEn = switchPracticeLanguage(toMs, "en");
  const enPickSogou = setZhScheme(
    new Settings(msToEn.toJSON()),
    Layout.ZH_SP_SG,
  );
  equal(enPickSogou.get(keyboardProps.language), Language.EN);
  equal(enPickSogou.get(keyboardProps.layout), Layout.EN_US);
  equal(enPickSogou.get(keyboardProps.zhScheme), Layout.ZH_SP_SG);

  const enToSg = switchPracticeLanguage(enPickSogou, "zh");
  equal(enToSg.get(keyboardProps.language), Language.ZH_SP);
  equal(enToSg.get(keyboardProps.layout), Layout.ZH_SP_SG);
});

describe("shuangpin role slots", () => {
  it("builds 23 consonant initials and 26/27 finals across all 4 schemes", () => {
    for (const schemeId of ["zh-sp", "zh-sp-zrm"] as const) {
      const slots = getShuangpinRoleSlots(schemeId);
      const initials = slots.filter((s) => s.role === "initial");
      const finals = slots.filter((s) => s.role === "final");
      equal(initials.length, 23, `${schemeId} initials`);
      equal(finals.length, 26, `${schemeId} finals`);
      isFalse(isConsonantInitialKey("a", schemeId));
      isFalse(isConsonantInitialKey("e", schemeId));
      isFalse(isConsonantInitialKey("o", schemeId));
      isTrue(isConsonantInitialKey("v", schemeId));
    }

    for (const schemeId of ["zh-sp-ms", "zh-sp-sg"] as const) {
      const slots = getShuangpinRoleSlots(schemeId);
      const initials = slots.filter((s) => s.role === "initial");
      const finals = slots.filter((s) => s.role === "final");
      equal(initials.length, 23, `${schemeId} initials`);
      equal(finals.length, 27, `${schemeId} finals`);
      isTrue(finals.some((s) => s.key === ";" && s.soundLabel === "ing"));
    }
  });

  it("round-trips virtual slot code points and resolves accurate role sound labels", () => {
    const qInit = encodeShuangpinSlotCodePoint("q".codePointAt(0)!, "initial");
    const qFin = encodeShuangpinSlotCodePoint("q".codePointAt(0)!, "final");
    const semiFin = encodeShuangpinSlotCodePoint(";".codePointAt(0)!, "final");
    isTrue(isShuangpinSlotCodePoint(qInit));
    isTrue(isShuangpinSlotCodePoint(qFin));
    isFalse(isShuangpinSlotCodePoint("q".codePointAt(0)!));

    deepEqual(decodeShuangpinSlotCodePoint(qInit), {
      asciiCodePoint: 0x71,
      key: "q",
      role: "initial",
    });
    deepEqual(decodeShuangpinSlotCodePoint(qFin), {
      asciiCodePoint: 0x71,
      key: "q",
      role: "final",
    });
    deepEqual(decodeShuangpinSlotCodePoint(semiFin), {
      asciiCodePoint: 0x3b,
      key: ";",
      role: "final",
    });
    isNull(decodeShuangpinSlotCodePoint(0x71));

    equal(getShuangpinRoleSoundLabel("zh-sp", "q", "initial"), "q");
    equal(getShuangpinRoleSoundLabel("zh-sp", "q", "final"), "iu");
    equal(getShuangpinRoleSoundLabel("zh-sp", "k", "final"), "ing/uai");
    equal(getShuangpinRoleSoundLabel("zh-sp", "v", "initial"), "zh");
    equal(getShuangpinRoleSoundLabel("zh-sp", "v", "final"), "ui/ü");
    equal(getShuangpinRoleSoundLabel("zh-sp", "a", "initial"), null);
    equal(getShuangpinRoleSoundLabel("zh-sp-ms", ";", "initial"), null);
    equal(getShuangpinRoleSoundLabel("zh-sp-ms", ";", "final"), "ing");
  });

  it("encodes Shoudao, Smart ABC, Ziguang, and Pinyin++ presets accurately", () => {
    // 首道双拼 (https://shoudaoshuangpin.github.io/)
    equal(encodePinyinSyllable("shuang", "zh-sp-sd"), "ex");
    equal(encodePinyinSyllable("zhong", "zh-sp-sd"), "vh");
    equal(encodePinyinSyllable("mei", "zh-sp-sd"), "mm");
    equal(encodePinyinSyllable("tian", "zh-sp-sd"), "tn");
    equal(encodePinyinSyllable("jue", "zh-sp-sd"), "jl");
    equal(encodePinyinSyllable("lve", "zh-sp-sd"), "lb");
    equal(encodePinyinSyllable("e", "zh-sp-sd"), "ue");
    equal(encodePinyinSyllable("ei", "zh-sp-sd"), "ui");
    equal(encodePinyinSyllable("eng", "zh-sp-sd"), "uf");
    equal(encodePinyinSyllable("ang", "zh-sp-sd"), "ay");
    equal(layoutUsesSemicolon(Layout.ZH_SP_SD), false);

    // 智能 ABC 双拼
    equal(encodePinyinSyllable("zhong", "zh-sp-abc"), "as");
    equal(encodePinyinSyllable("chi", "zh-sp-abc"), "ei");
    equal(encodePinyinSyllable("shuang", "zh-sp-abc"), "vt");
    equal(encodePinyinSyllable("an", "zh-sp-abc"), "oj");
    equal(encodePinyinSyllable("jue", "zh-sp-abc"), "jm");
    equal(layoutUsesSemicolon(Layout.ZH_SP_ABC), false);

    // 紫光双拼
    equal(encodePinyinSyllable("zhong", "zh-sp-zg"), "uh");
    equal(encodePinyinSyllable("chi", "zh-sp-zg"), "ai");
    equal(encodePinyinSyllable("shuang", "zh-sp-zg"), "ig");
    equal(encodePinyinSyllable("xing", "zh-sp-zg"), "x;");
    equal(encodePinyinSyllable("an", "zh-sp-zg"), "or");
    equal(layoutUsesSemicolon(Layout.ZH_SP_ZG), true);

    // 拼音加加双拼
    equal(encodePinyinSyllable("zhong", "zh-sp-jj"), "vy");
    equal(encodePinyinSyllable("chi", "zh-sp-jj"), "ui");
    equal(encodePinyinSyllable("shuang", "zh-sp-jj"), "ih");
    equal(encodePinyinSyllable("xing", "zh-sp-jj"), "xq");
    equal(encodePinyinSyllable("an", "zh-sp-jj"), "af");
    equal(encodePinyinSyllable("er", "zh-sp-jj"), "eq");
    equal(layoutUsesSemicolon(Layout.ZH_SP_JJ), false);
  });

  it("supports custom Shuangpin mapping, serialization, single-initial remapping, and cache invalidation", () => {
    const revBefore = getCustomShuangpinRevision();
    const base = createCustomShuangpinConfig("zh-sp-sd", "我的双拼");
    const customized = {
      ...base,
      initials: { ...base.initials, sh: "q", m: "z" },
      finals: { ...base.finals, ing: ";" },
      zeroInitialOverrides: { ...(base.zeroInitialOverrides ?? {}), an: "aj" },
    };
    const json = serializeCustomShuangpinConfig(customized);
    const parsed = parseCustomShuangpinJson(json);
    equal(parsed?.name, "我的双拼");
    equal(parsed?.initials.sh, "q");
    equal(parsed?.initials.m, "z");
    equal(parsed?.finals.ing, ";");

    const revAfter = setActiveCustomShuangpinScheme(parsed);
    isTrue(revAfter > revBefore);
    equal(encodePinyinSyllable("shuang", "zh-sp-custom"), "qx");
    equal(encodePinyinSyllable("mei", "zh-sp-custom"), "zm");
    equal(encodePinyinSyllable("xing", "zh-sp-custom"), "x;");
    equal(encodePinyinSyllable("an", "zh-sp-custom"), "aj");
    equal(layoutUsesSemicolon(Layout.ZH_SP_CUSTOM), true);

    // Restore default custom scheme so other tests stay isolated.
    setActiveCustomShuangpinScheme(null);
  });
});
