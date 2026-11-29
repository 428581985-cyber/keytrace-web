import { test } from "node:test";
import {
  KeyboardOptions,
  Language,
  Layout,
  loadKeyboard,
} from "@keybr/keyboard";
import {
  CodeLesson,
  CustomTextLesson,
  GuidedLesson,
  lessonProps,
  LessonType,
  NumbersLesson,
} from "@keybr/lesson";
import { FakePhoneticModel, Letter } from "@keybr/phonetic-model";
import { ResultFaker, speedToTime, TextType } from "@keybr/result";
import { Settings } from "@keybr/settings";
import { Histogram } from "@keybr/textinput";
import { equal, isTrue } from "rich-assert";
import { type LessonEvent } from "./event-types.ts";
import { LessonState } from "./lesson-state.ts";
import {
  getLessonModeCategory,
  getResultModeCategory,
  Progress,
} from "./progress.ts";

function makeProgress(layout = Layout.EN_US): Progress {
  const settings = KeyboardOptions.default()
    .withLanguage(layout.language)
    .withLayout(layout)
    .save(new Settings());
  const keyboard = loadKeyboard(layout);
  const model = new FakePhoneticModel(["abc", "def", "afe"]);
  const lesson = new GuidedLesson(settings, keyboard, model, ["abc", "def"], {
    unlockAllKeys: false,
  });
  return new Progress(settings, lesson);
}

test("ignores TextType.KEYTRACE in summaryStats while still populating keyStatsMap", () => {
  const progress = makeProgress(Layout.EN_US);
  const faker = new ResultFaker();

  const keytraceResult = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.KEYTRACE,
    length: 100,
    time: 70_588, // ~17.0 WPM (85 CPM)
    errors: 10,
  });

  progress.append(keytraceResult);

  equal(progress.summaryStats.speed.last, 0);
  equal(progress.summaryStats.accuracy.last, 0);
  equal(progress.summaryStats.score.last, 0);
  isTrue(
    progress.keyStatsMap.get(FakePhoneticModel.letter1).samples.length > 0,
  );
});

test("ignores other layouts in both summaryStats and keyStatsMap", () => {
  const progress = makeProgress(Layout.EN_US);
  const faker = new ResultFaker();

  const nativeEn = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.GENERATED,
    length: 100,
    time: 30_000, // 200 CPM (40.0 WPM)
    errors: 0,
  });
  const nativeZh = faker.nextResult({
    layout: Layout.ZH_SP,
    textType: TextType.GENERATED,
    length: 100,
    time: 60_000, // 100 CPM (20.0 WPM)
    errors: 5,
  });

  progress.append(nativeEn);
  progress.append(nativeZh);

  equal(progress.summaryStats.speed.last, 200);
  equal(progress.summaryStats.speed.avg, 200);
  equal(progress.keyStatsMap.get(FakePhoneticModel.letter1).samples.length, 1);
});

test("keeps native summaryStats unaffected by subsequent TextType.KEYTRACE syncs", () => {
  const progress = makeProgress(Layout.EN_US);
  const faker = new ResultFaker();

  const native40 = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.GENERATED,
    length: 100,
    time: 30_000, // 200 CPM (40.0 WPM)
    errors: 2,
  });
  const keytrace17 = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.KEYTRACE,
    length: 100,
    time: 70_588, // ~85 CPM (~17.0 WPM)
    errors: 20,
  });

  progress.append(native40);
  progress.append(keytrace17);

  equal(progress.summaryStats.speed.last, 200);
  equal(progress.summaryStats.speed.avg, 200);
  equal(progress.keyStatsMap.get(FakePhoneticModel.letter1).samples.length, 2);
});

test("excludes TextType.KEYTRACE and other layouts from top-speed and top-score alerts", () => {
  const progress = makeProgress(Layout.EN_US);
  const faker = new ResultFaker();
  const events: LessonEvent[] = [];
  const listener = (event: LessonEvent) => {
    events.push(event);
  };

  // High-score, high-speed KeyTrace & cross-layout records must not steal the baseline.
  progress.append(
    faker.nextResult({
      layout: Layout.EN_US,
      textType: TextType.KEYTRACE,
      length: 2000,
      time: 60_000, // 2000 CPM
      errors: 0,
    }),
    listener,
  );
  progress.append(
    faker.nextResult({
      layout: Layout.ZH_SP,
      textType: TextType.GENERATED,
      length: 500,
      time: 30_000, // 1000 CPM
      errors: 0,
    }),
    listener,
  );
  equal(
    events.some((e) => e.type === "top-speed" || e.type === "top-score"),
    false,
  );

  // Calibrate TopSpeedEvents / TopScoreEvents with 3 native EN lessons at 120 CPM.
  for (let i = 0; i < 3; i += 1) {
    progress.append(
      faker.nextResult({
        layout: Layout.EN_US,
        textType: TextType.GENERATED,
        length: 100,
        time: 50_000, // 120 CPM
        errors: 0,
      }),
      listener,
    );
  }
  events.length = 0;

  // A 150 CPM native EN lesson beats 120 CPM despite the prior 2000 CPM KeyTrace record.
  progress.append(
    faker.nextResult({
      layout: Layout.EN_US,
      textType: TextType.GENERATED,
      length: 100,
      time: 40_000, // 150 CPM
      errors: 0,
    }),
    listener,
  );
  isTrue(
    events.some(
      (e) => e.type === "top-speed" && e.speed === 150 && e.previous === 120,
    ),
  );
  isTrue(events.some((e) => e.type === "top-score"));
  equal(Language.EN.id, "en");
});

test("getLessonModeCategory and getResultModeCategory classify all modes accurately", () => {
  const settings = new Settings();
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel(["abc", "def"]);

  equal(
    getLessonModeCategory(
      new GuidedLesson(settings, keyboard, model, ["abc", "def"]),
    ),
    "text",
  );
  equal(
    getLessonModeCategory(new CustomTextLesson(settings, keyboard, model)),
    "text",
  );
  equal(
    getLessonModeCategory(new NumbersLesson(settings, keyboard, model)),
    "numbers",
  );
  equal(
    getLessonModeCategory(new CodeLesson(settings, keyboard, model)),
    "code",
  );

  equal(getResultModeCategory(TextType.GENERATED), "text");
  equal(getResultModeCategory(TextType.NATURAL), "text");
  equal(getResultModeCategory(TextType.NUMBERS), "numbers");
  equal(getResultModeCategory(TextType.CODE), "code");
  equal(getResultModeCategory(TextType.KEYTRACE), null);
});

test("isolates summaryStats, top-speed/top-score, and text keyStatsMap across Text, Numbers, and Code while keeping StreakList and DailyGoal global", () => {
  const faker = new ResultFaker();
  const zhSettings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP_MS)
    .save(new Settings());
  const enSettings = KeyboardOptions.default()
    .withLanguage(Language.EN)
    .withLayout(Layout.EN_US)
    .save(new Settings());
  const enKeyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel(["abc", "def", "afe"]);

  const now = Date.now();
  const textResult = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.GENERATED,
    length: 100,
    time: 15_000, // 400 CPM (80.0 WPM)
    errors: 0,
    timeStamp: now,
    histogram: new Histogram([
      {
        codePoint: 0x0061, // 'a'
        hitCount: 20,
        missCount: 0,
        timeToType: speedToTime(400),
      },
    ]),
  });
  const numbersResult = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.NUMBERS,
    length: 100,
    time: 30_000, // 200 CPM (40.0 WPM)
    errors: 0,
    timeStamp: now + 1000,
    histogram: new Histogram([
      {
        codePoint: 0x0031, // '1'
        hitCount: 20,
        missCount: 0,
        timeToType: speedToTime(200),
      },
      {
        codePoint: 0x0061, // 'a'
        hitCount: 10,
        missCount: 0,
        timeToType: speedToTime(200),
      },
    ]),
  });
  const codeResult = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.CODE,
    length: 100,
    time: 60_000, // 100 CPM (20.0 WPM)
    errors: 0,
    timeStamp: now + 2000,
    histogram: new Histogram([
      {
        codePoint: 0x007b, // '{'
        hitCount: 15,
        missCount: 0,
        timeToType: speedToTime(100),
      },
      {
        codePoint: 0x0061, // 'a'
        hitCount: 10,
        missCount: 0,
        timeToType: speedToTime(100),
      },
    ]),
  });
  const zhResult = faker.nextResult({
    layout: Layout.ZH_SP_MS,
    textType: TextType.GENERATED,
    length: 100,
    time: 40_000, // 150 CPM (30.0 WPM)
    errors: 0,
    timeStamp: now + 3000,
  });

  // 1. Text lesson: ignores CODE & NUMBERS in both summaryStats and keyStatsMap.
  const textProgress = new Progress(
    enSettings,
    new GuidedLesson(enSettings, enKeyboard, model, ["abc", "def"], {
      unlockAllKeys: false,
    }),
  );
  const textEvents: LessonEvent[] = [];
  for (const r of [textResult, numbersResult, codeResult, zhResult]) {
    textProgress.append(r, (e) => textEvents.push(e));
  }
  equal(textProgress.summaryStats.speed.last, 400);
  equal(textProgress.summaryStats.speed.avg, 400);
  equal(
    textProgress.keyStatsMap.get(FakePhoneticModel.letter1).samples.length,
    1,
  );
  equal(textProgress.streakList.level1.results.length, 4);
  isTrue(textProgress.dailyGoal.value > 0);

  // 2. Numbers lesson (even under ZH_SP_MS settings): isolates both summaryStats and
  //    keyStatsMap to NUMBERS (ignores KEYTRACE), and keeps TopSpeedEvents isolated.
  const numbersProgress = new Progress(
    zhSettings,
    new NumbersLesson(zhSettings, enKeyboard, model),
  );
  const keytraceDigits = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.KEYTRACE,
    length: 100,
    time: 10_000, // 600 CPM
    errors: 0,
    timeStamp: now + 4000,
    histogram: new Histogram([
      {
        codePoint: 0x0031, // '1'
        hitCount: 25,
        missCount: 0,
        timeToType: speedToTime(300),
      },
    ]),
  });
  const numbersEvents: LessonEvent[] = [];
  for (const r of [
    textResult,
    codeResult,
    zhResult,
    keytraceDigits,
    numbersResult,
  ]) {
    numbersProgress.append(r, (e) => numbersEvents.push(e));
  }
  // Feed 2 more NUMBERS results: TopSpeedEvents should NOT treat prior 400 CPM textResult as baseline.
  numbersProgress.append(
    faker.nextResult({
      layout: Layout.EN_US,
      textType: TextType.NUMBERS,
      length: 100,
      time: 30_000, // 200 CPM
      errors: 0,
      timeStamp: now + 5000,
    }),
    (e) => numbersEvents.push(e),
  );
  numbersProgress.append(
    faker.nextResult({
      layout: Layout.EN_US,
      textType: TextType.NUMBERS,
      length: 100,
      time: 20_000, // 300 CPM -> beats 200 CPM!
      errors: 0,
      timeStamp: now + 6000,
    }),
    (e) => numbersEvents.push(e),
  );
  equal(numbersProgress.summaryStats.speed.last, 300);
  equal(
    numbersEvents.some(
      (e) => e.type === "top-speed" && e.speed === 300 && e.previous === 200,
    ),
    true,
  );
  const digitOne = Letter.digits.find((l) => l.codePoint === 0x0031)!;
  equal(numbersProgress.keyStatsMap.get(digitOne).samples.length, 1);
  equal(numbersProgress.streakList.level1.results.length, 7);

  // 3. Code lesson (even under ZH_SP_MS settings): isolates summaryStats to CODE,
  //    while ingesting EN_US KEYTRACE programming symbol samples into keyStatsMap.
  const codeProgress = new Progress(
    zhSettings,
    new CodeLesson(zhSettings, enKeyboard, model),
  );
  for (const r of [textResult, numbersResult, zhResult, codeResult]) {
    codeProgress.append(r);
  }
  equal(codeProgress.summaryStats.speed.last, 100);
  equal(codeProgress.summaryStats.speed.avg, 100);
  equal(codeProgress.streakList.level1.results.length, 4);
  equal(codeProgress.dailyGoal.value, textProgress.dailyGoal.value);
  const openBrace = Letter.programming.find((l) => l.codePoint === 0x007b)!;
  equal(codeProgress.keyStatsMap.get(openBrace).samples.length, 1);

  const keytraceCode = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.KEYTRACE,
    length: 100,
    time: 12_000, // 500 CPM (100 WPM)
    errors: 1,
    timeStamp: now + 7000,
    histogram: new Histogram([
      {
        codePoint: 0x007b, // '{'
        hitCount: 20,
        missCount: 3,
        timeToType: speedToTime(140),
      },
    ]),
  });
  codeProgress.append(keytraceCode);
  equal(codeProgress.summaryStats.speed.last, 100);
  equal(codeProgress.summaryStats.speed.avg, 100);
  equal(codeProgress.keyStatsMap.get(openBrace).samples.length, 2);
});

test("LessonState disables Chinese IME settings and records EN_US layout for Numbers and Code lessons", () => {
  const baseZhSettings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP_MS)
    .save(new Settings());
  const enKeyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel(["abc", "def"]);

  const codeSettings = baseZhSettings.set(lessonProps.type, LessonType.CODE);
  const codeLesson = new CodeLesson(codeSettings, enKeyboard, model);
  const codeProgress = new Progress(codeSettings, codeLesson);
  const codeState = new LessonState(codeProgress, () => {});
  equal(codeState.textInputSettings.zhShuangpin, false);
  equal(codeState.textInputSettings.zhQuanpin, false);
  equal(codeState.textInputSettings.zhScheme, undefined);
  equal(codeState.textDisplaySettings.language, Language.EN);
  equal(codeState.textDisplaySettings.layout, Layout.EN_US);

  const numbersSettings = baseZhSettings.set(
    lessonProps.type,
    LessonType.NUMBERS,
  );
  const numbersLesson = new NumbersLesson(numbersSettings, enKeyboard, model);
  const numbersProgress = new Progress(numbersSettings, numbersLesson);
  const numbersState = new LessonState(numbersProgress, () => {});
  equal(numbersState.textInputSettings.zhShuangpin, false);
  equal(numbersState.textDisplaySettings.layout, Layout.EN_US);
});
