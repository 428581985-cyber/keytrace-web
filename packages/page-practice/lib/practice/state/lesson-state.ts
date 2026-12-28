import { type KeyId } from "@keybr/keyboard";
import {
  type DailyGoal,
  Lesson,
  type LessonKeys,
  lessonProps,
  toLessonTextDisplaySettings,
  toLessonTextInputSettings,
} from "@keybr/lesson";
import {
  type KeyStatsMap,
  Result,
  type StreakList,
  type SummaryStats,
  TextType,
} from "@keybr/result";
import { type Settings } from "@keybr/settings";
import {
  type Feedback,
  Histogram,
  type LineList,
  makeStats,
  type Stats,
  type Step,
  type StyledText,
  type TextDisplaySettings,
  TextInput,
  type TextInputSettings,
} from "@keybr/textinput";
import { type IInputEvent } from "@keybr/textinput-events";
import { type CodePoint } from "@keybr/unicode";
import { type LastLesson } from "./last-lesson.ts";
import { type Progress } from "./progress.ts";

export function makeMarkdownStats(steps: readonly Step[]): Stats {
  const base = makeStats(steps);
  if (steps.length < 2) {
    return base;
  }
  // Same-key consecutive taps in Markdown (e.g. ###, **, ```, ---) artificially inflate
  // per-key speed because the finger is already positioned on that key. Only record the
  // first tap of each run for per-key speed mastery, while still keeping any typo misses
  // and preserving full overall WPM/accuracy in `base`.
  const filtered: Step[] = [];
  for (let i = 1; i < steps.length; i++) {
    const step = steps[i];
    const prev = steps[i - 1];
    if (step.codePoint === prev.codePoint && !step.typo) {
      continue;
    }
    filtered.push(step);
  }
  return {
    ...base,
    histogram: Histogram.from(filtered),
  };
}

export class LessonState {
  readonly #onResult: (result: Result, textInput: TextInput) => void;
  readonly settings: Settings;
  readonly lesson: Lesson;
  readonly textInputSettings: TextInputSettings;
  readonly textDisplaySettings: TextDisplaySettings;
  readonly keyStatsMap: KeyStatsMap;
  readonly summaryStats: SummaryStats;
  readonly streakList: StreakList;
  readonly dailyGoal: DailyGoal;
  readonly lessonKeys: LessonKeys;

  lastLesson: LastLesson | null = null;

  textInput!: TextInput; // Mutable.
  lines!: LineList; // Mutable.
  suffix!: readonly CodePoint[]; // Mutable.
  depressedKeys: readonly KeyId[] = []; // Mutable.

  constructor(
    progress: Progress,
    onResult: (result: Result, textInput: TextInput) => void,
  ) {
    this.#onResult = onResult;
    this.settings = progress.settings;
    this.lesson = progress.lesson;
    this.textInputSettings = toLessonTextInputSettings(this.settings);
    this.textDisplaySettings = toLessonTextDisplaySettings(this.settings);
    this.keyStatsMap = progress.keyStatsMap.copy();
    this.summaryStats = progress.summaryStats.copy();
    this.streakList = progress.streakList.copy();
    this.dailyGoal = progress.dailyGoal.copy();
    this.lessonKeys = this.lesson.update(this.keyStatsMap);
    this.#reset(this.lesson.generate(this.lessonKeys, Lesson.rng));
  }

  resetLesson() {
    this.#reset(this.textInput.text);
  }

  skipLesson() {
    this.#reset(this.lesson.generate(this.lessonKeys, Lesson.rng));
  }

  onInput(event: IInputEvent): Feedback {
    const feedback = this.textInput.onInput(event);
    this.lines = this.textInput.lines;
    this.suffix = this.textInput.remaining.map(({ codePoint }) => codePoint);
    if (this.textInput.completed) {
      this.#onResult(this.#makeResult(), this.textInput);
    }
    return feedback;
  }

  #reset(fragment: StyledText) {
    this.textInput = new TextInput(fragment, this.textInputSettings);
    this.lines = this.textInput.lines;
    this.suffix = this.textInput.remaining.map(({ codePoint }) => codePoint);
  }

  #makeResult(timeStamp = Date.now()) {
    const textType = this.settings.get(lessonProps.type).textType;
    const stats =
      textType === TextType.MARKDOWN
        ? makeMarkdownStats(this.textInput.steps)
        : makeStats(this.textInput.steps);
    return Result.fromStats(
      this.lesson.keyboard.layout,
      textType,
      timeStamp,
      stats,
    );
  }
}
