import { type Keyboard } from "@keybr/keyboard";
import { Letter, type PhoneticModel } from "@keybr/phonetic-model";
import { type RNGStream } from "@keybr/rand";
import { type KeyStatsMap } from "@keybr/result";
import { type Settings } from "@keybr/settings";
import {
  flattenStyledText,
  type StyledText,
  type StyledTextSpan,
} from "@keybr/textinput";
import { LessonKey, LessonKeys } from "./key.ts";
import { Lesson } from "./lesson.ts";
import {
  isKeyPassedForReviewMode,
  resolveReviewMode,
  resolveReviewThreshold,
} from "./review.ts";
import {
  DEFAULT_MARKDOWN_FLAGS,
  lessonProps,
  type MarkdownFlag,
} from "./settings.ts";
import { computeLessonKeyWeights } from "./weights.ts";

const CANDIDATE_COUNT = 12;
const TOP_CANDIDATE_COUNT = 3;

type SpanItem = string | StyledTextSpan;

type BlockResult = {
  readonly spans: readonly SpanItem[];
  readonly lines: number;
};

const HEADING_WORDS = ["Note", "Plan", "API", "Guide", "Tips", "Log", "Docs"];
const BOLD_WORDS = ["bold", "key", "core", "fast", "main", "sync"];
const ITALIC_WORDS = ["em", "note", "tip", "hint", "soft", "flow"];
const STRIKE_WORDS = ["old", "drop", "skip", "v1", "wip", "tmp"];
const LINK_LABELS = ["doc", "api", "home", "ref", "spec", "top"];
const LINK_URLS = ["/api", "a.io", "/doc", "#h1", "x.dev", "/v2"];
const IMG_ALTS = ["img", "pic", "ui", "map", "icon"];
const IMG_SRCS = ["a.png", "/ui.svg", "bg.jpg", "p.webp"];
const LIST_ITEMS = ["init", "step", "run", "test", "save", "sync"];
const TASK_TODO = ["todo", "fix", "add", "edit", "lint"];
const TASK_DONE = ["done", "pass", "ok", "ship", "read"];
const CODE_INLINE = ["fn()", "md", "x=1", "npm", "git", "a[0]"];
const CODE_LANGS = ["ts", "js", "py", "sh"];
const CODE_BODIES = ["const x = 1", "run(a, b)", "x = a + 1", "echo $OK"];
const TABLE_COLS = [
  ["k", "v", "a", "1"],
  ["id", "ok", "x", "y"],
  ["fn", "ms", "go", "9"],
] as const;
const MATH_EXPRS = ["x^2 + y", "a = b + 1", "n * 2", "f(x) = 0"];
const CALLOUT_KINDS = ["NOTE", "TIP", "WARNING"] as const;
const WIKI_TARGETS = ["doc", "api#v1", "note", "md/key"];

function pick<T>(list: readonly T[], rng: RNGStream): T {
  return list[Math.floor(rng() * list.length) % list.length];
}

function syn(text: string): StyledTextSpan {
  return { cls: "md-syntax", text };
}

function isyn(text: string): StyledTextSpan {
  return { cls: "md-inline-syntax", text };
}

function span(cls: string, text: string): StyledTextSpan {
  return { cls, text };
}

function makeHeadingBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const level = pick(["# ", "## ", "### "], rng);
  const title = minimal ? "a" : pick(HEADING_WORDS, rng);
  return {
    spans: [syn(level), span("md-heading", title)],
    lines: 1,
  };
}

function makeEmphasisBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const b = minimal ? "a" : pick(BOLD_WORDS, rng);
  const i = minimal ? "b" : pick(ITALIC_WORDS, rng);
  const s = minimal ? "x" : pick(STRIKE_WORDS, rng);
  const variant = Math.floor(rng() * 3);
  if (variant === 0) {
    return {
      spans: [
        isyn("**"),
        span("md-bold", b),
        isyn("**"),
        " ",
        isyn("*"),
        span("md-italic", i),
        isyn("*"),
        " ",
        isyn("~~"),
        span("md-strike", s),
        isyn("~~"),
      ],
      lines: 1,
    };
  }
  if (variant === 1) {
    return {
      spans: [
        isyn("__"),
        span("md-bold", b),
        isyn("__"),
        " ",
        isyn("_"),
        span("md-italic", i),
        isyn("_"),
        " ",
        isyn("~~"),
        span("md-strike", s),
        isyn("~~"),
      ],
      lines: 1,
    };
  }
  return {
    spans: [
      isyn("**"),
      span("md-bold", b),
      isyn("**"),
      ": ",
      isyn("*"),
      span("md-italic", i),
      isyn("*"),
    ],
    lines: 1,
  };
}

function makeLinksBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const label = minimal ? "a" : pick(LINK_LABELS, rng);
  const url = minimal ? "url" : pick(LINK_URLS, rng);
  const alt = minimal ? "img" : pick(IMG_ALTS, rng);
  const src = minimal ? "a.png" : pick(IMG_SRCS, rng);
  const variant = Math.floor(rng() * 3);
  if (variant === 0) {
    return {
      spans: [
        isyn("["),
        span("md-link", label),
        isyn("]("),
        span("md-url", url),
        isyn(")"),
        " ",
        isyn("!["),
        span("md-link", alt),
        isyn("]("),
        span("md-url", src),
        isyn(")"),
      ],
      lines: 1,
    };
  }
  if (variant === 1) {
    const label2 = minimal ? "b" : pick(LINK_LABELS, rng);
    const url2 = minimal ? "/x" : pick(LINK_URLS, rng);
    return {
      spans: [
        isyn("["),
        span("md-link", label),
        isyn("]("),
        span("md-url", url),
        isyn(")"),
        " ",
        isyn("["),
        span("md-link", label2),
        isyn("]("),
        span("md-url", url2),
        isyn(")"),
      ],
      lines: 1,
    };
  }
  return {
    spans: [
      isyn("!["),
      span("md-link", alt),
      isyn("]("),
      span("md-url", src),
      isyn(")"),
      " ",
      isyn("["),
      span("md-link", label),
      isyn("]("),
      span("md-url", url),
      isyn(")"),
    ],
    lines: 1,
  };
}

function makeListsBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const variant = Math.floor(rng() * 3);
  if (variant === 0) {
    const todo = minimal ? "a" : pick(TASK_TODO, rng);
    const done = minimal ? "b" : pick(TASK_DONE, rng);
    return {
      spans: [syn("- [ ] "), todo, "\n", syn("- [x] "), done],
      lines: 2,
    };
  }
  if (variant === 1) {
    const a = minimal ? "a" : pick(LIST_ITEMS, rng);
    const b = minimal ? "b" : pick(LIST_ITEMS, rng);
    return {
      spans: [syn("- "), a, "\n", syn("1. "), b],
      lines: 2,
    };
  }
  const q = minimal ? "a" : pick(ITALIC_WORDS, rng);
  const b = minimal ? "x" : pick(BOLD_WORDS, rng);
  return {
    spans: [
      syn("> "),
      span("md-quote", `${q}: `),
      isyn("**"),
      span("md-bold", b),
      isyn("**"),
    ],
    lines: 1,
  };
}

function makeCodeTableBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const variant = Math.floor(rng() * 3);
  if (variant === 0) {
    const c1 = minimal ? "a" : pick(CODE_INLINE, rng);
    const c2 = minimal ? "x" : pick(CODE_INLINE, rng);
    return {
      spans: [
        isyn("`"),
        span("md-code", c1),
        isyn("`"),
        " ",
        isyn("`"),
        span("md-code", c2),
        isyn("`"),
      ],
      lines: 1,
    };
  }
  if (variant === 1) {
    const lang = minimal ? "ts" : pick(CODE_LANGS, rng);
    const body = minimal ? "x = 1" : pick(CODE_BODIES, rng);
    return {
      spans: [syn("```" + lang), "\n", span("md-code", body), "\n", syn("```")],
      lines: 3,
    };
  }
  const [h1, h2, v1, v2] = minimal
    ? (["a", "b", "x", "1"] as const)
    : pick(TABLE_COLS, rng);
  return {
    spans: [
      syn("| "),
      h1,
      syn(" | "),
      h2,
      syn(" |"),
      "\n",
      syn("| --- | --- |"),
      "\n",
      syn("| "),
      v1,
      syn(" | "),
      v2,
      syn(" |"),
    ],
    lines: 3,
  };
}

function makeExtendedBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const variant = Math.floor(rng() * 3);
  if (variant === 0) {
    const expr = minimal ? "x=1" : pick(MATH_EXPRS, rng);
    return {
      spans: [isyn("$$"), span("md-code", expr), isyn("$$")],
      lines: 1,
    };
  }
  if (variant === 1) {
    const kind = pick(CALLOUT_KINDS, rng);
    const body = minimal ? "a" : pick(ITALIC_WORDS, rng);
    return {
      spans: [syn(`> [!${kind}] `), span("md-quote", body)],
      lines: 1,
    };
  }
  const wiki = minimal ? "a" : pick(WIKI_TARGETS, rng);
  const expr = minimal ? "x" : pick(MATH_EXPRS, rng);
  return {
    spans: [
      isyn("[["),
      span("md-link", wiki),
      isyn("]]"),
      " ",
      isyn("$"),
      span("md-code", expr),
      isyn("$"),
    ],
    lines: 1,
  };
}

type BlockSpec = {
  readonly flag: MarkdownFlag;
  readonly required: string;
  readonly build: (minimal: boolean, rng: RNGStream) => BlockResult;
};

function makeQuoteBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const q = minimal ? "a" : pick(ITALIC_WORDS, rng);
  const b = minimal ? "x" : pick(BOLD_WORDS, rng);
  return {
    spans: [
      syn("> "),
      span("md-quote", `${q} `),
      isyn("**"),
      span("md-bold", b),
      isyn("**"),
    ],
    lines: 1,
  };
}

function makeBulletBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const a = minimal ? "a" : pick(LIST_ITEMS, rng);
  const b = minimal ? "b" : pick(LIST_ITEMS, rng);
  return {
    spans: [syn("- "), a, "\n", syn("- "), b],
    lines: 2,
  };
}

function makeTaskBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const todo = minimal ? "a" : pick(TASK_TODO, rng);
  const done = minimal ? "b" : pick(TASK_DONE, rng);
  return {
    spans: [syn("- [ ] "), todo, "\n", syn("- [x] "), done],
    lines: 2,
  };
}

function makeOrderedBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const a = minimal ? "a" : pick(LIST_ITEMS, rng);
  const b = minimal ? "b" : pick(LIST_ITEMS, rng);
  return {
    spans: [syn("1. "), a, "\n", syn("2. "), b],
    lines: 2,
  };
}

function makeInlineCodeBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const c1 = minimal ? "a" : pick(["md", "npm", "git", "key"], rng);
  const c2 = minimal ? "x" : pick(["md", "npm", "git", "run"], rng);
  return {
    spans: [
      isyn("`"),
      span("md-code", c1),
      isyn("`"),
      " ",
      isyn("`"),
      span("md-code", c2),
      isyn("`"),
    ],
    lines: 1,
  };
}

function makeFencedCodeBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const lang = minimal ? "ts" : pick(CODE_LANGS, rng);
  const body = minimal ? "x = 1" : pick(CODE_BODIES, rng);
  return {
    spans: [syn("```" + lang), "\n", span("md-code", body), "\n", syn("```")],
    lines: 3,
  };
}

function makeTableBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const [h1, h2, v1, v2] = minimal
    ? (["a", "b", "x", "1"] as const)
    : pick(TABLE_COLS, rng);
  return {
    spans: [
      syn("| "),
      h1,
      syn(" | "),
      h2,
      syn(" |"),
      "\n",
      syn("| --- | --- |"),
      "\n",
      syn("| "),
      v1,
      syn(" | "),
      v2,
      syn(" |"),
    ],
    lines: 3,
  };
}

function makeStarEmphasisBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const b = minimal ? "a" : pick(BOLD_WORDS, rng);
  const i = minimal ? "b" : pick(ITALIC_WORDS, rng);
  return {
    spans: [
      isyn("**"),
      span("md-bold", b),
      isyn("**"),
      " ",
      isyn("*"),
      span("md-italic", i),
      isyn("*"),
    ],
    lines: 1,
  };
}

function makeStrikeBlock(minimal: boolean, rng: RNGStream): BlockResult {
  const s = minimal ? "x" : pick(STRIKE_WORDS, rng);
  const b = minimal ? "a" : pick(BOLD_WORDS, rng);
  return {
    spans: [
      isyn("~~"),
      span("md-strike", s),
      isyn("~~"),
      " ",
      isyn("**"),
      span("md-bold", b),
      isyn("**"),
    ],
    lines: 1,
  };
}

function makeUnderscoreEmphasisBlock(
  minimal: boolean,
  rng: RNGStream,
): BlockResult {
  const b = minimal ? "a" : pick(BOLD_WORDS, rng);
  const i = minimal ? "b" : pick(ITALIC_WORDS, rng);
  return {
    spans: [
      isyn("__"),
      span("md-bold", b),
      isyn("__"),
      " ",
      isyn("_"),
      span("md-italic", i),
      isyn("_"),
    ],
    lines: 1,
  };
}

const BLOCK_SPECS: readonly BlockSpec[] = [
  { flag: "basic", required: "#", build: makeHeadingBlock },
  { flag: "basic", required: "*", build: makeStarEmphasisBlock },
  { flag: "basic", required: "*~", build: makeStrikeBlock },
  { flag: "basic", required: "_", build: makeUnderscoreEmphasisBlock },
  { flag: "basic", required: "*~:", build: makeEmphasisBlock },
  { flag: "lists", required: "-", build: makeBulletBlock },
  { flag: "lists", required: ">*", build: makeQuoteBlock },
  { flag: "lists", required: "-[]", build: makeTaskBlock },
  { flag: "lists", required: ".", build: makeOrderedBlock },
  { flag: "lists", required: ">*:", build: makeListsBlock },
  { flag: "links", required: "[]()/", build: makeLinksBlock },
  { flag: "links", required: "![]().", build: makeLinksBlock },
  { flag: "codeTable", required: "`", build: makeInlineCodeBlock },
  { flag: "codeTable", required: "`=", build: makeFencedCodeBlock },
  { flag: "codeTable", required: "|-", build: makeTableBlock },
  { flag: "extended", required: "$=", build: makeExtendedBlock },
  { flag: "extended", required: ">![]", build: makeExtendedBlock },
  { flag: "extended", required: "[]$", build: makeExtendedBlock },
];

function isAllowedByUnlocked(
  required: string,
  unlocked: ReadonlySet<number>,
): boolean {
  for (let i = 0; i < required.length; i++) {
    const cp = required.charCodeAt(i);
    if (unlocked.has(cp)) {
      continue;
    }
    // Allow natural closing partner when opening bracket is unlocked so syntax stays valid.
    if (cp === 0x005d /* ] */ && unlocked.has(0x005b /* [ */)) {
      continue;
    }
    if (cp === 0x0029 /* ) */ && unlocked.has(0x0028 /* ( */)) {
      continue;
    }
    if (
      (cp === 0x002f /* / */ || cp === 0x002e) /* . */ &&
      unlocked.has(0x0028 /* ( */)
    ) {
      continue;
    }
    return false;
  }
  return true;
}

function generateDocument(
  flags: readonly string[],
  minimal: boolean,
  rng: RNGStream,
  unlockedCodePoints: ReadonlySet<number> | null,
): StyledText {
  const activeFlags: readonly MarkdownFlag[] =
    flags.length > 0
      ? (flags as readonly MarkdownFlag[])
      : DEFAULT_MARKDOWN_FLAGS;
  const activeSet = new Set<string>(activeFlags);

  let pool = BLOCK_SPECS.filter((spec) => {
    if (!activeSet.has(spec.flag)) {
      return false;
    }
    if (unlockedCodePoints == null) {
      return true;
    }
    return isAllowedByUnlocked(spec.required, unlockedCodePoints);
  });

  // Fallback if user disabled flags that don't match early unlocked keys yet.
  if (pool.length === 0) {
    pool = BLOCK_SPECS.filter((spec) => activeSet.has(spec.flag));
  }
  if (pool.length === 0) {
    pool = BLOCK_SPECS.slice(0, 4);
  }

  const targetLines = 4 + Math.floor(rng() * 3); // 4..6 lines
  const output: SpanItem[] = [];
  let lineCount = 0;

  if (
    activeSet.has("basic") &&
    (unlockedCodePoints == null || unlockedCodePoints.has(0x0023 /* # */)) &&
    rng() < 0.65
  ) {
    const heading = makeHeadingBlock(minimal, rng);
    output.push(...heading.spans);
    lineCount += heading.lines;
  }

  let guard = 0;
  while (lineCount < targetLines && guard < 14) {
    guard += 1;
    const remaining = targetLines - lineCount;
    const spec = pick(pool, rng);
    const block = spec.build(minimal, rng);
    if (block.lines > remaining + 1 && lineCount >= 3) {
      continue;
    }
    if (output.length > 0) {
      output.push("\n");
    }
    output.push(...block.spans);
    lineCount += block.lines;
  }

  if (lineCount < 2) {
    const extra = pick(pool, rng).build(minimal, rng);
    if (output.length > 0) {
      output.push("\n");
    }
    output.push(...extra.spans);
  }

  return output;
}

export class MarkdownLesson extends Lesson {
  #keyWeights = new Map<number, number>();
  #stickyFocusCodePoint: number | null = null;

  constructor(settings: Settings, keyboard: Keyboard, model: PhoneticModel) {
    super(settings, keyboard, model);
  }

  override get letters(): readonly Letter[] {
    return Letter.markdown;
  }

  override update(
    keyStatsMap: KeyStatsMap,
    options?: { readonly persistFocus?: boolean },
  ) {
    const persistFocus = options?.persistFocus ?? true;
    const target = this.createTarget();
    const progressive = this.settings.get(lessonProps.markdown.progressive);
    if (!progressive) {
      const lessonKeys = LessonKeys.includeAll(keyStatsMap, target);
      this.#keyWeights = computeLessonKeyWeights(lessonKeys);
      if (persistFocus) {
        this.#stickyFocusCodePoint = null;
      }
      return lessonKeys;
    }

    const keys = [...keyStatsMap].map((ks) => LessonKey.from(ks, target));
    const lessonKeys = new LessonKeys(keys);
    const reviewMode = resolveReviewMode(this.settings);
    const reviewThreshold = resolveReviewThreshold(this.settings);
    const minUnlocked = Math.min(4, keys.length);

    // 1) 前 minUnlocked 个基础符号以及历史上曾达标的符号保持已解锁（不回锁）。
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (i < minUnlocked || (key.bestConfidence ?? 0) >= 1) {
        lessonKeys.include(key.letter);
      }
    }

    // 2) 检查已解锁符号中是否存在未通过当前复习策略（未达标 / 退步待复习 / 严格掉速）的符号：
    //    保留粘性焦点（练完当前正在练的符号再切回复习），无粘性时优先最慢的待复习符号；
    //    全部通过后才解锁下一个新符号。
    const includedPending = keys.filter(
      (k) =>
        Boolean(lessonKeys.find(k.letter.codePoint)?.isIncluded) &&
        !isKeyPassedForReviewMode(k, reviewMode, { reviewThreshold }),
    );
    const hasAnyStats = keys.some(
      (k) => k.samples.length > 0 || k.timeToType != null,
    );
    let focused: LessonKey | null = null;
    if (includedPending.length > 0) {
      const sticky =
        hasAnyStats && this.#stickyFocusCodePoint != null
          ? (includedPending.find(
              (k) => k.letter.codePoint === this.#stickyFocusCodePoint,
            ) ?? null)
          : null;
      if (sticky != null) {
        focused = sticky;
      } else {
        const sorted = [...includedPending].sort((a, b) => {
          const aMeasured = a.timeToType != null && a.timeToType > 0;
          const bMeasured = b.timeToType != null && b.timeToType > 0;
          if (aMeasured !== bMeasured) {
            return aMeasured ? -1 : 1;
          }
          return (b.timeToType ?? 0) - (a.timeToType ?? 0);
        });
        focused = sorted[0] ?? null;
      }
    } else {
      const nextLocked = keys.find(
        (k) => !lessonKeys.find(k.letter.codePoint)?.isIncluded,
      );
      if (nextLocked != null) {
        lessonKeys.include(nextLocked.letter);
        focused = nextLocked;
      }
    }

    if (focused != null) {
      lessonKeys.focus(focused.letter);
      if (persistFocus) {
        this.#stickyFocusCodePoint = hasAnyStats
          ? focused.letter.codePoint
          : null;
      }
    } else if (persistFocus) {
      this.#stickyFocusCodePoint = null;
    }
    this.#keyWeights = computeLessonKeyWeights(lessonKeys);
    return lessonKeys;
  }

  override generate(lessonKeys: LessonKeys, rng: RNGStream): StyledText {
    const flags = this.settings.get(lessonProps.markdown.flags);
    const minimal = this.settings.get(lessonProps.markdown.minimal);
    const progressive = this.settings.get(lessonProps.markdown.progressive);
    const unlockedSet = progressive
      ? new Set(lessonKeys.findIncludedKeys().map((k) => k.letter.codePoint))
      : null;
    const focusedCp = lessonKeys.findFocusedKey()?.letter.codePoint ?? null;

    let hasWeightedSymbol = focusedCp != null;
    if (!hasWeightedSymbol) {
      for (const w of this.#keyWeights.values()) {
        if (w > 1.05) {
          hasWeightedSymbol = true;
          break;
        }
      }
    }
    if (!hasWeightedSymbol) {
      return generateDocument(flags, minimal, rng, unlockedSet);
    }

    const candidates: { readonly text: StyledText; readonly score: number }[] =
      [];
    for (let c = 0; c < CANDIDATE_COUNT; c++) {
      const candidate = generateDocument(flags, minimal, rng, unlockedSet);
      const frag = flattenStyledText(candidate);
      let symCount = 0;
      let excess = 0;
      let focusedCount = 0;
      const weakSet = new Set<number>();
      for (let i = 0; i < frag.length; i++) {
        const cp = frag.charCodeAt(i);
        if (focusedCp != null && cp === focusedCp) {
          focusedCount += 1;
        }
        const w = this.#keyWeights.get(cp);
        if (w !== undefined) {
          symCount += 1;
          excess += Math.max(0, w - 1);
          if (w > 1.15) {
            weakSet.add(cp);
          }
        }
      }
      const focusBonus = focusedCount > 0 ? 1.8 + 0.25 * focusedCount : 0;
      const score =
        1 +
        focusBonus +
        (symCount > 0 ? excess / symCount : 0) +
        0.35 * weakSet.size;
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
