import {
  decodeShuangpinSlotCodePoint,
  getShuangpinScheme,
  isZhLayout,
  isZhQuanpin,
  isZhShuangpin,
  Layout,
  ZH_SHUANGPIN_SCHEMES,
  type ZhShuangpinSchemeId,
} from "@keybr/keyboard";
import { type LessonKeys } from "@keybr/lesson";
import { type BooleanProp, type Settings } from "@keybr/settings";
import { type Char, textInputProps } from "@keybr/textinput";

const DISMISSED_IME_KEY = "keybr.dismissedImeSuggestion";
const DISMISSED_FUZZY_KEY = "keybr.dismissedFuzzyPairs";

export type ShuangpinSchemeChoice = {
  readonly layout: Layout;
  readonly schemeId: ZhShuangpinSchemeId;
  readonly labelZh: string;
  readonly labelEn: string;
};

export const SHUANGPIN_SCHEME_CHOICES: readonly ShuangpinSchemeChoice[] = [
  {
    layout: Layout.ZH_SP,
    schemeId: "zh-sp",
    labelZh: "小鹤双拼",
    labelEn: "Xiaohe",
  },
  {
    layout: Layout.ZH_SP_ZRM,
    schemeId: "zh-sp-zrm",
    labelZh: "自然码",
    labelEn: "Ziranma",
  },
  {
    layout: Layout.ZH_SP_MS,
    schemeId: "zh-sp-ms",
    labelZh: "微软双拼",
    labelEn: "Microsoft",
  },
  {
    layout: Layout.ZH_SP_SG,
    schemeId: "zh-sp-sg",
    labelZh: "搜狗双拼",
    labelEn: "Sogou",
  },
  {
    layout: Layout.ZH_SP_SD,
    schemeId: "zh-sp-sd",
    labelZh: "首道双拼",
    labelEn: "Shoudao",
  },
  {
    layout: Layout.ZH_SP_ABC,
    schemeId: "zh-sp-abc",
    labelZh: "智能 ABC",
    labelEn: "Smart ABC",
  },
  {
    layout: Layout.ZH_SP_ZG,
    schemeId: "zh-sp-zg",
    labelZh: "紫光双拼",
    labelEn: "Ziguang",
  },
  {
    layout: Layout.ZH_SP_JJ,
    schemeId: "zh-sp-jj",
    labelZh: "拼音加加",
    labelEn: "Pinyin++",
  },
];

export type FuzzyPairDescriptor = {
  readonly id: string;
  readonly label: string;
  readonly prop: BooleanProp;
  readonly role: "initial" | "final";
};

export const FUZZY_PAIR_DESCRIPTORS: readonly FuzzyPairDescriptor[] = [
  {
    id: "zhZ",
    label: "zh / z",
    prop: textInputProps.fuzzy.zhZ,
    role: "initial",
  },
  {
    id: "chC",
    label: "ch / c",
    prop: textInputProps.fuzzy.chC,
    role: "initial",
  },
  {
    id: "shS",
    label: "sh / s",
    prop: textInputProps.fuzzy.shS,
    role: "initial",
  },
  { id: "lN", label: "l / n", prop: textInputProps.fuzzy.lN, role: "initial" },
  { id: "fH", label: "f / h", prop: textInputProps.fuzzy.fH, role: "initial" },
  { id: "rL", label: "r / l", prop: textInputProps.fuzzy.rL, role: "initial" },
  {
    id: "enEng",
    label: "en / eng",
    prop: textInputProps.fuzzy.enEng,
    role: "final",
  },
  {
    id: "anAng",
    label: "an / ang",
    prop: textInputProps.fuzzy.anAng,
    role: "final",
  },
  {
    id: "inIng",
    label: "in / ing",
    prop: textInputProps.fuzzy.inIng,
    role: "final",
  },
  {
    id: "ianIang",
    label: "ian / iang",
    prop: textInputProps.fuzzy.ianIang,
    role: "final",
  },
  {
    id: "uanUang",
    label: "uan / uang",
    prop: textInputProps.fuzzy.uanUang,
    role: "final",
  },
];

export type ZhSuggestion =
  | {
      readonly kind: "shuangpin";
      readonly recommendedSchemeId: ZhShuangpinSchemeId;
    }
  | { readonly kind: "quanpin" }
  | { readonly kind: "fuzzy"; readonly pair: FuzzyPairDescriptor };

export function isImeSuggestionDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_IME_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissImeSuggestion(): void {
  try {
    window.localStorage.setItem(DISMISSED_IME_KEY, "1");
  } catch {
    // Ignore storage errors.
  }
}

export function readDismissedFuzzyPairs(): Set<string> {
  try {
    const raw = window.localStorage.getItem(DISMISSED_FUZZY_KEY);
    if (!raw) {
      return new Set();
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(
          parsed.filter((item): item is string => typeof item === "string"),
        )
      : new Set();
  } catch {
    return new Set();
  }
}

export function dismissFuzzyPair(pairId: string): void {
  const next = readDismissedFuzzyPairs();
  next.add(pairId);
  try {
    window.localStorage.setItem(DISMISSED_FUZZY_KEY, JSON.stringify([...next]));
  } catch {
    // Ignore storage errors.
  }
}

function getShuangpinKeyPairForFuzzy(
  schemeId: ZhShuangpinSchemeId,
  pairId: string,
): readonly [string, string] | null {
  const def = getShuangpinScheme(schemeId) ?? ZH_SHUANGPIN_SCHEMES["zh-sp"];
  switch (pairId) {
    case "zhZ":
      return [def.initials.zh, "z"];
    case "chC":
      return [def.initials.ch, "c"];
    case "shS":
      return [def.initials.sh, "s"];
    case "lN":
      return ["l", "n"];
    case "fH":
      return ["f", "h"];
    case "rL":
      return ["r", "l"];
    case "enEng":
      return [def.finals.en, def.finals.eng];
    case "anAng":
      return [def.finals.an, def.finals.ang];
    case "inIng":
      return [def.finals.in, def.finals.ing];
    case "ianIang":
      return [def.finals.ian, def.finals.iang];
    case "uanUang":
      return [def.finals.uan, def.finals.uang];
    default:
      return null;
  }
}

/**
 * Returns encoded slot codePoint pairs for enabled fuzzy-pinyin settings so
 * KeySetRow can visually merge mutually-fuzzy keys into a single rectangle.
 */
export function getEnabledShuangpinFuzzyPairs(
  schemeId: ZhShuangpinSchemeId,
  role: "initial" | "final",
  lessonKeys: LessonKeys,
  settings: Settings,
): readonly (readonly [number, number])[] {
  const keyToSlot = new Map<string, number>();
  for (const k of lessonKeys) {
    const decoded = decodeShuangpinSlotCodePoint(k.letter.codePoint);
    if (decoded != null && decoded.role === role) {
      keyToSlot.set(decoded.key.toLowerCase(), k.letter.codePoint);
    }
  }

  const pairs: [number, number][] = [];
  for (const desc of FUZZY_PAIR_DESCRIPTORS) {
    if (desc.role !== role || !settings.get(desc.prop)) {
      continue;
    }
    const keyPair = getShuangpinKeyPairForFuzzy(schemeId, desc.id);
    if (keyPair == null) {
      continue;
    }
    const slotA = keyToSlot.get(keyPair[0].toLowerCase());
    const slotB = keyToSlot.get(keyPair[1].toLowerCase());
    if (slotA != null && slotB != null && slotA !== slotB) {
      pairs.push([slotA, slotB]);
    }
  }
  return pairs;
}

const MULTI_CHAR_INITIALS = ["zh", "ch", "sh"] as const;
const SINGLE_CHAR_INITIALS = new Set([..."bpmfdtnlgkhjqxrzcsyw"]);

function splitQuanpinSyllable(word: string): {
  readonly initial: string;
  readonly final: string;
} | null {
  if (word.length < 2) {
    return null;
  }
  for (const init of MULTI_CHAR_INITIALS) {
    if (word.startsWith(init) && word.length > init.length) {
      return { initial: init, final: word.slice(init.length) };
    }
  }
  if (SINGLE_CHAR_INITIALS.has(word[0]) && word.length > 1) {
    return { initial: word[0], final: word.slice(1) };
  }
  return { initial: "", final: word };
}

function extractWordBounds(
  chars: readonly Char[],
  pos: number,
): { readonly start: number; readonly end: number; readonly word: string } {
  let start = pos;
  while (start > 0 && isAsciiLowerOrSemi(chars[start - 1].codePoint)) {
    start -= 1;
  }
  let end = pos;
  while (end < chars.length && isAsciiLowerOrSemi(chars[end].codePoint)) {
    end += 1;
  }
  let word = "";
  for (let i = start; i < end; i++) {
    word += String.fromCodePoint(chars[i].codePoint).toLowerCase();
  }
  return { start, end, word };
}

function isAsciiLowerOrSemi(cp: number): boolean {
  return (
    (cp >= 0x61 && cp <= 0x7a) || (cp >= 0x41 && cp <= 0x5a) || cp === 0x3b
  );
}

export class ZhAutoDetector {
  readonly #shuangpinScores = new Map<ZhShuangpinSchemeId, number>();
  #shuangpinHits = 0;
  #quanpinHits = 0;
  readonly #fuzzyHits = new Map<string, number>();

  reset(): void {
    this.#shuangpinScores.clear();
    this.#shuangpinHits = 0;
    this.#quanpinHits = 0;
    this.#fuzzyHits.clear();
  }

  observeMismatch({
    layout,
    chars,
    pos,
    typedCodePoint,
    settings,
  }: {
    readonly layout: Layout;
    readonly chars: readonly Char[];
    readonly pos: number;
    readonly typedCodePoint: number;
    readonly settings: Settings;
  }): ZhSuggestion | null {
    if (
      !isZhLayout(layout) ||
      pos < 0 ||
      pos >= chars.length ||
      !isAsciiLowerOrSemi(typedCodePoint)
    ) {
      return null;
    }

    const expectedChar = String.fromCodePoint(
      chars[pos].codePoint,
    ).toLowerCase();
    const typedChar = String.fromCodePoint(typedCodePoint).toLowerCase();
    if (expectedChar === typedChar) {
      return null;
    }

    const { start, word } = extractWordBounds(chars, pos);
    const offset = pos - start;

    // 1. Detect fuzzy-pinyin confusion first (works in both Shuangpin and Quanpin).
    const fuzzySuggestion = this.#observeFuzzy(
      layout,
      word,
      offset,
      expectedChar,
      typedChar,
      settings,
    );
    if (fuzzySuggestion != null) {
      return fuzzySuggestion;
    }

    if (isImeSuggestionDismissed()) {
      return null;
    }

    // 2. Quanpin -> Shuangpin detection.
    if (isZhQuanpin(layout.language)) {
      const split = splitQuanpinSyllable(word);
      if (split != null) {
        let matchedAny = false;
        for (const choice of SHUANGPIN_SCHEME_CHOICES) {
          const def = ZH_SHUANGPIN_SCHEMES[choice.schemeId];
          const initMatch =
            offset === 0 &&
            (split.initial === "zh" ||
              split.initial === "ch" ||
              split.initial === "sh") &&
            def.initials[split.initial] === typedChar;
          const finalKey = (def.finals as Record<string, string | undefined>)[
            split.final
          ];
          const finalMatch =
            offset === split.initial.length &&
            split.final.length >= 2 &&
            finalKey != null &&
            finalKey === typedChar &&
            finalKey !== expectedChar;
          if (initMatch || finalMatch) {
            matchedAny = true;
            this.#shuangpinScores.set(
              choice.schemeId,
              (this.#shuangpinScores.get(choice.schemeId) ?? 0) + 1,
            );
          }
        }
        if (matchedAny) {
          this.#shuangpinHits += 1;
          if (this.#shuangpinHits >= 3) {
            let best: ZhShuangpinSchemeId = "zh-sp";
            let bestScore = -1;
            for (const choice of SHUANGPIN_SCHEME_CHOICES) {
              const score = this.#shuangpinScores.get(choice.schemeId) ?? 0;
              if (score > bestScore) {
                bestScore = score;
                best = choice.schemeId;
              }
            }
            return { kind: "shuangpin", recommendedSchemeId: best };
          }
        }
      }
      return null;
    }

    // 3. Shuangpin -> Quanpin detection.
    if (isZhShuangpin(layout.language)) {
      const schemeId = (
        layout.id in ZH_SHUANGPIN_SCHEMES ? layout.id : "zh-sp"
      ) as ZhShuangpinSchemeId;
      const def = ZH_SHUANGPIN_SCHEMES[schemeId];
      const isInitialPos = offset % 2 === 0;
      let isQuanpinLike = false;

      if (isInitialPos) {
        if (
          (expectedChar === def.initials.zh && typedChar === "z") ||
          (expectedChar === def.initials.ch && typedChar === "c") ||
          (expectedChar === def.initials.sh && typedChar === "s")
        ) {
          isQuanpinLike = true;
        }
      } else {
        for (const [finalName, key] of Object.entries(def.finals)) {
          if (
            key === expectedChar &&
            finalName.length >= 2 &&
            finalName[0] === typedChar
          ) {
            isQuanpinLike = true;
            break;
          }
        }
      }

      if (isQuanpinLike) {
        this.#quanpinHits += 1;
        if (this.#quanpinHits >= 4) {
          return { kind: "quanpin" };
        }
      }
    }

    return null;
  }

  #observeFuzzy(
    layout: Layout,
    word: string,
    offset: number,
    expectedChar: string,
    typedChar: string,
    settings: Settings,
  ): ZhSuggestion | null {
    const dismissed = readDismissedFuzzyPairs();
    let matchedPair: FuzzyPairDescriptor | null = null;

    if (isZhShuangpin(layout.language)) {
      const schemeId = (
        layout.id in ZH_SHUANGPIN_SCHEMES ? layout.id : "zh-sp"
      ) as ZhShuangpinSchemeId;
      const role: "initial" | "final" = offset % 2 === 0 ? "initial" : "final";
      for (const desc of FUZZY_PAIR_DESCRIPTORS) {
        if (
          desc.role !== role ||
          settings.get(desc.prop) ||
          dismissed.has(desc.id)
        ) {
          continue;
        }
        const keyPair = getShuangpinKeyPairForFuzzy(schemeId, desc.id);
        if (
          keyPair != null &&
          ((expectedChar === keyPair[0] && typedChar === keyPair[1]) ||
            (expectedChar === keyPair[1] && typedChar === keyPair[0]))
        ) {
          matchedPair = desc;
          break;
        }
      }
    } else if (isZhQuanpin(layout.language)) {
      const split = splitQuanpinSyllable(word);
      if (split != null) {
        const candidateId = detectQuanpinFuzzyId(
          split.initial,
          split.final,
          offset,
          expectedChar,
          typedChar,
        );
        if (candidateId != null && !dismissed.has(candidateId)) {
          const found = FUZZY_PAIR_DESCRIPTORS.find(
            (d) => d.id === candidateId && !settings.get(d.prop),
          );
          if (found != null) {
            matchedPair = found;
          }
        }
      }
    }

    if (matchedPair == null) {
      return null;
    }

    const nextCount = (this.#fuzzyHits.get(matchedPair.id) ?? 0) + 1;
    this.#fuzzyHits.set(matchedPair.id, nextCount);
    if (nextCount >= 3) {
      return { kind: "fuzzy", pair: matchedPair };
    }
    return null;
  }
}

function detectQuanpinFuzzyId(
  initial: string,
  final: string,
  offset: number,
  expectedChar: string,
  typedChar: string,
): string | null {
  if (offset === 0) {
    if (
      (expectedChar === "l" && typedChar === "n") ||
      (expectedChar === "n" && typedChar === "l")
    ) {
      return "lN";
    }
    if (
      (expectedChar === "f" && typedChar === "h") ||
      (expectedChar === "h" && typedChar === "f")
    ) {
      return "fH";
    }
    if (
      (expectedChar === "r" && typedChar === "l") ||
      (expectedChar === "l" && typedChar === "r")
    ) {
      return "rL";
    }
  }
  // Missing 'h' in zh/ch/sh or extra 'h' after z/c/s.
  if (offset === 1) {
    if (initial === "zh" && expectedChar === "h" && typedChar === final[0]) {
      return "zhZ";
    }
    if (initial === "ch" && expectedChar === "h" && typedChar === final[0]) {
      return "chC";
    }
    if (initial === "sh" && expectedChar === "h" && typedChar === final[0]) {
      return "shS";
    }
    if (initial === "z" && typedChar === "h") {
      return "zhZ";
    }
    if (initial === "c" && typedChar === "h") {
      return "chC";
    }
    if (initial === "s" && typedChar === "h") {
      return "shS";
    }
  }
  // Extra 'g' after an/en/in/ian/uan or missing 'g' in ang/eng/ing/iang/uang.
  const finalOffset = offset - initial.length;
  if (finalOffset === final.length - 1 && expectedChar === "g") {
    if (final === "ang") return "anAng";
    if (final === "eng") return "enEng";
    if (final === "ing") return "inIng";
    if (final === "iang") return "ianIang";
    if (final === "uang") return "uanUang";
  }
  if (typedChar === "g" && finalOffset === final.length) {
    if (final === "an") return "anAng";
    if (final === "en") return "enEng";
    if (final === "in") return "inIng";
    if (final === "ian") return "ianIang";
    if (final === "uan") return "uanUang";
  }
  return null;
}
