import { test } from "node:test";
import { Syntax } from "@keybr/code";
import {
  Geometry,
  keyboardProps,
  Language,
  Layout,
  ZoneMod,
} from "@keybr/keyboard";
import { Settings } from "@keybr/settings";
import { Font, textDisplayProps, textInputProps } from "@keybr/textinput";
import { deepEqual, equal } from "rich-assert";
import { LessonType } from "./lessontype.ts";
import {
  DEFAULT_CODE_FLAGS,
  isAsciiOnlyLessonType,
  isTextLessonType,
  lessonProps,
  resolveEffectiveKeyboardOptions,
  resolveEffectiveLayout,
  resolveLastTextLessonType,
  resolvePracticeMode,
  switchPracticeMode,
  toLessonTextDisplaySettings,
  toLessonTextInputSettings,
} from "./settings.ts";

test("zhTargetSpeed and codeTargetSpeed bounds and defaults", () => {
  const s = new Settings();
  equal(s.get(lessonProps.zhTargetSpeed), 125);
  equal(
    s.set(lessonProps.zhTargetSpeed, 10).get(lessonProps.zhTargetSpeed),
    50,
  );
  equal(
    s.set(lessonProps.zhTargetSpeed, 999).get(lessonProps.zhTargetSpeed),
    750,
  );
  equal(s.get(lessonProps.codeTargetSpeed), 125);
  equal(
    s.set(lessonProps.codeTargetSpeed, 10).get(lessonProps.codeTargetSpeed),
    50,
  );
  equal(
    s.set(lessonProps.codeTargetSpeed, 999).get(lessonProps.codeTargetSpeed),
    750,
  );
});

test("keytraceMode validation and round-trip", () => {
  const s = new Settings();
  equal(s.get(lessonProps.keytraceMode), "auto");
  equal(
    s.set(lessonProps.keytraceMode, "standalone").get(lessonProps.keytraceMode),
    "standalone",
  );
  equal(
    s.set(lessonProps.keytraceMode, "keytrace").get(lessonProps.keytraceMode),
    "keytrace",
  );
  const corrupt = new Settings({ "lesson.keytraceMode": "invalid" });
  equal(corrupt.get(lessonProps.keytraceMode), "auto");
});

test("resolvePracticeMode matrix", () => {
  const auto = new Settings();
  equal(
    resolvePracticeMode({
      settings: auto,
      keytraceAvailable: false,
      hasKeyTraceData: false,
    }),
    "standalone",
  );
  equal(
    resolvePracticeMode({
      settings: auto,
      keytraceAvailable: true,
      hasKeyTraceData: false,
    }),
    "keytrace",
  );
  equal(
    resolvePracticeMode({
      settings: auto,
      keytraceAvailable: false,
      hasKeyTraceData: true,
    }),
    "keytrace",
  );

  const forcedStandalone = auto.set(lessonProps.keytraceMode, "standalone");
  equal(
    resolvePracticeMode({
      settings: forcedStandalone,
      keytraceAvailable: true,
      hasKeyTraceData: true,
    }),
    "standalone",
  );

  const forcedKeytrace = auto.set(lessonProps.keytraceMode, "keytrace");
  equal(
    resolvePracticeMode({
      settings: forcedKeytrace,
      keytraceAvailable: false,
      hasKeyTraceData: false,
    }),
    "keytrace",
  );
});

test("code defaults and lesson type predicates", () => {
  const defaults = new Settings();
  equal(defaults.get(lessonProps.lastTextType), LessonType.GUIDED);
  equal(defaults.get(lessonProps.code.syntax), Syntax.PYTHON);
  deepEqual(defaults.get(lessonProps.code.flags), DEFAULT_CODE_FLAGS);
  equal(defaults.get(lessonProps.code.syntaxChosen), false);

  // Legacy pruned code syntax ids still deserialize via Syntax.ALL.
  const legacyCpp = new Settings({ "lesson.code.syntax": "cpp_fproto" });
  equal(legacyCpp.get(lessonProps.code.syntax), Syntax.CPP_FPROTO);

  equal(isAsciiOnlyLessonType(LessonType.NUMBERS), true);
  equal(isAsciiOnlyLessonType(LessonType.CODE), true);
  equal(isAsciiOnlyLessonType(LessonType.GUIDED), false);
  equal(isAsciiOnlyLessonType(LessonType.CUSTOM), false);

  equal(isTextLessonType(LessonType.GUIDED), true);
  equal(isTextLessonType(LessonType.CUSTOM), true);
  equal(isTextLessonType(LessonType.NUMBERS), false);
  equal(isTextLessonType(LessonType.CODE), false);
  equal(isTextLessonType(LessonType.WORDLIST), false);
  equal(isTextLessonType(LessonType.BOOKS), false);

  equal(resolveLastTextLessonType(defaults), LessonType.GUIDED);
  equal(
    resolveLastTextLessonType(
      defaults.set(lessonProps.lastTextType, LessonType.CUSTOM),
    ),
    LessonType.CUSTOM,
  );
  equal(
    resolveLastTextLessonType(
      defaults.set(lessonProps.lastTextType, LessonType.BOOKS),
    ),
    LessonType.GUIDED,
  );
});

test("resolveEffectiveKeyboardOptions forces EN_US for NUMBERS/CODE while keeping geometry and zones", () => {
  const zhSettings = new Settings()
    .set(keyboardProps.language, Language.ZH_SP)
    .set(keyboardProps.layout, Layout.ZH_SP_MS)
    .set(keyboardProps.geometry, Geometry.ISO_102)
    .set(keyboardProps.zones, ZoneMod.SYMMETRIC);

  const guidedOpts = resolveEffectiveKeyboardOptions(zhSettings);
  equal(guidedOpts.language, Language.ZH_SP);
  equal(guidedOpts.layout, Layout.ZH_SP_MS);
  equal(guidedOpts.geometry, Geometry.ISO_102);
  equal(guidedOpts.zones, ZoneMod.SYMMETRIC);
  equal(resolveEffectiveLayout(zhSettings), Layout.ZH_SP_MS);

  for (const asciiType of [LessonType.NUMBERS, LessonType.CODE]) {
    const asciiSettings = zhSettings.set(lessonProps.type, asciiType);
    const effective = resolveEffectiveKeyboardOptions(asciiSettings);
    equal(effective.language, Language.EN);
    equal(effective.layout, Layout.EN_US);
    equal(effective.geometry, Geometry.ISO_102);
    equal(effective.zones, ZoneMod.SYMMETRIC);
    equal(resolveEffectiveLayout(asciiSettings), Layout.EN_US);
  }
});

test("switchPracticeMode preserves ZH scheme and lastTextType across 4-way round-trips", () => {
  const zhGuided = new Settings()
    .set(keyboardProps.language, Language.ZH_SP)
    .set(keyboardProps.layout, Layout.ZH_SP_MS)
    .set(lessonProps.type, LessonType.GUIDED);

  // ZH GUIDED -> NUMBERS: preserves underlying keyboard.language, layout, and zhScheme.
  const numbers = switchPracticeMode(zhGuided, "numbers");
  equal(numbers.get(lessonProps.type), LessonType.NUMBERS);
  equal(numbers.get(lessonProps.lastTextType), LessonType.GUIDED);
  equal(numbers.get(keyboardProps.language), Language.ZH_SP);
  equal(numbers.get(keyboardProps.layout), Layout.ZH_SP_MS);
  equal(numbers.get(keyboardProps.zhScheme), Layout.ZH_QP);

  // NUMBERS -> CODE: keeps lastTextType as GUIDED.
  const code = switchPracticeMode(numbers, "code");
  equal(code.get(lessonProps.type), LessonType.CODE);
  equal(code.get(lessonProps.lastTextType), LessonType.GUIDED);
  equal(code.get(keyboardProps.language), Language.ZH_SP);
  equal(code.get(keyboardProps.layout), Layout.ZH_SP_MS);

  // CODE -> ZH: restores GUIDED and ZH_SP_MS.
  const backZh = switchPracticeMode(code, "zh");
  equal(backZh.get(lessonProps.type), LessonType.GUIDED);
  equal(backZh.get(keyboardProps.language), Language.ZH_SP);
  equal(backZh.get(keyboardProps.layout), Layout.ZH_SP_MS);
  equal(backZh.get(keyboardProps.zhScheme), Layout.ZH_SP_MS);

  // EN CUSTOM -> NUMBERS -> EN restores CUSTOM.
  const enCustom = new Settings()
    .set(keyboardProps.language, Language.EN)
    .set(keyboardProps.layout, Layout.EN_US)
    .set(lessonProps.type, LessonType.CUSTOM);
  const enNumbers = switchPracticeMode(enCustom, "numbers");
  equal(enNumbers.get(lessonProps.type), LessonType.NUMBERS);
  equal(enNumbers.get(lessonProps.lastTextType), LessonType.CUSTOM);
  const backEnCustom = switchPracticeMode(enNumbers, "en");
  equal(backEnCustom.get(lessonProps.type), LessonType.CUSTOM);
  equal(backEnCustom.get(keyboardProps.language), Language.EN);
  equal(backEnCustom.get(keyboardProps.layout), Layout.EN_US);

  // ZH CUSTOM -> CODE -> EN -> ZH preserves CUSTOM and ZH_SP_MS.
  const zhCustom = zhGuided.set(lessonProps.type, LessonType.CUSTOM);
  const zhCustomCode = switchPracticeMode(zhCustom, "code");
  equal(zhCustomCode.get(lessonProps.lastTextType), LessonType.CUSTOM);
  const enFromZhCode = switchPracticeMode(zhCustomCode, "en");
  equal(enFromZhCode.get(lessonProps.type), LessonType.CUSTOM);
  equal(enFromZhCode.get(keyboardProps.layout), Layout.EN_US);
  equal(enFromZhCode.get(keyboardProps.zhScheme), Layout.ZH_SP_MS);
  const zhFromEnCustom = switchPracticeMode(enFromZhCode, "zh");
  equal(zhFromEnCustom.get(lessonProps.type), LessonType.CUSTOM);
  equal(zhFromEnCustom.get(keyboardProps.layout), Layout.ZH_SP_MS);
});

test("toLessonTextInputSettings and toLessonTextDisplaySettings isolate NUMBERS/CODE from ZH", () => {
  const zhQpCustom = new Settings()
    .set(keyboardProps.language, Language.ZH_QP)
    .set(keyboardProps.layout, Layout.ZH_QP)
    .set(lessonProps.type, LessonType.CUSTOM)
    .set(textInputProps.zhPolyphoneTolerance, true);

  const zhInput = toLessonTextInputSettings(zhQpCustom);
  equal(zhInput.zhShuangpin, false);
  equal(zhInput.zhQuanpin, true);
  equal(zhInput.zhScheme, "zh-qp");
  equal(zhInput.zhPolyphoneTolerance, true);

  const zhDisplay = toLessonTextDisplaySettings(zhQpCustom);
  equal(zhDisplay.language, Language.ZH_QP);
  equal(zhDisplay.layout, Layout.ZH_QP);

  for (const asciiType of [LessonType.NUMBERS, LessonType.CODE]) {
    const s = new Settings()
      .set(keyboardProps.language, Language.ZH_SP)
      .set(keyboardProps.layout, Layout.ZH_SP_MS)
      .set(textInputProps.zhPolyphoneTolerance, true)
      .set(lessonProps.type, asciiType);

    const input = toLessonTextInputSettings(s);
    equal(input.zhShuangpin, false);
    equal(input.zhQuanpin, false);
    equal(input.zhScheme, undefined);
    equal(input.zhPolyphoneTolerance, false);

    const display = toLessonTextDisplaySettings(s);
    equal(display.language, Language.EN);
    equal(display.layout, Layout.EN_US);
    equal(Font.select(Language.EN).has(display.font), true);
  }
});
