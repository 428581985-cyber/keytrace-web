import { readdirSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  decodeShuangpinSlotCodePoint,
  encodePinyinSyllable,
  encodeShuangpinSlotCodePoint,
  getShuangpinRoleSoundLabel,
  isConsonantInitialKey,
  isZhShuangpinSchemeId,
  Layout,
  type ZhShuangpinSchemeId,
  type ZhSpRole,
} from "@keybr/keyboard";
import { Result, TextType } from "@keybr/result";
import { type ResultJson, resultToJson } from "@keybr/result-io";
import { Histogram, type Sample } from "@keybr/textinput";
import { pinyin } from "pinyin-pro";

const DAY_FILE_RE = /^(\d{4}-\d{2}-\d{2})\.jsonl(\.gz)?$/;
const HANZI_RUN_RE = /[\u3400-\u9fff]+/g;
const PUA_RE = /[\uE000-\uF8FF]/g;
const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF]/g;
const CJK_RE = /[\u3400-\u9fff]/;
const ALNUM_RE = /[a-zA-Z0-9]/;
const ASCII_SYMBOL_RE = /[!@#$%^&*()\-_=+[\]{}\\|;:'",.<>/?`~]/;
const INTERNAL_APOS_TOKEN_RE = /[a-z]+(?:'[a-z]+)+/gi;
const ENGLISH_CONTRACTION_SUFFIX_RE = /^(?:s|t|m|d|re|ve|ll)$/i;

const SYNC_VERSION = 7;
const KD_BUFFER_LIMIT = 60;
const MAX_BURST_GAP_MS = 2000;
const MAX_CORRECTION_MS = 4000;
const MAX_TYPO_BS_RUN = 6;
const MIN_TIME_TO_TYPE = 40;
const MAX_TIME_TO_TYPE = 12000;
const KEYTRACE_WEAK_HALF_LIFE_DAYS = 7;

const SHIFT_DIGIT_MAP: Readonly<Record<number, number>> = {
  49: 0x21, // !
  50: 0x40, // @
  51: 0x23, // #
  52: 0x24, // $
  53: 0x25, // %
  54: 0x5e, // ^
  55: 0x26, // &
  56: 0x2a, // *
  57: 0x28, // (
  48: 0x29, // )
};

const OEM_SYMBOL_MAP: Readonly<Record<number, readonly [number, number]>> = {
  189: [0x2d, 0x5f], // - / _
  187: [0x3d, 0x2b], // = / +
  219: [0x5b, 0x7b], // [ / {
  221: [0x5d, 0x7d], // ] / }
  220: [0x5c, 0x7c], // \ / |
  186: [0x3b, 0x3a], // ; / :
  222: [0x27, 0x22], // ' / "
  188: [0x2c, 0x3c], // , / <
  190: [0x2e, 0x3e], // . / >
  191: [0x2f, 0x3f], // / / ?
  192: [0x60, 0x7e], // ` / ~
};

const PROGRAMMING_SYMBOL_CODE_POINTS = new Set<number>([
  ...Object.values(SHIFT_DIGIT_MAP),
  ...Object.values(OEM_SYMBOL_MAP).flat(),
]);

export function isAsciiLetterCodePoint(cp: number): boolean {
  return cp >= 97 && cp <= 122;
}

export function isProgrammingSymbolCodePoint(cp: number): boolean {
  return PROGRAMMING_SYMBOL_CODE_POINTS.has(cp);
}

const MODIFIER_VK_SET = new Set([
  16, // Shift
  17, // Ctrl
  18, // Alt
  20, // CapsLock
  91, // LWin
  92, // RWin
  160, // LShift
  161, // RShift
  162, // LCtrl
  163, // RCtrl
  164, // LAlt
  165, // RAlt
]);

export type KeyTraceEnabledMode = "auto" | "true" | "false";

export type KeyTraceSyncData = {
  readonly available: boolean;
  readonly syncVersion: number;
  readonly records: ResultJson[];
  readonly latestTs: number;
  readonly daysScanned: number;
  readonly commitKeys?: readonly string[];
};

export type KeyTraceSummaryBucket = {
  readonly totalKeys: number;
  readonly zhKeys: number;
  readonly enKeys: number;
  readonly symbolKeys: number;
  readonly hits: number;
  readonly errors: number;
  readonly corrections: number;
  readonly accuracy: number;
  readonly avgWpm: number;
  readonly rawWpm: number;
  readonly kspc: number;
  readonly physicalKeys: number;
  readonly activeMs: number;
  readonly commits: number;
};

export type KeyTraceDailyEntry = {
  readonly day: string;
  readonly zhKeys: number;
  readonly enKeys: number;
  readonly totalKeys: number;
  readonly errors: number;
  readonly accuracy: number;
  readonly avgWpm: number;
  readonly activeMs: number;
};

export type KeyTraceAppEntry = {
  readonly exe: string;
  readonly totalKeys: number;
  readonly zhKeys: number;
  readonly enKeys: number;
  readonly errors: number;
  readonly accuracy: number;
  readonly avgWpm: number;
  readonly lastTs: number;
};

export type KeyTraceWeakKey = {
  readonly letter: string;
  readonly codePoint: number;
  readonly hits: number;
  readonly misses: number;
  readonly errorRate: number;
  readonly medianIkiMs: number;
  readonly avgIkiMs: number;
  readonly wpm: number;
  readonly samples: number;
  readonly relativeSlowness: number;
  readonly trainingWeight: number;
  readonly position?: "initial" | "final" | "both";
};

export type KeyTraceRoleWeakKey = {
  readonly letter: string;
  readonly key: string;
  readonly codePoint: number;
  readonly slotCodePoint: number;
  readonly role: ZhSpRole;
  readonly soundLabel: string;
  readonly hits: number;
  readonly misses: number;
  readonly errorRate: number;
  readonly medianIkiMs: number;
  readonly avgIkiMs: number;
  readonly wpm: number;
  readonly samples: number;
  readonly relativeSlowness: number;
  readonly trainingWeight: number;
};

export type KeyTraceLayoutId =
  "zh-sp" | "zh-sp-zrm" | "zh-sp-ms" | "zh-sp-sg" | "zh-qp" | "en-us";

export type ZhKeyTraceLayoutId = Exclude<KeyTraceLayoutId, "en-us">;

export type KeyTraceCorrectionItem = {
  readonly ts: number;
  readonly exe: string;
  readonly layoutId: KeyTraceLayoutId;
  readonly wrongChar: string;
  readonly rightChar: string;
  readonly contextText: string;
};

export type KeyTraceCommitItem = {
  readonly ts: number;
  readonly exe: string;
  readonly layoutId: KeyTraceLayoutId;
  readonly text: string;
  readonly keys: number;
};

export type KeyTraceDashboardData = {
  readonly status: {
    readonly available: boolean;
    readonly active: boolean;
    readonly lastEventTs: number | null;
    readonly todayDate: string;
    readonly todayBytes: number;
    readonly daysAvailable: number;
    readonly imeName: string | null;
  };
  readonly today: KeyTraceSummaryBucket;
  readonly overall: KeyTraceSummaryBucket;
  readonly daily: readonly KeyTraceDailyEntry[];
  readonly apps: readonly KeyTraceAppEntry[];
  readonly weakKeys: {
    readonly "zh-sp": readonly KeyTraceWeakKey[];
    readonly "zh-sp-zrm": readonly KeyTraceWeakKey[];
    readonly "zh-sp-ms": readonly KeyTraceWeakKey[];
    readonly "zh-sp-sg": readonly KeyTraceWeakKey[];
    readonly "zh-qp": readonly KeyTraceWeakKey[];
    readonly "en-us": readonly KeyTraceWeakKey[];
    readonly "symbols": readonly KeyTraceWeakKey[];
  };
  readonly weakRoleKeys: {
    readonly "zh-sp": readonly KeyTraceRoleWeakKey[];
    readonly "zh-sp-zrm": readonly KeyTraceRoleWeakKey[];
    readonly "zh-sp-ms": readonly KeyTraceRoleWeakKey[];
    readonly "zh-sp-sg": readonly KeyTraceRoleWeakKey[];
  };
  readonly recentCorrections: readonly KeyTraceCorrectionItem[];
  readonly recentCommits: readonly KeyTraceCommitItem[];
};

type RawEvent = {
  readonly v: 1;
  readonly ts: number;
  readonly mono: number;
  readonly ev: string;
  readonly exe?: string;
  readonly sid?: string | number;
  readonly sessionStartTs?: number;
  readonly sc?: number;
  readonly vk?: number;
  readonly mods?: number;
  readonly keys?: number;
  readonly text?: string;
};

type KdEvent = {
  readonly vk: number;
  readonly mono: number;
  readonly shift: boolean;
};

type KeyAccumulator = {
  hitCount: number;
  missCount: number;
  readonly ikiSamples: number[];
  readonly initialSamples: number[];
  readonly finalSamples: number[];
};

type DayBucket = {
  readonly day: string;
  readonly layoutId: KeyTraceLayoutId;
  lastTs: number;
  length: number;
  timedNetKeys: number;
  physicalKeys: number;
  fluentKeys: number;
  fluentMs: number;
  symbolKeys: number;
  errors: number;
  activeMs: number;
  readonly keys: Map<number, KeyAccumulator>;
  readonly roleKeys: Map<number, KeyAccumulator>;
};

type ImeTimelineEntry = {
  readonly ts: number;
  readonly mono: number;
  readonly order: number;
  readonly ime: string;
};

type DayFileEntry = {
  readonly date: string;
  readonly path: string;
  readonly gzip: boolean;
};

export function resolveZhLayoutFromIme(
  ime: string | null | undefined,
): ZhKeyTraceLayoutId {
  if (typeof ime !== "string") {
    return "zh-sp";
  }
  const normalized = ime.trim().toLowerCase();
  if (
    normalized === "full-pinyin" ||
    normalized.startsWith("full-pinyin/") ||
    normalized.includes("quanpin")
  ) {
    return "zh-qp";
  }
  if (
    normalized.includes("ziranma") ||
    normalized.includes("zrm") ||
    normalized === "shuangpin/scheme-3"
  ) {
    return "zh-sp-zrm";
  }
  if (
    normalized.includes("microsoft") ||
    normalized.includes("mspy") ||
    normalized === "shuangpin/scheme-0"
  ) {
    return "zh-sp-ms";
  }
  if (normalized.includes("sogou")) {
    return "zh-sp-sg";
  }
  return "zh-sp";
}

function isZhKeyTraceLayout(layoutId: KeyTraceLayoutId): boolean {
  return layoutId !== "en-us";
}

function extractImeFromMeta(event: RawEvent): string | null {
  if (event.ev !== "meta" || typeof event.text !== "string") {
    return null;
  }
  const match = event.text.match(/^ime=(.+)$/);
  if (match == null) {
    return null;
  }
  const value = match[1].trim();
  return value.length > 0 ? value : null;
}

function collectImeMetaEvents(
  events: readonly RawEvent[],
  timeline: ImeTimelineEntry[],
): void {
  let added = false;
  for (const event of events) {
    const ime = extractImeFromMeta(event);
    if (ime != null) {
      timeline.push({
        ts: event.ts,
        mono: event.mono,
        order: timeline.length,
        ime,
      });
      added = true;
    }
  }
  if (added && timeline.length > 1) {
    timeline.sort(
      (a, b) => a.ts - b.ts || a.mono - b.mono || a.order - b.order,
    );
  }
}

function findActiveIme(
  timeline: readonly ImeTimelineEntry[],
  ts: number,
  mono: number,
): string | null {
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const entry = timeline[i];
    if (entry.ts < ts || (entry.ts === ts && entry.mono <= mono)) {
      return entry.ime;
    }
  }
  return null;
}

export function getKeyTraceEnabledMode(
  raw: string | undefined = process.env.KEYTRACE_ENABLED,
): KeyTraceEnabledMode {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === "false") {
    return "false";
  }
  if (normalized === "true") {
    return "true";
  }
  return "auto";
}

export function isKeyTraceEnabled(): boolean {
  return getKeyTraceEnabledMode() !== "false";
}

function resolveEventsDir(eventsDir?: string): string {
  return (
    eventsDir ??
    (process.env.KEYTRACE_EVENTS_DIR || join(homedir(), ".keytrace", "events"))
  );
}

export function isKeyTraceAvailable(options?: {
  readonly eventsDir?: string;
}): boolean {
  const mode = getKeyTraceEnabledMode();
  if (mode === "false") {
    return false;
  }
  const eventsDir = resolveEventsDir(options?.eventsDir);
  let entries;
  try {
    entries = readdirSync(eventsDir, { withFileTypes: true });
  } catch {
    return false;
  }
  if (mode === "true") {
    return true;
  }
  return entries.some(
    (entry) =>
      (entry.isFile() || entry.isSymbolicLink()) &&
      DAY_FILE_RE.test(entry.name),
  );
}

export function emptyKeyTraceSyncData(options?: {
  readonly available?: boolean;
  readonly includeCommitKeys?: boolean;
}): KeyTraceSyncData {
  return {
    available: options?.available ?? false,
    syncVersion: SYNC_VERSION,
    records: [],
    latestTs: 0,
    daysScanned: 0,
    ...(options?.includeCommitKeys ? { commitKeys: [] } : {}),
  };
}

export async function readKeyTraceSyncData(options?: {
  readonly eventsDir?: string;
  readonly sinceTs?: number;
  readonly includeCommitKeys?: boolean;
}): Promise<KeyTraceSyncData> {
  const includeCommitKeys = options?.includeCommitKeys === true;
  const mode = getKeyTraceEnabledMode();
  if (mode === "false") {
    return emptyKeyTraceSyncData({
      available: false,
      includeCommitKeys,
    });
  }

  const eventsDir = resolveEventsDir(options?.eventsDir);
  const sinceTs =
    typeof options?.sinceTs === "number" &&
    Number.isFinite(options.sinceTs) &&
    options.sinceTs > 0
      ? options.sinceTs
      : 0;

  const { readable, dayGroups } = await scanDayFiles(eventsDir);
  const available = mode === "true" ? readable : dayGroups.length > 0;
  if (dayGroups.length === 0) {
    return emptyKeyTraceSyncData({
      available,
      includeCommitKeys,
    });
  }

  const buckets = new Map<string, DayBucket>();
  const carryBySessionBucket = new Map<string, CommitCarryState>();
  const commitKeys = includeCommitKeys ? new Set<string>() : null;
  const imeTimeline: ImeTimelineEntry[] = [];
  let currentSessionKey: string | null = null;
  let kdBuffer: KdEvent[] = [];
  let pressedVks = new Set<number>();

  for (const { date, files } of dayGroups) {
    const dayEvents: RawEvent[] = [];
    for (const file of files) {
      const parsed = await readEventsFile(file);
      for (const ev of parsed) {
        dayEvents.push(ev);
      }
    }
    if (dayEvents.length === 0) {
      continue;
    }

    collectImeMetaEvents(dayEvents, imeTimeline);
    dayEvents.sort(compareEvents);
    const hasKeyUpEvents = dayEvents.some((ev) => ev.ev === "ku");

    for (const event of dayEvents) {
      if (event.ev === "meta") {
        continue;
      }

      const sessionKey = getSessionKey(event);
      if (sessionKey != null && sessionKey !== currentSessionKey) {
        currentSessionKey = sessionKey;
        kdBuffer = [];
        pressedVks = new Set<number>();
      }

      if (handleBufferKeyEvent(event, kdBuffer, pressedVks, hasKeyUpEvents)) {
        continue;
      }

      if (event.ev !== "commit") {
        continue;
      }

      const prepared = prepareCommitEvent(event, kdBuffer, imeTimeline);
      if (prepared == null) {
        continue;
      }
      if (IGNORED_DISPLAY_EXES.has(prepared.exeRaw.toLowerCase())) {
        continue;
      }

      if (commitKeys != null && prepared.legacyLayout != null) {
        commitKeys.add(
          `${prepared.legacyLayout}:${Math.round(event.ts / 1000)}`,
        );
        commitKeys.add(
          `${prepared.legacyLayout}:${Math.floor(event.ts / 1000)}`,
        );
      }

      if (prepared.layoutId == null) {
        continue;
      }
      if (commitKeys != null) {
        commitKeys.add(`${prepared.layoutId}:${Math.round(event.ts / 1000)}`);
        commitKeys.add(`${prepared.layoutId}:${Math.floor(event.ts / 1000)}`);
      }

      if (event.ts <= sinceTs) {
        const lastKd = prepared.slice[prepared.slice.length - 1];
        if (lastKd != null) {
          carryBySessionBucket.set(
            `${currentSessionKey ?? ""}\0${date}:${prepared.layoutId}`,
            {
              lastMono: lastKd.mono,
              endedWithBs: lastKd.vk === 8,
            },
          );
        }
        continue;
      }

      accumulateCommit(
        buckets,
        date,
        prepared.layoutId,
        event.ts,
        prepared.slice,
        undefined,
        currentSessionKey,
        carryBySessionBucket,
        prepared.cleanText,
      );
    }
  }

  const records: ResultJson[] = [];
  let latestTs = 0;

  for (const bucket of buckets.values()) {
    const samples: Sample[] = [];
    for (const [codePoint, stat] of bucket.keys) {
      samples.push({
        codePoint,
        hitCount: stat.hitCount,
        missCount: stat.missCount,
        timeToType: computeWinsorizedMeanIki(stat.ikiSamples),
      });
    }
    for (const [slotCp, roleStat] of bucket.roleKeys) {
      samples.push({
        codePoint: slotCp,
        hitCount: roleStat.hitCount,
        missCount: roleStat.missCount,
        timeToType: computeWinsorizedMeanIki(roleStat.ikiSamples),
      });
    }
    const result = new Result(
      Layout.ALL.get(bucket.layoutId),
      TextType.KEYTRACE,
      bucket.lastTs,
      bucket.length,
      Math.round(bucket.activeMs),
      Math.min(bucket.errors, bucket.length),
      new Histogram(samples),
    );
    if (result.validate()) {
      records.push(resultToJson(result));
      if (bucket.lastTs > latestTs) {
        latestTs = bucket.lastTs;
      }
    }
  }

  records.sort((a, b) => a.ts - b.ts);

  return {
    available: true,
    syncVersion: SYNC_VERSION,
    records,
    latestTs,
    daysScanned: dayGroups.length,
    ...(commitKeys != null ? { commitKeys: [...commitKeys].sort() } : {}),
  };
}

async function scanDayFiles(eventsDir: string): Promise<{
  readonly readable: boolean;
  readonly dayGroups: readonly {
    readonly date: string;
    readonly files: DayFileEntry[];
  }[];
}> {
  let entries;
  try {
    entries = await readdir(eventsDir, { withFileTypes: true });
  } catch {
    return { readable: false, dayGroups: [] };
  }

  const matched: DayFileEntry[] = [];
  for (const entry of entries) {
    if (!entry.isFile() && !entry.isSymbolicLink()) {
      continue;
    }
    const match = DAY_FILE_RE.exec(entry.name);
    if (match != null) {
      matched.push({
        date: match[1],
        path: join(eventsDir, entry.name),
        gzip: match[2] != null,
      });
    }
  }

  matched.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? -1 : 1;
    }
    return Number(b.gzip) - Number(a.gzip);
  });

  const groups: { date: string; files: DayFileEntry[] }[] = [];
  for (const file of matched) {
    const last = groups[groups.length - 1];
    if (last != null && last.date === file.date) {
      last.files.push(file);
    } else {
      groups.push({ date: file.date, files: [file] });
    }
  }
  return { readable: true, dayGroups: groups };
}

async function readEventsFile(file: DayFileEntry): Promise<RawEvent[]> {
  let content: string;
  try {
    if (file.gzip) {
      const compressed = await readFile(file.path);
      content = gunzipSync(compressed).toString("utf8");
    } else {
      content = await readFile(file.path, "utf8");
    }
  } catch {
    return [];
  }

  const events: RawEvent[] = [];
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (isValidRawEvent(parsed)) {
      events.push(parsed);
    }
  }
  return events;
}

function isValidRawEvent(value: unknown): value is RawEvent {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    obj.v === 1 &&
    typeof obj.ts === "number" &&
    Number.isFinite(obj.ts) &&
    typeof obj.mono === "number" &&
    Number.isFinite(obj.mono) &&
    typeof obj.ev === "string" &&
    obj.ev.length > 0
  );
}

function compareEvents(a: RawEvent, b: RawEvent): number {
  const aStart =
    typeof a.sessionStartTs === "number" && Number.isFinite(a.sessionStartTs)
      ? a.sessionStartTs
      : 0;
  const bStart =
    typeof b.sessionStartTs === "number" && Number.isFinite(b.sessionStartTs)
      ? b.sessionStartTs
      : 0;
  if (aStart !== bStart) {
    return aStart - bStart;
  }
  if (a.sid !== b.sid) {
    if (typeof a.sid === "number" && typeof b.sid === "number") {
      return a.sid - b.sid;
    }
    const aSid = a.sid == null ? "" : String(a.sid);
    const bSid = b.sid == null ? "" : String(b.sid);
    if (aSid !== bSid) {
      return aSid < bSid ? -1 : 1;
    }
  }
  if (a.mono !== b.mono) {
    return a.mono - b.mono;
  }
  return a.ts - b.ts;
}

function getSessionKey(event: RawEvent): string | null {
  if (event.sid == null && event.sessionStartTs == null) {
    return null;
  }
  const start =
    typeof event.sessionStartTs === "number" &&
    Number.isFinite(event.sessionStartTs)
      ? event.sessionStartTs
      : 0;
  const sid = event.sid == null ? "" : String(event.sid);
  return `${start}\0${sid}`;
}

function countPrintable(text: string): number {
  let count = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp != null && cp > 0x1f && cp !== 0x7f) {
      count += 1;
    }
  }
  return count;
}

type ZhPos = "initial" | "final" | null;

type WordEntry = {
  readonly cp: number;
  readonly mono: number;
  readonly iki: number | null;
  readonly isCorrected: boolean;
  readonly isBurstOpener: boolean;
  readonly zhPos: ZhPos;
};

type CommitCarryState = {
  readonly lastMono: number;
  readonly endedWithBs: boolean;
};

function isLeakedPinyin(cleanText: string): boolean {
  if (CJK_RE.test(cleanText)) {
    return false;
  }
  const normalized = cleanText.replace(ZERO_WIDTH_RE, "");
  const tokens = normalized.match(INTERNAL_APOS_TOKEN_RE);
  if (tokens == null) {
    return false;
  }
  for (const token of tokens) {
    const parts = token.split("'");
    if (parts.length > 2) {
      return true;
    }
    if (parts.length === 2 && !ENGLISH_CONTRACTION_SUFFIX_RE.test(parts[1])) {
      return true;
    }
  }
  return false;
}

function detectLegacyLayoutId(cleanText: string): "zh-sp" | "en-us" | null {
  if (CJK_RE.test(cleanText)) {
    return "zh-sp";
  }
  if (ALNUM_RE.test(cleanText)) {
    return "en-us";
  }
  return null;
}

function detectLayoutId(
  cleanText: string,
  zhLayoutId: ZhKeyTraceLayoutId,
): KeyTraceLayoutId | null {
  if (CJK_RE.test(cleanText)) {
    return zhLayoutId;
  }
  if (
    (/[a-zA-Z]/.test(cleanText) || ASCII_SYMBOL_RE.test(cleanText)) &&
    !isLeakedPinyin(cleanText)
  ) {
    return "en-us";
  }
  return null;
}

type PreparedCommit = {
  readonly keys: number;
  readonly slice: KdEvent[];
  readonly cleanText: string;
  readonly exeRaw: string;
  readonly layoutId: KeyTraceLayoutId | null;
  readonly legacyLayout: "zh-sp" | "en-us" | null;
};

function handleBufferKeyEvent(
  event: RawEvent,
  kdBuffer: KdEvent[],
  pressedVks: Set<number>,
  hasKeyUpEvents: boolean,
): boolean {
  if (event.ev === "ku") {
    if (typeof event.vk === "number" && Number.isFinite(event.vk)) {
      pressedVks.delete(event.vk);
    }
    return true;
  }
  if (event.ev !== "kd") {
    return false;
  }
  const sc = event.sc;
  const vk = event.vk;
  const mods =
    typeof event.mods === "number" && Number.isFinite(event.mods)
      ? event.mods
      : 0;
  if (
    typeof sc === "number" &&
    sc > 0 &&
    typeof vk === "number" &&
    Number.isFinite(vk) &&
    (mods & 0b1110) === 0 &&
    !MODIFIER_VK_SET.has(vk)
  ) {
    if (hasKeyUpEvents) {
      if (vk !== 8 && pressedVks.has(vk)) {
        return true;
      }
      pressedVks.add(vk);
    }
    kdBuffer.push({ vk, mono: event.mono, shift: (mods & 1) !== 0 });
    if (kdBuffer.length > KD_BUFFER_LIMIT) {
      kdBuffer.shift();
    }
  }
  return true;
}

function prepareCommitEvent(
  event: RawEvent,
  kdBuffer: KdEvent[],
  imeTimeline: readonly ImeTimelineEntry[],
): PreparedCommit | null {
  const keys =
    typeof event.keys === "number" && Number.isFinite(event.keys)
      ? Math.floor(event.keys)
      : 0;
  if (keys <= 0 || typeof event.text !== "string") {
    return null;
  }

  const cleanText = event.text.replace(PUA_RE, "");
  const printableCount = countPrintable(cleanText);
  if (printableCount === 0) {
    return null;
  }

  const take = Math.min(keys, kdBuffer.length);
  const slice = take > 0 ? kdBuffer.splice(kdBuffer.length - take, take) : [];
  if (slice.length === 0 || printableCount > keys) {
    return null;
  }

  const exeRaw =
    typeof event.exe === "string" && event.exe.trim() !== ""
      ? event.exe.trim()
      : "unknown";
  const zhLayoutId = resolveZhLayoutFromIme(
    findActiveIme(imeTimeline, event.ts, event.mono),
  );
  const layoutId = detectLayoutId(cleanText, zhLayoutId);
  const legacyLayout = detectLegacyLayoutId(cleanText);
  return {
    keys,
    slice,
    cleanText,
    exeRaw,
    layoutId,
    legacyLayout,
  };
}

function toEligibleCodePoint(
  vk: number,
  shift: boolean,
  layoutId: KeyTraceLayoutId,
): number | null {
  if (vk >= 65 && vk <= 90) {
    return 97 + (vk - 65);
  }
  if (
    (layoutId === "zh-sp-ms" || layoutId === "zh-sp-sg") &&
    vk === 186 &&
    !shift
  ) {
    return 0x003b;
  }
  if (layoutId !== "en-us") {
    return null;
  }
  if (vk >= 96 && vk <= 105) {
    return null;
  }
  if (vk >= 48 && vk <= 57) {
    return shift ? (SHIFT_DIGIT_MAP[vk] ?? null) : null;
  }
  const pair = OEM_SYMBOL_MAP[vk];
  if (pair != null) {
    return shift ? pair[1] : pair[0];
  }
  return null;
}

const MAX_HANZI_CACHE = 4096;
const hanziCodeCache = new Map<string, string>();

function normalizePinyinForShuangpin(raw: string): string {
  const clean = raw
    .toLowerCase()
    .replaceAll("ü", "v")
    .replace(/[^a-z]/g, "");
  if (clean === "lue") {
    return "lve";
  }
  if (clean === "nue") {
    return "nve";
  }
  if (/^[jqxy]v/.test(clean)) {
    return `${clean[0]}u${clean.slice(2)}`;
  }
  return clean;
}

function encodeHanziRunForScheme(
  run: string,
  schemeId: ZhShuangpinSchemeId,
): string {
  const cacheKey = `${schemeId}\0${run}`;
  const cached = hanziCodeCache.get(cacheKey);
  if (cached != null) {
    return cached;
  }
  const syllables = pinyin(run, {
    toneType: "none",
    type: "array",
    v: true,
  });
  let out = "";
  for (const s of syllables) {
    const code = encodePinyinSyllable(normalizePinyinForShuangpin(s), schemeId);
    if (code.length === 2) {
      out += code;
    }
  }
  if (hanziCodeCache.size >= MAX_HANZI_CACHE) {
    hanziCodeCache.clear();
  }
  hanziCodeCache.set(cacheKey, out);
  return out;
}

function encodeCleanTextHanzi(
  cleanText: string,
  schemeId: ZhShuangpinSchemeId,
): string {
  const runs = cleanText.match(HANZI_RUN_RE);
  if (runs == null) {
    return "";
  }
  let out = "";
  for (const run of runs) {
    out += encodeHanziRunForScheme(run, schemeId);
  }
  return out;
}

function resolveShuangpinStackRoles(
  stack: readonly WordEntry[],
  expectedCode: string,
  cursor: number,
): { readonly roles: readonly ZhPos[]; readonly nextCursor: number } {
  if (stack.length === 0) {
    return { roles: [], nextCursor: cursor };
  }
  const str = stack.map((e) => String.fromCodePoint(e.cp)).join("");
  if (expectedCode.length >= str.length && str.length >= 2) {
    let idx = expectedCode.indexOf(str, cursor);
    if (idx < 0 && cursor > 0) {
      idx = expectedCode.indexOf(str);
    }
    if (idx >= 0) {
      const roles = stack.map((_, k): ZhPos =>
        (idx + k) % 2 === 0 ? "initial" : "final",
      );
      return { roles, nextCursor: idx + str.length };
    }
  }
  // Pure-initials Jianpin shortcut: only attribute initials when the entire sequence aligns with initials.
  if (expectedCode.length >= str.length * 2 && str.length >= 2) {
    let initials = "";
    for (let i = 0; i < expectedCode.length; i += 2) {
      initials += expectedCode[i];
    }
    if (initials.includes(str)) {
      return {
        roles: stack.map((): ZhPos => "initial"),
        nextCursor: cursor,
      };
    }
  }
  // Even-length fallback (polyphones / fuzzy pinyin): alternate initial/final safely.
  if (str.length >= 2 && str.length % 2 === 0) {
    return {
      roles: stack.map((_, k): ZhPos => (k % 2 === 0 ? "initial" : "final")),
      nextCursor: cursor,
    };
  }
  // Unaligned odd fragment: exclude from role stats while preserving physical key stats.
  return {
    roles: stack.map((): ZhPos => null),
    nextCursor: cursor,
  };
}

function accumulateCommit(
  buckets: Map<string, DayBucket>,
  day: string,
  layoutId: KeyTraceLayoutId,
  ts: number,
  slice: readonly KdEvent[],
  onCorrection?: (wrongCp: number | null, rightCp: number) => void,
  sessionKey?: string | null,
  carryBySessionBucket?: Map<string, CommitCarryState>,
  cleanText?: string,
): void {
  const bucketKey = `${day}:${layoutId}`;
  const carryKey = `${sessionKey ?? ""}\0${bucketKey}`;
  const prevCarry = carryBySessionBucket?.get(carryKey);
  let bucket = buckets.get(bucketKey);
  if (bucket == null) {
    bucket = {
      day,
      layoutId,
      lastTs: ts,
      length: 0,
      timedNetKeys: 0,
      physicalKeys: 0,
      fluentKeys: 0,
      fluentMs: 0,
      symbolKeys: 0,
      errors: 0,
      activeMs: 0,
      keys: new Map(),
      roleKeys: new Map(),
    };
    buckets.set(bucketKey, bucket);
  } else if (ts > bucket.lastTs) {
    bucket.lastTs = ts;
  }

  const isSpScheme = isZhShuangpinSchemeId(layoutId);
  const expectedCode =
    isSpScheme && cleanText != null
      ? encodeCleanTextHanzi(cleanText, layoutId)
      : "";
  let alignCursor = 0;

  let stack: WordEntry[] = [];
  let lastMono: number | null = prevCarry?.lastMono ?? null;
  let wordAnchorMono: number | null = null;
  let bsRun = 0;
  let corrActive = false;
  let corrAnchorMono: number | null = null;
  let poppedCps: number[] = [];
  let afterResetBs = prevCarry?.endedWithBs ?? false;

  const abortPendingCorrection = (): void => {
    if (corrActive) {
      bucket.errors += 1;
      corrActive = false;
    }
    corrAnchorMono = null;
    poppedCps = [];
  };

  const flushStack = (): void => {
    let alignedRoles: readonly ZhPos[] | null = null;
    if (isSpScheme) {
      const aligned = resolveShuangpinStackRoles(
        stack,
        expectedCode,
        alignCursor,
      );
      alignedRoles = aligned.roles;
      alignCursor = aligned.nextCursor;
    }
    for (let k = 0; k < stack.length; k += 1) {
      const entry = stack[k];
      const alignedRole = alignedRoles != null ? alignedRoles[k] : entry.zhPos;
      const stat = getOrCreateKeyStat(bucket, entry.cp);
      stat.hitCount += 1;
      bucket.length += 1;
      if (isProgrammingSymbolCodePoint(entry.cp)) {
        bucket.symbolKeys += 1;
      }
      if (!entry.isBurstOpener) {
        bucket.timedNetKeys += 1;
      }
      if (entry.isCorrected) {
        stat.missCount += 1;
        bucket.errors += 1;
      }
      if (entry.iki != null) {
        stat.ikiSamples.push(entry.iki);
        if (alignedRole === "initial") {
          stat.initialSamples.push(entry.iki);
        } else if (alignedRole === "final") {
          stat.finalSamples.push(entry.iki);
        }
        if (!entry.isCorrected) {
          bucket.fluentKeys += 1;
          bucket.fluentMs += entry.iki;
        }
      }
      if (isSpScheme && alignedRole != null) {
        const ch = String.fromCodePoint(entry.cp);
        const validRole =
          alignedRole === "initial"
            ? isConsonantInitialKey(ch, layoutId)
            : getShuangpinRoleSoundLabel(layoutId, ch, "final") != null;
        if (validRole) {
          const roleStat = getOrCreateRoleKeyStat(
            bucket,
            encodeShuangpinSlotCodePoint(entry.cp, alignedRole),
          );
          roleStat.hitCount += 1;
          if (entry.isCorrected) {
            roleStat.missCount += 1;
          }
          if (entry.iki != null) {
            roleStat.ikiSamples.push(entry.iki);
          }
        }
      }
    }
    stack = [];
  };

  for (const kd of slice) {
    const stepGap = lastMono != null ? kd.mono - lastMono : null;
    const isBurstOpener =
      stepGap == null || stepGap <= 0 || stepGap > MAX_BURST_GAP_MS;
    if (!isBurstOpener) {
      bucket.activeMs += stepGap;
    }

    if (kd.vk === 8) {
      bucket.physicalKeys += 1;
      if (isBurstOpener) {
        if (stack.length > 0) {
          stack.pop();
        }
        flushStack();
        bsRun = 1;
        abortPendingCorrection();
        wordAnchorMono = null;
        afterResetBs = true;
        lastMono = kd.mono;
        continue;
      }

      bsRun += 1;
      if (bsRun <= MAX_TYPO_BS_RUN && stack.length > 0) {
        const popped = stack.pop()!;
        poppedCps.push(popped.cp);
        corrAnchorMono =
          stack.length > 0
            ? stack[stack.length - 1].mono
            : (wordAnchorMono ?? popped.mono);
        corrActive = true;
        afterResetBs = false;
      } else if (bsRun > MAX_TYPO_BS_RUN) {
        if (stack.length > 0) {
          stack.pop();
        }
        abortPendingCorrection();
        afterResetBs = true;
      } else {
        if (bsRun === 1 && !corrActive && lastMono != null) {
          bucket.errors += 1;
        }
        abortPendingCorrection();
        afterResetBs = true;
      }
      lastMono = kd.mono;
      continue;
    }

    const cp = toEligibleCodePoint(kd.vk, kd.shift, layoutId);

    if (isBurstOpener) {
      flushStack();
      bsRun = 0;
      abortPendingCorrection();
      wordAnchorMono = cp == null ? kd.mono : null;
      afterResetBs = false;
      lastMono = kd.mono;
      if (cp != null) {
        bucket.physicalKeys += 1;
        const zhPos: ZhPos = layoutId.startsWith("zh-sp")
          ? stack.length % 2 === 0
            ? "initial"
            : "final"
          : null;
        stack.push({
          cp,
          mono: kd.mono,
          iki: null,
          isCorrected: false,
          isBurstOpener: true,
          zhPos,
        });
      }
      continue;
    }

    if (cp == null) {
      flushStack();
      wordAnchorMono = kd.mono;
      bsRun = 0;
      abortPendingCorrection();
      afterResetBs = false;
      lastMono = kd.mono;
      continue;
    }

    bucket.physicalKeys += 1;
    const zhPos: ZhPos = layoutId.startsWith("zh-sp")
      ? stack.length % 2 === 0
        ? "initial"
        : "final"
      : null;

    if (corrActive) {
      const rawCorr = corrAnchorMono != null ? kd.mono - corrAnchorMono : null;
      const iki =
        rawCorr != null && rawCorr > 0
          ? Math.min(rawCorr, MAX_CORRECTION_MS)
          : null;
      const wrongCp =
        poppedCps.length > 0 ? poppedCps[poppedCps.length - 1] : null;
      onCorrection?.(wrongCp, cp);
      stack.push({
        cp,
        mono: kd.mono,
        iki,
        isCorrected: true,
        isBurstOpener: false,
        zhPos,
      });
      corrActive = false;
      corrAnchorMono = null;
      poppedCps = [];
      bsRun = 0;
      afterResetBs = false;
    } else {
      const iki = !afterResetBs ? stepGap : null;
      stack.push({
        cp,
        mono: kd.mono,
        iki,
        isCorrected: false,
        isBurstOpener: false,
        zhPos,
      });
      bsRun = 0;
      afterResetBs = false;
    }
    lastMono = kd.mono;
  }

  flushStack();
  abortPendingCorrection();
  if (carryBySessionBucket != null && lastMono != null) {
    const lastKd = slice[slice.length - 1];
    carryBySessionBucket.set(carryKey, {
      lastMono,
      endedWithBs: lastKd != null ? lastKd.vk === 8 : afterResetBs,
    });
  }
}

function getOrCreateKeyStat(
  bucket: DayBucket,
  codePoint: number,
): KeyAccumulator {
  let stat = bucket.keys.get(codePoint);
  if (stat == null) {
    stat = {
      hitCount: 0,
      missCount: 0,
      ikiSamples: [],
      initialSamples: [],
      finalSamples: [],
    };
    bucket.keys.set(codePoint, stat);
  }
  return stat;
}

function getOrCreateRoleKeyStat(
  bucket: DayBucket,
  slotCodePoint: number,
): KeyAccumulator {
  let stat = bucket.roleKeys.get(slotCodePoint);
  if (stat == null) {
    stat = {
      hitCount: 0,
      missCount: 0,
      ikiSamples: [],
      initialSamples: [],
      finalSamples: [],
    };
    bucket.roleKeys.set(slotCodePoint, stat);
  }
  return stat;
}

type WeightedIkiSample = {
  readonly value: number;
  readonly weight: number;
};

function parseDayMs(day: string): number {
  const parsed = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(parsed) ? parsed : 0;
}

function clampIki(raw: number): number {
  return Math.min(
    MAX_TIME_TO_TYPE,
    Math.max(MIN_TIME_TO_TYPE, Math.round(raw)),
  );
}

function weightedQuantile(
  sorted: readonly WeightedIkiSample[],
  totalWeight: number,
  p: number,
): number {
  const target = totalWeight * p;
  let acc = 0;
  for (const e of sorted) {
    if (e.weight <= 0) {
      continue;
    }
    acc += e.weight;
    if (acc >= target) {
      return e.value;
    }
  }
  return sorted[sorted.length - 1].value;
}

export function computeWeightedWinsorizedMeanIki(
  entries: readonly WeightedIkiSample[],
): number {
  if (entries.length === 0) {
    return 0;
  }
  const positive = entries.filter((e) => e.weight > 0);
  if (positive.length === 0) {
    return 0;
  }
  const sorted = [...positive].sort((a, b) => a.value - b.value);
  let totalWeight = 0;
  for (const e of sorted) {
    totalWeight += e.weight;
  }
  if (totalWeight <= 0) {
    return 0;
  }
  if (sorted.length < 5) {
    let weightedSum = 0;
    for (const e of sorted) {
      weightedSum += e.value * e.weight;
    }
    return clampIki(weightedSum / totalWeight);
  }
  const q05 = weightedQuantile(sorted, totalWeight, 0.05);
  const q95 = weightedQuantile(sorted, totalWeight, 0.95);
  let weightedSum = 0;
  for (const e of sorted) {
    const clamped = Math.min(q95, Math.max(q05, e.value));
    weightedSum += clamped * e.weight;
  }
  return clampIki(weightedSum / totalWeight);
}

export function computeWinsorizedMeanIki(samples: readonly number[]): number {
  if (samples.length === 0) {
    return 0;
  }
  return computeWeightedWinsorizedMeanIki(
    samples.map((value) => ({ value, weight: 1 })),
  );
}

function computeNumericMedian(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function computeWeightedMedianIki(
  entries: readonly WeightedIkiSample[],
): number {
  if (entries.length === 0) {
    return 0;
  }
  const sorted = [...entries].sort((a, b) => a.value - b.value);
  let totalWeight = 0;
  for (const e of sorted) {
    totalWeight += e.weight;
  }
  if (totalWeight <= 0) {
    return 0;
  }
  const firstW = sorted[0].weight;
  if (sorted.every((e) => Math.abs(e.weight - firstW) <= 1e-9)) {
    const mid = Math.floor(sorted.length / 2);
    const raw =
      sorted.length % 2 === 1
        ? sorted[mid].value
        : Math.round((sorted[mid - 1].value + sorted[mid].value) / 2);
    return clampIki(raw);
  }
  return clampIki(weightedQuantile(sorted, totalWeight, 0.5));
}

const IGNORED_DISPLAY_EXES = new Set(["lockapp.exe"]);

function formatLocalDay(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function sanitizeDisplayText(raw: string): string | null {
  const cleaned = raw
    .replace(PUA_RE, "")
    .replace(ZERO_WIDTH_RE, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    cleaned.length === 0 ||
    cleaned.includes("\ufffd") ||
    /^(?:https?|chrome-error|file|edge):\/\//i.test(cleaned)
  ) {
    return null;
  }
  const masked = cleaned.replace(/\d{6,}/g, "***");
  return masked.length > 48 ? `${masked.slice(0, 48)}…` : masked;
}

function emptySummaryBucket(): KeyTraceSummaryBucket {
  return {
    totalKeys: 0,
    zhKeys: 0,
    enKeys: 0,
    symbolKeys: 0,
    hits: 0,
    errors: 0,
    corrections: 0,
    accuracy: 1,
    avgWpm: 0,
    rawWpm: 0,
    kspc: 1,
    physicalKeys: 0,
    activeMs: 0,
    commits: 0,
  };
}

function calcWpm(keys: number, activeMs: number): number {
  if (keys <= 0 || activeMs <= 0) {
    return 0;
  }
  return Math.round((keys / 5 / (activeMs / 60000)) * 10) / 10;
}

type MutableSummary = {
  totalKeys: number;
  zhKeys: number;
  enKeys: number;
  symbolKeys: number;
  timedNetKeys: number;
  physicalKeys: number;
  fluentKeys: number;
  fluentMs: number;
  errors: number;
  corrections: number;
  activeMs: number;
  commits: number;
};

function freezeSummary(s: MutableSummary): KeyTraceSummaryBucket {
  const hits = Math.max(0, s.totalKeys - s.errors);
  return {
    totalKeys: s.totalKeys,
    zhKeys: s.zhKeys,
    enKeys: s.enKeys,
    symbolKeys: s.symbolKeys,
    hits,
    errors: s.errors,
    corrections: s.corrections,
    accuracy: s.totalKeys > 0 ? hits / s.totalKeys : 1,
    avgWpm: calcWpm(s.timedNetKeys, s.activeMs),
    rawWpm: calcWpm(s.fluentKeys, s.fluentMs),
    kspc:
      s.totalKeys > 0
        ? Math.round((s.physicalKeys / s.totalKeys) * 100) / 100
        : 1,
    physicalKeys: s.physicalKeys,
    activeMs: s.activeMs,
    commits: s.commits,
  };
}

function mergeBucketsToSummary(
  list: readonly DayBucket[],
  commits: number,
  corrections: number,
): KeyTraceSummaryBucket {
  const acc: MutableSummary = {
    totalKeys: 0,
    zhKeys: 0,
    enKeys: 0,
    symbolKeys: 0,
    timedNetKeys: 0,
    physicalKeys: 0,
    fluentKeys: 0,
    fluentMs: 0,
    errors: 0,
    corrections,
    activeMs: 0,
    commits,
  };
  for (const b of list) {
    acc.totalKeys += b.length;
    if (isZhKeyTraceLayout(b.layoutId)) {
      acc.zhKeys += b.length;
    } else {
      acc.enKeys += b.length;
    }
    acc.symbolKeys += b.symbolKeys;
    acc.timedNetKeys += b.timedNetKeys;
    acc.physicalKeys += b.physicalKeys;
    acc.fluentKeys += b.fluentKeys;
    acc.fluentMs += b.fluentMs;
    acc.errors += b.errors;
    acc.activeMs += b.activeMs;
  }
  return freezeSummary(acc);
}

function buildWeakKeys(
  buckets: Iterable<DayBucket>,
  layoutId: KeyTraceLayoutId,
  referenceDay: string,
  filterCodePoint?: (cp: number) => boolean,
): KeyTraceWeakKey[] {
  const refMs = parseDayMs(referenceDay);
  const merged = new Map<
    number,
    {
      hitCount: number;
      missCount: number;
      weightedHits: number;
      weightedMisses: number;
      sampleCount: number;
      readonly ikiSamples: WeightedIkiSample[];
      readonly initialSamples: WeightedIkiSample[];
      readonly finalSamples: WeightedIkiSample[];
    }
  >();
  for (const b of buckets) {
    if (b.layoutId !== layoutId) {
      continue;
    }
    const deltaDays = Math.max(0, (refMs - parseDayMs(b.day)) / 86_400_000);
    const dayWeight = Math.pow(2, -deltaDays / KEYTRACE_WEAK_HALF_LIFE_DAYS);
    for (const [cp, stat] of b.keys) {
      if (filterCodePoint != null && !filterCodePoint(cp)) {
        continue;
      }
      let target = merged.get(cp);
      if (target == null) {
        target = {
          hitCount: 0,
          missCount: 0,
          weightedHits: 0,
          weightedMisses: 0,
          sampleCount: 0,
          ikiSamples: [],
          initialSamples: [],
          finalSamples: [],
        };
        merged.set(cp, target);
      }
      target.hitCount += stat.hitCount;
      target.missCount += stat.missCount;
      target.weightedHits += stat.hitCount * dayWeight;
      target.weightedMisses += stat.missCount * dayWeight;
      target.sampleCount += stat.ikiSamples.length;
      for (const s of stat.ikiSamples) {
        target.ikiSamples.push({ value: s, weight: dayWeight });
      }
      for (const s of stat.initialSamples) {
        target.initialSamples.push({ value: s, weight: dayWeight });
      }
      for (const s of stat.finalSamples) {
        target.finalSamples.push({ value: s, weight: dayWeight });
      }
    }
  }

  const prelim: Array<{
    readonly cp: number;
    readonly hitCount: number;
    readonly missCount: number;
    readonly weightedHits: number;
    readonly weightedMisses: number;
    readonly sampleCount: number;
    readonly medianIkiMs: number;
    readonly avgIkiMs: number;
    readonly wpm: number;
    readonly errorRate: number;
    readonly initialMeanIki: number;
    readonly finalMeanIki: number;
    readonly initialCount: number;
    readonly finalCount: number;
  }> = [];

  for (const [cp, stat] of merged) {
    if (stat.hitCount <= 0) {
      continue;
    }
    const medianIkiMs = computeWeightedMedianIki(stat.ikiSamples);
    const avgIkiMs = computeWeightedWinsorizedMeanIki(stat.ikiSamples);
    const wpm = avgIkiMs > 0 ? Math.round((12000 / avgIkiMs) * 10) / 10 : 0;
    const errorRate =
      stat.weightedHits > 0
        ? Math.min(1, stat.weightedMisses / stat.weightedHits)
        : 0;
    prelim.push({
      cp,
      hitCount: stat.hitCount,
      missCount: stat.missCount,
      weightedHits: stat.weightedHits,
      weightedMisses: stat.weightedMisses,
      sampleCount: stat.sampleCount,
      medianIkiMs,
      avgIkiMs,
      wpm,
      errorRate,
      initialMeanIki: computeWeightedWinsorizedMeanIki(stat.initialSamples),
      finalMeanIki: computeWeightedWinsorizedMeanIki(stat.finalSamples),
      initialCount: stat.initialSamples.length,
      finalCount: stat.finalSamples.length,
    });
  }

  const overallGroupBaseline = computeNumericMedian(
    prelim.map((item) => item.avgIkiMs).filter((v) => v > 0),
  );
  const isShuangpin = layoutId.startsWith("zh-sp");
  const initialMedians = isShuangpin
    ? prelim.map((item) => item.initialMeanIki).filter((v) => v > 0)
    : [];
  const finalMedians = isShuangpin
    ? prelim.map((item) => item.finalMeanIki).filter((v) => v > 0)
    : [];
  const initialBaselineMs =
    initialMedians.length > 0
      ? computeNumericMedian(initialMedians)
      : overallGroupBaseline;
  const finalBaselineMs =
    finalMedians.length > 0
      ? computeNumericMedian(finalMedians)
      : overallGroupBaseline;

  const sortable: Array<{
    readonly entry: KeyTraceWeakKey;
    readonly frictionScore: number;
  }> = [];

  for (const item of prelim) {
    let expectedBaseline = overallGroupBaseline;
    let position: "initial" | "final" | "both" | undefined;
    if (isShuangpin) {
      const posCount = item.initialCount + item.finalCount;
      const initShare = posCount > 0 ? item.initialCount / posCount : 0.5;
      expectedBaseline =
        initShare * initialBaselineMs + (1 - initShare) * finalBaselineMs;
      if (posCount > 0) {
        position =
          initShare >= 0.75 ? "initial" : initShare <= 0.25 ? "final" : "both";
      }
    }

    const relativeSlowness =
      expectedBaseline > 0 && item.avgIkiMs > 0
        ? Math.round((item.avgIkiMs / expectedBaseline) * 100) / 100
        : 1;
    const shrunkErrorRate =
      item.weightedHits > 0 && item.weightedMisses > 0
        ? (item.weightedMisses + 0.5) / (item.weightedHits + 10)
        : 0;
    const slowDeficit = Math.max(0, Math.min(1.5, relativeSlowness - 1));
    const frictionScore = 2.0 * shrunkErrorRate + 0.8 * slowDeficit;
    const trainingWeight =
      Math.round(
        Math.min(5, 1 + 2.5 * slowDeficit + 4.0 * shrunkErrorRate) * 10,
      ) / 10;

    sortable.push({
      frictionScore,
      entry: {
        letter: String.fromCodePoint(item.cp).toUpperCase(),
        codePoint: item.cp,
        hits: item.hitCount,
        misses: item.missCount,
        errorRate: item.errorRate,
        medianIkiMs: item.medianIkiMs,
        avgIkiMs: item.avgIkiMs,
        wpm: item.wpm,
        samples: item.sampleCount,
        relativeSlowness,
        trainingWeight,
        ...(position != null ? { position } : {}),
      },
    });
  }

  sortable.sort(
    (a, b) =>
      b.frictionScore - a.frictionScore ||
      b.entry.avgIkiMs - a.entry.avgIkiMs ||
      b.entry.hits - a.entry.hits,
  );
  return sortable.map((item) => item.entry);
}

function buildWeakRoleKeys(
  buckets: Iterable<DayBucket>,
  schemeId: ZhShuangpinSchemeId,
  referenceDay: string,
): KeyTraceRoleWeakKey[] {
  const refMs = parseDayMs(referenceDay);
  const merged = new Map<
    number,
    {
      hitCount: number;
      missCount: number;
      weightedHits: number;
      weightedMisses: number;
      sampleCount: number;
      readonly ikiSamples: WeightedIkiSample[];
    }
  >();
  for (const b of buckets) {
    if (b.layoutId !== schemeId) {
      continue;
    }
    const deltaDays = Math.max(0, (refMs - parseDayMs(b.day)) / 86_400_000);
    const dayWeight = Math.pow(2, -deltaDays / KEYTRACE_WEAK_HALF_LIFE_DAYS);
    for (const [slotCp, stat] of b.roleKeys) {
      let target = merged.get(slotCp);
      if (target == null) {
        target = {
          hitCount: 0,
          missCount: 0,
          weightedHits: 0,
          weightedMisses: 0,
          sampleCount: 0,
          ikiSamples: [],
        };
        merged.set(slotCp, target);
      }
      target.hitCount += stat.hitCount;
      target.missCount += stat.missCount;
      target.weightedHits += stat.hitCount * dayWeight;
      target.weightedMisses += stat.missCount * dayWeight;
      target.sampleCount += stat.ikiSamples.length;
      for (const s of stat.ikiSamples) {
        target.ikiSamples.push({ value: s, weight: dayWeight });
      }
    }
  }

  const prelim: Array<{
    readonly slotCp: number;
    readonly asciiCp: number;
    readonly key: string;
    readonly role: ZhSpRole;
    readonly soundLabel: string;
    readonly hitCount: number;
    readonly missCount: number;
    readonly weightedHits: number;
    readonly weightedMisses: number;
    readonly sampleCount: number;
    readonly medianIkiMs: number;
    readonly avgIkiMs: number;
    readonly wpm: number;
    readonly errorRate: number;
  }> = [];

  for (const [slotCp, stat] of merged) {
    if (stat.hitCount <= 0) {
      continue;
    }
    const decoded = decodeShuangpinSlotCodePoint(slotCp);
    if (decoded == null) {
      continue;
    }
    const soundLabel = getShuangpinRoleSoundLabel(
      schemeId,
      decoded.key,
      decoded.role,
    );
    if (soundLabel == null) {
      continue;
    }
    const medianIkiMs = computeWeightedMedianIki(stat.ikiSamples);
    const avgIkiMs = computeWeightedWinsorizedMeanIki(stat.ikiSamples);
    const wpm = avgIkiMs > 0 ? Math.round((12000 / avgIkiMs) * 10) / 10 : 0;
    const errorRate =
      stat.weightedHits > 0
        ? Math.min(1, stat.weightedMisses / stat.weightedHits)
        : 0;
    prelim.push({
      slotCp,
      asciiCp: decoded.asciiCodePoint,
      key: decoded.key,
      role: decoded.role,
      soundLabel,
      hitCount: stat.hitCount,
      missCount: stat.missCount,
      weightedHits: stat.weightedHits,
      weightedMisses: stat.weightedMisses,
      sampleCount: stat.sampleCount,
      medianIkiMs,
      avgIkiMs,
      wpm,
      errorRate,
    });
  }

  const initialBaselineMs = computeNumericMedian(
    prelim
      .filter((item) => item.role === "initial" && item.avgIkiMs > 0)
      .map((item) => item.avgIkiMs),
  );
  const finalBaselineMs = computeNumericMedian(
    prelim
      .filter((item) => item.role === "final" && item.avgIkiMs > 0)
      .map((item) => item.avgIkiMs),
  );

  const sortable: Array<{
    readonly entry: KeyTraceRoleWeakKey;
    readonly frictionScore: number;
  }> = [];

  for (const item of prelim) {
    const baseline =
      item.role === "initial" ? initialBaselineMs : finalBaselineMs;
    const relativeSlowness =
      baseline > 0 && item.avgIkiMs > 0
        ? Math.round((item.avgIkiMs / baseline) * 100) / 100
        : 1;
    const shrunkErrorRate =
      item.weightedHits > 0 && item.weightedMisses > 0
        ? (item.weightedMisses + 0.5) / (item.weightedHits + 10)
        : 0;
    const slowDeficit = Math.max(0, Math.min(1.5, relativeSlowness - 1));
    const frictionScore = 2.0 * shrunkErrorRate + 0.8 * slowDeficit;
    const trainingWeight =
      Math.round(
        Math.min(5, 1 + 2.5 * slowDeficit + 4.0 * shrunkErrorRate) * 10,
      ) / 10;

    sortable.push({
      frictionScore,
      entry: {
        letter: item.key.toUpperCase(),
        key: item.key,
        codePoint: item.asciiCp,
        slotCodePoint: item.slotCp,
        role: item.role,
        soundLabel: item.soundLabel,
        hits: item.hitCount,
        misses: item.missCount,
        errorRate: item.errorRate,
        medianIkiMs: item.medianIkiMs,
        avgIkiMs: item.avgIkiMs,
        wpm: item.wpm,
        samples: item.sampleCount,
        relativeSlowness,
        trainingWeight,
      },
    });
  }

  sortable.sort(
    (a, b) =>
      b.frictionScore - a.frictionScore ||
      b.entry.avgIkiMs - a.entry.avgIkiMs ||
      b.entry.hits - a.entry.hits,
  );
  return sortable.map((item) => item.entry);
}

export function emptyKeyTraceDashboardData(options?: {
  readonly available?: boolean;
  readonly todayDate?: string;
}): KeyTraceDashboardData {
  return {
    status: {
      available: options?.available ?? false,
      active: false,
      lastEventTs: null,
      todayDate: options?.todayDate ?? formatLocalDay(),
      todayBytes: 0,
      daysAvailable: 0,
      imeName: null,
    },
    today: emptySummaryBucket(),
    overall: emptySummaryBucket(),
    daily: [],
    apps: [],
    weakKeys: {
      "zh-sp": [],
      "zh-sp-zrm": [],
      "zh-sp-ms": [],
      "zh-sp-sg": [],
      "zh-qp": [],
      "en-us": [],
      "symbols": [],
    },
    weakRoleKeys: {
      "zh-sp": [],
      "zh-sp-zrm": [],
      "zh-sp-ms": [],
      "zh-sp-sg": [],
    },
    recentCorrections: [],
    recentCommits: [],
  };
}

export async function readKeyTraceDashboard(options?: {
  readonly eventsDir?: string;
  readonly days?: number;
}): Promise<KeyTraceDashboardData> {
  const todayDate = formatLocalDay();
  const mode = getKeyTraceEnabledMode();
  if (mode === "false") {
    return emptyKeyTraceDashboardData({ available: false, todayDate });
  }

  const eventsDir = resolveEventsDir(options?.eventsDir);
  const daysLimit =
    typeof options?.days === "number" && options.days > 0
      ? Math.floor(options.days)
      : 14;

  const { readable, dayGroups } = await scanDayFiles(eventsDir);
  const available = mode === "true" ? readable : dayGroups.length > 0;
  if (dayGroups.length === 0) {
    return emptyKeyTraceDashboardData({ available, todayDate });
  }

  let todayBytes = 0;
  const todayGroup = dayGroups.find((g) => g.date === todayDate);
  if (todayGroup != null) {
    for (const f of todayGroup.files) {
      try {
        const info = await stat(f.path);
        todayBytes += info.size;
      } catch {
        // Ignore stat error.
      }
    }
  }

  const buckets = new Map<string, DayBucket>();
  const carryBySessionBucket = new Map<string, CommitCarryState>();
  const commitsByDay = new Map<string, number>();
  const correctionsByDay = new Map<string, number>();
  const appMap = new Map<
    string,
    {
      exe: string;
      totalKeys: number;
      timedNetKeys: number;
      zhKeys: number;
      enKeys: number;
      errors: number;
      activeMs: number;
      lastTs: number;
    }
  >();
  const recentCorrections: KeyTraceCorrectionItem[] = [];
  const recentCommits: KeyTraceCommitItem[] = [];

  let currentSessionKey: string | null = null;
  let kdBuffer: KdEvent[] = [];
  let pressedVks = new Set<number>();
  let lastEventTs: number | null = null;
  const imeTimeline: ImeTimelineEntry[] = [];

  for (const { date, files } of dayGroups) {
    const dayEvents: RawEvent[] = [];
    for (const file of files) {
      const parsed = await readEventsFile(file);
      for (const ev of parsed) {
        dayEvents.push(ev);
      }
    }
    if (dayEvents.length === 0) {
      continue;
    }
    collectImeMetaEvents(dayEvents, imeTimeline);
    dayEvents.sort(compareEvents);
    const hasKeyUpEvents = dayEvents.some((ev) => ev.ev === "ku");

    for (const event of dayEvents) {
      if (
        typeof event.ts === "number" &&
        Number.isFinite(event.ts) &&
        (lastEventTs == null || event.ts > lastEventTs)
      ) {
        lastEventTs = event.ts;
      }

      if (event.ev === "meta") {
        continue;
      }

      const sessionKey = getSessionKey(event);
      if (sessionKey != null && sessionKey !== currentSessionKey) {
        currentSessionKey = sessionKey;
        kdBuffer = [];
        pressedVks = new Set<number>();
      }

      if (handleBufferKeyEvent(event, kdBuffer, pressedVks, hasKeyUpEvents)) {
        continue;
      }

      if (event.ev !== "commit") {
        continue;
      }

      const prepared = prepareCommitEvent(event, kdBuffer, imeTimeline);
      if (prepared == null || prepared.layoutId == null) {
        continue;
      }
      const { slice, cleanText, exeRaw, layoutId } = prepared;
      if (IGNORED_DISPLAY_EXES.has(exeRaw.toLowerCase())) {
        continue;
      }

      const prevBucket = buckets.get(`${date}:${layoutId}`);
      const prevBucketLen = prevBucket?.length ?? 0;
      const prevBucketTimedNet = prevBucket?.timedNetKeys ?? 0;
      const prevBucketErr = prevBucket?.errors ?? 0;
      const prevBucketActive = prevBucket?.activeMs ?? 0;

      const displayText = sanitizeDisplayText(cleanText);
      let dayCorr = 0;

      accumulateCommit(
        buckets,
        date,
        layoutId,
        event.ts,
        slice,
        (wrongCp, rightCp) => {
          dayCorr += 1;
          if (wrongCp != null && displayText != null) {
            recentCorrections.push({
              ts: event.ts,
              exe: exeRaw,
              layoutId,
              wrongChar: String.fromCodePoint(wrongCp),
              rightChar: String.fromCodePoint(rightCp),
              contextText: displayText,
            });
            if (recentCorrections.length > 60) {
              recentCorrections.shift();
            }
          }
        },
        currentSessionKey,
        carryBySessionBucket,
        cleanText,
      );

      commitsByDay.set(date, (commitsByDay.get(date) ?? 0) + 1);
      if (dayCorr > 0) {
        correctionsByDay.set(date, (correctionsByDay.get(date) ?? 0) + dayCorr);
      }

      const afterBucket = buckets.get(`${date}:${layoutId}`);
      const deltaKeys = (afterBucket?.length ?? 0) - prevBucketLen;
      const deltaTimedNet =
        (afterBucket?.timedNetKeys ?? 0) - prevBucketTimedNet;
      const deltaErr = (afterBucket?.errors ?? 0) - prevBucketErr;
      const deltaActive = (afterBucket?.activeMs ?? 0) - prevBucketActive;

      if (deltaKeys > 0) {
        let app = appMap.get(exeRaw);
        if (app == null) {
          app = {
            exe: exeRaw,
            totalKeys: 0,
            timedNetKeys: 0,
            zhKeys: 0,
            enKeys: 0,
            errors: 0,
            activeMs: 0,
            lastTs: event.ts,
          };
          appMap.set(exeRaw, app);
        }
        app.totalKeys += deltaKeys;
        app.timedNetKeys += deltaTimedNet;
        if (isZhKeyTraceLayout(layoutId)) {
          app.zhKeys += deltaKeys;
        } else {
          app.enKeys += deltaKeys;
        }
        app.errors += deltaErr;
        app.activeMs += deltaActive;
        if (event.ts > app.lastTs) {
          app.lastTs = event.ts;
        }
      }

      if (displayText != null && deltaKeys > 0) {
        recentCommits.push({
          ts: event.ts,
          exe: exeRaw,
          layoutId,
          text: displayText,
          keys: deltaKeys,
        });
        if (recentCommits.length > 40) {
          recentCommits.shift();
        }
      }
    }
  }

  const allBuckets = [...buckets.values()];
  const todayBuckets = allBuckets.filter((b) => b.day === todayDate);
  const totalCommits = [...commitsByDay.values()].reduce((a, b) => a + b, 0);
  const totalCorrections = [...correctionsByDay.values()].reduce(
    (a, b) => a + b,
    0,
  );

  const dayKeys = [...new Set(allBuckets.map((b) => b.day))].sort();
  const recentDayKeys = dayKeys.slice(-daysLimit);
  const recentDaySet = new Set(recentDayKeys);
  const recentBuckets = allBuckets.filter((b) => recentDaySet.has(b.day));
  const latestDay =
    recentDayKeys.length > 0
      ? recentDayKeys[recentDayKeys.length - 1]
      : todayDate;
  const daily: KeyTraceDailyEntry[] = recentDayKeys.map((day) => {
    const sum = mergeBucketsToSummary(
      allBuckets.filter((b) => b.day === day),
      commitsByDay.get(day) ?? 0,
      correctionsByDay.get(day) ?? 0,
    );
    return {
      day,
      zhKeys: sum.zhKeys,
      enKeys: sum.enKeys,
      totalKeys: sum.totalKeys,
      errors: sum.errors,
      accuracy: sum.accuracy,
      avgWpm: sum.avgWpm,
      activeMs: sum.activeMs,
    };
  });

  const apps: KeyTraceAppEntry[] = [...appMap.values()]
    .sort((a, b) => b.totalKeys - a.totalKeys)
    .slice(0, 8)
    .map((a) => ({
      exe: a.exe,
      totalKeys: a.totalKeys,
      zhKeys: a.zhKeys,
      enKeys: a.enKeys,
      errors: a.errors,
      accuracy:
        a.totalKeys > 0 ? Math.max(0, a.totalKeys - a.errors) / a.totalKeys : 1,
      avgWpm: calcWpm(a.timedNetKeys, a.activeMs),
      lastTs: a.lastTs,
    }));

  const now = Date.now();
  const active =
    todayBytes > 0 &&
    lastEventTs != null &&
    now - lastEventTs <= 15 * 60 * 1000;

  const imeName =
    imeTimeline.length > 0 ? imeTimeline[imeTimeline.length - 1].ime : null;

  return {
    status: {
      available: true,
      active,
      lastEventTs,
      todayDate,
      todayBytes,
      daysAvailable: dayGroups.length,
      imeName,
    },
    today: mergeBucketsToSummary(
      todayBuckets,
      commitsByDay.get(todayDate) ?? 0,
      correctionsByDay.get(todayDate) ?? 0,
    ),
    overall: mergeBucketsToSummary(allBuckets, totalCommits, totalCorrections),
    daily,
    apps,
    weakKeys: {
      "zh-sp": buildWeakKeys(recentBuckets, "zh-sp", latestDay),
      "zh-sp-zrm": buildWeakKeys(recentBuckets, "zh-sp-zrm", latestDay),
      "zh-sp-ms": buildWeakKeys(recentBuckets, "zh-sp-ms", latestDay),
      "zh-sp-sg": buildWeakKeys(recentBuckets, "zh-sp-sg", latestDay),
      "zh-qp": buildWeakKeys(recentBuckets, "zh-qp", latestDay),
      "en-us": buildWeakKeys(
        recentBuckets,
        "en-us",
        latestDay,
        isAsciiLetterCodePoint,
      ),
      "symbols": buildWeakKeys(
        recentBuckets,
        "en-us",
        latestDay,
        isProgrammingSymbolCodePoint,
      ),
    },
    weakRoleKeys: {
      "zh-sp": buildWeakRoleKeys(recentBuckets, "zh-sp", latestDay),
      "zh-sp-zrm": buildWeakRoleKeys(recentBuckets, "zh-sp-zrm", latestDay),
      "zh-sp-ms": buildWeakRoleKeys(recentBuckets, "zh-sp-ms", latestDay),
      "zh-sp-sg": buildWeakRoleKeys(recentBuckets, "zh-sp-sg", latestDay),
    },
    recentCorrections: recentCorrections.slice(-20).reverse(),
    recentCommits: recentCommits.slice(-15).reverse(),
  };
}
