export type ZhShuangpinSchemeId =
  "zh-sp" | "zh-sp-zrm" | "zh-sp-ms" | "zh-sp-sg";

export type ZhSchemeId = ZhShuangpinSchemeId | "zh-qp";

export type ZeroInitialMode = "self" | "o";

export type ShuangpinSchemeDef = {
  readonly id: ZhShuangpinSchemeId;
  readonly initials: Readonly<{ zh: string; ch: string; sh: string }>;
  readonly finals: Readonly<Record<string, string>>;
  readonly zeroInitial: ZeroInitialMode;
  readonly usesSemicolon: boolean;
  readonly exampleText: string;
};

const REGULAR_INITIALS = new Set([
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
]);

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

export const ZH_SHUANGPIN_SCHEMES: Readonly<
  Record<ZhShuangpinSchemeId, ShuangpinSchemeDef>
> = {
  "zh-sp": {
    id: "zh-sp",
    initials: { zh: "v", ch: "i", sh: "u" },
    finals: {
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
    },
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
};

export const ZH_SCHEME_ORDER: readonly ZhSchemeId[] = [
  "zh-sp",
  "zh-sp-zrm",
  "zh-sp-ms",
  "zh-sp-sg",
  "zh-qp",
];

export function isZhShuangpinSchemeId(id: string): id is ZhShuangpinSchemeId {
  return Object.hasOwn(ZH_SHUANGPIN_SCHEMES, id);
}

export function isZhSchemeId(id: string): id is ZhSchemeId {
  return id === "zh-qp" || isZhShuangpinSchemeId(id);
}

export function getShuangpinScheme(id: string): ShuangpinSchemeDef | null {
  return isZhShuangpinSchemeId(id) ? ZH_SHUANGPIN_SCHEMES[id] : null;
}

export function getZhSchemeExampleText(schemeId: ZhSchemeId): string {
  if (schemeId === "zh-qp") {
    return "meitian jianchi tisheng shuru sudu.";
  }
  return ZH_SHUANGPIN_SCHEMES[schemeId].exampleText;
}

export function encodePinyinSyllable(
  syllable: string,
  schemeId: ZhShuangpinSchemeId,
): string {
  const s = syllable.toLowerCase().replaceAll("ü", "v");
  if (s.length === 0) {
    return "";
  }
  const scheme = ZH_SHUANGPIN_SCHEMES[schemeId];

  // 2-character initials (zh, ch, sh)
  const two = s.slice(0, 2);
  if (two === "zh" || two === "ch" || two === "sh") {
    const finalPart = s.slice(2);
    const finalKey = scheme.finals[finalPart];
    if (finalKey == null) {
      return "";
    }
    return scheme.initials[two] + finalKey;
  }

  // Regular single-letter initial (b..w)
  const first = s[0];
  if (REGULAR_INITIALS.has(first) && s.length > 1) {
    const finalPart = s.slice(1);
    const finalKey = scheme.finals[finalPart];
    if (finalKey == null) {
      return "";
    }
    return first + finalKey;
  }

  // Zero-initial syllables (a, o, e, ai, an, ang, ao, ei, en, eng, er, ou)
  const finalKey = scheme.finals[s];
  if (finalKey == null) {
    return "";
  }
  if (scheme.zeroInitial === "o") {
    return "o" + finalKey;
  }
  if (s.length === 1) {
    return s + s;
  }
  if (s.length === 2) {
    return s;
  }
  return first + finalKey;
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
  const push = (ch: string, label: string) => {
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
    cached = buildKeyLabels(ZH_SHUANGPIN_SCHEMES[schemeId]);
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
  if (!(
    (asciiCodePoint >= 0x61 && asciiCodePoint <= 0x7a) ||
    asciiCodePoint === 0x3b
  )) {
    return null;
  }
  return {
    asciiCodePoint,
    key: String.fromCodePoint(asciiCodePoint),
    role,
  };
}

export function isConsonantInitialKey(
  ch: string,
  schemeId: ZhShuangpinSchemeId,
): boolean {
  const lower = ch.toLowerCase();
  const scheme = ZH_SHUANGPIN_SCHEMES[schemeId];
  return (
    REGULAR_INITIALS.has(lower) ||
    lower === scheme.initials.zh ||
    lower === scheme.initials.ch ||
    lower === scheme.initials.sh
  );
}

export function getShuangpinRoleSoundLabel(
  schemeId: ZhShuangpinSchemeId,
  key: string,
  role: ZhSpRole,
): string | null {
  const lower = key.toLowerCase();
  const scheme = ZH_SHUANGPIN_SCHEMES[schemeId];
  if (role === "initial") {
    if (lower === scheme.initials.zh) {
      return "zh";
    }
    if (lower === scheme.initials.ch) {
      return "ch";
    }
    if (lower === scheme.initials.sh) {
      return "sh";
    }
    return REGULAR_INITIALS.has(lower) ? lower : null;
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
  const scheme = ZH_SHUANGPIN_SCHEMES[schemeId];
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
