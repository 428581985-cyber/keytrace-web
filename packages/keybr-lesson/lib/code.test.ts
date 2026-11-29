import { test } from "node:test";
import { Syntax } from "@keybr/code";
import { keyboardProps, Language, Layout, loadKeyboard } from "@keybr/keyboard";
import { FakePhoneticModel } from "@keybr/phonetic-model";
import { LCG } from "@keybr/rand";
import { makeKeyStatsMap, ResultFaker, TextType } from "@keybr/result";
import { Settings } from "@keybr/settings";
import { flattenStyledText } from "@keybr/textinput";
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
