import { type WordList } from "@keybr/content";
import {
  decodeShuangpinSlotCodePoint,
  encodeShuangpinSlotCodePoint,
  getShuangpinRoleSlots,
  getShuangpinRoleSoundLabel,
  isConsonantInitialKey,
  isZhLanguage,
  isZhQuanpin,
  isZhShuangpinSchemeId,
  type Keyboard,
  type Layout,
  layoutUsesSemicolon,
  type ZhShuangpinSchemeId,
  type ZhSpRole,
} from "@keybr/keyboard";
import { Filter, Letter, type PhoneticModel } from "@keybr/phonetic-model";
import { randomSample, type RNGStream } from "@keybr/rand";
import {
  type KeySampleSummary,
  type KeyStatsMap,
  makeKeyStatsMap,
  summarizeKeySamples,
} from "@keybr/result";
import { type Settings } from "@keybr/settings";
import { isQuanpinIdiom } from "@keybr/textinput";
import { Dictionary, filterWordList } from "./dictionary.ts";
import { LessonKey, LessonKeys } from "./key.ts";
import { Lesson } from "./lesson.ts";
import { lessonProps } from "./settings.ts";
import { generateFragment } from "./text/fragment.ts";
import {
  mangledWords,
  phoneticWords,
  randomWords,
  uniqueWords,
} from "./text/words.ts";
import {
  computeKeyFrictionScore,
  computeLessonKeyWeights,
  computeMedian,
  computeShuangpinRoleWeights,
} from "./weights.ts";
import { orderZhLetters } from "./zh-curriculum.ts";

export type GuidedLessonOptions = {
  readonly unlockAllKeys?: boolean;
};

export type ShuangpinRoleFocus = {
  readonly slotCodePoint: number;
  readonly asciiCodePoint: number;
  readonly key: string;
  readonly role: ZhSpRole;
  readonly soundLabel: string;
  readonly lessonKey: LessonKey;
  readonly isUserLocked: boolean;
};

export type ShuangpinRoleState = {
  readonly schemeId: ZhShuangpinSchemeId;
  readonly roleStatsMap: KeyStatsMap;
  readonly roleLessonKeys: LessonKeys;
  readonly initialLessonKeys: LessonKeys;
  readonly finalLessonKeys: LessonKeys;
  readonly focusedRole: ShuangpinRoleFocus | null;
};

/** 中文抽词冷却窗口：近期抽过的词短期内不重复，避免低频键（如 v/p/f）词池复读 */
const ZH_COOLDOWN_WINDOW = 16;
/** 英文自然词抽样冷却窗口：加权偏向弱键的同时避免短期复读 */
const EN_COOLDOWN_WINDOW = 10;

/**
 * Keybr's bundled EN dictionary appends ~1,564 obscure alphabetical entries
 * (indices 8436..9999) to cover rare letters like z/q/x/j. Detect and strip
 * that trailing alphabetical run while preserving short test wordlists.
 */
export function stripAlphabeticalTail(
  words: readonly string[],
  minRunLength = 100,
): readonly string[] {
  if (words.length < minRunLength) {
    return words;
  }
  let runStart = words.length - 1;
  while (runStart > 0 && words[runStart - 1] <= words[runStart]) {
    runStart -= 1;
  }
  return words.length - runStart >= minRunLength
    ? words.slice(0, runStart)
    : words;
}

const COMMON_NATURAL_WORD_LIMIT = 5000;

const ZH_SP_LOCKED_FOCUS_KEY = "keybr.zh.lockedFocusKey";
const ZH_SP_DRILL_OVERRIDE_KEY = "keybr.zh.drillFocusKey";

export function getLayoutLetters(
  layout: Layout,
  modelLetters: readonly Letter[],
): readonly Letter[] {
  if (
    layoutUsesSemicolon(layout) &&
    !modelLetters.some((letter) => letter.codePoint === 0x003b)
  ) {
    return [...modelLetters, new Letter(0x003b, 0.025)];
  }
  return modelLetters;
}

export function getZhFocusStorageKeys(layoutId: string): {
  readonly lockedKey: string;
  readonly drillKey: string;
  readonly lockedRoleKey: string;
  readonly drillRoleKey: string;
} {
  if (layoutId === "zh-sp") {
    return {
      lockedKey: ZH_SP_LOCKED_FOCUS_KEY,
      drillKey: ZH_SP_DRILL_OVERRIDE_KEY,
      lockedRoleKey: "keybr.zh-sp.lockedRoleKey",
      drillRoleKey: "keybr.zh-sp.drillRoleKey",
    };
  }
  return {
    lockedKey: `keybr.${layoutId}.lockedFocusKey`,
    drillKey: `keybr.${layoutId}.drillFocusKey`,
    lockedRoleKey: `keybr.${layoutId}.lockedRoleKey`,
    drillRoleKey: `keybr.${layoutId}.drillRoleKey`,
  };
}

export const getFocusStorageKeys = getZhFocusStorageKeys;

export function formatShuangpinRoleToken(key: string, role: ZhSpRole): string {
  return `${role}:${key.toLowerCase()}`;
}

export function parseShuangpinRoleToken(
  raw: string | null,
  schemeId: ZhShuangpinSchemeId,
): {
  readonly key: string;
  readonly asciiCodePoint: number;
  readonly role: ZhSpRole;
  readonly slotCodePoint: number;
  readonly soundLabel: string;
} | null {
  if (raw == null) {
    return null;
  }
  const m = /^(initial|final):([a-z;])$/i.exec(raw.trim());
  if (m == null) {
    return null;
  }
  const role = m[1].toLowerCase() as ZhSpRole;
  const key = m[2].toLowerCase();
  if (role === "initial" && !isConsonantInitialKey(key, schemeId)) {
    return null;
  }
  const soundLabel = getShuangpinRoleSoundLabel(schemeId, key, role);
  if (soundLabel == null) {
    return null;
  }
  const asciiCodePoint = key.codePointAt(0)!;
  return {
    key,
    asciiCodePoint,
    role,
    slotCodePoint: encodeShuangpinSlotCodePoint(asciiCodePoint, role),
    soundLabel,
  };
}

function readStorageCodePoint(key: string): number | null {
  try {
    if (typeof localStorage === "undefined") {
      return null;
    }
    const raw = localStorage.getItem(key);
    if (raw == null || raw.length === 0) {
      return null;
    }
    return raw.codePointAt(0) ?? null;
  } catch {
    return null;
  }
}

function consumeDrillOverrideStorage(key: string): number | null {
  const cp = readStorageCodePoint(key);
  if (cp != null) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors.
    }
  }
  return cp;
}

function writeLockedFocusStorage(key: string, codePoint: number | null): void {
  try {
    if (typeof localStorage === "undefined") {
      return;
    }
    if (codePoint == null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String.fromCodePoint(codePoint));
    }
  } catch {
    // Ignore storage errors (e.g. restricted or full storage).
  }
}

function readStorageString(key: string): string | null {
  try {
    if (typeof localStorage === "undefined") {
      return null;
    }
    const raw = localStorage.getItem(key);
    return raw != null && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

function consumeStorageString(key: string): string | null {
  const raw = readStorageString(key);
  if (raw != null) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors.
    }
  }
  return raw;
}

function writeStorageString(key: string, value: string | null): void {
  try {
    if (typeof localStorage === "undefined") {
      return;
    }
    if (value == null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors.
  }
}

function wordMatchesShuangpinRole(
  word: string,
  asciiCodePoint: number,
  role: ZhSpRole,
): boolean {
  if (word.length < 2 || word.length % 2 !== 0) {
    return false;
  }
  const parity = role === "initial" ? 0 : 1;
  for (let i = parity; i < word.length; i += 2) {
    if (word.charCodeAt(i) === asciiCodePoint) {
      return true;
    }
  }
  return false;
}

/** 按权重抽样；权重和非法时退回均匀抽样 */
function sampleWeighted<T>(
  items: readonly T[],
  weights: Float64Array,
  rng: RNGStream,
): T {
  let total = 0;
  for (let i = 0; i < weights.length; i++) {
    total += weights[i];
  }
  if (!(total > 0)) {
    return randomSample(items, rng);
  }
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      return items[i];
    }
  }
  return items[items.length - 1];
}

function sampleWeightedExcluding(
  items: readonly string[],
  weights: Float64Array,
  excluded: ReadonlySet<string>,
  rng: RNGStream,
): string | null {
  let total = 0;
  let count = 0;
  for (let i = 0; i < items.length; i++) {
    if (excluded.has(items[i])) {
      continue;
    }
    total += weights[i];
    count += 1;
  }
  if (count === 0) {
    return null;
  }
  if (!(total > 0)) {
    let target = Math.floor(rng() * count);
    for (let i = 0; i < items.length; i++) {
      if (excluded.has(items[i])) {
        continue;
      }
      if (target === 0) {
        return items[i];
      }
      target -= 1;
    }
  }
  let r = rng() * total;
  let lastValid = items[0];
  for (let i = 0; i < items.length; i++) {
    if (excluded.has(items[i])) {
      continue;
    }
    lastValid = items[i];
    r -= weights[i];
    if (r <= 0) {
      return items[i];
    }
  }
  return lastValid;
}

function pickWithCooldown(
  pool: readonly string[],
  weights: Float64Array,
  recent: string[],
  rng: RNGStream,
  cooldownWindow = ZH_COOLDOWN_WINDOW,
): string | null {
  if (pool.length === 0) {
    return null;
  }
  if (pool.length === 1) {
    return pool[0];
  }
  const fullExcluded = new Set<string>(recent);
  let chosen = sampleWeightedExcluding(pool, weights, fullExcluded, rng);
  if (chosen == null) {
    // Small pool: exclude only the most recent half of pool entries (at least 1).
    const halfWindow = Math.max(1, Math.floor(pool.length / 2));
    const poolSet = new Set<string>(pool);
    const partialExcluded = new Set<string>();
    for (
      let i = recent.length - 1;
      i >= 0 && partialExcluded.size < halfWindow;
      i--
    ) {
      const word = recent[i];
      if (poolSet.has(word)) {
        partialExcluded.add(word);
      }
    }
    chosen =
      sampleWeightedExcluding(pool, weights, partialExcluded, rng) ??
      sampleWeighted(pool, weights, rng);
  }
  const existingIdx = recent.indexOf(chosen);
  if (existingIdx >= 0) {
    recent.splice(existingIdx, 1);
  }
  recent.push(chosen);
  if (recent.length > cooldownWindow) {
    recent.shift();
  }
  return chosen;
}

export class GuidedLesson extends Lesson {
  readonly dictionary: Dictionary;
  readonly idioms: Dictionary;
  readonly #letters: readonly Letter[];
  readonly #unlockAllKeys: boolean;
  // 每个字符的抽样权重：1 表示中性，越大越常出现。
  // update() 根据打字统计算出来，generate() 抽词时用。
  // 空表 = 没有数据 = 均匀抽样（与原先行为一致）。
  #keyWeights = new Map<number, number>();
  #roleWeights = new Map<number, number>();
  #shuangpinRoleState: ShuangpinRoleState | null = null;
  #lockedFocusCodePoint: number | null = null;
  #lockedRoleToken: string | null = null;
  #recentZhWords: string[] = [];
  #recentEnWords: string[] = [];

  #readLockedFocus(): number | null {
    if (typeof localStorage !== "undefined") {
      const { lockedKey } = getFocusStorageKeys(this.keyboard.layout.id);
      return readStorageCodePoint(lockedKey);
    }
    return this.#lockedFocusCodePoint;
  }

  #writeLockedFocus(codePoint: number | null): void {
    this.#lockedFocusCodePoint = codePoint;
    const { lockedKey } = getFocusStorageKeys(this.keyboard.layout.id);
    writeLockedFocusStorage(lockedKey, codePoint);
  }

  #readLockedRoleToken(): string | null {
    if (typeof localStorage !== "undefined") {
      const { lockedRoleKey } = getFocusStorageKeys(this.keyboard.layout.id);
      return readStorageString(lockedRoleKey);
    }
    return this.#lockedRoleToken;
  }

  #writeLockedRoleToken(token: string | null): void {
    this.#lockedRoleToken = token;
    const { lockedRoleKey } = getFocusStorageKeys(this.keyboard.layout.id);
    writeStorageString(lockedRoleKey, token);
  }

  constructor(
    settings: Settings,
    keyboard: Keyboard,
    model: PhoneticModel,
    wordList: WordList,
    options?: GuidedLessonOptions,
  ) {
    super(settings, keyboard, model);
    this.#letters = getLayoutLetters(keyboard.layout, this.model.letters);
    this.#unlockAllKeys = options?.unlockAllKeys ?? false;
    // 上游英文词表 words-en.json 末尾 8436..9999 塞了 1564 个字母序冷僻补齐词；
    // 非中文课剔除该冷僻尾并取前 5000 常用词，词不够 15 个时再由原生音素模型补足假词。
    // 中文双拼一个音节正好两键，过滤长度保留 >= 2；非中文沿用上游 > 2。
    const { language } = this.model;
    const isZh = isZhLanguage(language);
    const naturalPool = isZh
      ? wordList
      : stripAlphabeticalTail(wordList).slice(0, COMMON_NATURAL_WORD_LIMIT);
    const minWordLength = isZh ? 2 : 3;
    const filtered = filterWordList(naturalPool, this.codePoints).filter(
      (word) => word.length >= minWordLength,
    );
    // 中文双拼四字成语固定 8 字母；中文全拼变长，改查词表元数据 isQuanpinIdiom。
    const isIdiom = isZhQuanpin(language)
      ? (word: string) => isQuanpinIdiom(word)
      : (word: string) => word.length === 8;
    const idioms = isZh ? filtered.filter(isIdiom) : [];
    const commons = isZh ? filtered.filter((word) => !isIdiom(word)) : filtered;
    this.dictionary = new Dictionary(commons);
    this.idioms = new Dictionary(idioms);
  }

  get unlockAllKeys(): boolean {
    return this.#unlockAllKeys;
  }

  get shuangpinRoleState(): ShuangpinRoleState | null {
    return this.#shuangpinRoleState;
  }

  clearShuangpinRoleLock(): void {
    this.#lockedRoleToken = null;
    const { lockedRoleKey, drillRoleKey } = getFocusStorageKeys(
      this.keyboard.layout.id,
    );
    writeStorageString(lockedRoleKey, null);
    writeStorageString(drillRoleKey, null);
  }

  override get letters() {
    return this.#letters;
  }

  override update(
    keyStatsMap: KeyStatsMap,
    options?: { readonly persistFocus?: boolean },
  ) {
    const isZh = isZhLanguage(this.model.language);
    const unlockAllKeys = this.#unlockAllKeys;
    const recoverKeys = this.settings.get(lessonProps.guided.recoverKeys);

    const letters = this.#getLetters();
    const target = this.createTarget();

    const lessonKeys = new LessonKeys(
      letters.map((letter) => LessonKey.from(keyStatsMap.get(letter), target)),
    );

    if (unlockAllKeys) {
      // KeyTrace 模式（中英文一致）：全部键位直接纳入，不锁定、不标记强制解锁。
      for (const lessonKey of lessonKeys) {
        lessonKeys.include(lessonKey.letter);
      }
    } else {
      // 独立网页渐进课程模式（中英文一致）：从 minSize = 6 起逐键解锁。
      const alphabetSize = this.settings.get(lessonProps.guided.alphabetSize);
      const minSize = 6;
      const maxSize =
        minSize + Math.round((letters.length - minSize) * alphabetSize);

      for (const lessonKey of lessonKeys) {
        const includedKeys = lessonKeys.findIncludedKeys();

        if (includedKeys.length < minSize) {
          // Meet the minimal required alphabet size.
          lessonKeys.include(lessonKey.letter);
          continue;
        }

        if (includedKeys.length < maxSize) {
          // Meet the maximal required alphabet size.
          lessonKeys.force(lessonKey.letter);
          continue;
        }

        // 中文模糊音 consumeExtra 可能在未解锁键上产生单次击键样本；要求 >= 2 个样本
        // 才能提前自动纳入，避免单次噪声打乱渐进解锁顺序。
        const hasReliableBestConfidence =
          (lessonKey.bestConfidence ?? 0) >= 1 &&
          (!isZh || lessonKey.samples.length >= 2);
        if (hasReliableBestConfidence) {
          // Must include all confident keys.
          lessonKeys.include(lessonKey.letter);
          continue;
        }

        if (recoverKeys) {
          if (includedKeys.every((key) => (key.confidence ?? 0) >= 1)) {
            // Include a new key only when all the previous keys
            // are now above the target speed.
            lessonKeys.include(lessonKey.letter);
            continue;
          }
        } else {
          if (includedKeys.every((key) => (key.bestConfidence ?? 0) >= 1)) {
            // Include a new key only when all the previous keys
            // were once above the target speed.
            lessonKeys.include(lessonKey.letter);
            continue;
          }
        }
      }
    }

    // Find the least confident (or highest-friction in unlockAllKeys mode) of all included keys and focus on it.
    const confidenceOf = (key: LessonKey): number => {
      if (unlockAllKeys) {
        return key.confidence ?? 0;
      }
      return recoverKeys ? (key.confidence ?? 0) : (key.bestConfidence ?? 0);
    };
    const includedKeys = lessonKeys.findIncludedKeys();
    let needsFocus: (key: LessonKey) => boolean = (key) =>
      confidenceOf(key) < 1;
    let weakestKeys: LessonKey[];
    if (unlockAllKeys) {
      const includedTimes: number[] = [];
      for (const key of includedKeys) {
        if (key.timeToType != null && key.timeToType > 0) {
          includedTimes.push(key.timeToType);
        }
      }
      const medianTime = computeMedian(includedTimes);
      const keyMetrics = new Map<
        number,
        { readonly summary: KeySampleSummary; readonly friction: number }
      >();
      for (const key of includedKeys) {
        const summary = summarizeKeySamples(key);
        const relativeSlowness =
          medianTime > 0 && key.timeToType != null && key.timeToType > 0
            ? key.timeToType / medianTime
            : 1;
        const friction = computeKeyFrictionScore({
          confidence: key.confidence,
          relativeSlowness,
          errorRate: summary.errorRate,
          totalHits: summary.totalHits,
        });
        keyMetrics.set(key.letter.codePoint, { summary, friction });
      }
      needsFocus = (key) => {
        if (confidenceOf(key) < 1) {
          return true;
        }
        const metrics = keyMetrics.get(key.letter.codePoint);
        return (
          metrics != null &&
          metrics.summary.totalHits >= 10 &&
          metrics.summary.errorRate >= 0.08
        );
      };
      weakestKeys = includedKeys
        .filter(needsFocus)
        .sort(
          (a, b) =>
            (keyMetrics.get(b.letter.codePoint)?.friction ?? 0) -
              (keyMetrics.get(a.letter.codePoint)?.friction ?? 0) ||
            confidenceOf(a) - confidenceOf(b),
        );
    } else {
      weakestKeys = includedKeys
        .filter((key) => confidenceOf(key) < 1)
        .sort((a, b) => confidenceOf(a) - confidenceOf(b));
    }
    const persistFocus = options?.persistFocus ?? true;
    let hadPhysicalDrillOverride = false;
    if (unlockAllKeys || isZh) {
      const { drillKey } = getFocusStorageKeys(this.keyboard.layout.id);
      const overrideCp = persistFocus
        ? consumeDrillOverrideStorage(drillKey)
        : readStorageCodePoint(drillKey);
      const overrideKey =
        overrideCp != null
          ? includedKeys.find((key) => key.letter.codePoint === overrideCp)
          : undefined;
      hadPhysicalDrillOverride = overrideKey != null;
      const hasAnySamples = includedKeys.some(
        (key) => key.samples.length > 0 || key.timeToType != null,
      );
      if (overrideKey != null) {
        lessonKeys.focus(overrideKey.letter);
        if (persistFocus) {
          this.#writeLockedFocus(overrideKey.letter.codePoint);
        }
      } else if (!hasAnySamples) {
        if (persistFocus) {
          this.#writeLockedFocus(null);
        }
        if (weakestKeys.length > 0) {
          lessonKeys.focus(weakestKeys[0].letter);
        }
      } else {
        const lockedCodePoint = this.#readLockedFocus();
        const lockedKey =
          lockedCodePoint != null
            ? includedKeys.find(
                (key) => key.letter.codePoint === lockedCodePoint,
              )
            : undefined;
        if (
          lockedKey != null &&
          (unlockAllKeys ? needsFocus(lockedKey) : confidenceOf(lockedKey) < 1)
        ) {
          lessonKeys.focus(lockedKey.letter);
        } else if (weakestKeys.length > 0) {
          lessonKeys.focus(weakestKeys[0].letter);
          if (persistFocus) {
            this.#writeLockedFocus(weakestKeys[0].letter.codePoint);
          }
        } else if (persistFocus) {
          this.#writeLockedFocus(null);
        }
      }
    } else if (weakestKeys.length > 0) {
      lessonKeys.focus(weakestKeys[0].letter);
    }

    // 这一步只算权重，不改纳入/聚焦逻辑；权重只影响后面抽词时哪些词更容易出现。
    this.#updateKeyWeights(lessonKeys);
    this.#updateShuangpinRoleState(keyStatsMap, lessonKeys, target, {
      persistFocus,
      unlockAllKeys,
      recoverKeys,
      hadPhysicalDrillOverride,
    });

    return lessonKeys;
  }

  #updateShuangpinRoleState(
    keyStatsMap: KeyStatsMap,
    lessonKeys: LessonKeys,
    target: ReturnType<GuidedLesson["createTarget"]>,
    {
      persistFocus,
      unlockAllKeys,
      recoverKeys,
      hadPhysicalDrillOverride,
    }: {
      readonly persistFocus: boolean;
      readonly unlockAllKeys: boolean;
      readonly recoverKeys: boolean;
      readonly hadPhysicalDrillOverride: boolean;
    },
  ): void {
    const schemeId = this.keyboard.layout.id;
    if (!isZhShuangpinSchemeId(schemeId)) {
      this.#shuangpinRoleState = null;
      this.#roleWeights = new Map();
      return;
    }

    const slots = getShuangpinRoleSlots(schemeId);
    const slotMap = new Map(slots.map((s) => [s.slotCodePoint, s]));
    const roleLetters = slots.map(
      (s) => new Letter(s.slotCodePoint, 1 / slots.length, s.key.toUpperCase()),
    );
    const roleStatsMap = makeKeyStatsMap(roleLetters, keyStatsMap.results);
    const roleLessonKeys = new LessonKeys(
      roleLetters.map((letter) =>
        LessonKey.from(roleStatsMap.get(letter), target),
      ),
    );

    const includedPhysSet = new Set(
      lessonKeys.findIncludedKeys().map((k) => k.letter.codePoint),
    );
    for (const slotKey of roleLessonKeys) {
      const slot = slotMap.get(slotKey.letter.codePoint);
      if (slot == null) {
        continue;
      }
      const phys = lessonKeys.find(slot.asciiCodePoint);
      if (phys?.isForced) {
        roleLessonKeys.force(slotKey.letter);
      } else if (phys?.isIncluded || (phys == null && unlockAllKeys)) {
        roleLessonKeys.include(slotKey.letter);
      }
    }

    const includedRoleKeys = roleLessonKeys.findIncludedKeys();
    const initialTimes: number[] = [];
    const finalTimes: number[] = [];
    for (const key of includedRoleKeys) {
      const slot = slotMap.get(key.letter.codePoint);
      if (slot != null && key.timeToType != null && key.timeToType > 0) {
        if (slot.role === "initial") {
          initialTimes.push(key.timeToType);
        } else {
          finalTimes.push(key.timeToType);
        }
      }
    }
    const initialMedian = computeMedian(initialTimes);
    const finalMedian = computeMedian(finalTimes);

    const roleConfidenceOf = (key: LessonKey): number => {
      if (unlockAllKeys) {
        return key.confidence ?? 0;
      }
      return recoverKeys ? (key.confidence ?? 0) : (key.bestConfidence ?? 0);
    };

    const roleMetrics = new Map<
      number,
      { readonly summary: KeySampleSummary; readonly friction: number }
    >();
    for (const key of includedRoleKeys) {
      const slot = slotMap.get(key.letter.codePoint);
      if (slot == null) {
        continue;
      }
      const peerMedian = slot.role === "initial" ? initialMedian : finalMedian;
      const relativeSlowness =
        peerMedian > 0 && key.timeToType != null && key.timeToType > 0
          ? key.timeToType / peerMedian
          : 1;
      const summary = summarizeKeySamples(key);
      const friction = computeKeyFrictionScore({
        confidence: key.confidence,
        relativeSlowness,
        errorRate: summary.errorRate,
        totalHits: summary.totalHits,
      });
      roleMetrics.set(key.letter.codePoint, { summary, friction });
    }

    const roleNeedsFocus = (key: LessonKey): boolean => {
      if (roleConfidenceOf(key) < 1) {
        return true;
      }
      if (!unlockAllKeys) {
        return false;
      }
      const metrics = roleMetrics.get(key.letter.codePoint);
      return (
        metrics != null &&
        metrics.summary.totalHits >= 10 &&
        metrics.summary.errorRate >= 0.08
      );
    };

    const roleHasData = (key: LessonKey): boolean =>
      key.samples.length > 0 || key.timeToType != null;
    const hasRoleStats = includedRoleKeys.some(roleHasData);

    const { drillRoleKey } = getFocusStorageKeys(schemeId);
    const rawRoleOverride = persistFocus
      ? consumeStorageString(drillRoleKey)
      : readStorageString(drillRoleKey);
    const parsedOverride = parseShuangpinRoleToken(rawRoleOverride, schemeId);
    const overrideRoleKey =
      parsedOverride != null &&
      includedPhysSet.has(parsedOverride.asciiCodePoint)
        ? roleLessonKeys.find(parsedOverride.slotCodePoint)
        : null;

    const toFocus = (
      slotCodePoint: number,
      isUserLocked: boolean,
    ): ShuangpinRoleFocus | null => {
      const slot = slotMap.get(slotCodePoint);
      const key = roleLessonKeys.find(slotCodePoint);
      if (slot == null || key == null) {
        return null;
      }
      return {
        slotCodePoint,
        asciiCodePoint: slot.asciiCodePoint,
        key: slot.key,
        role: slot.role,
        soundLabel: slot.soundLabel,
        lessonKey: key,
        isUserLocked,
      };
    };

    const syncPhysicalFocus = (asciiCodePoint: number): void => {
      const physLetter = lessonKeys.find(asciiCodePoint)?.letter;
      if (physLetter != null) {
        lessonKeys.clearFocus();
        lessonKeys.focus(physLetter);
      }
    };

    let focusedRole: ShuangpinRoleFocus | null = null;

    if (overrideRoleKey != null && parsedOverride != null) {
      focusedRole = toFocus(overrideRoleKey.letter.codePoint, true);
      syncPhysicalFocus(parsedOverride.asciiCodePoint);
      if (persistFocus) {
        this.#writeLockedRoleToken(
          formatShuangpinRoleToken(parsedOverride.key, parsedOverride.role),
        );
        this.#writeLockedFocus(parsedOverride.asciiCodePoint);
      }
    } else if (hadPhysicalDrillOverride) {
      if (persistFocus) {
        this.#writeLockedRoleToken(null);
      }
      const physFocused = lessonKeys.findFocusedKey();
      if (physFocused != null && hasRoleStats) {
        const candidates = includedRoleKeys
          .filter((k) => {
            const slot = slotMap.get(k.letter.codePoint);
            return (
              slot != null &&
              slot.asciiCodePoint === physFocused.letter.codePoint &&
              roleHasData(k)
            );
          })
          .sort(
            (a, b) =>
              (roleMetrics.get(b.letter.codePoint)?.friction ?? 0) -
                (roleMetrics.get(a.letter.codePoint)?.friction ?? 0) ||
              roleConfidenceOf(a) - roleConfidenceOf(b),
          );
        if (candidates.length > 0) {
          focusedRole = toFocus(candidates[0].letter.codePoint, false);
        }
      }
    } else {
      const lockedToken = this.#readLockedRoleToken();
      const parsedLocked = parseShuangpinRoleToken(lockedToken, schemeId);
      const lockedRoleKey =
        parsedLocked != null && includedPhysSet.has(parsedLocked.asciiCodePoint)
          ? roleLessonKeys.find(parsedLocked.slotCodePoint)
          : null;
      const lockedStillValid =
        lockedRoleKey != null &&
        parsedLocked != null &&
        (!roleHasData(lockedRoleKey) || roleNeedsFocus(lockedRoleKey)) &&
        (unlockAllKeys ||
          lessonKeys.findFocusedKey()?.letter.codePoint ===
            parsedLocked.asciiCodePoint);

      if (lockedStillValid && lockedRoleKey != null && parsedLocked != null) {
        focusedRole = toFocus(lockedRoleKey.letter.codePoint, true);
        if (unlockAllKeys) {
          syncPhysicalFocus(parsedLocked.asciiCodePoint);
          if (persistFocus) {
            this.#writeLockedFocus(parsedLocked.asciiCodePoint);
          }
        }
      } else if (hasRoleStats) {
        if (unlockAllKeys) {
          const weakestRoles = includedRoleKeys
            .filter((k) => roleHasData(k) && roleNeedsFocus(k))
            .sort(
              (a, b) =>
                (roleMetrics.get(b.letter.codePoint)?.friction ?? 0) -
                  (roleMetrics.get(a.letter.codePoint)?.friction ?? 0) ||
                roleConfidenceOf(a) - roleConfidenceOf(b),
            );
          if (weakestRoles.length > 0) {
            const top = weakestRoles[0];
            const slot = slotMap.get(top.letter.codePoint)!;
            focusedRole = toFocus(top.letter.codePoint, false);
            syncPhysicalFocus(slot.asciiCodePoint);
            if (persistFocus) {
              this.#writeLockedRoleToken(
                formatShuangpinRoleToken(slot.key, slot.role),
              );
              this.#writeLockedFocus(slot.asciiCodePoint);
            }
          } else if (persistFocus) {
            this.#writeLockedRoleToken(null);
          }
        } else {
          if (persistFocus) {
            this.#writeLockedRoleToken(null);
          }
          const physFocused = lessonKeys.findFocusedKey();
          if (physFocused != null) {
            const candidates = includedRoleKeys
              .filter((k) => {
                const slot = slotMap.get(k.letter.codePoint);
                return (
                  slot != null &&
                  slot.asciiCodePoint === physFocused.letter.codePoint &&
                  roleHasData(k)
                );
              })
              .sort(
                (a, b) =>
                  (roleMetrics.get(b.letter.codePoint)?.friction ?? 0) -
                    (roleMetrics.get(a.letter.codePoint)?.friction ?? 0) ||
                  roleConfidenceOf(a) - roleConfidenceOf(b),
              );
            if (candidates.length > 0) {
              focusedRole = toFocus(candidates[0].letter.codePoint, false);
            }
          }
        }
      } else if (persistFocus) {
        this.#writeLockedRoleToken(null);
      }
    }

    if (focusedRole != null) {
      roleLessonKeys.clearFocus();
      roleLessonKeys.focus(focusedRole.lessonKey.letter);
      const updatedFocusedKey = roleLessonKeys.find(focusedRole.slotCodePoint);
      if (updatedFocusedKey != null) {
        focusedRole = { ...focusedRole, lessonKey: updatedFocusedKey };
      }
    }

    const orderedInitialKeys: LessonKey[] = [];
    const orderedFinalKeys: LessonKey[] = [];
    const seenInitial = new Set<number>();
    const seenFinal = new Set<number>();
    for (const physKey of lessonKeys) {
      const initCp = encodeShuangpinSlotCodePoint(
        physKey.letter.codePoint,
        "initial",
      );
      const initKey = roleLessonKeys.find(initCp);
      if (initKey != null) {
        orderedInitialKeys.push(initKey);
        seenInitial.add(initCp);
      }
      const finCp = encodeShuangpinSlotCodePoint(
        physKey.letter.codePoint,
        "final",
      );
      const finKey = roleLessonKeys.find(finCp);
      if (finKey != null) {
        orderedFinalKeys.push(finKey);
        seenFinal.add(finCp);
      }
    }
    for (const slotKey of roleLessonKeys) {
      const slot = slotMap.get(slotKey.letter.codePoint);
      if (slot == null) {
        continue;
      }
      if (slot.role === "initial" && !seenInitial.has(slot.slotCodePoint)) {
        orderedInitialKeys.push(slotKey);
      } else if (slot.role === "final" && !seenFinal.has(slot.slotCodePoint)) {
        orderedFinalKeys.push(slotKey);
      }
    }
    const initialLessonKeys = new LessonKeys(orderedInitialKeys);
    const finalLessonKeys = new LessonKeys(orderedFinalKeys);

    const roleWeights = hasRoleStats
      ? computeShuangpinRoleWeights(roleLessonKeys)
      : new Map<number, number>();
    if (focusedRole != null) {
      const currentW = roleWeights.get(focusedRole.slotCodePoint) ?? 1;
      if (currentW < 4) {
        roleWeights.set(focusedRole.slotCodePoint, 4);
      }
    }
    this.#roleWeights = roleWeights;
    this.#shuangpinRoleState = {
      schemeId,
      roleStatsMap,
      roleLessonKeys,
      initialLessonKeys,
      finalLessonKeys,
      focusedRole,
    };
  }

  // 弱键加权：把每个键的「绝对慢、相对中位数慢」和「收缩后的错误率」折成一个抽样权重。
  // 没有真实样本或耗时数据时保持空表，以维持未初始化状态的均匀抽样行为。
  #updateKeyWeights(lessonKeys: LessonKeys) {
    const hasStats = [...lessonKeys].some(
      (key) => key.timeToType != null || key.samples.length > 0,
    );
    this.#keyWeights = hasStats
      ? computeLessonKeyWeights(lessonKeys)
      : new Map();
  }

  // 给一组词算抽样权重：取词内「最弱的那个键（或声韵角色位）」的权重。
  //
  // 不用平均值：4 字母词里只有一个 c 时，平均下来 3.45 被稀释成 1.61，
  // 弱键几乎被抹平（实测含 c 的词只从 11% 涨到 14%）。
  // 不用求和：字母多的词（8 字母成语）会仅因为长度而被系统性地多抽。
  // 取最大值既保住了弱键的强度，又不偏袒长词。
  #weightsFor(words: readonly string[]): Float64Array {
    const out = new Float64Array(words.length);
    const keyWeights = this.#keyWeights;
    const roleWeights =
      this.#shuangpinRoleState != null && this.#roleWeights.size > 0
        ? this.#roleWeights
        : null;
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      if (keyWeights.size === 0 && roleWeights == null) {
        out[i] = 1;
        continue;
      }
      let max = 1;
      if (roleWeights != null && word.length >= 2 && word.length % 2 === 0) {
        for (let j = 0; j < word.length; j++) {
          const cp = word.charCodeAt(j);
          const role: ZhSpRole = j % 2 === 0 ? "initial" : "final";
          const weight =
            roleWeights.get(encodeShuangpinSlotCodePoint(cp, role)) ??
            keyWeights.get(cp) ??
            1;
          if (weight > max) {
            max = weight;
          }
        }
      } else {
        for (let j = 0; j < word.length; j++) {
          const weight = keyWeights.get(word.charCodeAt(j)) ?? 1;
          if (weight > max) {
            max = weight;
          }
        }
      }
      out[i] = max;
    }
    return out;
  }

  override generate(lessonKeys: LessonKeys, rng: RNGStream) {
    const filter = new Filter(
      lessonKeys.findIncludedKeys(),
      lessonKeys.findFocusedKey(),
    );
    const wordGenerator = this.#makeWordGenerator(filter, rng);
    const isZh = isZhLanguage(this.model.language);
    if (isZh) {
      // 中文标点只有逗号和句号，词与词之间要么用标点分隔，要么用空格分隔，不叠加出现。
      return generateZhFragment(
        this.settings,
        uniqueWords(wordGenerator),
        rng,
        {
          repeatWords: this.settings.get(lessonProps.repeatWords),
          punctuatorRatio: this.settings.get(lessonProps.punctuators),
        },
      );
    }
    const words = mangledWords(
      uniqueWords(wordGenerator),
      this.model.language,
      Letter.restrict(Letter.punctuators, this.codePoints),
      {
        withCapitals: this.settings.get(lessonProps.capitals),
        withPunctuators: this.settings.get(lessonProps.punctuators),
      },
      rng,
    );
    return generateFragment(this.settings, words, {
      repeatWords: this.settings.get(lessonProps.repeatWords),
    });
  }

  #getLetters() {
    const letters = this.#letters;
    if (isZhLanguage(this.model.language)) {
      return orderZhLetters(
        this.keyboard.layout,
        letters,
        this.settings.get(lessonProps.guided.keyboardOrder),
      );
    }
    const { codePoints } = this;
    if (this.settings.get(lessonProps.guided.keyboardOrder)) {
      return Letter.weightedFrequencyOrder(letters, ({ codePoint }) =>
        codePoints.weight(codePoint),
      );
    } else {
      return Letter.frequencyOrder(letters);
    }
  }

  #makeWordGenerator(filter: Filter, rng: RNGStream) {
    const isZh = isZhLanguage(this.model.language);
    if (isZh) {
      // 中文不走音素模型：直接从真实词表里抽包含当前聚焦键的词；
      // 仅在普通词和成语都找不到包含聚焦键的词时才退回全词表，避免空池。
      let commons = this.dictionary.find(filter, false);
      let idioms = this.idioms.find(filter, false);
      if (commons.length === 0 && idioms.length === 0) {
        commons = this.dictionary.find(filter, true);
        idioms = this.idioms.find(filter, true);
      }
      const focusedRole = this.#shuangpinRoleState?.focusedRole;
      if (
        focusedRole != null &&
        filter.focusedCodePoint === focusedRole.asciiCodePoint
      ) {
        const roleCommons = commons.filter((word) =>
          wordMatchesShuangpinRole(
            word,
            focusedRole.asciiCodePoint,
            focusedRole.role,
          ),
        );
        const roleIdioms = idioms.filter((word) =>
          wordMatchesShuangpinRole(
            word,
            focusedRole.asciiCodePoint,
            focusedRole.role,
          ),
        );
        const roleTotal = roleCommons.length + roleIdioms.length;
        if (roleTotal >= 6 || (focusedRole.isUserLocked && roleTotal > 0)) {
          commons = roleCommons;
          idioms = roleIdioms;
        }
      }
      const ratio = this.settings.get(lessonProps.idioms);
      // 渐进解锁初期成语池极小时（< 6 条）避免反复复读个别成语，等成语池充足后再按比例混入。
      const allowIdioms =
        idioms.length > 0 &&
        (this.#unlockAllKeys || idioms.length >= 6 || commons.length === 0);
      // 权重进来时算一次，之后每次抽词只做采样，不重复遍历词表
      const commonsWeights = this.#weightsFor(commons);
      const idiomsWeights = this.#weightsFor(idioms);
      const recent = this.#recentZhWords;
      return (): string | null => {
        const useIdiom = allowIdioms && rng() < ratio;
        const pool = useIdiom ? idioms : commons;
        const poolWeights = useIdiom ? idiomsWeights : commonsWeights;
        const fallback = useIdiom ? commons : idioms;
        const fallbackWeights = useIdiom ? commonsWeights : idiomsWeights;
        if (pool.length > 0) {
          return pickWithCooldown(pool, poolWeights, recent, rng);
        }
        return fallback.length > 0
          ? pickWithCooldown(fallback, fallbackWeights, recent, rng)
          : null;
      };
    }
    const pseudoWords = phoneticWords(this.model, filter, rng);
    if (this.settings.get(lessonProps.guided.naturalWords)) {
      const words = this.dictionary.find(filter).slice(0, 1000);
      while (words.length < 15) {
        const word = pseudoWords();
        if (word != null) {
          words.push(word);
        } else {
          break;
        }
      }
      if (words.length === 0) {
        words.push("?");
      }
      let hasWeightedKey = false;
      for (const w of this.#keyWeights.values()) {
        if (w > 1.001) {
          hasWeightedKey = true;
          break;
        }
      }
      if (!hasWeightedKey) {
        return randomWords(words, rng);
      }
      const wordWeights = this.#weightsFor(words);
      const recent = this.#recentEnWords;
      return (): string | null =>
        pickWithCooldown(words, wordWeights, recent, rng, EN_COOLDOWN_WINDOW);
    }
    return pseudoWords;
  }
}

function generateZhFragment(
  settings: Settings,
  nextWord: () => string | null,
  rng: RNGStream,
  {
    repeatWords = 1,
    punctuatorRatio = 0,
  }: {
    readonly repeatWords?: number;
    readonly punctuatorRatio?: number;
  } = {},
): string {
  const targetLength = 100 + Math.round(settings.get(lessonProps.length) * 100);
  const words: string[] = [];
  let wordsLength = 0;
  while (wordsLength < targetLength) {
    const word = nextWord() || "?";
    for (let i = 1; i <= repeatWords; i++) {
      words.push(word);
      wordsLength += word.length;
      if (wordsLength >= targetLength) {
        break;
      }
    }
  }
  let out = "";
  for (let i = 0; i < words.length; i++) {
    out += words[i];
    if (i < words.length - 1) {
      if (punctuatorRatio > 0 && rng() < punctuatorRatio) {
        out += rng() < 0.75 ? "," : ".";
      } else {
        out += " ";
      }
    } else if (punctuatorRatio > 0 && rng() < punctuatorRatio) {
      out += ".";
    }
  }
  return out;
}
