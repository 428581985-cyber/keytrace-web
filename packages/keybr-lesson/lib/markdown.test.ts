import { test } from "node:test";
import { KeyboardOptions, loadKeyboard } from "@keybr/keyboard";
import { FakePhoneticModel, Letter } from "@keybr/phonetic-model";
import { LCG } from "@keybr/rand";
import { makeKeyStatsMap, ResultFaker, TextType } from "@keybr/result";
import { Settings } from "@keybr/settings";
import { flattenStyledText } from "@keybr/textinput";
import { equal, isTrue } from "rich-assert";
import { LessonType } from "./lessontype.ts";
import { MarkdownLesson } from "./markdown.ts";
import {
  isAsciiOnlyLessonType,
  lessonProps,
  switchPracticeMode,
} from "./settings.ts";
import { getTargetSpeedProp, isMarkdownTargetContext } from "./target.ts";

test("MarkdownLesson generates multi-line ASCII documents with default flags", () => {
  const settings = new Settings().set(lessonProps.type, LessonType.MARKDOWN);
  const keyboard = loadKeyboard(KeyboardOptions.from(settings));
  const model = new FakePhoneticModel();
  const lesson = new MarkdownLesson(settings, keyboard, model);
  const keyStatsMap = makeKeyStatsMap(lesson.letters, []);
  const lessonKeys = lesson.update(keyStatsMap);
  const rng = LCG(42);

  for (let i = 0; i < 20; i++) {
    const styled = lesson.generate(lessonKeys, rng);
    const text = flattenStyledText(styled);
    isTrue(text.includes("\n"));
    const lines = text.split("\n");
    isTrue(lines.length >= 2 && lines.length <= 7);
    for (const line of lines) {
      isTrue(line.length > 0 && line.length <= 55);
    }
    // Strictly printable ASCII + newline.
    isTrue(/^[\x20-\x7e\n]+$/.test(text));
  }
});

test("MarkdownLesson respects flags, empty fallback, and minimal placeholders", () => {
  const keyboard = loadKeyboard(KeyboardOptions.from(new Settings()));
  const model = new FakePhoneticModel();

  const linksOnly = new Settings()
    .set(lessonProps.type, LessonType.MARKDOWN)
    .set(lessonProps.markdown.flags, ["links"])
    .set(lessonProps.markdown.minimal, true);
  const lesson = new MarkdownLesson(linksOnly, keyboard, model);
  const keys = lesson.update(makeKeyStatsMap(lesson.letters, []));
  const text = flattenStyledText(lesson.generate(keys, LCG(7)));
  isTrue(text.includes("["));
  isTrue(text.includes("]("));

  const emptyFlags = new Settings()
    .set(lessonProps.type, LessonType.MARKDOWN)
    .set(lessonProps.markdown.flags, []);
  const fallbackLesson = new MarkdownLesson(emptyFlags, keyboard, model);
  const fallbackText = flattenStyledText(
    fallbackLesson.generate(
      fallbackLesson.update(makeKeyStatsMap(fallbackLesson.letters, [])),
      LCG(11),
    ),
  );
  isTrue(fallbackText.length > 10);
});

test("MarkdownLesson settings, quick mode switch, and target speed context", () => {
  const settings = switchPracticeMode(new Settings(), "markdown");
  equal(settings.get(lessonProps.type), LessonType.MARKDOWN);
  isTrue(isAsciiOnlyLessonType(LessonType.MARKDOWN));
  isTrue(isMarkdownTargetContext(settings));
  equal(getTargetSpeedProp(settings), lessonProps.markdownTargetSpeed);

  const faker = new ResultFaker({
    letters: Letter.markdown,
    textType: TextType.MARKDOWN,
  });
  const results = [faker.nextResult()];
  equal(results[0].textType, TextType.MARKDOWN);
});
