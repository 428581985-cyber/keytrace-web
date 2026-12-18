import { type LessonKey, type LessonKeys } from "@keybr/lesson";
import { type ClassName, styleTextTruncate } from "@keybr/widget";
import { type ReactNode } from "react";
import { FormattedMessage } from "react-intl";
import { Key } from "./Key.tsx";
import { KeyDetails } from "./KeyDetails.tsx";

export const CurrentKey = ({
  id,
  className,
  lessonKeys,
  allUnlockedMode = false,
  focusedKeyOverride,
  roleBadge,
  progressSlot,
}: {
  id?: string;
  className?: ClassName;
  lessonKeys: LessonKeys;
  allUnlockedMode?: boolean;
  focusedKeyOverride?: LessonKey | null;
  roleBadge?: ReactNode;
  progressSlot?: ReactNode;
}) => {
  const focusedKey = focusedKeyOverride ?? lessonKeys.findFocusedKey();
  const showDetails =
    focusedKey != null &&
    (focusedKey.timeToType != null || progressSlot == null);
  return (
    <span id={id} className={className}>
      {focusedKey != null ? (
        <>
          <Key lessonKey={focusedKey} />
          {roleBadge != null && <> {roleBadge}</>}
          {progressSlot != null && <> {progressSlot}</>}
          {showDetails && (
            <>
              {" "}
              <KeyDetails lessonKey={focusedKey} />
            </>
          )}
        </>
      ) : allUnlockedMode ? (
        <span className={styleTextTruncate}>
          <FormattedMessage
            id="t_All_keys_reached_target"
            defaultMessage="All keys are above target speed."
          />
        </span>
      ) : (
        <span className={styleTextTruncate}>
          <FormattedMessage
            id="t_All_keys_are_unlocked"
            defaultMessage="All keys are unlocked."
          />
        </span>
      )}
    </span>
  );
};
