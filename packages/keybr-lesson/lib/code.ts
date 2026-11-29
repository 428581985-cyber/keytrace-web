import { normalizeCodeSyntax } from "@keybr/code";
import { type Keyboard } from "@keybr/keyboard";
import { Letter, type PhoneticModel } from "@keybr/phonetic-model";
import { type RNGStream } from "@keybr/rand";
import { type KeyStatsMap } from "@keybr/result";
import { type Settings } from "@keybr/settings";
import { LessonKeys } from "./key.ts";
import { Lesson } from "./lesson.ts";
import { lessonProps } from "./settings.ts";

export class CodeLesson extends Lesson {
  constructor(settings: Settings, keyboard: Keyboard, model: PhoneticModel) {
    super(settings, keyboard, model);
  }

  override get letters(): readonly Letter[] {
    return Letter.programming;
  }

  override update(keyStatsMap: KeyStatsMap) {
    return LessonKeys.includeAll(keyStatsMap, this.createTarget());
  }

  override generate(lessonKeys: LessonKeys, rng: RNGStream) {
    const syntax = normalizeCodeSyntax(
      this.settings.get(lessonProps.code.syntax),
    );
    const flags = this.settings.get(lessonProps.code.flags);
    return syntax.generate(new Set(flags), rng);
  }
}
