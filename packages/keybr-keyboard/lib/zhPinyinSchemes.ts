export type ZhPresetShuangpinSchemeId =
  | "zh-sp"
  | "zh-sp-zrm"
  | "zh-sp-ms"
  | "zh-sp-sg"
  | "zh-sp-sd"
  | "zh-sp-abc"
  | "zh-sp-zg"
  | "zh-sp-jj";

export type ZhShuangpinSchemeId = ZhPresetShuangpinSchemeId | "zh-sp-custom";

export type ZhSchemeId = ZhShuangpinSchemeId | "zh-qp";

export type ZeroInitialMode = "self" | "o" | "a" | "e";

export type ShuangpinSchemeDef = {
  readonly id: ZhShuangpinSchemeId;
  readonly initials: Readonly<
    { readonly zh: string; readonly ch: string; readonly sh: string } & Record<
      string,
      string
    >
  >;
  readonly finals: Readonly<Record<string, string>>;
  readonly zeroInitial: ZeroInitialMode;
  readonly zeroInitialOverrides?: Readonly<Record<string, string>>;
  readonly usesSemicolon: boolean;
  readonly exampleText: string;
};

export type CustomShuangpinConfig = {
  readonly name?: string;
  readonly baseScheme?: ZhPresetShuangpinSchemeId;
  readonly initials: Readonly<Record<string, string>>;
  readonly finals: Readonly<Record<string, string>>;
  readonly zeroInitial: ZeroInitialMode;
  readonly zeroInitialOverrides?: Readonly<Record<string, string>>;
};

export const ALL_REGULAR_INITIALS: readonly string[] = [
  "b",
  "p",
  "m",
  "f",
  "d",
  "t",
  "n",
  "l",
  "g",
  "k",
  "h",
  "j",
  "q",
  "x",
  "r",
  "z",
  "c",
  "s",
  "y",
  "w",
];

export const DIGRAPH_INITIALS: readonly ("zh" | "ch" | "sh")[] = [
  "zh",
  "ch",
  "sh",
];

export const ALL_SHUANGPIN_FINALS: readonly string[] = [
  "a",
  "o",
  "e",
  "i",
  "u",
  "v",
  "ai",
  "ei",
  "ao",
  "ou",
  "an",
  "en",
  "ang",
  "eng",
  "er",
  "ia",
  "ie",
  "iao",
  "iu",
  "ian",
  "in",
  "iang",
  "ing",
  "iong",
  "ong",
  "ua",
  "uo",
  "uai",
  "ui",
  "uan",
  "un",
  "uang",
  "ue",
  "ve",
];

export const ZERO_INITIAL_SYLLABLES: readonly string[] = [
  "a",
  "ai",
  "an",
  "ang",
  "ao",
  "e",
  "ei",
  "en",
  "eng",
  "er",
  "o",
  "ou",
];

const REGULAR_INITIALS = new Set<string>(ALL_REGULAR_INITIALS);

const BASE_FINALS_ZRM: Readonly<Record<string, string>> = {
  a: "a",
  o: "o",
  e: "e",
  i: "i",
  u: "u",
  v: "v",
  ai: "l",
  an: "j",
  ang: "h",
  ao: "k",
  ei: "z",
  en: "f",
  eng: "g",
  er: "r",
  ia: "w",
  ian: "m",
  iang: "d",
  iao: "c",
  ie: "x",
  in: "n",
  ing: "y",
  iong: "s",
  iu: "q",
  ong: "s",
  ou: "b",
  ua: "w",
  uai: "y",
  uan: "r",
  uang: "d",
  ue: "t",
  ui: "v",
  un: "p",
  uo: "o",
  ve: "t",
};

const XIAOHE_FINALS: Readonly<Record<string, string>> = {
  a: "a",
  o: "o",
  e: "e",
  i: "i",
  u: "u",
  v: "v",
  ai: "d",
  an: "j",
  ang: "h",
  ao: "c",
  ei: "w",
  en: "f",
  eng: "g",
  er: "r",
  ia: "x",
  ian: "m",
  iang: "l",
  iao: "n",
  ie: "p",
  in: "b",
  ing: "k",
  iong: "s",
  iu: "q",
  ong: "s",
  ou: "z",
  ua: "x",
  uai: "k",
  uan: "r",
  uang: "l",
  ue: "t",
  ui: "v",
  un: "y",
  uo: "o",
  ve: "t",
};

/**
 * 首道双拼（官方键位表：https://shoudaoshuangpin.github.io/）
 * sh -> e，零声母 12 组采用独立双键编码以避开 e=sh 冲突。
 */
const SHOUDAO_FINALS: Readonly<Record<string, string>> = {
  a: "a",
  o: "o",
  e: "e",
  i: "i",
  u: "u",
  v: "v",
  ai: "l",
  an: "j",
  ang: "y",
  ao: "d",
  ei: "m",
  en: "k",
  eng: "f",
  er: "r",
  ia: "k",
  ian: "n",
  iang: "x",
  iao: "p",
  ie: "r",
  in: "c",
  ing: "g",
  iong: "h",
  iu: "q",
  ong: "h",
  ou: "s",
  ua: "w",
  uai: "g",
  uan: "t",
  uang: "x",
  ue: "l",
  ui: "v",
  un: "z",
  uo: "o",
  ve: "b",
};

const SHOUDAO_ZERO_INITIALS: Readonly<Record<string, string>> = {
  a: "aa",
  ai: "ai",
  an: "an",
  ang: "ay",
  ao: "ao",
  e: "ue",
  ei: "ui",
  en: "en",
  eng: "uf",
  er: "er",
  o: "oo",
  ou: "ou",
};

/** 智能 ABC 双拼（Rime 官方 double_pinyin_abc.schema.yaml） */
const ABC_FINALS: Readonly<Record<string, string>> = {
  a: "a",
  o: "o",
  e: "e",
  i: "i",
  u: "u",
  v: "v",
  ai: "l",
  an: "j",
  ang: "h",
  ao: "k",
  ei: "q",
  en: "f",
  eng: "g",
  er: "r",
  ia: "d",
  ian: "w",
  iang: "t",
  iao: "z",
  ie: "x",
  in: "c",
  ing: "y",
  iong: "s",
  iu: "r",
  ong: "s",
  ou: "b",
  ua: "d",
  uai: "c",
  uan: "p",
  uang: "t",
  ue: "m",
  ui: "m",
  un: "n",
  uo: "o",
  ve: "m",
};

/** 紫光双拼 */
const ZIGUANG_FINALS: Readonly<Record<string, string>> = {
  a: "a",
  o: "o",
  e: "e",
  i: "i",
  u: "u",
  v: "v",
  ai: "p",
  an: "r",
  ang: "s",
  ao: "q",
  ei: "k",
  en: "w",
  eng: "t",
  er: "j",
  ia: "x",
  ian: "f",
  iang: "g",
  iao: "b",
  ie: "d",
  in: "y",
  ing: ";",
  iong: "h",
  iu: "j",
  ong: "h",
  ou: "z",
  ua: "x",
  uai: "y",
  uan: "l",
  uang: "g",
  ue: "n",
  ui: "n",
  un: "m",
  uo: "o",
  ve: "n",
};

/** 拼音加加双拼（Rime 官方 double_pinyin_pyjj.schema.yaml） */
const PYJJ_FINALS: Readonly<Record<string, string>> = {
  a: "a",
  o: "o",
  e: "e",
  i: "i",
  u: "u",
  v: "v",
  ai: "s",
  an: "f",
  ang: "g",
  ao: "d",
  ei: "w",
  en: "r",
  eng: "t",
  er: "q",
  ia: "b",
  ian: "j",
  iang: "h",
  iao: "k",
  ie: "m",
  in: "l",
  ing: "q",
  iong: "y",
  iu: "n",
  ong: "y",
  ou: "p",
  ua: "b",
  uai: "x",
  uan: "c",
  uang: "h",
  ue: "x",
  ui: "v",
  un: "z",
  uo: "o",
  ve: "x",
};

const PYJJ_ZERO_INITIALS: Readonly<Record<string, string>> = {
  a: "aa",
  ai: "as",
  an: "af",
  ang: "ag",
  ao: "ad",
  e: "ee",
  ei: "ew",
  en: "er",
  eng: "et",
  er: "eq",
  o: "oo",
  ou: "op",
};

const EXAMPLE_SENTENCE_WORDS: readonly (readonly string[])[] = [
  ["mei", "tian"],
  ["jian", "chi"],
  ["ti", "sheng"],
  ["shu", "ru"],
  ["su", "du"],
];

export function isValidShuangpinKey(ch: string): boolean {
  return ch.length === 1 && ((ch >= "a" && ch <= "z") || ch === ";");
}

function normalizeKeyOrEmpty(value: unknown, fallback: string): string {
  if (value === "") {
    return "";
  }
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "") {
      return "";
    }
    if (isValidShuangpinKey(lower)) {
      return lower;
    }
  }
  return fallback;
}

function computeUsesSemicolon(
  initials: Readonly<Record<string, string>>,
  finals: Readonly<Record<string, string>>,
  zeroInitial: ZeroInitialMode,
  zeroInitialOverrides?: Readonly<Record<string, string>>,
): boolean {
  if (Object.values(initials).includes(";")) {
    return true;
  }
  if (Object.values(finals).includes(";")) {
    return true;
  }
  if (zeroInitialOverrides != null) {
    for (const code of Object.values(zeroInitialOverrides)) {
      if (code.includes(";")) {
        return true;
      }
    }
  }
  void zeroInitial;
  return false;
}

export function encodeSyllableWithScheme(
  syllable: string,
  scheme: ShuangpinSchemeDef,
): string {
  const s = syllable.toLowerCase().replaceAll("ü", "v");
  if (s.length === 0) {
    return "";
  }

  // 2-character initials (zh, ch, sh)
  const two = s.slice(0, 2);
  if (two === "zh" || two === "ch" || two === "sh") {
    const finalPart = s.slice(2);
    const finalKey = scheme.finals[finalPart];
    const initialKey = scheme.initials[two];
    if (
      finalKey == null ||
      initialKey == null ||
      !isValidShuangpinKey(finalKey) ||
      !isValidShuangpinKey(initialKey)
    ) {
      return "";
    }
    return initialKey + finalKey;
  }

  // Regular single-letter initial (b..w), supporting optional custom remapping.
  const first = s[0];
  if (REGULAR_INITIALS.has(first) && s.length > 1) {
    const finalPart = s.slice(1);
    const finalKey = scheme.finals[finalPart];
    if (finalKey == null || !isValidShuangpinKey(finalKey)) {
      return "";
    }
    const initialKey = scheme.initials[first] ?? first;
    if (!isValidShuangpinKey(initialKey)) {
      return "";
    }
    return initialKey + finalKey;
  }

  // Zero-initial syllables (a, o, e, ai, an, ang, ao, ei, en, eng, er, ou)
  const override = scheme.zeroInitialOverrides?.[s];
  if (
    typeof override === "string" &&
    override.length === 2 &&
    isValidShuangpinKey(override[0]) &&
    isValidShuangpinKey(override[1])
  ) {
    return override;
  }

  const finalKey = scheme.finals[s];
  if (finalKey == null || !isValidShuangpinKey(finalKey)) {
    return "";
  }
  if (
    scheme.zeroInitial === "o" ||
    scheme.zeroInitial === "a" ||
    scheme.zeroInitial === "e"
  ) {
    return scheme.zeroInitial + finalKey;
  }
  if (s.length === 1) {
    return s + s;
  }
  if (s.length === 2) {
    return s;
  }
  return first + finalKey;
}

function buildExampleText(scheme: ShuangpinSchemeDef): string {
  const words = EXAMPLE_SENTENCE_WORDS.map((word) =>
    word.map((syl) => encodeSyllableWithScheme(syl, scheme)).join(""),
  );
  return `${words.join(" ")}.`;
}

export const ZH_PRESET_SHUANGPIN_SCHEMES: Readonly<
  Record<ZhPresetShuangpinSchemeId, ShuangpinSchemeDef>
> = {
  "zh-sp": {
    id: "zh-sp",
    initials: { zh: "v", ch: "i", sh: "u" },
    finals: XIAOHE_FINALS,
    zeroInitial: "self",
    usesSemicolon: false,
    exampleText: "mwtm jmii tiug uuru sudu.",
  },
  "zh-sp-zrm": {
    id: "zh-sp-zrm",
    initials: { zh: "v", ch: "i", sh: "u" },
    finals: BASE_FINALS_ZRM,
    zeroInitial: "self",
    usesSemicolon: false,
    exampleText: "mztm jmii tiug uuru sudu.",
  },
  "zh-sp-ms": {
    id: "zh-sp-ms",
    initials: { zh: "v", ch: "i", sh: "u" },
    finals: {
      ...BASE_FINALS_ZRM,
      ing: ";",
      v: "y",
      ve: "v",
    },
    zeroInitial: "o",
    usesSemicolon: true,
    exampleText: "mztm jnx; tiug uuru sudu.",
  },
  "zh-sp-sg": {
    id: "zh-sp-sg",
    initials: { zh: "v", ch: "i", sh: "u" },
    finals: {
      ...BASE_FINALS_ZRM,
      ing: ";",
      v: "y",
      ve: "t",
    },
    zeroInitial: "o",
    usesSemicolon: true,
    exampleText: "mztm jnx; tiug uuru sudu.",
  },
  "zh-sp-sd": {
    id: "zh-sp-sd",
    initials: { zh: "v", ch: "i", sh: "e" },
    finals: SHOUDAO_FINALS,
    zeroInitial: "self",
    zeroInitialOverrides: SHOUDAO_ZERO_INITIALS,
    usesSemicolon: false,
    exampleText: "mmtn jnii tief euru sudu.",
  },
  "zh-sp-abc": {
    id: "zh-sp-abc",
    initials: { zh: "a", ch: "e", sh: "v" },
    finals: ABC_FINALS,
    zeroInitial: "o",
    usesSemicolon: false,
    exampleText: "mqtw jwei tivg vuru sudu.",
  },
  "zh-sp-zg": {
    id: "zh-sp-zg",
    initials: { zh: "u", ch: "a", sh: "i" },
    finals: ZIGUANG_FINALS,
    zeroInitial: "o",
    usesSemicolon: true,
    exampleText: "mktf jfai tiit iuru sudu.",
  },
  "zh-sp-jj": {
    id: "zh-sp-jj",
    initials: { zh: "v", ch: "u", sh: "i" },
    finals: PYJJ_FINALS,
    zeroInitial: "self",
    zeroInitialOverrides: PYJJ_ZERO_INITIALS,
    usesSemicolon: false,
    exampleText: "mwtj jjui tiit iuru sudu.",
  },
};

export const ZH_PRESET_SHUANGPIN_ORDER: readonly ZhPresetShuangpinSchemeId[] = [
  "zh-sp",
  "zh-sp-zrm",
  "zh-sp-ms",
  "zh-sp-sg",
  "zh-sp-sd",
  "zh-sp-abc",
  "zh-sp-zg",
  "zh-sp-jj",
];

export const ZH_SCHEME_ORDER: readonly ZhSchemeId[] = [
  ...ZH_PRESET_SHUANGPIN_ORDER,
  "zh-sp-custom",
  "zh-qp",
];

export function isZhPresetShuangpinSchemeId(
  id: string,
): id is ZhPresetShuangpinSchemeId {
  return Object.hasOwn(ZH_PRESET_SHUANGPIN_SCHEMES, id);
}

export function createCustomShuangpinConfig(
  baseScheme: ZhPresetShuangpinSchemeId = "zh-sp",
  name?: string,
): CustomShuangpinConfig {
  const preset = ZH_PRESET_SHUANGPIN_SCHEMES[baseScheme];
  const initials: Record<string, string> = {};
  for (const ch of ALL_REGULAR_INITIALS) {
    initials[ch] = preset.initials[ch] ?? ch;
  }
  initials.zh = preset.initials.zh;
  initials.ch = preset.initials.ch;
  initials.sh = preset.initials.sh;

  const finals: Record<string, string> = {};
  for (const f of ALL_SHUANGPIN_FINALS) {
    finals[f] = preset.finals[f] ?? XIAOHE_FINALS[f];
  }

  return {
    ...(name != null && name.trim().length > 0 ? { name: name.trim() } : {}),
    baseScheme,
    initials,
    finals,
    zeroInitial: preset.zeroInitial,
    ...(preset.zeroInitialOverrides != null
      ? { zeroInitialOverrides: { ...preset.zeroInitialOverrides } }
      : {}),
  };
}

function buildSchemeDefFromCustomConfig(
  config: CustomShuangpinConfig,
): ShuangpinSchemeDef {
  const baseId: ZhPresetShuangpinSchemeId =
    config.baseScheme != null && isZhPresetShuangpinSchemeId(config.baseScheme)
      ? config.baseScheme
      : "zh-sp";
  const base = ZH_PRESET_SHUANGPIN_SCHEMES[baseId];

  const initials: Record<string, string> = {
    zh: normalizeKeyOrEmpty(config.initials?.zh, base.initials.zh),
    ch: normalizeKeyOrEmpty(config.initials?.ch, base.initials.ch),
    sh: normalizeKeyOrEmpty(config.initials?.sh, base.initials.sh),
  };
  for (const ch of ALL_REGULAR_INITIALS) {
    const mapped = normalizeKeyOrEmpty(config.initials?.[ch], ch);
    if (mapped !== ch) {
      initials[ch] = mapped;
    }
  }

  const finals: Record<string, string> = {};
  for (const f of ALL_SHUANGPIN_FINALS) {
    finals[f] = normalizeKeyOrEmpty(config.finals?.[f], base.finals[f]);
  }

  const zeroInitial: ZeroInitialMode =
    config.zeroInitial === "o" ||
    config.zeroInitial === "a" ||
    config.zeroInitial === "e" ||
    config.zeroInitial === "self"
      ? config.zeroInitial
      : base.zeroInitial;

  let zeroInitialOverrides: Record<string, string> | undefined;
  if (
    config.zeroInitialOverrides != null &&
    typeof config.zeroInitialOverrides === "object"
  ) {
    const cleaned: Record<string, string> = {};
    for (const syl of ZERO_INITIAL_SYLLABLES) {
      const raw = config.zeroInitialOverrides[syl];
      if (typeof raw === "string") {
        const lower = raw.trim().toLowerCase();
        if (
          lower.length === 2 &&
          isValidShuangpinKey(lower[0]) &&
          isValidShuangpinKey(lower[1])
        ) {
          cleaned[syl] = lower;
        }
      }
    }
    if (Object.keys(cleaned).length > 0) {
      zeroInitialOverrides = cleaned;
    }
  }

  const usesSemicolon = computeUsesSemicolon(
    initials,
    finals,
    zeroInitial,
    zeroInitialOverrides,
  );

  const partial: ShuangpinSchemeDef = {
    id: "zh-sp-custom",
    initials: Object.freeze(initials) as ShuangpinSchemeDef["initials"],
    finals: Object.freeze(finals),
    zeroInitial,
    ...(zeroInitialOverrides != null
      ? { zeroInitialOverrides: Object.freeze(zeroInitialOverrides) }
      : {}),
    usesSemicolon,
    exampleText: "",
  };

  return Object.freeze({
    ...partial,
    exampleText: buildExampleText(partial),
  });
}

let activeCustomConfig: CustomShuangpinConfig =
  createCustomShuangpinConfig("zh-sp");
let activeCustomDef: ShuangpinSchemeDef =
  buildSchemeDefFromCustomConfig(activeCustomConfig);
let activeCustomJson = "";
let customSchemeRevision = 1;

export const ZH_SHUANGPIN_SCHEMES: Readonly<
  Record<ZhShuangpinSchemeId, ShuangpinSchemeDef>
> = new Proxy(
  { ...ZH_PRESET_SHUANGPIN_SCHEMES } as Record<
    ZhShuangpinSchemeId,
    ShuangpinSchemeDef
  >,
  {
    get(target, prop) {
      if (prop === "zh-sp-custom") {
        return activeCustomDef;
      }
      return Reflect.get(target, prop);
    },
    has(target, prop) {
      if (prop === "zh-sp-custom") {
        return true;
      }
      return Reflect.has(target, prop);
    },
    ownKeys(target) {
      return [...Reflect.ownKeys(target), "zh-sp-custom"];
    },
    getOwnPropertyDescriptor(target, prop) {
      if (prop === "zh-sp-custom") {
        return {
          configurable: true,
          enumerable: true,
          value: activeCustomDef,
          writable: false,
        };
      }
      return Reflect.getOwnPropertyDescriptor(target, prop);
    },
  },
);

export function getActiveCustomShuangpinConfig(): CustomShuangpinConfig {
  return activeCustomConfig;
}

export function getCustomShuangpinRevision(): number {
  return customSchemeRevision;
}

export function parseCustomShuangpinJson(
  raw: string,
): CustomShuangpinConfig | null {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed == null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    const baseScheme: ZhPresetShuangpinSchemeId =
      typeof obj.baseScheme === "string" &&
      isZhPresetShuangpinSchemeId(obj.baseScheme)
        ? obj.baseScheme
        : "zh-sp";
    const fallback = createCustomShuangpinConfig(baseScheme);
    const rawInitials =
      obj.initials != null && typeof obj.initials === "object"
        ? (obj.initials as Record<string, unknown>)
        : {};
    const rawFinals =
      obj.finals != null && typeof obj.finals === "object"
        ? (obj.finals as Record<string, unknown>)
        : {};

    const initials: Record<string, string> = {};
    for (const ch of [...ALL_REGULAR_INITIALS, ...DIGRAPH_INITIALS]) {
      initials[ch] = normalizeKeyOrEmpty(rawInitials[ch], fallback.initials[ch]);
    }

    const finals: Record<string, string> = {};
    for (const f of ALL_SHUANGPIN_FINALS) {
      finals[f] = normalizeKeyOrEmpty(rawFinals[f], fallback.finals[f]);
    }

    const zeroInitial: ZeroInitialMode =
      obj.zeroInitial === "o" ||
      obj.zeroInitial === "a" ||
      obj.zeroInitial === "e" ||
      obj.zeroInitial === "self"
        ? obj.zeroInitial
        : fallback.zeroInitial;

    let zeroInitialOverrides: Record<string, string> | undefined;
    if (
      obj.zeroInitialOverrides != null &&
      typeof obj.zeroInitialOverrides === "object"
    ) {
      const rawOverrides = obj.zeroInitialOverrides as Record<string, unknown>;
      const cleaned: Record<string, string> = {};
      for (const syl of ZERO_INITIAL_SYLLABLES) {
        const val = rawOverrides[syl];
        if (typeof val === "string") {
          const lower = val.trim().toLowerCase();
          if (
            lower.length === 2 &&
            isValidShuangpinKey(lower[0]) &&
            isValidShuangpinKey(lower[1])
          ) {
            cleaned[syl] = lower;
          }
        }
      }
      if (Object.keys(cleaned).length > 0) {
        zeroInitialOverrides = cleaned;
      }
    }

    const name =
      typeof obj.name === "string" && obj.name.trim().length > 0
        ? obj.name.trim().slice(0, 32)
        : undefined;

    return {
      ...(name != null ? { name } : {}),
      baseScheme,
      initials,
      finals,
      zeroInitial,
      ...(zeroInitialOverrides != null ? { zeroInitialOverrides } : {}),
    };
  } catch {
    return null;
  }
}

export function getUnboundCustomShuangpinItems(raw: string): {
  readonly initials: readonly string[];
  readonly finals: readonly string[];
} {
  const parsed = parseCustomShuangpinJson(raw);
  if (parsed == null) {
    return { initials: [], finals: [] };
  }
  const initials: string[] = [];
  for (const ch of [...DIGRAPH_INITIALS, ...ALL_REGULAR_INITIALS]) {
    if (parsed.initials[ch] === "") {
      initials.push(ch);
    }
  }
  const finals: string[] = [];
  for (const f of ALL_SHUANGPIN_FINALS) {
    if (parsed.finals[f] === "") {
      finals.push(f);
    }
  }
  return { initials, finals };
}

export function serializeCustomShuangpinConfig(
  config: CustomShuangpinConfig,
): string {
  const normalized = parseCustomShuangpinJson(JSON.stringify(config));
  if (normalized == null) {
    return "";
  }
  return JSON.stringify(normalized);
}

export function setActiveCustomShuangpinScheme(
  config: CustomShuangpinConfig | null,
): number {
  const nextConfig = config ?? createCustomShuangpinConfig("zh-sp");
  const nextJson = serializeCustomShuangpinConfig(nextConfig);
  if (nextJson === activeCustomJson && activeCustomDef != null) {
    return customSchemeRevision;
  }
  activeCustomConfig = nextConfig;
  activeCustomJson = nextJson;
  activeCustomDef = buildSchemeDefFromCustomConfig(nextConfig);
  customSchemeRevision += 1;
  keyLabelsCache.delete("zh-sp-custom");
  ROLE_SLOTS_CACHE.delete("zh-sp-custom");
  return customSchemeRevision;
}

export function syncActiveCustomShuangpinJson(raw: string): number {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (trimmed === activeCustomJson && trimmed.length > 0) {
    return customSchemeRevision;
  }
  if (trimmed.length === 0) {
    if (activeCustomJson === "") {
      return customSchemeRevision;
    }
    return setActiveCustomShuangpinScheme(null);
  }
  const parsed = parseCustomShuangpinJson(trimmed);
  return setActiveCustomShuangpinScheme(parsed);
}

export function isZhShuangpinSchemeId(id: string): id is ZhShuangpinSchemeId {
  return id === "zh-sp-custom" || isZhPresetShuangpinSchemeId(id);
}

export function isZhSchemeId(id: string): id is ZhSchemeId {
  return id === "zh-qp" || isZhShuangpinSchemeId(id);
}

export function getShuangpinScheme(id: string): ShuangpinSchemeDef | null {
  if (id === "zh-sp-custom") {
    return activeCustomDef;
  }
  return isZhPresetShuangpinSchemeId(id)
    ? ZH_PRESET_SHUANGPIN_SCHEMES[id]
    : null;
}

export function getZhSchemeExampleText(schemeId: ZhSchemeId): string {
  if (schemeId === "zh-qp") {
    return "meitian jianchi tisheng shuru sudu.";
  }
  return (getShuangpinScheme(schemeId) ?? ZH_PRESET_SHUANGPIN_SCHEMES["zh-sp"])
    .exampleText;
}

export function encodePinyinSyllable(
  syllable: string,
  schemeId: ZhShuangpinSchemeId,
): string {
  const scheme =
    getShuangpinScheme(schemeId) ?? ZH_PRESET_SHUANGPIN_SCHEMES["zh-sp"];
  return encodeSyllableWithScheme(syllable, scheme);
}

function keyIdForChar(ch: string): string {
  if (ch === ";") {
    return "Semicolon";
  }
  return `Key${ch.toUpperCase()}`;
}

const KEY_LABEL_FINALS_ORDER: readonly string[] = [
  "a",
  "e",
  "i",
  "uo",
  "o",
  "u",
  "ong",
  "iong",
  "ia",
  "ua",
  "ie",
  "iu",
  "ei",
  "ai",
  "ao",
  "ou",
  "an",
  "en",
  "ang",
  "eng",
  "in",
  "ing",
  "uai",
  "iang",
  "uang",
  "iao",
  "ian",
  "uan",
  "un",
  "ui",
  "v",
  "ue",
  "ve",
];

const keyLabelsCache = new Map<
  ZhShuangpinSchemeId,
  Readonly<Record<string, readonly string[]>>
>();

function buildKeyLabels(
  scheme: ShuangpinSchemeDef,
): Readonly<Record<string, readonly string[]>> {
  const map: Record<string, string[]> = {};
  const push = (ch: string | undefined, label: string) => {
    if (ch == null || !isValidShuangpinKey(ch)) {
      return;
    }
    const keyId = keyIdForChar(ch);
    const list = (map[keyId] ??= []);
    if (!list.includes(label)) {
      list.push(label);
    }
  };

  // Show digraph initials first (sh, ch, zh).
  push(scheme.initials.sh, "sh");
  push(scheme.initials.ch, "ch");
  push(scheme.initials.zh, "zh");

  // Also show any custom-remapped single initials (where mapped key != original letter).
  for (const ch of ALL_REGULAR_INITIALS) {
    const mapped = scheme.initials[ch];
    if (mapped != null && mapped !== ch) {
      push(mapped, ch);
    }
  }

  for (const finalName of KEY_LABEL_FINALS_ORDER) {
    const keyChar = scheme.finals[finalName];
    if (keyChar == null) {
      continue;
    }
    const display =
      finalName === "v" ? "ü" : finalName === "ve" ? "üe" : finalName;
    push(keyChar, display);
    if (finalName === "uan") {
      push(keyChar, "üan");
    } else if (finalName === "un") {
      push(keyChar, "ün");
    }
  }

  const frozen: Record<string, readonly string[]> = {};
  for (const [k, v] of Object.entries(map)) {
    frozen[k] = Object.freeze(v);
  }
  return Object.freeze(frozen);
}

export function getZhKeyLabelsForScheme(
  schemeId: ZhShuangpinSchemeId,
): Readonly<Record<string, readonly string[]>> {
  let cached = keyLabelsCache.get(schemeId);
  if (cached == null) {
    const scheme =
      getShuangpinScheme(schemeId) ?? ZH_PRESET_SHUANGPIN_SCHEMES["zh-sp"];
    cached = buildKeyLabels(scheme);
    keyLabelsCache.set(schemeId, cached);
  }
  return cached;
}

export type ZhSpRole = "initial" | "final";

export const ZH_SP_INITIAL_BASE = 0xe100;
export const ZH_SP_FINAL_BASE = 0xe200;

export type ZhSpRoleSlot = {
  readonly slotCodePoint: number;
  readonly asciiCodePoint: number;
  readonly key: string;
  readonly role: ZhSpRole;
  readonly soundLabel: string;
};

const ROLE_SLOTS_CACHE = new Map<
  ZhShuangpinSchemeId,
  readonly ZhSpRoleSlot[]
>();

export function isShuangpinSlotCodePoint(codePoint: number): boolean {
  return (
    (codePoint >= ZH_SP_INITIAL_BASE &&
      codePoint <= ZH_SP_INITIAL_BASE + 0xff) ||
    (codePoint >= ZH_SP_FINAL_BASE && codePoint <= ZH_SP_FINAL_BASE + 0xff)
  );
}

export function encodeShuangpinSlotCodePoint(
  asciiCodePoint: number,
  role: ZhSpRole,
): number {
  return (
    (role === "initial" ? ZH_SP_INITIAL_BASE : ZH_SP_FINAL_BASE) +
    asciiCodePoint
  );
}

export function decodeShuangpinSlotCodePoint(slotCodePoint: number): {
  readonly asciiCodePoint: number;
  readonly key: string;
  readonly role: ZhSpRole;
} | null {
  let role: ZhSpRole;
  let asciiCodePoint: number;
  if (
    slotCodePoint >= ZH_SP_INITIAL_BASE &&
    slotCodePoint <= ZH_SP_INITIAL_BASE + 0xff
  ) {
    role = "initial";
    asciiCodePoint = slotCodePoint - ZH_SP_INITIAL_BASE;
  } else if (
    slotCodePoint >= ZH_SP_FINAL_BASE &&
    slotCodePoint <= ZH_SP_FINAL_BASE + 0xff
  ) {
    role = "final";
    asciiCodePoint = slotCodePoint - ZH_SP_FINAL_BASE;
  } else {
    return null;
  }
  if (
    !(
      (asciiCodePoint >= 0x61 && asciiCodePoint <= 0x7a) ||
      asciiCodePoint === 0x3b
    )
  ) {
    return null;
  }
  return {
    asciiCodePoint,
    key: String.fromCodePoint(asciiCodePoint),
    role,
  };
}

function getInitialNamesOnKey(
  scheme: ShuangpinSchemeDef,
  lowerKey: string,
): string[] {
  const names: string[] = [];
  if (lowerKey === scheme.initials.zh) {
    names.push("zh");
  }
  if (lowerKey === scheme.initials.ch) {
    names.push("ch");
  }
  if (lowerKey === scheme.initials.sh) {
    names.push("sh");
  }
  for (const ch of ALL_REGULAR_INITIALS) {
    const mapped = scheme.initials[ch] ?? ch;
    if (mapped === lowerKey && !names.includes(ch)) {
      names.push(ch);
    }
  }
  return names;
}

export function isConsonantInitialKey(
  ch: string,
  schemeId: ZhShuangpinSchemeId,
): boolean {
  const lower = ch.toLowerCase();
  const scheme =
    getShuangpinScheme(schemeId) ?? ZH_PRESET_SHUANGPIN_SCHEMES["zh-sp"];
  return getInitialNamesOnKey(scheme, lower).length > 0;
}

export function getShuangpinRoleSoundLabel(
  schemeId: ZhShuangpinSchemeId,
  key: string,
  role: ZhSpRole,
): string | null {
  const lower = key.toLowerCase();
  const scheme =
    getShuangpinScheme(schemeId) ?? ZH_PRESET_SHUANGPIN_SCHEMES["zh-sp"];
  if (role === "initial") {
    const names = getInitialNamesOnKey(scheme, lower);
    return names.length > 0 ? names.join("/") : null;
  }
  const labels: string[] = [];
  for (const finalName of KEY_LABEL_FINALS_ORDER) {
    if (scheme.finals[finalName] !== lower) {
      continue;
    }
    const display =
      finalName === "v" ? "ü" : finalName === "ve" ? "üe" : finalName;
    if (!labels.includes(display)) {
      labels.push(display);
    }
  }
  if (labels.length === 0) {
    for (const [finalName, keyChar] of Object.entries(scheme.finals)) {
      if (keyChar !== lower) {
        continue;
      }
      const display =
        finalName === "v" ? "ü" : finalName === "ve" ? "üe" : finalName;
      if (!labels.includes(display)) {
        labels.push(display);
      }
    }
  }
  return labels.length > 0 ? labels.join("/") : null;
}

export function getShuangpinRoleSlots(
  schemeId: ZhShuangpinSchemeId,
): readonly ZhSpRoleSlot[] {
  let cached = ROLE_SLOTS_CACHE.get(schemeId);
  if (cached != null) {
    return cached;
  }
  const scheme =
    getShuangpinScheme(schemeId) ?? ZH_PRESET_SHUANGPIN_SCHEMES["zh-sp"];
  const slots: ZhSpRoleSlot[] = [];
  const allKeys: string[] = [];
  for (let cp = 0x61; cp <= 0x7a; cp++) {
    allKeys.push(String.fromCodePoint(cp));
  }
  if (scheme.usesSemicolon) {
    allKeys.push(";");
  }
  for (const key of allKeys) {
    if (!isConsonantInitialKey(key, schemeId)) {
      continue;
    }
    const soundLabel = getShuangpinRoleSoundLabel(schemeId, key, "initial");
    if (soundLabel == null) {
      continue;
    }
    const asciiCodePoint = key.codePointAt(0)!;
    slots.push({
      slotCodePoint: encodeShuangpinSlotCodePoint(asciiCodePoint, "initial"),
      asciiCodePoint,
      key,
      role: "initial",
      soundLabel,
    });
  }
  for (const key of allKeys) {
    const soundLabel = getShuangpinRoleSoundLabel(schemeId, key, "final");
    if (soundLabel == null) {
      continue;
    }
    const asciiCodePoint = key.codePointAt(0)!;
    slots.push({
      slotCodePoint: encodeShuangpinSlotCodePoint(asciiCodePoint, "final"),
      asciiCodePoint,
      key,
      role: "final",
      soundLabel,
    });
  }
  cached = Object.freeze(slots);
  ROLE_SLOTS_CACHE.set(schemeId, cached);
  return cached;
}
