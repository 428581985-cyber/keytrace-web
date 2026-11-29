import { KeyDetailsChart } from "@keybr/chart";
import { useIntlNumbers } from "@keybr/intl";
import { type ZhSpRole } from "@keybr/keyboard";
import { LearningRate, type LessonKey } from "@keybr/lesson";
import { Key, KeyDetails, useFormatter, useTarget } from "@keybr/lesson-ui";
import { type KeyStats, summarizeKeySamples, timeToSpeed } from "@keybr/result";
import { Box } from "@keybr/widget";
import { clsx } from "clsx";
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
  activeRole,
  activeRoleSound,
}: {
  readonly lessonKey: LessonKey;
  readonly keyStats: KeyStats;
  readonly allUnlockedMode?: boolean;
  readonly shuangpinRoleSplit?: ShuangpinRoleSplit | null;
  readonly activeRole?: ZhSpRole | null;
  readonly activeRoleSound?: string | null;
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
    const isActive = activeRole === role;
    return (
      <div
        className={clsx(styles.roleCard, isActive && styles.roleCardActive)}
        data-role={role}
        data-active={isActive ? "true" : undefined}
      >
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
        {activeRole != null && activeRoleSound != null && (
          <span
            className={styles.activeRoleBadge}
            data-active-role={activeRole}
          >
            {isZh
              ? activeRole === "initial"
                ? "声母"
                : "韵母"
              : activeRole === "initial"
                ? "Initial"
                : "Final"}{" "}
            · {activeRoleSound}
          </span>
        )}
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
