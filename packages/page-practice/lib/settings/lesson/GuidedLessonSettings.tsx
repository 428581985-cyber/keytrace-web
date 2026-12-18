import {
  getZhSchemeFromLayout,
  isZhLanguage,
  isZhQuanpin,
  KeyboardOptions,
  resolveZhScheme,
} from "@keybr/keyboard";
import {
  type GuidedLesson,
  lessonProps,
  resolvePracticeMode,
} from "@keybr/lesson";
import { PageDataContext } from "@keybr/pages-shared";
import { hasKeyTraceResults, ResultContext } from "@keybr/result";
import { useSettings } from "@keybr/settings";
import { FontProp } from "@keybr/textinput-ui";
import { Description, Explainer, FieldSet } from "@keybr/widget";
import { type ReactNode, useContext } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { AlphabetSizeProp } from "./AlphabetSizeProp.tsx";
import { FastWarmupProp } from "./FastWarmupProp.tsx";
import { FuzzyPinyinProp } from "./FuzzyPinyinProp.tsx";
import * as styles from "./GuidedLessonSettings.module.less";
import { KeyboardOrderProp } from "./KeyboardOrderProp.tsx";
import { KeytraceModeProp } from "./KeytraceModeProp.tsx";
import { LessonLengthProp } from "./LessonLengthProp.tsx";
import { NaturalWordsProp } from "./NaturalWordsProp.tsx";
import { RecoverKeysProp } from "./RecoverKeysProp.tsx";
import { RepeatWordsProp } from "./RepeatWordsProp.tsx";
import { TargetSpeedProp } from "./TargetSpeedProp.tsx";
import { TextManglingProp } from "./TextManglingProp.tsx";
import { ZhProp } from "./ZhProp.tsx";
import { ZhSchemeProp } from "./ZhSchemeProp.tsx";

export function GuidedLessonSettings({
  lesson,
}: {
  readonly lesson: GuidedLesson;
}): ReactNode {
  const { formatMessage } = useIntl();
  const { settings } = useSettings();
  const pageData = useContext(PageDataContext);
  const resultContext = useContext(ResultContext);
  const keytraceAvailable = Boolean(pageData?.keytraceAvailable);
  const hasKeyTraceData = hasKeyTraceResults(resultContext?.results ?? []);
  const practiceMode = resolvePracticeMode({
    settings,
    keytraceAvailable,
    hasKeyTraceData,
  });
  const isStandalone = practiceMode === "standalone";
  const showKeytraceModeSelector =
    keytraceAvailable ||
    hasKeyTraceData ||
    settings.get(lessonProps.keytraceMode) !== "auto";
  const options = KeyboardOptions.from(settings);
  const { language } = lesson.model;
  const isZh = isZhLanguage(options.language) || isZhLanguage(language);
  const zhSchemeId =
    getZhSchemeFromLayout(options.layout) ??
    getZhSchemeFromLayout(resolveZhScheme(settings)) ??
    (isZhQuanpin(options.language) || isZhQuanpin(language)
      ? "zh-qp"
      : "zh-sp");
  return (
    <>
      <Explainer>
        <Description>
          <FormattedMessage
            id="lessonType.guided.description"
            defaultMessage="Generate typing lessons with random words using the phonetic rules of your language. The key set is expanded dynamically based on your performance. This mode is for the beginners."
          />
        </Description>
      </Explainer>
      <div
        className={styles.fieldsetGroup}
        data-settings-fieldset="practice-options"
      >
        <FieldSet
          legend={formatMessage({
            id: "t_Lesson_options",
            defaultMessage: "Practice options",
          })}
        >
          {isZh && <ZhSchemeProp />}
          <TargetSpeedProp />
          <FontProp />
          {showKeytraceModeSelector && <KeytraceModeProp />}
          <RecoverKeysProp />
          <FastWarmupProp />
          <KeyboardOrderProp />
          {!isZh && <NaturalWordsProp />}
          <RepeatWordsProp />
          <AlphabetSizeProp />
          <TextManglingProp showCapitals={!isZh} />
          {isZh && <ZhProp />}
          <LessonLengthProp />
        </FieldSet>
      </div>
      {isZh && (
        <div
          className={styles.fieldsetGroup}
          data-settings-fieldset="fuzzy-pinyin"
        >
          <FieldSet
            legend={formatMessage({
              id: "settings.fuzzyPinyin.legend",
              defaultMessage: "Fuzzy pinyin",
            })}
          >
            <FuzzyPinyinProp scheme={zhSchemeId} />
          </FieldSet>
        </div>
      )}
    </>
  );
}
