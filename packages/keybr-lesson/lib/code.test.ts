import { test } from "node:test";
import { Syntax } from "@keybr/code";
import { keyboardProps, Language, Layout, loadKeyboard } from "@keybr/keyboard";
import { FakePhoneticModel } from "@keybr/phonetic-model";
import { LCG } from "@keybr/rand";
import {
  makeKeyStatsMap,
  ResultFaker,
  speedToTime,
  TextType,
} from "@keybr/result";
import { Settings } from "@keybr/settings";
import { flattenStyledText, Histogram } from "@keybr/textinput";
import { deepEqual, equal, isTrue } from "rich-assert";
import { CodeLesson } from "./code.ts";
import { LessonType } from "./lessontype.ts";
import { lessonProps } from "./settings.ts";

test("generate code fragment", () => {
  const settings = new Settings().set(lessonProps.code.syntax, Syntax.HTML);
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel();
  const lesson = new CodeLesson(settings, keyboard, model);
  const lessonKeys = lesson.update(makeKeyStatsMap(lesson.letters, []));

  const text = lesson.generate(lessonKeys, LCG(123));
  isTrue(flattenStyledText(text).length > 0);
});

test("normalizes legacy pruned syntaxes in CodeLesson.generate", () => {
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel();

  for (const [legacy, expected] of [
    [Syntax.CPP_FPROTO, Syntax.CPP],
    [Syntax.CPP_STMT, Syntax.CPP],
    [Syntax.PHP_LARAVEL, Syntax.PHP],
  ] as const) {
    const legacyLesson = new CodeLesson(
      new Settings().set(lessonProps.code.syntax, legacy),
      keyboard,
      model,
    );
    const expectedLesson = new CodeLesson(
      new Settings().set(lessonProps.code.syntax, expected),
      keyboard,
      model,
    );
    const keys = legacyLesson.update(makeKeyStatsMap(legacyLesson.letters, []));
    equal(
      flattenStyledText(legacyLesson.generate(keys, LCG(123))),
      flattenStyledText(expectedLesson.generate(keys, LCG(123))),
    );
  }
});

test("Lesson.filter uses effective keyboard layout family rather than raw settings layout", () => {
  const settings = new Settings()
    .set(keyboardProps.language, Language.ZH_SP)
    .set(keyboardProps.layout, Layout.ZH_SP_MS)
    .set(lessonProps.type, LessonType.CODE);
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel();
  const lesson = new CodeLesson(settings, keyboard, model);

  const faker = new ResultFaker();
  const enCodeResult = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.CODE,
  });
  const zhResult = faker.nextResult({
    layout: Layout.ZH_SP_MS,
    textType: TextType.GENERATED,
  });

  deepEqual(lesson.filter([enCodeResult, zhResult]), [enCodeResult]);
});

test("CodeLesson boosts fragments containing weak programming symbols vs neutral baseline", () => {
  const settings = new Settings()
    .set(lessonProps.code.syntax, Syntax.JAVASCRIPT_EXP)
    .set(lessonProps.targetSpeed, 175);
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel();
  const faker = new ResultFaker({ letters: [] });

  const countChar = (text: string, ch: string): number => {
    let n = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === ch) {
        n += 1;
      }
    }
    return n;
  };

  const baselineLesson = new CodeLesson(settings, keyboard, model);
  const baselineKeys = baselineLesson.update(
    makeKeyStatsMap(baselineLesson.letters, []),
  );
  let baselineBraces = 0;
  for (let i = 0; i < 20; i++) {
    const frag = flattenStyledText(
      baselineLesson.generate(baselineKeys, LCG(1000 + i)),
    );
    baselineBraces += countChar(frag, "{");
  }

  const weakLesson = new CodeLesson(settings, keyboard, model);
  const targetCp = "{".codePointAt(0)!;
  const statsResult = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.CODE,
    histogram: new Histogram(
      weakLesson.letters.map((letter) => ({
        codePoint: letter.codePoint,
        hitCount: 30,
        missCount: letter.codePoint === targetCp ? 10 : 0,
        timeToType:
          letter.codePoint === targetCp ? speedToTime(60) : speedToTime(300),
      })),
    ),
  });
  const weakKeys = weakLesson.update(
    makeKeyStatsMap(weakLesson.letters, [statsResult]),
  );
  let weakBraces = 0;
  for (let i = 0; i < 20; i++) {
    const frag = flattenStyledText(
      weakLesson.generate(weakKeys, LCG(1000 + i)),
    );
    weakBraces += countChar(frag, "{");
  }

  isTrue(
    weakBraces > baselineBraces,
    `Expected weak '{' count (${weakBraces}) to exceed baseline (${baselineBraces})`,
  );
});
