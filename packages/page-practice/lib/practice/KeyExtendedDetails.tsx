import { KeyDetailsChart } from "@keybr/chart";
import { type ZhSpRole } from "@keybr/keyboard";
import { LearningRate, type LessonKey } from "@keybr/lesson";
import { Key, KeyDetails, useTarget } from "@keybr/lesson-ui";
import { type KeyStats } from "@keybr/result";
import { Box } from "@keybr/widget";
import { type ReactNode } from "react";
import { useIntl } from "react-intl";
import * as styles from "./KeyExtendedDetails.module.less";
import { LearningRateDescription } from "./LearningRateDescription.tsx";

export function KeyExtendedDetails({
  lessonKey,
  keyStats,
  allUnlockedMode = false,
  activeRole,
  activeRoleSound,
}: {
  readonly lessonKey: LessonKey;
  readonly keyStats: KeyStats;
  readonly allUnlockedMode?: boolean;
  readonly activeRole?: ZhSpRole | null;
  readonly activeRoleSound?: string | null;
}): ReactNode {
  const { locale } = useIntl();
  const target = useTarget();
  const learningRate = LearningRate.from(keyStats.samples, target);
  const isZh = locale.startsWith("zh");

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
