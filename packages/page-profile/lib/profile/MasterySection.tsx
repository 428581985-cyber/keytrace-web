import { useIntlNumbers } from "@keybr/intl";
import {
  encodeShuangpinSlotCodePoint,
  getShuangpinRoleSlots,
  getShuangpinRoleSoundLabel,
  getZhKeyLabelsForLayout,
  isConsonantInitialKey,
  isZhLanguage,
  isZhShuangpinSchemeId,
  layoutUsesSemicolon,
  useKeyboard,
} from "@keybr/keyboard";
import { lessonProps } from "@keybr/lesson";
import { useFormatter, useTarget } from "@keybr/lesson-ui";
import { Letter } from "@keybr/phonetic-model";
import {
  computeKeyMastery,
  type KeyStatsMap,
  makeKeyStatsMap,
  summarizeKeySamples,
  timeToSpeed,
} from "@keybr/result";
import { useSettings } from "@keybr/settings";
import { Explainer, Figure, Para } from "@keybr/widget";
import { type CSSProperties, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

// 键位掌握度：把 26 个字母键按真实键盘排布画出来，每个键显示
//   - 键名（以及双拼模式下这个键承担的音，比如 C = ao）
//   - 掌握度条：长度和颜色都对应 confidence（目标速度 / 实际耗时）
//
// confidence 直接复用 keybr 的 Target.confidence，即 目标耗时 / 实际耗时：
//   >= 1  已经达到目标速度，不再需要专门练
//   < 1   离目标还差多少，越低越弱
// 具体取 bestTimeToType 还是 timeToType，跟随 lesson.guided.recoverKeys 设置，
// 与练习页选键的判定保持同一口径——否则两处会给出互相矛盾的「掌握」结论。

const BASE_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"] as const;
const SEMICOLON_ROWS = ["qwertyuiop", "asdfghjkl;", "zxcvbnm"] as const;

const COLORS = {
  none: "#3a3a37",
  weak: "#d4503a",
  mid: "#c98a3a",
  good: "#c4a23b",
  done: "#7fae8f",
  text: "#8a857c",
  textStrong: "#e8e6e3",
};

function colorOf(confidence: number | null): string {
  if (confidence == null) {
    return COLORS.none;
  }
  if (confidence >= 1) {
    return COLORS.done;
  }
  if (confidence >= 0.85) {
    return COLORS.good;
  }
  if (confidence >= 0.6) {
    return COLORS.mid;
  }
  return COLORS.weak;
}

const styles = {
  root: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "6px",
    alignItems: "center",
  },
  row: {
    display: "flex",
    gap: "6px",
  },
  key: {
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    justifyContent: "flex-end",
    width: "58px",
    height: "58px",
    border: "1px solid #3a3a37",
    borderRadius: "6px",
    padding: "4px 3px",
    background: "#2a2a28",
    userSelect: "none" as const,
  },
  letter: {
    fontSize: "16px",
    lineHeight: 1.1,
    color: COLORS.textStrong,
    fontFamily: "ui-monospace, Consolas, monospace",
  },
  sound: {
    fontSize: "9px",
    lineHeight: 1.1,
    color: COLORS.text,
    fontFamily: "ui-monospace, Consolas, monospace",
  },
  barTrack: {
    width: "100%",
    height: "3px",
    marginTop: "4px",
    borderRadius: "2px",
    background: "#3a3a37",
    overflow: "hidden" as const,
  },
  barFill: {
    height: "100%",
    borderRadius: "2px",
  },
  legend: {
    display: "flex",
    gap: "14px",
    fontSize: "11px",
    color: COLORS.text,
    marginTop: "4px",
    flexWrap: "wrap" as const,
    justifyContent: "center" as const,
  },
  swatch: {
    display: "inline-block",
    width: "10px",
    height: "10px",
    borderRadius: "2px",
    marginRight: "4px",
    verticalAlign: "-1px",
  },
  roleSection: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "12px",
    alignItems: "center",
    marginTop: "16px",
    paddingTop: "14px",
    borderTop: "1px solid #3a3a37",
    width: "100%",
  },
  roleTitle: {
    fontSize: "13px",
    fontWeight: 600,
    color: COLORS.textStrong,
  },
  roleGroup: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "6px",
    alignItems: "center",
  },
  roleGroupLabel: {
    fontSize: "11px",
    color: COLORS.text,
  },
  roleKey: {
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    justifyContent: "flex-end",
    width: "52px",
    height: "54px",
    border: "1px solid #3a3a37",
    borderRadius: "6px",
    padding: "4px 3px",
    background: "#2a2a28",
    userSelect: "none" as const,
  },
};

export function MasterySection({
  keyStatsMap,
}: {
  readonly keyStatsMap: KeyStatsMap;
}): ReactNode {
  const { locale } = useIntl();
  const { settings } = useSettings();
  const { formatSpeed } = useFormatter();
  const { formatInteger, formatPercents } = useIntlNumbers();
  const target = useTarget();
  const keyboard = useKeyboard();
  const zhKeyLabels = getZhKeyLabelsForLayout(keyboard.layout);
  const usesSemicolon = layoutUsesSemicolon(keyboard.layout);
  const rows = usesSemicolon ? SEMICOLON_ROWS : BASE_ROWS;
  // 与 GuidedLesson 保持同一判定口径：
  // 中文布局或开启 recoverKeys 时看实时平滑速度（timeToType），
  // 英文默认关闭 recoverKeys 时看 bestTimeToType，同时计入准确率与样本量门槛。
  const isZh = isZhLanguage(keyboard.layout.language);
  const recoverKeys = settings.get(lessonProps.guided.recoverKeys);
  const useRealTime = isZh || recoverKeys;
  const spSchemeId = isZhShuangpinSchemeId(keyboard.layout.id)
    ? keyboard.layout.id
    : null;
  let roleMatrix: {
    readonly initialLetters: ReadonlyMap<number, Letter>;
    readonly finalLetters: ReadonlyMap<number, Letter>;
    readonly roleStatsMap: KeyStatsMap;
  } | null = null;
  if (spSchemeId != null) {
    const slots = getShuangpinRoleSlots(spSchemeId);
    const roleLetters = slots.map(
      (s) => new Letter(s.slotCodePoint, 1 / slots.length),
    );
    const roleStatsMap = makeKeyStatsMap(roleLetters, keyStatsMap.results);
    const hasRoleData = roleLetters.some((letter) => {
      const st = roleStatsMap.get(letter);
      return st.samples.length > 0 || st.timeToType != null;
    });
    if (hasRoleData) {
      const initialLetters = new Map<number, Letter>();
      const finalLetters = new Map<number, Letter>();
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        if (slot.role === "initial") {
          initialLetters.set(slot.asciiCodePoint, roleLetters[i]);
        } else {
          finalLetters.set(slot.asciiCodePoint, roleLetters[i]);
        }
      }
      roleMatrix = { initialLetters, finalLetters, roleStatsMap };
    }
  }

  return (
    <Figure>
      <Figure.Caption>
        <FormattedMessage
          id="profile.mastery.caption"
          defaultMessage="Key Mastery"
        />
      </Figure.Caption>

      <div style={styles.root}>
        {rows.map((row) => (
          <div key={row} style={styles.row}>
            {[...row].map((ch) => {
              const letter = keyStatsMap.letters.find(
                (l) => String.fromCodePoint(l.codePoint) === ch,
              );
              if (letter == null) {
                return null;
              }
              const stats = keyStatsMap.get(letter);
              const confidence = computeKeyMastery(stats, target.targetSpeed, {
                useRealTime,
              });
              const rawTime = useRealTime
                ? stats.timeToType
                : stats.bestTimeToType;
              const { totalHits, accuracy } = summarizeKeySamples(stats);
              const title =
                rawTime != null && rawTime > 0
                  ? `${ch.toUpperCase()} · ${formatSpeed(timeToSpeed(rawTime))} · ${formatPercents(accuracy)}${totalHits > 0 ? ` (${formatInteger(totalHits)})` : ""}`
                  : ch.toUpperCase();
              const keyId = ch === ";" ? "Semicolon" : `Key${ch.toUpperCase()}`;
              const sound = zhKeyLabels?.[keyId]?.join("/");
              return (
                <div key={ch} style={styles.key} title={title}>
                  <div style={styles.letter}>{ch.toUpperCase()}</div>
                  {sound != null && <div style={styles.sound}>{sound}</div>}
                  <div style={styles.barTrack}>
                    <div
                      style={{
                        ...styles.barFill,
                        background: colorOf(confidence),
                        width: `${Math.round(
                          Math.max(0, Math.min(1, confidence ?? 0)) * 100,
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ))}

        <div style={styles.legend}>
          <span>
            <i style={{ ...styles.swatch, background: COLORS.weak }} />
            <FormattedMessage
              id="profile.mastery.legend.weak"
              defaultMessage="Below target (<60%)"
            />
          </span>
          <span>
            <i style={{ ...styles.swatch, background: COLORS.mid }} />
            60–85%
          </span>
          <span>
            <i style={{ ...styles.swatch, background: COLORS.good }} />
            85–100%
          </span>
          <span>
            <i style={{ ...styles.swatch, background: COLORS.done }} />
            <FormattedMessage
              id="profile.mastery.legend.done"
              defaultMessage="Target reached"
            />
          </span>
          <span>
            <i style={{ ...styles.swatch, background: COLORS.none }} />
            <FormattedMessage
              id="profile.mastery.legend.none"
              defaultMessage="No data"
            />
          </span>
        </div>

        {spSchemeId != null && roleMatrix != null && (
          <div style={styles.roleSection} data-shuangpin-role-mastery="true">
            <div style={styles.roleTitle}>
              <FormattedMessage
                id="profile.mastery.shuangpin.title"
                defaultMessage="Shuangpin Initial & Final Mastery"
              />
            </div>

            <div style={styles.roleGroup} data-shuangpin-role-group="initial">
              <div style={styles.roleGroupLabel}>
                <FormattedMessage
                  id="profile.mastery.shuangpin.initials"
                  defaultMessage="Initial Slots (23)"
                />
              </div>
              {BASE_ROWS.map((row) => (
                <div key={`init-${row}`} style={styles.row}>
                  {[...row]
                    .filter((ch) => isConsonantInitialKey(ch, spSchemeId))
                    .map((ch) => {
                      const cp = ch.codePointAt(0)!;
                      const letter = roleMatrix.initialLetters.get(cp);
                      if (letter == null) {
                        return null;
                      }
                      const stats = roleMatrix.roleStatsMap.get(letter);
                      const confidence = computeKeyMastery(
                        stats,
                        target.targetSpeed,
                        { useRealTime },
                      );
                      const rawTime = useRealTime
                        ? stats.timeToType
                        : stats.bestTimeToType;
                      const { totalHits, accuracy } =
                        summarizeKeySamples(stats);
                      const sound =
                        getShuangpinRoleSoundLabel(spSchemeId, ch, "initial") ??
                        ch;
                      const tag = locale.startsWith("zh") ? "声" : "Init";
                      const title =
                        rawTime != null && rawTime > 0
                          ? `${ch.toUpperCase()} [${tag}·${sound}] · ${formatSpeed(timeToSpeed(rawTime))} · ${formatPercents(accuracy)}${totalHits > 0 ? ` (${formatInteger(totalHits)})` : ""}`
                          : `${ch.toUpperCase()} [${tag}·${sound}]`;
                      return (
                        <div
                          key={`init-${ch}`}
                          style={styles.roleKey}
                          data-role-slot={`initial:${ch}`}
                          data-slot-code-point={encodeShuangpinSlotCodePoint(
                            cp,
                            "initial",
                          )}
                          title={title}
                        >
                          <div style={styles.letter}>{ch.toUpperCase()}</div>
                          <div style={styles.sound}>{sound}</div>
                          <div style={styles.barTrack}>
                            <div
                              style={{
                                ...styles.barFill,
                                background: colorOf(confidence),
                                width: `${Math.round(
                                  Math.max(0, Math.min(1, confidence ?? 0)) *
                                    100,
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              ))}
            </div>

            <div style={styles.roleGroup} data-shuangpin-role-group="final">
              <div style={styles.roleGroupLabel}>
                <FormattedMessage
                  id="profile.mastery.shuangpin.finals"
                  defaultMessage="Final Slots ({count})"
                  values={{ count: usesSemicolon ? 27 : 26 }}
                />
              </div>
              {rows.map((row) => (
                <div key={`fin-${row}`} style={styles.row}>
                  {[...row].map((ch) => {
                    const cp = ch.codePointAt(0)!;
                    const letter = roleMatrix.finalLetters.get(cp);
                    if (letter == null) {
                      return null;
                    }
                    const stats = roleMatrix.roleStatsMap.get(letter);
                    const confidence = computeKeyMastery(
                      stats,
                      target.targetSpeed,
                      { useRealTime },
                    );
                    const rawTime = useRealTime
                      ? stats.timeToType
                      : stats.bestTimeToType;
                    const { totalHits, accuracy } = summarizeKeySamples(stats);
                    const sound =
                      getShuangpinRoleSoundLabel(spSchemeId, ch, "final") ?? "";
                    const tag = locale.startsWith("zh") ? "韵" : "Fin";
                    const title =
                      rawTime != null && rawTime > 0
                        ? `${ch.toUpperCase()} [${tag}·${sound}] · ${formatSpeed(timeToSpeed(rawTime))} · ${formatPercents(accuracy)}${totalHits > 0 ? ` (${formatInteger(totalHits)})` : ""}`
                        : `${ch.toUpperCase()} [${tag}·${sound}]`;
                    return (
                      <div
                        key={`fin-${ch}`}
                        style={styles.roleKey}
                        data-role-slot={`final:${ch}`}
                        data-slot-code-point={encodeShuangpinSlotCodePoint(
                          cp,
                          "final",
                        )}
                        title={title}
                      >
                        <div style={styles.letter}>{ch.toUpperCase()}</div>
                        <div style={styles.sound}>{sound}</div>
                        <div style={styles.barTrack}>
                          <div
                            style={{
                              ...styles.barFill,
                              background: colorOf(confidence),
                              width: `${Math.round(
                                Math.max(0, Math.min(1, confidence ?? 0)) * 100,
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <Explainer>
        <Para>
          <FormattedMessage
            id="profile.mastery.description"
            defaultMessage="Each bar is the ratio of your target speed to your actual typing speed for that key. A full bar means the key already meets the target. Keys with no bar have never been typed."
          />
        </Para>
      </Explainer>
    </Figure>
  );
}

// 让外层能复用它算出来的颜色规则（导出给测试/其他板块用）
export const masteryColorOf = colorOf;
export const masteryBarStyle = styles.barFill as CSSProperties;
