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
import { useFormatter, useKeyStyles, useTarget } from "@keybr/lesson-ui";
import { Letter } from "@keybr/phonetic-model";
import {
  computeKeyMastery,
  type KeyStats,
  type KeyStatsMap,
  makeKeyStatsMap,
  summarizeKeySamples,
  timeToSpeed,
} from "@keybr/result";
import { useSettings } from "@keybr/settings";
import { Explainer, Figure, Para } from "@keybr/widget";
import { clsx } from "clsx";
import { type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import * as styles from "./MasterySection.module.less";

// 键位掌握度：使用与练习页 KeySet 一致的背景色方案（useKeyStyles: 由红到绿渐变，未采集为灰底），
// 双拼已有声母/韵母拆分数据时直接以解耦的 23 声母 + 26/27 韵母面板呈现，不再叠加多余第三份键盘。

const BASE_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"] as const;
const SEMICOLON_ROWS = ["qwertyuiop", "asdfghjkl;", "zxcvbnm"] as const;

export function MasterySection({
  keyStatsMap,
}: {
  readonly keyStatsMap: KeyStatsMap;
}): ReactNode {
  const { locale } = useIntl();
  const { settings } = useSettings();
  const { formatSpeed } = useFormatter();
  const { confidenceColor, keyStyles } = useKeyStyles();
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
  const hasAsciiLetters = keyStatsMap.letters.some(
    (l) => l.codePoint >= 0x61 && l.codePoint <= 0x7a,
  );
  const spSchemeId =
    hasAsciiLetters && isZhShuangpinSchemeId(keyboard.layout.id)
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

  const renderTile = ({
    key,
    label,
    sound,
    stats,
    titlePrefix,
    dataAttrs,
  }: {
    readonly key: string;
    readonly label: string;
    readonly sound?: string | null;
    readonly stats: KeyStats;
    readonly titlePrefix: string;
    readonly dataAttrs: Record<string, string | number>;
  }) => {
    const confidence = computeKeyMastery(stats, target.targetSpeed, {
      useRealTime,
    });
    const rawTime = useRealTime ? stats.timeToType : stats.bestTimeToType;
    const { totalHits, accuracy } = summarizeKeySamples(stats);
    const title =
      rawTime != null && rawTime > 0
        ? `${titlePrefix} · ${formatSpeed(timeToSpeed(rawTime))} · ${formatPercents(accuracy)}${totalHits > 0 ? ` (${formatInteger(totalHits)})` : ""}`
        : titlePrefix;
    return (
      <div
        key={key}
        className={clsx(
          styles.tile,
          confidence == null && styles.tileUncalibrated,
        )}
        style={keyStyles(true, confidence)}
        title={title}
        {...dataAttrs}
      >
        <div className={styles.letter}>{label}</div>
        {sound != null && sound !== "" && (
          <div className={styles.sound}>{sound}</div>
        )}
      </div>
    );
  };

  return (
    <Figure>
      <Figure.Caption>
        <FormattedMessage
          id="profile.mastery.caption"
          defaultMessage="Key Mastery"
        />
      </Figure.Caption>

      <div className={styles.root}>
        {!hasAsciiLetters ? (
          <div className={styles.symbolGrid}>
            {keyStatsMap.letters.map((letter) =>
              renderTile({
                key: String(letter.codePoint),
                label: letter.label,
                stats: keyStatsMap.get(letter),
                titlePrefix: letter.label,
                dataAttrs: { "data-mastery-tile": letter.label },
              }),
            )}
          </div>
        ) : spSchemeId != null && roleMatrix != null ? (
          <div
            className={styles.roleSection}
            data-shuangpin-role-mastery="true"
          >
            <div
              className={styles.roleGroup}
              data-shuangpin-role-group="initial"
            >
              <div className={styles.roleGroupLabel}>
                <FormattedMessage
                  id="profile.mastery.shuangpin.initials"
                  defaultMessage="Initial Slots (23)"
                />
              </div>
              {BASE_ROWS.map((row) => (
                <div key={`init-${row}`} className={styles.row}>
                  {[...row]
                    .filter((ch) => isConsonantInitialKey(ch, spSchemeId))
                    .map((ch) => {
                      const cp = ch.codePointAt(0)!;
                      const letter = roleMatrix.initialLetters.get(cp);
                      if (letter == null) {
                        return null;
                      }
                      const sound =
                        getShuangpinRoleSoundLabel(spSchemeId, ch, "initial") ??
                        ch;
                      const tag = locale.startsWith("zh") ? "声" : "Init";
                      return renderTile({
                        key: `init-${ch}`,
                        label: ch.toUpperCase(),
                        sound,
                        stats: roleMatrix.roleStatsMap.get(letter),
                        titlePrefix: `${ch.toUpperCase()} [${tag}·${sound}]`,
                        dataAttrs: {
                          "data-role-slot": `initial:${ch}`,
                          "data-slot-code-point": encodeShuangpinSlotCodePoint(
                            cp,
                            "initial",
                          ),
                        },
                      });
                    })}
                </div>
              ))}
            </div>

            <div className={styles.roleGroup} data-shuangpin-role-group="final">
              <div className={styles.roleGroupLabel}>
                <FormattedMessage
                  id="profile.mastery.shuangpin.finals"
                  defaultMessage="Final Slots ({count})"
                  values={{ count: usesSemicolon ? 27 : 26 }}
                />
              </div>
              {rows.map((row) => (
                <div key={`fin-${row}`} className={styles.row}>
                  {[...row].map((ch) => {
                    const cp = ch.codePointAt(0)!;
                    const letter = roleMatrix.finalLetters.get(cp);
                    if (letter == null) {
                      return null;
                    }
                    const sound =
                      getShuangpinRoleSoundLabel(spSchemeId, ch, "final") ?? "";
                    const tag = locale.startsWith("zh") ? "韵" : "Fin";
                    return renderTile({
                      key: `fin-${ch}`,
                      label: ch.toUpperCase(),
                      sound,
                      stats: roleMatrix.roleStatsMap.get(letter),
                      titlePrefix: `${ch.toUpperCase()} [${tag}·${sound}]`,
                      dataAttrs: {
                        "data-role-slot": `final:${ch}`,
                        "data-slot-code-point": encodeShuangpinSlotCodePoint(
                          cp,
                          "final",
                        ),
                      },
                    });
                  })}
                </div>
              ))}
            </div>
          </div>
        ) : (
          rows.map((row) => (
            <div key={row} className={styles.row}>
              {[...row].map((ch) => {
                const letter = keyStatsMap.letters.find(
                  (l) => String.fromCodePoint(l.codePoint) === ch,
                );
                if (letter == null) {
                  return null;
                }
                const keyId =
                  ch === ";" ? "Semicolon" : `Key${ch.toUpperCase()}`;
                const sound = zhKeyLabels?.[keyId]?.join("/");
                return renderTile({
                  key: ch,
                  label: ch.toUpperCase(),
                  sound,
                  stats: keyStatsMap.get(letter),
                  titlePrefix: ch.toUpperCase(),
                  dataAttrs: { "data-mastery-tile": ch.toUpperCase() },
                });
              })}
            </div>
          ))
        )}

        <div className={styles.legend}>
          <span className={styles.legendItem}>
            <i
              className={styles.swatch}
              data-mastery-legend="weak"
              style={{ backgroundColor: String(confidenceColor(0)) }}
            />
            <FormattedMessage
              id="profile.mastery.legend.weak"
              defaultMessage="Below target"
            />
          </span>
          <span className={styles.legendItem}>
            <i
              className={styles.swatch}
              data-mastery-legend="mid"
              style={{ backgroundColor: String(confidenceColor(0.72)) }}
            />
            <FormattedMessage
              id="profile.mastery.legend.mid"
              defaultMessage="Learning"
            />
          </span>
          <span className={styles.legendItem}>
            <i
              className={styles.swatch}
              data-mastery-legend="done"
              style={{ backgroundColor: String(confidenceColor(1)) }}
            />
            <FormattedMessage
              id="profile.mastery.legend.done"
              defaultMessage="Target reached"
            />
          </span>
          <span className={styles.legendItem}>
            <i
              className={clsx(styles.swatch, styles.swatchNone)}
              data-mastery-legend="none"
            />
            <FormattedMessage
              id="profile.mastery.legend.none"
              defaultMessage="No data"
            />
          </span>
        </div>
      </div>

      <Explainer>
        <Para>
          <FormattedMessage
            id="profile.mastery.description"
            defaultMessage="Each key background color matches the practice indicator from red (slow) to green (target reached). Uncalibrated keys have no background color."
          />
        </Para>
      </Explainer>
    </Figure>
  );
}
