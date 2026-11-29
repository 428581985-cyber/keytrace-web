import { normalizeCodeSyntax } from "@keybr/code";
import { type Keyboard } from "@keybr/keyboard";
import { Letter, type PhoneticModel } from "@keybr/phonetic-model";
import { type RNGStream } from "@keybr/rand";
import { type KeyStatsMap } from "@keybr/result";
import { type Settings } from "@keybr/settings";
import { flattenStyledText, type StyledText } from "@keybr/textinput";
import { LessonKeys } from "./key.ts";
import { Lesson } from "./lesson.ts";
import { lessonProps } from "./settings.ts";
import { computeLessonKeyWeights } from "./weights.ts";

const CANDIDATE_COUNT = 12;
const TOP_CANDIDATE_COUNT = 3;

export class CodeLesson extends Lesson {
  #keyWeights = new Map<number, number>();

  constructor(settings: Settings, keyboard: Keyboard, model: PhoneticModel) {
    super(settings, keyboard, model);
  }

  override get letters(): readonly Letter[] {
    return Letter.programming;
  }

  override update(keyStatsMap: KeyStatsMap) {
    const lessonKeys = LessonKeys.includeAll(keyStatsMap, this.createTarget());
    this.#keyWeights = computeLessonKeyWeights(lessonKeys);
    return lessonKeys;
  }

  override generate(lessonKeys: LessonKeys, rng: RNGStream) {
    const syntax = normalizeCodeSyntax(
      this.settings.get(lessonProps.code.syntax),
    );
    const flags = this.settings.get(lessonProps.code.flags);
    const flagSet = new Set(flags);

    let hasWeightedSymbol = false;
    for (const w of this.#keyWeights.values()) {
      if (w > 1.05) {
        hasWeightedSymbol = true;
        break;
      }
    }
    if (!hasWeightedSymbol) {
      return syntax.generate(flagSet, rng);
    }

    const candidates: { readonly text: StyledText; readonly score: number }[] =
      [];
    for (let c = 0; c < CANDIDATE_COUNT; c++) {
      const candidate = syntax.generate(flagSet, rng);
      const frag = flattenStyledText(candidate);
      let symCount = 0;
      let excess = 0;
      const weakSet = new Set<number>();
      for (let i = 0; i < frag.length; i++) {
        const cp = frag.charCodeAt(i);
        const w = this.#keyWeights.get(cp);
        if (w !== undefined) {
          symCount += 1;
          excess += Math.max(0, w - 1);
          if (w > 1.15) {
            weakSet.add(cp);
          }
        }
      }
      const score =
        1 + (symCount > 0 ? excess / symCount : 0) + 0.35 * weakSet.size;
      candidates.push({ text: candidate, score });
    }

    candidates.sort((a, b) => b.score - a.score);
    const top = candidates.slice(0, TOP_CANDIDATE_COUNT);
    let totalScore = 0;
    for (const item of top) {
      totalScore += item.score;
    }
    let r = rng() * totalScore;
    for (const item of top) {
      r -= item.score;
      if (r <= 0) {
        return item.text;
      }
    }
    return top[top.length - 1].text;
  }
}
