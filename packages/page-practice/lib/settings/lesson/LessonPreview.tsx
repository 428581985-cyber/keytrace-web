import { getZhSchemeFromLayout, isZhLayout } from "@keybr/keyboard";
import {
  GuidedLesson,
  type Lesson,
  resolvePracticeMode,
  toLessonTextDisplaySettings,
  toLessonTextInputSettings,
} from "@keybr/lesson";
import { CurrentKeyRow, KeySetRow } from "@keybr/lesson-ui";
import { PageDataContext } from "@keybr/pages-shared";
import { LCG } from "@keybr/rand";
import {
  hasKeyTraceResults,
  makeKeyStatsMap,
  TextType,
  useResults,
} from "@keybr/result";
import { useSettings } from "@keybr/settings";
import { TextInput } from "@keybr/textinput";
import { StaticText } from "@keybr/textinput-ui";
import { FieldSet } from "@keybr/widget";
import { type ReactNode, useContext, useMemo } from "react";
import { useIntl } from "react-intl";
import {
  getLessonModeCategory,
  isResultAcceptedForKeyStats,
} from "../../practice/state/progress.ts";
import * as styles from "./LessonPreview.module.less";

export function LessonPreview({
  lesson,
}: {
  readonly lesson: Lesson;
}): ReactNode {
  const { formatMessage } = useIntl();
  const { settings } = useSettings();
  const { results } = useResults();
  const pageData = useContext(PageDataContext);
  const layout = lesson.keyboard.layout;
  const zh = isZhLayout(layout);
  const scheme = getZhSchemeFromLayout(layout) ?? "zh-sp";
  const lessonCategory = getLessonModeCategory(lesson);
  const isAsciiOnly = lessonCategory !== "text";
  const practiceMode = resolvePracticeMode({
    settings,
    keytraceAvailable: pageData?.keytraceAvailable,
    hasKeyTraceData: hasKeyTraceResults(results),
  });
  const isKeytraceMode = lesson instanceof GuidedLesson && lesson.unlockAllKeys;
  const shuangpinRoleState =
    lesson instanceof GuidedLesson ? lesson.shuangpinRoleState : null;
  const { lessonKeys, textInput } = useMemo(() => {
    const effectiveResults =
      practiceMode === "standalone"
        ? results.filter((result) => result.textType !== TextType.KEYTRACE)
        : results;
    const filteredResults = lesson
      .filter(effectiveResults)
      .filter(
        (result) =>
          result.layout.xid === layout.xid &&
          isResultAcceptedForKeyStats(lessonCategory, result.textType),
      );
    const lessonKeys = lesson.update(
      makeKeyStatsMap(lesson.letters, filteredResults),
      { persistFocus: false },
    );
    const textInput = new TextInput(
      lesson.generate(lessonKeys, LCG(123)),
      toLessonTextInputSettings(settings),
    );
    return { lessonKeys, textInput };
  }, [settings, lesson, results, layout.xid, lessonCategory, practiceMode]);
  const focusedKey = lessonKeys.findFocusedKey();
  const focusedRole =
    shuangpinRoleState?.focusedRole != null &&
    focusedKey != null &&
    focusedKey.letter.codePoint ===
      shuangpinRoleState.focusedRole.asciiCodePoint
      ? shuangpinRoleState.focusedRole
      : null;
  return (
    <FieldSet
      legend={formatMessage({
        id: "t_Lesson_preview:",
        defaultMessage: "Practice preview",
      })}
    >
      <div className={styles.root}>
        {shuangpinRoleState != null ? (
          <div data-shuangpin-dual-keyset="true">
            <KeySetRow
              lessonKeys={shuangpinRoleState.initialLessonKeys}
              label={formatMessage({
                id: "t_Shuangpin_initial_keys",
                defaultMessage: "Initial keys",
              })}
              dataRole="initial"
            />
            <KeySetRow
              lessonKeys={shuangpinRoleState.finalLessonKeys}
              label={formatMessage({
                id: "t_Shuangpin_final_keys",
                defaultMessage: "Final keys",
              })}
              dataRole="final"
            />
          </div>
        ) : (
          <KeySetRow lessonKeys={lessonKeys} />
        )}
        {!isAsciiOnly && (
          <CurrentKeyRow
            lessonKeys={lessonKeys}
            allUnlockedMode={isKeytraceMode}
            focusedKeyOverride={focusedRole?.lessonKey ?? null}
          />
        )}
        <div className={styles.text}>
          <StaticText
            settings={toLessonTextDisplaySettings(settings)}
            lines={textInput.lines}
            zh={zh}
            scheme={zh ? scheme : undefined}
          />
        </div>
      </div>
    </FieldSet>
  );
}
