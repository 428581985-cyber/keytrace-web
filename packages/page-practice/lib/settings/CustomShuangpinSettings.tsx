import {
  ALL_REGULAR_INITIALS,
  ALL_SHUANGPIN_FINALS,
  createCustomShuangpinConfig,
  type CustomShuangpinConfig,
  DIGRAPH_INITIALS,
  encodePinyinSyllable,
  getActiveCustomShuangpinConfig,
  KeyboardOptions,
  keyboardProps,
  KeyboardProvider,
  type KeyId,
  Language,
  Layout,
  parseCustomShuangpinJson,
  serializeCustomShuangpinConfig,
  setZhScheme,
  syncCustomShuangpinFromSettings,
  useKeyboard,
  ZERO_INITIAL_SYLLABLES,
  type ZeroInitialMode,
  ZH_PRESET_SHUANGPIN_ORDER,
  type ZhPresetShuangpinSchemeId,
} from "@keybr/keyboard";
import { KeyLayer, VirtualKeyboard } from "@keybr/keyboard-ui";
import { type Settings, useSettings } from "@keybr/settings";
import {
  Button,
  Description,
  Explainer,
  Field,
  FieldList,
  Icon,
  OptionList,
} from "@keybr/widget";
import { mdiRestore } from "@mdi/js";
import { clsx } from "clsx";
import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from "react";
import { useIntl } from "react-intl";
import * as styles from "./CustomShuangpinSettings.module.less";

export type CustomShuangpinOpenMode = "create" | "edit";

export type OpenCustomShuangpinTabFn = (
  mode: CustomShuangpinOpenMode,
  snapshotBeforeOpen: Settings,
) => void;

export const CustomShuangpinTabContext =
  createContext<OpenCustomShuangpinTabFn | null>(null);

export function useOpenCustomShuangpinTab(): OpenCustomShuangpinTabFn | null {
  return useContext(CustomShuangpinTabContext);
}

const FINAL_GROUPS: readonly {
  readonly id: string;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly finals: readonly string[];
}[] = [
  {
    id: "single",
    labelZh: "单韵母",
    labelEn: "Single",
    finals: ["a", "o", "e", "i", "u", "v"],
  },
  {
    id: "compound",
    labelZh: "复韵母",
    labelEn: "Compound",
    finals: [
      "ai",
      "ei",
      "ao",
      "ou",
      "er",
      "ia",
      "ie",
      "iao",
      "iu",
      "ua",
      "uo",
      "uai",
      "ui",
      "ue",
      "ve",
    ],
  },
  {
    id: "nasal",
    labelZh: "鼻韵母",
    labelEn: "Nasal",
    finals: [
      "an",
      "en",
      "ang",
      "eng",
      "ian",
      "in",
      "iang",
      "ing",
      "iong",
      "ong",
      "uan",
      "un",
      "uang",
    ],
  },
];

type PreviewWord = {
  readonly hanzi: string;
  readonly syllables: readonly string[];
};

const INITIAL_EXAMPLES: Readonly<Record<string, PreviewWord>> = {
  zh: { hanzi: "中国", syllables: ["zhong", "guo"] },
  ch: { hanzi: "坚持", syllables: ["jian", "chi"] },
  sh: { hanzi: "输入", syllables: ["shu", "ru"] },
  b: { hanzi: "表达", syllables: ["biao", "da"] },
  p: { hanzi: "拼音", syllables: ["pin", "yin"] },
  m: { hanzi: "每天", syllables: ["mei", "tian"] },
  f: { hanzi: "方法", syllables: ["fang", "fa"] },
  d: { hanzi: "打字", syllables: ["da", "zi"] },
  t: { hanzi: "提升", syllables: ["ti", "sheng"] },
  n: { hanzi: "能力", syllables: ["neng", "li"] },
  l: { hanzi: "练习", syllables: ["lian", "xi"] },
  g: { hanzi: "感觉", syllables: ["gan", "jue"] },
  k: { hanzi: "快乐", syllables: ["kuai", "le"] },
  h: { hanzi: "汉字", syllables: ["han", "zi"] },
  j: { hanzi: "键盘", syllables: ["jian", "pan"] },
  q: { hanzi: "清晰", syllables: ["qing", "xi"] },
  x: { hanzi: "习惯", syllables: ["xi", "guan"] },
  r: { hanzi: "认真", syllables: ["ren", "zhen"] },
  z: { hanzi: "自然", syllables: ["zi", "ran"] },
  c: { hanzi: "测试", syllables: ["ce", "shi"] },
  s: { hanzi: "速度", syllables: ["su", "du"] },
  y: { hanzi: "音乐", syllables: ["yin", "yue"] },
  w: { hanzi: "文字", syllables: ["wen", "zi"] },
};

const FINAL_EXAMPLES: Readonly<Record<string, PreviewWord>> = {
  a: { hanzi: "大家", syllables: ["da", "jia"] },
  o: { hanzi: "把握", syllables: ["ba", "wo"] },
  e: { hanzi: "特色", syllables: ["te", "se"] },
  i: { hanzi: "笔记", syllables: ["bi", "ji"] },
  u: { hanzi: "速度", syllables: ["su", "du"] },
  v: { hanzi: "旅行", syllables: ["lv", "xing"] },
  ai: { hanzi: "未来", syllables: ["wei", "lai"] },
  ei: { hanzi: "每天", syllables: ["mei", "tian"] },
  ao: { hanzi: "美好", syllables: ["mei", "hao"] },
  ou: { hanzi: "手指", syllables: ["shou", "zhi"] },
  er: { hanzi: "而且", syllables: ["er", "qie"] },
  ia: { hanzi: "下面", syllables: ["xia", "mian"] },
  ie: { hanzi: "世界", syllables: ["shi", "jie"] },
  iao: { hanzi: "目标", syllables: ["mu", "biao"] },
  iu: { hanzi: "朋友", syllables: ["peng", "you"] },
  ua: { hanzi: "画面", syllables: ["hua", "mian"] },
  uo: { hanzi: "生活", syllables: ["sheng", "huo"] },
  uai: { hanzi: "快乐", syllables: ["kuai", "le"] },
  ui: { hanzi: "回归", syllables: ["hui", "gui"] },
  ue: { hanzi: "学习", syllables: ["xue", "xi"] },
  ve: { hanzi: "略微", syllables: ["lve", "wei"] },
  an: { hanzi: "简单", syllables: ["jian", "dan"] },
  en: { hanzi: "认真", syllables: ["ren", "zhen"] },
  ang: { hanzi: "方向", syllables: ["fang", "xiang"] },
  eng: { hanzi: "成长", syllables: ["cheng", "zhang"] },
  ian: { hanzi: "坚持", syllables: ["jian", "chi"] },
  in: { hanzi: "拼音", syllables: ["pin", "yin"] },
  iang: { hanzi: "想法", syllables: ["xiang", "fa"] },
  ing: { hanzi: "明天", syllables: ["ming", "tian"] },
  iong: { hanzi: "英雄", syllables: ["ying", "xiong"] },
  ong: { hanzi: "中国", syllables: ["zhong", "guo"] },
  uan: { hanzi: "完全", syllables: ["wan", "quan"] },
  un: { hanzi: "准备", syllables: ["zhun", "bei"] },
  uang: { hanzi: "双拼", syllables: ["shuang", "pin"] },
};

const FALLBACK_PREVIEW_WORDS: readonly PreviewWord[] = [
  { hanzi: "每天", syllables: ["mei", "tian"] },
  { hanzi: "坚持", syllables: ["jian", "chi"] },
  { hanzi: "提升", syllables: ["ti", "sheng"] },
  { hanzi: "输入", syllables: ["shu", "ru"] },
];

function keyCharToKeyId(keyChar: string): KeyId {
  if (keyChar === ";") {
    return "Semicolon";
  }
  return `Key${keyChar.toUpperCase()}`;
}

function keyIdToKeyChar(keyId: KeyId): string | null {
  if (keyId === "Semicolon") {
    return ";";
  }
  if (/^Key[A-Z]$/.test(keyId)) {
    return keyId[3].toLowerCase();
  }
  return null;
}

function formatFinalLabel(finalName: string): string {
  if (finalName === "v") {
    return "ü";
  }
  if (finalName === "ve") {
    return "üe";
  }
  return finalName;
}

function getPresetLabel(id: ZhPresetShuangpinSchemeId, isZh: boolean): string {
  switch (id) {
    case "zh-sp":
      return isZh ? "小鹤双拼" : "Xiaohe Shuangpin";
    case "zh-sp-zrm":
      return isZh ? "自然码双拼" : "Ziranma Shuangpin";
    case "zh-sp-ms":
      return isZh ? "微软双拼" : "Microsoft Shuangpin";
    case "zh-sp-sg":
      return isZh ? "搜狗双拼" : "Sogou Shuangpin";
    case "zh-sp-sd":
      return isZh ? "首道双拼" : "Shoudao Shuangpin";
    case "zh-sp-abc":
      return isZh ? "智能 ABC 双拼" : "Smart ABC Shuangpin";
    case "zh-sp-zg":
      return isZh ? "紫光双拼" : "Ziguang Shuangpin";
    case "zh-sp-jj":
      return isZh ? "拼音加加双拼" : "Pinyin++ Shuangpin";
  }
}

function InteractivePracticeKeyboard({
  selectedKey,
  revision,
  onSelectKey,
}: {
  readonly selectedKey: string;
  readonly revision: number;
  readonly onSelectKey: (keyChar: string) => void;
}): ReactNode {
  const { settings } = useSettings();
  const keyboard = useKeyboard();
  const showColors = settings.get(keyboardProps.colors);
  const selectedKeyId = keyCharToKeyId(selectedKey);

  return (
    <div className={styles.keyboardWrap} data-custom-keyboard="true">
      <VirtualKeyboard keyboard={keyboard} height="24rem">
        <KeyLayer
          key={`${keyboard.layout.id}-${revision}`}
          depressedKeys={[selectedKeyId]}
          showColors={showColors}
          onKeyClick={(keyId) => {
            const ch = keyIdToKeyChar(keyId);
            if (ch != null) {
              onSelectKey(ch);
            }
          }}
        />
      </VirtualKeyboard>
    </div>
  );
}

const EMPTY_KEY_BINDINGS: {
  readonly digraphs: readonly string[];
  readonly remappedSingles: readonly string[];
  readonly finals: readonly string[];
} = Object.freeze({
  digraphs: [],
  remappedSingles: [],
  finals: [],
});

export function CustomShuangpinSettings(): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { settings, updateSettings } = useSettings();
  const [selectedKey, setSelectedKey] = useState<string>("e");
  const [lastTouched, setLastTouched] = useState<{
    readonly kind: "initial" | "final";
    readonly name: string;
  } | null>(null);
  const [templatePreset, setTemplatePreset] =
    useState<ZhPresetShuangpinSchemeId>("zh-sp");
  const [showAllInitials, setShowAllInitials] = useState(false);
  const [zeroDrafts, setZeroDrafts] = useState<
    Readonly<Record<string, string>>
  >({});

  const rawJson = settings.get(keyboardProps.zhCustomScheme);
  const customRevision = syncCustomShuangpinFromSettings(settings);

  const config: CustomShuangpinConfig = useMemo(() => {
    const parsed = parseCustomShuangpinJson(rawJson);
    return parsed ?? getActiveCustomShuangpinConfig();
  }, [rawJson]);

  const currentKbOpts = KeyboardOptions.from(settings);
  const customKbOpts = useMemo(
    () =>
      KeyboardOptions.default()
        .withLanguage(Language.ZH_SP)
        .withLayout(Layout.ZH_SP_CUSTOM)
        .withGeometry(currentKbOpts.geometry)
        .withZones(currentKbOpts.zones),
    [currentKbOpts.geometry, currentKbOpts.zones],
  );

  const commitConfig = (next: CustomShuangpinConfig) => {
    const serialized = serializeCustomShuangpinConfig(next);
    let nextSettings = settings.set(keyboardProps.zhCustomScheme, serialized);
    nextSettings = setZhScheme(nextSettings, Layout.ZH_SP_CUSTOM);
    syncCustomShuangpinFromSettings(nextSettings);
    updateSettings(nextSettings);
  };

  const { bindingsByKey, unboundInitials, unboundFinals } = useMemo(() => {
    const map = new Map<
      string,
      { digraphs: string[]; remappedSingles: string[]; finals: string[] }
    >();
    const missingInitials: string[] = [];
    const missingFinals: string[] = [];

    const ensure = (k: string) => {
      let entry = map.get(k);
      if (entry == null) {
        entry = { digraphs: [], remappedSingles: [], finals: [] };
        map.set(k, entry);
      }
      return entry;
    };

    for (const d of DIGRAPH_INITIALS) {
      const k = config.initials[d];
      if (k == null || k === "") {
        missingInitials.push(d);
      } else {
        ensure(k).digraphs.push(d);
      }
    }
    for (const ch of ALL_REGULAR_INITIALS) {
      const k = config.initials[ch];
      if (k === "") {
        missingInitials.push(ch);
      } else {
        const eff = k ?? ch;
        if (eff !== ch) {
          ensure(eff).remappedSingles.push(ch);
        }
      }
    }
    for (const f of ALL_SHUANGPIN_FINALS) {
      const k = config.finals[f];
      if (k == null || k === "") {
        missingFinals.push(f);
      } else {
        ensure(k).finals.push(f);
      }
    }

    return {
      bindingsByKey: map,
      unboundInitials: missingInitials,
      unboundFinals: missingFinals,
    };
  }, [config]);

  // Toggle initial on selectedKey:
  // - If already bound to selectedKey -> unbind ("")
  // - Otherwise -> bind to selectedKey (automatically cancels its previous key)
  const handleToggleInitial = (initial: string) => {
    const currentKey = config.initials[initial] ?? initial;
    const nextKey = currentKey === selectedKey ? "" : selectedKey;
    setLastTouched({ kind: "initial", name: initial });
    commitConfig({
      ...config,
      initials: { ...config.initials, [initial]: nextKey },
    });
  };

  // Toggle final on selectedKey:
  // - If already bound to selectedKey -> unbind ("")
  // - Otherwise -> bind to selectedKey (automatically cancels its previous key)
  const handleToggleFinal = (finalName: string) => {
    const currentKey = config.finals[finalName] ?? "";
    const nextKey = currentKey === selectedKey ? "" : selectedKey;
    setLastTouched({ kind: "final", name: finalName });
    commitConfig({
      ...config,
      finals: { ...config.finals, [finalName]: nextKey },
    });
  };

  const handleApplyPreset = (presetId: ZhPresetShuangpinSchemeId) => {
    setLastTouched(null);
    setZeroDrafts({});
    commitConfig(createCustomShuangpinConfig(presetId, config.name));
  };

  const handleUpdateZeroMode = (mode: ZeroInitialMode) => {
    setZeroDrafts({});
    commitConfig({
      ...config,
      zeroInitial: mode,
      zeroInitialOverrides: undefined,
    });
  };

  const handleUpdateZeroOverride = (syl: string, raw: string) => {
    const cleaned = raw
      .trim()
      .toLowerCase()
      .replaceAll(/[^a-z;]/g, "")
      .slice(0, 2);
    setZeroDrafts((prev) => ({ ...prev, [syl]: cleaned }));
    if (cleaned.length === 2) {
      const nextOverrides: Record<string, string> = {
        ...(config.zeroInitialOverrides ?? {}),
        [syl]: cleaned,
      };
      commitConfig({
        ...config,
        zeroInitialOverrides: nextOverrides,
      });
    } else if (
      cleaned.length === 0 &&
      config.zeroInitialOverrides?.[syl] != null
    ) {
      const nextOverrides: Record<string, string> = {
        ...config.zeroInitialOverrides,
      };
      delete nextOverrides[syl];
      commitConfig({
        ...config,
        zeroInitialOverrides:
          Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
      });
    }
  };

  const handleZeroBlur = (syl: string) => {
    setZeroDrafts((prev) => {
      if (!Object.hasOwn(prev, syl)) {
        return prev;
      }
      const next = { ...prev };
      delete next[syl];
      return next;
    });
  };

  const presetOptions = ZH_PRESET_SHUANGPIN_ORDER.map((id) => ({
    value: id,
    name: getPresetLabel(id, isZh),
  }));

  const zeroModes: readonly {
    readonly value: ZeroInitialMode;
    readonly label: string;
  }[] = [
    { value: "self", label: isZh ? "首字母引导" : "First-letter" },
    { value: "o", label: isZh ? "固定 o 引导" : "Fixed o" },
    { value: "a", label: isZh ? "固定 a 引导" : "Fixed a" },
    { value: "e", label: isZh ? "固定 e 引导" : "Fixed e" },
  ];

  const selectedBindings = bindingsByKey.get(selectedKey) ?? EMPTY_KEY_BINDINGS;

  // Dynamic live preview: prioritize words containing the just-edited or currently selected key's initials/finals.
  const dynamicPreviewItems = useMemo(() => {
    void customRevision;
    const chosen: PreviewWord[] = [];
    const seen = new Set<string>();
    const addWord = (word: PreviewWord | undefined) => {
      if (word == null || seen.has(word.hanzi) || chosen.length >= 4) {
        return;
      }
      seen.add(word.hanzi);
      chosen.push(word);
    };

    if (lastTouched != null) {
      addWord(
        lastTouched.kind === "initial"
          ? INITIAL_EXAMPLES[lastTouched.name]
          : FINAL_EXAMPLES[lastTouched.name],
      );
    }
    for (const d of selectedBindings.digraphs) {
      addWord(INITIAL_EXAMPLES[d]);
    }
    for (const s of selectedBindings.remappedSingles) {
      addWord(INITIAL_EXAMPLES[s]);
    }
    for (const f of selectedBindings.finals) {
      addWord(FINAL_EXAMPLES[f]);
    }
    if (INITIAL_EXAMPLES[selectedKey] != null) {
      addWord(INITIAL_EXAMPLES[selectedKey]);
    }
    for (const fb of FALLBACK_PREVIEW_WORDS) {
      addWord(fb);
    }

    return chosen.map((word) => {
      const encodedParts = word.syllables.map((s) => {
        const code = encodePinyinSyllable(s, "zh-sp-custom");
        return code.length === 2 ? code : "??";
      });
      return {
        hanzi: word.hanzi,
        code: encodedParts.join(""),
        incomplete: encodedParts.includes("??"),
      };
    });
  }, [lastTouched, selectedBindings, selectedKey, customRevision]);

  const hasUnbound = unboundInitials.length > 0 || unboundFinals.length > 0;

  return (
    <div className={styles.root} data-settings-section="custom-shuangpin">
      <Explainer>
        <Description>
          {isZh
            ? "点击下方键盘上的任意键位，再点击声母或韵母标签即可绑定到该键（自动取消原键位上的映射）；再次点击已亮标签可取消绑定。"
            : "Click any key on the keyboard below, then tap initials or finals to bind (moves automatically from previous key); click an active chip again to unbind."}
        </Description>
      </Explainer>

      <div className={styles.toolbar}>
        <FieldList>
          <Field>
            <span className={styles.toolbarLabel}>
              {isZh ? "基于预设：" : "Template:"}
            </span>
          </Field>
          <Field>
            <OptionList
              options={presetOptions}
              value={templatePreset}
              onSelect={(val) => {
                setTemplatePreset(val as ZhPresetShuangpinSchemeId);
              }}
            />
          </Field>
          <Field>
            <Button
              icon={<Icon shape={mdiRestore} />}
              label={isZh ? "套用" : "Apply"}
              onClick={() => {
                handleApplyPreset(templatePreset);
              }}
            />
          </Field>
          <Field.Filler />
          <Field>
            <input
              type="text"
              maxLength={24}
              aria-label={isZh ? "方案名称" : "Scheme name"}
              className={styles.nameInput}
              value={config.name ?? ""}
              placeholder={isZh ? "方案名称（选填）" : "Scheme name (optional)"}
              onChange={(event) => {
                const val = event.target.value;
                commitConfig({
                  ...config,
                  name: val.length > 0 ? val : undefined,
                });
              }}
            />
          </Field>
        </FieldList>
      </div>

      {/* Enlarged practice-page VirtualKeyboard */}
      <KeyboardProvider options={customKbOpts}>
        <InteractivePracticeKeyboard
          selectedKey={selectedKey}
          revision={customRevision}
          onSelectKey={(k) => {
            setSelectedKey(k);
            setLastTouched(null);
          }}
        />
      </KeyboardProvider>

      {/* Selected-key assignment inspector */}
      <div className={styles.inspector} data-custom-key-editor={selectedKey}>
        <div className={styles.inspectorHead}>
          <div className={styles.inspectorTitleGroup}>
            <span className={styles.selectedKeyBadge}>
              {selectedKey.toUpperCase()}
            </span>
            <span className={styles.inspectorTitle}>
              {isZh
                ? `点亮绑定到 ${selectedKey.toUpperCase()} 键，再点一次取消`
                : `Toggle bindings for key ${selectedKey.toUpperCase()}`}
            </span>
          </div>
          <div
            className={styles.previewStrip}
            data-custom-shuangpin-preview="true"
          >
            {dynamicPreviewItems.map((item) => (
              <span key={item.hanzi} className={styles.previewItem}>
                <span className={styles.previewHanzi}>{item.hanzi}</span>
                <span
                  className={clsx(
                    styles.previewCode,
                    item.incomplete && styles.previewCodeMissing,
                  )}
                >
                  {item.code.split("").map((ch, idx) => (
                    <span
                      key={idx}
                      className={
                        ch === selectedKey ? styles.previewCharHit : undefined
                      }
                    >
                      {ch}
                    </span>
                  ))}
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className={styles.sectionRow}>
          <span className={styles.groupLabel}>
            {isZh ? "翘舌声母" : "Digraphs"}
          </span>
          <div className={styles.chipRow}>
            {DIGRAPH_INITIALS.map((init) => {
              const currentKey = config.initials[init] ?? "";
              const isHere = currentKey === selectedKey;
              const isUnbound = currentKey === "";
              return (
                <button
                  key={init}
                  type="button"
                  data-custom-initial={init}
                  aria-pressed={isHere}
                  className={clsx(
                    styles.chip,
                    styles.chipInitial,
                    isHere && styles.chipInitialActive,
                    isUnbound && styles.chipUnbound,
                  )}
                  onClick={() => {
                    handleToggleInitial(init);
                  }}
                >
                  <span>{init}</span>
                  {isHere ? (
                    <span className={styles.chipRemove} aria-hidden="true">
                      ×
                    </span>
                  ) : isUnbound ? (
                    <span className={styles.chipUnboundTag}>
                      {isZh ? "未绑" : "none"}
                    </span>
                  ) : (
                    <span className={styles.chipHint}>
                      {currentKey.toUpperCase()}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              className={styles.subtleToggle}
              onClick={() => {
                setShowAllInitials((prev) => !prev);
              }}
            >
              {showAllInitials
                ? isZh
                  ? "收起单声母"
                  : "Hide single initials"
                : isZh
                  ? "单声母重映射…"
                  : "Remap single initials…"}
            </button>
          </div>
        </div>

        {showAllInitials && (
          <div className={styles.sectionRow}>
            <span className={styles.groupLabel}>
              {isZh ? "单声母" : "Initials"}
            </span>
            <div className={styles.chipRow}>
              {ALL_REGULAR_INITIALS.map((init) => {
                const currentKey = config.initials[init] ?? init;
                const isHere = currentKey === selectedKey;
                const isUnbound = currentKey === "";
                return (
                  <button
                    key={init}
                    type="button"
                    data-custom-initial={init}
                    aria-pressed={isHere}
                    className={clsx(
                      styles.chip,
                      styles.chipInitial,
                      isHere && styles.chipInitialActive,
                      isUnbound && styles.chipUnbound,
                    )}
                    onClick={() => {
                      handleToggleInitial(init);
                    }}
                  >
                    <span>{init}</span>
                    {isHere ? (
                      <span className={styles.chipRemove} aria-hidden="true">
                        ×
                      </span>
                    ) : isUnbound ? (
                      <span className={styles.chipUnboundTag}>
                        {isZh ? "未绑" : "none"}
                      </span>
                    ) : (
                      <span className={styles.chipHint}>
                        {currentKey.toUpperCase()}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {FINAL_GROUPS.map((group) => (
          <div key={group.id} className={styles.sectionRow}>
            <span className={styles.groupLabel}>
              {isZh ? group.labelZh : group.labelEn}
            </span>
            <div className={styles.chipRow}>
              {group.finals.map((finalName) => {
                const currentKey = config.finals[finalName] ?? "";
                const isHere = currentKey === selectedKey;
                const isUnbound = currentKey === "";
                return (
                  <button
                    key={finalName}
                    type="button"
                    data-custom-final={finalName}
                    aria-pressed={isHere}
                    className={clsx(
                      styles.chip,
                      isHere && styles.chipActive,
                      isUnbound && styles.chipUnbound,
                    )}
                    onClick={() => {
                      handleToggleFinal(finalName);
                    }}
                  >
                    <span>{formatFinalLabel(finalName)}</span>
                    {isHere ? (
                      <span className={styles.chipRemove} aria-hidden="true">
                        ×
                      </span>
                    ) : isUnbound ? (
                      <span className={styles.chipUnboundTag}>
                        {isZh ? "未绑" : "none"}
                      </span>
                    ) : (
                      <span className={styles.chipHint}>
                        {currentKey.toUpperCase()}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div className={styles.inspectorFoot}>
          <span>
            {isZh
              ? `当前 ${selectedKey.toUpperCase()} 键已绑定：`
              : `Bound to ${selectedKey.toUpperCase()}: `}
            <strong>
              {[
                ...selectedBindings.digraphs,
                ...selectedBindings.remappedSingles,
                ...selectedBindings.finals.map(formatFinalLabel),
              ].join(" · ") || (isZh ? "暂无" : "None")}
            </strong>
          </span>
          {hasUnbound && (
            <span className={styles.unboundWarn} data-custom-unbound="true">
              {isZh ? "尚未绑定键位：" : "Unbound: "}
              {[
                ...unboundInitials,
                ...unboundFinals.map(formatFinalLabel),
              ].join(" / ")}
            </span>
          )}
        </div>
      </div>

      {/* Zero-Initial Panel: always expanded, enlarged typography */}
      <div className={styles.zeroPanel}>
        <div className={styles.zeroHeader}>
          <span className={styles.groupLabel}>
            {isZh ? "零声母规则" : "Zero-initial"}
          </span>
          <div className={styles.chipRow}>
            {zeroModes.map((m) => (
              <button
                key={m.value}
                type="button"
                aria-pressed={config.zeroInitial === m.value}
                className={clsx(
                  styles.chip,
                  config.zeroInitial === m.value && styles.chipActive,
                )}
                onClick={() => {
                  handleUpdateZeroMode(m.value);
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.zeroGrid}>
          {ZERO_INITIAL_SYLLABLES.map((syl) => {
            const effective = encodePinyinSyllable(syl, "zh-sp-custom") || "";
            const displayVal = Object.hasOwn(zeroDrafts, syl)
              ? zeroDrafts[syl]
              : (config.zeroInitialOverrides?.[syl] ?? effective);
            return (
              <label key={syl} className={styles.zeroCell}>
                <span className={styles.zeroSyl}>{syl}</span>
                <input
                  type="text"
                  maxLength={2}
                  data-custom-zero={syl}
                  className={styles.zeroInput}
                  value={displayVal}
                  onFocus={(event) => {
                    event.currentTarget.select();
                  }}
                  onChange={(event) => {
                    handleUpdateZeroOverride(syl, event.target.value);
                  }}
                  onBlur={() => {
                    handleZeroBlur(syl);
                  }}
                />
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
