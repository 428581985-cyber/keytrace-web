import { KeyDetailsChart } from "@keybr/chart";
import { useIntlNumbers } from "@keybr/intl";
import { LearningRate, type LessonKey } from "@keybr/lesson";
import { Key, KeyDetails, useFormatter, useTarget } from "@keybr/lesson-ui";
import { type KeyStats, summarizeKeySamples, timeToSpeed } from "@keybr/result";
import { Box } from "@keybr/widget";
import { type ReactNode } from "react";
import { useIntl } from "react-intl";
import * as styles from "./KeyExtendedDetails.module.less";
import { LearningRateDescription } from "./LearningRateDescription.tsx";

export type ShuangpinRoleSplitEntry = {
  readonly soundLabel: string;
  readonly stats: KeyStats;
};

export type ShuangpinRoleSplit = {
  readonly initial: ShuangpinRoleSplitEntry | null;
  readonly final: ShuangpinRoleSplitEntry | null;
};

export function KeyExtendedDetails({
  lessonKey,
  keyStats,
  allUnlockedMode = false,
  shuangpinRoleSplit,
}: {
  readonly lessonKey: LessonKey;
  readonly keyStats: KeyStats;
  readonly allUnlockedMode?: boolean;
  readonly shuangpinRoleSplit?: ShuangpinRoleSplit | null;
}): ReactNode {
  const { locale } = useIntl();
  const { formatSpeed } = useFormatter();
  const { formatInteger, formatPercents } = useIntlNumbers();
  const target = useTarget();
  const learningRate = LearningRate.from(keyStats.samples, target);
  const isZh = locale.startsWith("zh");

  const renderRoleCard = (
    role: "initial" | "final",
    entry: ShuangpinRoleSplitEntry | null,
  ) => {
    if (entry == null) {
      return null;
    }
    const { totalHits, accuracy } = summarizeKeySamples(entry.stats);
    const speedStr =
      entry.stats.timeToType != null && entry.stats.timeToType > 0
        ? formatSpeed(timeToSpeed(entry.stats.timeToType))
        : "—";
    const accStr = totalHits > 0 ? formatPercents(accuracy) : "—";
    const roleName = isZh
      ? role === "initial"
        ? "声母"
        : "韵母"
      : role === "initial"
        ? "Initial"
        : "Final";
    return (
      <div className={styles.roleCard} data-role={role}>
        <div className={styles.roleTitle}>
          {roleName} ({entry.soundLabel})
        </div>
        <div className={styles.roleMetrics}>
          {speedStr} · {accStr}
          {totalHits > 0
            ? ` (${formatInteger(totalHits)}${isZh ? "击" : ""})`
            : ""}
        </div>
      </div>
    );
  };

  return (
    <div className={styles.root}>
      <Box alignItems="center" justifyContent="center">
        <Key lessonKey={lessonKey} size="large" />
        <KeyDetails lessonKey={lessonKey} />
      </Box>
      {shuangpinRoleSplit != null && (
        <div className={styles.roleSplit} data-shuangpin-role-split="true">
          {renderRoleCard("initial", shuangpinRoleSplit.initial)}
          {renderRoleCard("final", shuangpinRoleSplit.final)}
        </div>
      )}
      <LearningRateDescription
        lessonKey={lessonKey}
        learningRate={learningRate}
        allUnlockedMode={allUnlockedMode}
      />
      <KeyDetailsChart
        lessonKey={lessonKey}
        learningRate={learningRate}
        width="50rem"
        height="15rem"
      />
    </div>
  );
}
