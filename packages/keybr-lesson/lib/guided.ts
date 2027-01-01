import { type WordList } from "@keybr/content";
import {
  decodeShuangpinSlotCodePoint,
  encodePinyinSyllable,
  encodeShuangpinSlotCodePoint,
  getShuangpinRoleSlots,
  getShuangpinRoleSoundLabel,
  getZhSchemeFromLayout,
  isZhLanguage,
  isZhQuanpin,
  isZhShuangpinSchemeId,
  type Keyboard,
  type Layout,
  layoutUsesSemicolon,
  type ZhSchemeId,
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
import {
  getShuangpinFuzzyPartner,
  getZhPolyphoneReadings,
  isQuanpinIdiom,
  resolveQuanpinWord,
  resolveShuangpinChar,
  resolveShuangpinWord,
  splitQuanpinFallback,
  type StyledText,
  type StyledTextSpan,
  textInputProps,
  ZH_QP_SYLLABLE_TO_CHARS,
} from "@keybr/textinput";
import { Dictionary, filterWordList } from "./dictionary.ts";
import { LessonKey, LessonKeys } from "./key.ts";
import { Lesson } from "./lesson.ts";
import {
  isKeyPassedForReviewMode,
  resolveReviewMode,
  resolveReviewThreshold,
  reviewConfidenceOf,
} from "./review.ts";
import { lessonProps, type ReviewMode } from "./settings.ts";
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

export type GuidedLessonOptions = Record<string, never>;

export type ShuangpinFuzzyPartnerFocus = {
  readonly slotCodePoint: number;
  readonly asciiCodePoint: number;
  readonly key: string;
  readonly role: ZhSpRole;
  readonly soundLabel: string;
  readonly pairLabel: string;
};

export type ShuangpinRoleFocus = {
  readonly slotCodePoint: number;
  readonly asciiCodePoint: number;
  readonly key: string;
  readonly role: ZhSpRole;
  readonly soundLabel: string;
  readonly lessonKey: LessonKey;
  readonly fuzzyPartner?: ShuangpinFuzzyPartnerFocus | null;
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

function wordMatchesUnlockedShuangpinRoles(
  word: string,
  initialIncludedSet: ReadonlySet<number>,
  finalIncludedSet: ReadonlySet<number>,
  initialSlotAsciiSet: ReadonlySet<number>,
): boolean {
  if (word.length < 2 || word.length % 2 !== 0) {
    return false;
  }
  for (let i = 0; i < word.length; i += 2) {
    const initCp = word.charCodeAt(i);
    const finCp = word.charCodeAt(i + 1);
    if (initialSlotAsciiSet.has(initCp)) {
      if (!initialIncludedSet.has(initCp)) {
        return false;
      }
    } else if (!finalIncludedSet.has(initCp)) {
      return false;
    }
    if (!finalIncludedSet.has(finCp)) {
      return false;
    }
  }
  return true;
}

function unlockLessonKeysTrack(
  orderedKeys: readonly LessonKey[],
  targetKeys: LessonKeys,
  {
    alphabetSize,
    isZh,
    isKeyPassed,
  }: {
    readonly alphabetSize: number;
    readonly isZh: boolean;
    readonly isKeyPassed: (key: LessonKey) => boolean;
  },
): void {
  const minSize = Math.min(6, orderedKeys.length);
  const maxSize =
    minSize + Math.round((orderedKeys.length - minSize) * alphabetSize);

  for (const key of orderedKeys) {
    const includedKeys: LessonKey[] = [];
    for (const k of orderedKeys) {
      const current = targetKeys.find(k.letter.codePoint);
      if (current?.isIncluded) {
        includedKeys.push(current);
      }
    }

    if (includedKeys.length < minSize) {
      targetKeys.include(key.letter);
      continue;
    }

    if (includedKeys.length < maxSize) {
      targetKeys.force(key.letter);
      continue;
    }

    // 中文模糊音 consumeExtra 可能在未解锁键上产生单次击键样本；要求 >= 2 个样本
    // 才能提前自动纳入，避免单次噪声打乱渐进解锁顺序。
    const hasReliableBestConfidence =
      (key.bestConfidence ?? 0) >= 1 && (!isZh || key.samples.length >= 2);
    if (hasReliableBestConfidence) {
      targetKeys.include(key.letter);
      continue;
    }

    if (includedKeys.every(isKeyPassed)) {
      targetKeys.include(key.letter);
      continue;
    }
  }
}

/**
 * 与原版 keybr 对齐的焦点键排序：
 * 1) 刚解锁/尚未练习过（无样本，timeToType == null）的键/音素永远最先练；
 * 2) 其次按 confidenceOf 升序（离目标速度最远优先）；
 * 3) 置信度接近（差值 < 0.05，如同速下比错误率）时由经验贝叶斯摩擦分打破平局。
 */
function compareFocusPriority(
  a: LessonKey,
  b: LessonKey,
  confidenceOf: (key: LessonKey) => number,
  frictionOf: (key: LessonKey) => number,
): number {
  const aUnpracticed = a.timeToType == null ? 0 : 1;
  const bUnpracticed = b.timeToType == null ? 0 : 1;
  if (aUnpracticed !== bUnpracticed) {
    return aUnpracticed - bUnpracticed;
  }
  const confDiff = confidenceOf(a) - confidenceOf(b);
  if (Math.abs(confDiff) >= 0.05) {
    return confDiff;
  }
  return frictionOf(b) - frictionOf(a) || confDiff;
}

function readPersistedCodePoint(storageKey: string): number | null {
  try {
    const storage = (
      globalThis as {
        localStorage?: { getItem?: (key: string) => string | null };
      }
    ).localStorage;
    const raw = storage?.getItem?.(storageKey);
    if (raw == null || raw === "") {
      return null;
    }
    const parsed = Number.parseInt(raw, 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writePersistedCodePoint(
  storageKey: string,
  codePoint: number | null,
): void {
  try {
    const storage = (
      globalThis as {
        localStorage?: {
          setItem?: (key: string, value: string) => void;
          removeItem?: (key: string) => void;
        };
      }
    ).localStorage;
    if (codePoint == null) {
      storage?.removeItem?.(storageKey);
    } else {
      storage?.setItem?.(storageKey, String(codePoint));
    }
  } catch {
    // Ignore storage access errors (private mode / SSR / restricted iframe).
  }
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
  // 每个字符的抽样权重：1 表示中性，越大越常出现。
  // update() 根据打字统计算出来，generate() 抽词时用。
  // 空表 = 没有数据 = 均匀抽样（与原先行为一致）。
  #keyWeights = new Map<number, number>();
  #roleWeights = new Map<number, number>();
  #shuangpinRoleState: ShuangpinRoleState | null = null;
  readonly #stickyFocusStorageKey: string;
  readonly #stickyRoleFocusStorageKey: string;
  #stickyFocusCodePoint: number | null = null;
  #stickyRoleSlotCodePoint: number | null = null;
  #recentZhWords: string[] = [];
  #recentEnWords: string[] = [];

  constructor(
    settings: Settings,
    keyboard: Keyboard,
    model: PhoneticModel,
    wordList: WordList,
    _options?: GuidedLessonOptions,
  ) {
    super(settings, keyboard, model);
    this.#stickyFocusStorageKey = `keybr.stickyFocus.${keyboard.layout.id}`;
    this.#stickyRoleFocusStorageKey = `keybr.stickyRoleFocus.${keyboard.layout.id}`;
    this.#stickyFocusCodePoint = readPersistedCodePoint(
      this.#stickyFocusStorageKey,
    );
    this.#stickyRoleSlotCodePoint = readPersistedCodePoint(
      this.#stickyRoleFocusStorageKey,
    );
    this.#letters = getLayoutLetters(keyboard.layout, this.model.letters);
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

  get shuangpinRoleState(): ShuangpinRoleState | null {
    return this.#shuangpinRoleState;
  }

  override get letters() {
    return this.#letters;
  }

  #setStickyFocus(codePoint: number | null): void {
    this.#stickyFocusCodePoint = codePoint;
    writePersistedCodePoint(this.#stickyFocusStorageKey, codePoint);
  }

  #setStickyRoleFocus(codePoint: number | null): void {
    this.#stickyRoleSlotCodePoint = codePoint;
    writePersistedCodePoint(this.#stickyRoleFocusStorageKey, codePoint);
  }

  override update(
    keyStatsMap: KeyStatsMap,
    options?: { readonly persistFocus?: boolean },
  ) {
    const persistFocus = options?.persistFocus ?? true;
    const isZh = isZhLanguage(this.model.language);
    const reviewMode = resolveReviewMode(this.settings);
    const reviewThreshold = resolveReviewThreshold(this.settings);

    const letters = this.#getLetters();
    const target = this.createTarget();

    const lessonKeys = new LessonKeys(
      letters.map((letter) => LessonKey.from(keyStatsMap.get(letter), target)),
    );

    const keySummaries = new Map<number, KeySampleSummary>();
    const getSummary = (key: LessonKey): KeySampleSummary => {
      let cached = keySummaries.get(key.letter.codePoint);
      if (cached == null) {
        cached = summarizeKeySamples(key);
        keySummaries.set(key.letter.codePoint, cached);
      }
      return cached;
    };
    const confidenceOf = (key: LessonKey): number =>
      reviewConfidenceOf(key, reviewMode, reviewThreshold);
    const isKeyPassed = (key: LessonKey): boolean =>
      isKeyPassedForReviewMode(key, reviewMode, { reviewThreshold });

    // 统一回归 6 键起步渐进解锁课程结构（无论独立网页还是 KeyTrace 联动）：
    // 双拼模式下声母与韵母各自独立渐进解锁；其余模式按物理键渐进解锁。
    const alphabetSize = this.settings.get(lessonProps.guided.alphabetSize);
    if (
      this.#updateShuangpinRoleState(keyStatsMap, lessonKeys, letters, target, {
        reviewMode,
        reviewThreshold,
        alphabetSize,
        persistFocus,
      })
    ) {
      this.#updateKeyWeights(lessonKeys);
      return lessonKeys;
    }

    unlockLessonKeysTrack([...lessonKeys], lessonKeys, {
      alphabetSize,
      isZh,
      isKeyPassed,
    });

    // 在当前已解锁键位中，按经验贝叶斯摩擦分选出最弱焦点键。
    const includedKeys = lessonKeys.findIncludedKeys();
    const includedTimes: number[] = [];
    for (const key of includedKeys) {
      if (key.timeToType != null && key.timeToType > 0) {
        includedTimes.push(key.timeToType);
      }
    }
    const medianTime = computeMedian(includedTimes);
    const keyFrictions = new Map<number, number>();
    for (const key of includedKeys) {
      const summary = getSummary(key);
      const relativeSlowness =
        medianTime > 0 && key.timeToType != null && key.timeToType > 0
          ? key.timeToType / medianTime
          : 1;
      keyFrictions.set(
        key.letter.codePoint,
        computeKeyFrictionScore({
          confidence: confidenceOf(key),
          relativeSlowness,
          errorRate: summary.errorRate,
          totalHits: summary.totalHits,
        }),
      );
    }

    const weakestKeys = includedKeys
      .filter((key) => !isKeyPassed(key))
      .sort((a, b) =>
        compareFocusPriority(
          a,
          b,
          confidenceOf,
          (k) => keyFrictions.get(k.letter.codePoint) ?? 0,
        ),
      );
    const hasAnyPhysStats = includedKeys.some(
      (k) => k.samples.length > 0 || k.timeToType != null,
    );
    const stickyKey =
      hasAnyPhysStats && this.#stickyFocusCodePoint != null
        ? (weakestKeys.find(
            (k) => k.letter.codePoint === this.#stickyFocusCodePoint,
          ) ?? null)
        : null;
    const nextFocusKey = stickyKey ?? weakestKeys[0] ?? null;
    if (nextFocusKey != null) {
      lessonKeys.focus(nextFocusKey.letter);
      if (persistFocus) {
        this.#setStickyFocus(
          hasAnyPhysStats ? nextFocusKey.letter.codePoint : null,
        );
      }
    } else if (persistFocus) {
      this.#setStickyFocus(null);
    }

    // 这一步只算权重，不改纳入/聚焦逻辑；权重只影响后面抽词时哪些词更容易出现。
    this.#updateKeyWeights(lessonKeys);

    return lessonKeys;
  }

  #updateShuangpinRoleState(
    keyStatsMap: KeyStatsMap,
    lessonKeys: LessonKeys,
    letters: readonly Letter[],
    target: ReturnType<GuidedLesson["createTarget"]>,
    {
      reviewMode,
      reviewThreshold,
      alphabetSize,
      persistFocus,
    }: {
      readonly reviewMode: ReviewMode;
      readonly reviewThreshold: number;
      readonly alphabetSize: number;
      readonly persistFocus: boolean;
    },
  ): boolean {
    const schemeId = this.keyboard.layout.id;
    if (!isZhShuangpinSchemeId(schemeId)) {
      this.#shuangpinRoleState = null;
      this.#roleWeights = new Map();
      return false;
    }

    const slots = getShuangpinRoleSlots(schemeId);
    const slotMap = new Map(slots.map((s) => [s.slotCodePoint, s]));
    const roleLetters = slots.map(
      (s) => new Letter(s.slotCodePoint, 1 / slots.length, s.key.toUpperCase()),
    );
    const roleStatsMap = makeKeyStatsMap(roleLetters, keyStatsMap.results, {
      fastWarmup: this.settings.get(lessonProps.guided.fastWarmup),
    });
    const roleLessonKeys = new LessonKeys(
      roleLetters.map((letter) =>
        LessonKey.from(roleStatsMap.get(letter), target),
      ),
    );

    const roleSummaries = new Map<number, KeySampleSummary>();
    const getRoleSummary = (key: LessonKey): KeySampleSummary => {
      let cached = roleSummaries.get(key.letter.codePoint);
      if (cached == null) {
        cached = summarizeKeySamples(key);
        roleSummaries.set(key.letter.codePoint, cached);
      }
      return cached;
    };

    const orderedInitialSlots: LessonKey[] = [];
    const orderedFinalSlots: LessonKey[] = [];
    const seenInitial = new Set<number>();
    const seenFinal = new Set<number>();
    for (const letter of letters) {
      const initCp = encodeShuangpinSlotCodePoint(letter.codePoint, "initial");
      const initKey = roleLessonKeys.find(initCp);
      if (initKey != null) {
        orderedInitialSlots.push(initKey);
        seenInitial.add(initCp);
      }
      const finCp = encodeShuangpinSlotCodePoint(letter.codePoint, "final");
      const finKey = roleLessonKeys.find(finCp);
      if (finKey != null) {
        orderedFinalSlots.push(finKey);
        seenFinal.add(finCp);
      }
    }
    for (const slotKey of roleLessonKeys) {
      const slot = slotMap.get(slotKey.letter.codePoint);
      if (slot == null) {
        continue;
      }
      if (slot.role === "initial" && !seenInitial.has(slot.slotCodePoint)) {
        orderedInitialSlots.push(slotKey);
      } else if (slot.role === "final" && !seenFinal.has(slot.slotCodePoint)) {
        orderedFinalSlots.push(slotKey);
      }
    }

    const roleHasData = (key: LessonKey): boolean =>
      key.samples.length > 0 || key.timeToType != null;
    const hasAnyRoleStats = [...roleLessonKeys].some(roleHasData);
    const hasPhysicalStats = [...lessonKeys].some(roleHasData);
    const usePhysicalFallback = hasPhysicalStats && !hasAnyRoleStats;

    if (usePhysicalFallback) {
      // 仅存在旧版物理键统计、尚无声韵角色统计时，先按物理键渐进解锁再镜像到声韵行。
      const getPhysSummary = (key: LessonKey): KeySampleSummary =>
        summarizeKeySamples(key);
      const physConfidenceOf = (key: LessonKey): number =>
        reviewConfidenceOf(key, reviewMode, reviewThreshold);
      const isPhysPassed = (key: LessonKey): boolean =>
        isKeyPassedForReviewMode(key, reviewMode, { reviewThreshold });

      unlockLessonKeysTrack([...lessonKeys], lessonKeys, {
        alphabetSize,
        isZh: true,
        isKeyPassed: isPhysPassed,
      });

      const includedPhys = lessonKeys.findIncludedKeys();
      const physTimes = includedPhys
        .map((k) => k.timeToType)
        .filter((t): t is number => t != null && t > 0);
      const physMedian = computeMedian(physTimes);
      const physFrictions = new Map<number, number>();
      for (const key of includedPhys) {
        const s = getPhysSummary(key);
        const rel =
          physMedian > 0 && key.timeToType != null && key.timeToType > 0
            ? key.timeToType / physMedian
            : 1;
        physFrictions.set(
          key.letter.codePoint,
          computeKeyFrictionScore({
            confidence: physConfidenceOf(key),
            relativeSlowness: rel,
            errorRate: s.errorRate,
            totalHits: s.totalHits,
          }),
        );
      }
      const weakestPhys = includedPhys
        .filter((k) => !isPhysPassed(k))
        .sort((a, b) =>
          compareFocusPriority(
            a,
            b,
            physConfidenceOf,
            (k) => physFrictions.get(k.letter.codePoint) ?? 0,
          ),
        );
      const stickyPhys =
        this.#stickyFocusCodePoint != null
          ? (weakestPhys.find(
              (k) => k.letter.codePoint === this.#stickyFocusCodePoint,
            ) ?? null)
          : null;
      const nextPhys = stickyPhys ?? weakestPhys[0] ?? null;
      if (nextPhys != null) {
        lessonKeys.focus(nextPhys.letter);
        if (persistFocus) {
          this.#setStickyFocus(nextPhys.letter.codePoint);
        }
      } else if (persistFocus) {
        this.#setStickyFocus(null);
      }

      for (const slotKey of roleLessonKeys) {
        const slot = slotMap.get(slotKey.letter.codePoint);
        if (slot == null) {
          continue;
        }
        const phys = lessonKeys.find(slot.asciiCodePoint);
        if (phys?.isForced) {
          roleLessonKeys.force(slotKey.letter);
        } else if (phys?.isIncluded) {
          roleLessonKeys.include(slotKey.letter);
        }
      }
      const initialLessonKeys = new LessonKeys(
        orderedInitialSlots.map(
          (k) => roleLessonKeys.find(k.letter.codePoint) ?? k,
        ),
      );
      const finalLessonKeys = new LessonKeys(
        orderedFinalSlots.map(
          (k) => roleLessonKeys.find(k.letter.codePoint) ?? k,
        ),
      );
      this.#roleWeights = new Map();
      this.#shuangpinRoleState = {
        schemeId,
        roleStatsMap,
        roleLessonKeys,
        initialLessonKeys,
        finalLessonKeys,
        focusedRole: null,
      };
      return true;
    }

    const hasReliableEverPassed = (key: LessonKey): boolean => {
      if ((key.bestConfidence ?? 0) < 1) {
        return false;
      }
      const summary = getRoleSummary(key);
      return key.samples.length >= 2 || summary.totalHits >= 2;
    };

    // 按课程顺序交替排列全部声母/韵母槽位（init[0], fin[0], init[1], fin[1], ...），
    // 作为同速/无样本时的稳定排序基准。
    const allOrderedSlots: LessonKey[] = [];
    const maxTrackLen = Math.max(
      orderedInitialSlots.length,
      orderedFinalSlots.length,
    );
    for (let i = 0; i < maxTrackLen; i++) {
      const initSlot = orderedInitialSlots[i];
      if (initSlot != null) {
        allOrderedSlots.push(initSlot);
      }
      const finSlot = orderedFinalSlots[i];
      if (finSlot != null) {
        allOrderedSlots.push(finSlot);
      }
    }

    // 1) 超过目标速度（含日常 KeyTrace 与网页练习汇总）的音素直接永久解锁，后续变慢也不回退。
    for (const slot of allOrderedSlots) {
      if (hasReliableEverPassed(slot)) {
        roleLessonKeys.include(slot.letter);
      }
    }

    // 2) 每条轨道至少保底 minSize=6 键（避免初学零样本时词池为空），并尊重 alphabetSize 手动解锁滑块。
    const fillTrackFloor = (track: readonly LessonKey[]): void => {
      const minSize = Math.min(6, track.length);
      const maxSize =
        minSize + Math.round((track.length - minSize) * alphabetSize);
      let includedCount = 0;
      for (const k of track) {
        if (roleLessonKeys.find(k.letter.codePoint)?.isIncluded) {
          includedCount += 1;
        }
      }
      for (const k of track) {
        if (includedCount >= maxSize) {
          break;
        }
        const current = roleLessonKeys.find(k.letter.codePoint);
        if (current?.isIncluded) {
          continue;
        }
        if (includedCount < minSize) {
          roleLessonKeys.include(k.letter);
        } else {
          roleLessonKeys.force(k.letter);
        }
        includedCount += 1;
      }
    };
    fillTrackFloor(orderedInitialSlots);
    fillTrackFloor(orderedFinalSlots);

    const compareSlowestFirst = (a: LessonKey, b: LessonKey): number => {
      const aMeasured = a.timeToType != null && a.timeToType > 0;
      const bMeasured = b.timeToType != null && b.timeToType > 0;
      if (aMeasured !== bMeasured) {
        return aMeasured ? -1 : 1;
      }
      if (aMeasured && bMeasured) {
        const diff = b.timeToType! - a.timeToType!;
        if (diff !== 0) {
          return diff;
        }
      }
      return 0;
    };

    // 3) 优先处理已解锁中未通过当前复习策略的音素：
    //    - reviewMode = "none"：仅包含从未达标的已解锁音素；
    //    - reviewMode = "auto"：包含从未达标 + 近期连续降速且低于目标的旧音素；
    //    - reviewMode = "strict"：包含从未达标 + 任意当前低于目标速度的已解锁旧音素。
    //    仅当所有已解锁音素都通过策略后，才解锁下一个从未达标的新音素。
    const isRolePassed = (key: LessonKey): boolean =>
      isKeyPassedForReviewMode(key, reviewMode, {
        everPassed: hasReliableEverPassed(key),
        reviewThreshold,
      });

    const includedPendingSlots = allOrderedSlots.filter(
      (k) =>
        Boolean(roleLessonKeys.find(k.letter.codePoint)?.isIncluded) &&
        !isRolePassed(k),
    );
    const lockedUnpassedSlots = allOrderedSlots.filter(
      (k) =>
        !roleLessonKeys.find(k.letter.codePoint)?.isIncluded &&
        !hasReliableEverPassed(k),
    );

    const activeStickyRoleCp = hasAnyRoleStats
      ? this.#stickyRoleSlotCodePoint
      : null;
    let nextFocusRoleKey: LessonKey | null = null;
    if (includedPendingSlots.length > 0) {
      const stickyPending =
        activeStickyRoleCp != null
          ? (includedPendingSlots.find(
              (k) => k.letter.codePoint === activeStickyRoleCp,
            ) ?? null)
          : null;
      const sortedPending = [...includedPendingSlots].sort(compareSlowestFirst);
      nextFocusRoleKey = stickyPending ?? sortedPending[0] ?? null;
    } else if (lockedUnpassedSlots.length > 0) {
      const stickyLocked =
        activeStickyRoleCp != null
          ? (lockedUnpassedSlots.find(
              (k) => k.letter.codePoint === activeStickyRoleCp,
            ) ?? null)
          : null;
      const sortedLocked = [...lockedUnpassedSlots].sort(compareSlowestFirst);
      const chosenToUnlock = stickyLocked ?? sortedLocked[0] ?? null;
      if (chosenToUnlock != null) {
        roleLessonKeys.include(chosenToUnlock.letter);
        nextFocusRoleKey =
          roleLessonKeys.find(chosenToUnlock.letter.codePoint) ??
          chosenToUnlock;
      }
    }

    // 收集所有已解锁角色键（保持交替顺序）。
    // 全部声母/韵母均已解锁且通过当前复习策略后，nextFocusRoleKey 保持为 null，
    // 自动进入全词库自由练习，并由 computeShuangpinRoleWeights 按弱键权重自然倾斜出词（雨露均沾）。
    const includedRoleKeys: LessonKey[] = [];
    for (const slot of allOrderedSlots) {
      const current = roleLessonKeys.find(slot.letter.codePoint);
      if (current?.isIncluded) {
        includedRoleKeys.push(current);
      }
    }

    const hasRoleStats = includedRoleKeys.some(roleHasData);

    const toFocus = (slotCodePoint: number): ShuangpinRoleFocus | null => {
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
      };
    };

    let focusedRole: ShuangpinRoleFocus | null = null;
    if (nextFocusRoleKey != null) {
      focusedRole = toFocus(nextFocusRoleKey.letter.codePoint);
      if (persistFocus) {
        this.#setStickyRoleFocus(
          hasAnyRoleStats ? nextFocusRoleKey.letter.codePoint : null,
        );
      }
    } else if (persistFocus) {
      this.#setStickyRoleFocus(null);
    }

    if (focusedRole != null) {
      roleLessonKeys.clearFocus();
      roleLessonKeys.focus(focusedRole.lessonKey.letter);
      const updatedFocusedKey = roleLessonKeys.find(focusedRole.slotCodePoint);
      if (updatedFocusedKey != null) {
        focusedRole = { ...focusedRole, lessonKey: updatedFocusedKey };
      }
    }

    const initialLessonKeys = new LessonKeys(
      orderedInitialSlots.map(
        (k) => roleLessonKeys.find(k.letter.codePoint) ?? k,
      ),
    );
    const finalLessonKeys = new LessonKeys(
      orderedFinalSlots.map(
        (k) => roleLessonKeys.find(k.letter.codePoint) ?? k,
      ),
    );

    // 同步物理 lessonKeys 的纳入状态与焦点，保持词表 fallback 与其他指标一致
    for (const physKey of lessonKeys) {
      const initKey = roleLessonKeys.find(
        encodeShuangpinSlotCodePoint(physKey.letter.codePoint, "initial"),
      );
      const finKey = roleLessonKeys.find(
        encodeShuangpinSlotCodePoint(physKey.letter.codePoint, "final"),
      );
      if (initKey?.isForced || finKey?.isForced) {
        lessonKeys.force(physKey.letter);
      } else if (initKey?.isIncluded || finKey?.isIncluded) {
        lessonKeys.include(physKey.letter);
      }
    }
    if (focusedRole != null) {
      const physFocus = lessonKeys.find(focusedRole.asciiCodePoint);
      if (physFocus?.isIncluded) {
        lessonKeys.focus(physFocus.letter);
      }
    }

    if (focusedRole != null) {
      const fuzzy = {
        enEng: this.settings.get(textInputProps.fuzzy.enEng),
        anAng: this.settings.get(textInputProps.fuzzy.anAng),
        inIng: this.settings.get(textInputProps.fuzzy.inIng),
        ianIang: this.settings.get(textInputProps.fuzzy.ianIang),
        uanUang: this.settings.get(textInputProps.fuzzy.uanUang),
        zhZ: this.settings.get(textInputProps.fuzzy.zhZ),
        chC: this.settings.get(textInputProps.fuzzy.chC),
        shS: this.settings.get(textInputProps.fuzzy.shS),
        lN: this.settings.get(textInputProps.fuzzy.lN),
      };
      const partner = getShuangpinFuzzyPartner(
        schemeId,
        focusedRole.asciiCodePoint,
        focusedRole.role,
        fuzzy,
      );
      if (partner != null) {
        const partnerSlotCp = encodeShuangpinSlotCodePoint(
          partner.asciiCodePoint,
          partner.role,
        );
        const partnerSlot = slotMap.get(partnerSlotCp);
        const partnerKey = roleLessonKeys.find(partnerSlotCp);
        if (partnerSlot != null && partnerKey?.isIncluded) {
          focusedRole = {
            ...focusedRole,
            fuzzyPartner: {
              slotCodePoint: partnerSlotCp,
              asciiCodePoint: partner.asciiCodePoint,
              key: partnerSlot.key,
              role: partner.role,
              soundLabel: partnerSlot.soundLabel,
              pairLabel: partner.pairLabel,
            },
          };
        }
      }
    }

    const roleWeights = hasRoleStats
      ? computeShuangpinRoleWeights(roleLessonKeys)
      : new Map<number, number>();
    if (focusedRole != null) {
      const currentW = roleWeights.get(focusedRole.slotCodePoint) ?? 1;
      if (currentW < 4) {
        roleWeights.set(focusedRole.slotCodePoint, 4);
      }
      if (focusedRole.fuzzyPartner != null) {
        const partnerW =
          roleWeights.get(focusedRole.fuzzyPartner.slotCodePoint) ?? 1;
        if (partnerW < 3) {
          roleWeights.set(focusedRole.fuzzyPartner.slotCodePoint, 3);
        }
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
    return true;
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
      const zhScheme: ZhSchemeId =
        getZhSchemeFromLayout(this.keyboard.layout) ??
        (isZhQuanpin(this.model.language) ? "zh-qp" : "zh-sp");
      return generateZhFragment(
        this.settings,
        uniqueWords(wordGenerator),
        rng,
        {
          repeatWords: this.settings.get(lessonProps.repeatWords),
          punctuatorRatio: this.settings.get(lessonProps.punctuators),
          zhScheme,
          zhPolyphoneTolerance: this.settings.get(
            lessonProps.customText.zhPolyphoneTolerance,
          ),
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
      return orderZhLetters(this.keyboard.layout, letters, false);
    }
    return Letter.frequencyOrder(letters);
  }

  #makeWordGenerator(filter: Filter, rng: RNGStream) {
    const isZh = isZhLanguage(this.model.language);
    if (isZh) {
      const roleState = this.#shuangpinRoleState;
      let commons: WordList;
      let idioms: WordList;
      if (roleState != null) {
        const initialIncludedSet = new Set<number>();
        const initialSlotAsciiSet = new Set<number>();
        for (const k of roleState.initialLessonKeys) {
          const decoded = decodeShuangpinSlotCodePoint(k.letter.codePoint);
          if (decoded == null) {
            continue;
          }
          initialSlotAsciiSet.add(decoded.asciiCodePoint);
          if (k.isIncluded) {
            initialIncludedSet.add(decoded.asciiCodePoint);
          }
        }
        const finalIncludedSet = new Set<number>();
        for (const k of roleState.finalLessonKeys) {
          if (!k.isIncluded) {
            continue;
          }
          const decoded = decodeShuangpinSlotCodePoint(k.letter.codePoint);
          if (decoded != null) {
            finalIncludedSet.add(decoded.asciiCodePoint);
          }
        }
        commons = [...this.dictionary].filter((word) =>
          wordMatchesUnlockedShuangpinRoles(
            word,
            initialIncludedSet,
            finalIncludedSet,
            initialSlotAsciiSet,
          ),
        );
        idioms = [...this.idioms].filter((word) =>
          wordMatchesUnlockedShuangpinRoles(
            word,
            initialIncludedSet,
            finalIncludedSet,
            initialSlotAsciiSet,
          ),
        );
        if (commons.length === 0 && idioms.length === 0) {
          commons = this.dictionary.find(filter, true);
          idioms = this.idioms.find(filter, true);
        }
      } else {
        // 全拼等非双拼模式按物理键过滤；仅在普通词和成语都找不到时才退回全词表。
        commons = this.dictionary.find(filter, false);
        idioms = this.idioms.find(filter, false);
        if (commons.length === 0 && idioms.length === 0) {
          commons = this.dictionary.find(filter, true);
          idioms = this.idioms.find(filter, true);
        }
      }
      const focusedRole = roleState?.focusedRole;
      if (focusedRole != null) {
        const partner = focusedRole.fuzzyPartner;
        const matchesFocusedOrPartner = (word: string): boolean =>
          wordMatchesShuangpinRole(
            word,
            focusedRole.asciiCodePoint,
            focusedRole.role,
          ) ||
          (partner != null &&
            wordMatchesShuangpinRole(
              word,
              partner.asciiCodePoint,
              partner.role,
            ));
        let roleCommons = commons.filter(matchesFocusedOrPartner);
        let roleIdioms = idioms.filter(matchesFocusedOrPartner);
        if (roleCommons.length === 0 && roleIdioms.length === 0) {
          roleCommons = [...this.dictionary].filter(matchesFocusedOrPartner);
          roleIdioms = [...this.idioms].filter(matchesFocusedOrPartner);
        }
        if (roleCommons.length > 0 || roleIdioms.length > 0) {
          commons = roleCommons;
          idioms = roleIdioms;
        }
      } else if (filter.focusedCodePoint != null) {
        const focusCp = filter.focusedCodePoint;
        const focusCommons = commons.filter((w) =>
          w.includes(String.fromCodePoint(focusCp)),
        );
        const focusIdioms = idioms.filter((w) =>
          w.includes(String.fromCodePoint(focusCp)),
        );
        if (focusCommons.length > 0 || focusIdioms.length > 0) {
          commons = focusCommons;
          idioms = focusIdioms;
        }
      }
      // 渐进解锁初期成语池极小时（< 6 条）避免反复复读个别成语，等成语池充足后再按比例混入。
      const allowIdioms =
        idioms.length > 0 && (idioms.length >= 6 || commons.length === 0);
      const ratio = this.settings.get(lessonProps.idioms);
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

function encodeZhPolyphoneAlts(
  hanzi: string,
  canonicalCode: string,
  zhScheme: ZhSchemeId,
): readonly string[] {
  const readings = getZhPolyphoneReadings(hanzi);
  if (readings.length < 2) {
    return [];
  }
  const seen = new Set<string>([canonicalCode]);
  const alts: string[] = [];
  for (const reading of readings) {
    const encoded =
      zhScheme === "zh-qp"
        ? reading
        : isZhShuangpinSchemeId(zhScheme)
          ? encodePinyinSyllable(reading, zhScheme)
          : "";
    if (encoded !== "" && !seen.has(encoded)) {
      seen.add(encoded);
      alts.push(encoded);
    }
  }
  return alts;
}

function generateZhFragment(
  settings: Settings,
  nextWord: () => string | null,
  rng: RNGStream,
  {
    repeatWords = 1,
    punctuatorRatio = 0,
    zhScheme = "zh-sp",
    zhPolyphoneTolerance = false,
  }: {
    readonly repeatWords?: number;
    readonly punctuatorRatio?: number;
    readonly zhScheme?: ZhSchemeId;
    readonly zhPolyphoneTolerance?: boolean;
  } = {},
): StyledText {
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
  if (!zhPolyphoneTolerance) {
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

  const out: (string | StyledTextSpan)[] = [];
  let wordId = 0;
  let nextUnitId = 1;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    wordId += 1;
    if (zhScheme === "zh-qp") {
      const resolved = resolveQuanpinWord(word);
      if (resolved != null) {
        for (let k = 0; k < resolved.chars.length; k++) {
          const hanzi = resolved.chars[k];
          const code = resolved.syllables[k];
          const altCodes = encodeZhPolyphoneAlts(hanzi, code, zhScheme);
          const unitId = nextUnitId;
          nextUnitId += 1;
          out.push({
            text: code,
            zhHanzi: hanzi,
            zhUnit: unitId,
            zhWord: wordId,
            ...(altCodes.length > 0 ? { zhAlts: altCodes } : null),
          });
        }
      } else {
        const syls = splitQuanpinFallback(word);
        for (const syl of syls) {
          const chars = ZH_QP_SYLLABLE_TO_CHARS[syl];
          const hanzi = chars != null && chars.length > 0 ? chars[0] : syl;
          const altCodes = encodeZhPolyphoneAlts(hanzi, syl, zhScheme);
          const unitId = nextUnitId;
          nextUnitId += 1;
          out.push({
            text: syl,
            zhHanzi: hanzi,
            zhUnit: unitId,
            zhWord: wordId,
            ...(altCodes.length > 0 ? { zhAlts: altCodes } : null),
          });
        }
      }
    } else if (isZhShuangpinSchemeId(zhScheme) && word.length % 2 === 0) {
      const resolvedWord = resolveShuangpinWord(word, zhScheme);
      const chars = resolvedWord != null ? Array.from(resolvedWord) : null;
      const unitCount = word.length / 2;
      for (let k = 0; k < unitCount; k++) {
        const code = word.slice(k * 2, k * 2 + 2);
        const hanzi =
          chars != null && chars.length === unitCount
            ? chars[k]
            : (resolveShuangpinChar(code, zhScheme) ?? code);
        const altCodes = encodeZhPolyphoneAlts(hanzi, code, zhScheme);
        const unitId = nextUnitId;
        nextUnitId += 1;
        out.push({
          text: code,
          zhHanzi: hanzi,
          zhUnit: unitId,
          zhWord: wordId,
          ...(altCodes.length > 0 ? { zhAlts: altCodes } : null),
        });
      }
    } else {
      out.push(word);
    }

    if (i < words.length - 1) {
      if (punctuatorRatio > 0 && rng() < punctuatorRatio) {
        if (rng() < 0.75) {
          out.push({ text: ",", zhHanzi: "，" });
        } else {
          out.push({ text: ".", zhHanzi: "。" });
        }
      } else {
        out.push(" ");
      }
    } else if (punctuatorRatio > 0 && rng() < punctuatorRatio) {
      out.push({ text: ".", zhHanzi: "。" });
    }
  }
  return out;
}
