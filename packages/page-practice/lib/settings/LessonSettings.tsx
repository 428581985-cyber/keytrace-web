import {
  CodeLesson,
  CustomTextLesson,
  type GuidedLesson,
  isTextLessonType,
  type Lesson,
  lessonProps,
  LessonType,
  NumbersLesson,
} from "@keybr/lesson";
import { LessonLoader } from "@keybr/lesson-loader";
import { useSettings } from "@keybr/settings";
import { clsx } from "clsx";
import { type ReactNode, useEffect } from "react";
import { useIntl } from "react-intl";
import { CodeLessonSettings } from "./lesson/CodeLessonSettings.tsx";
import { CustomTextLessonSettings } from "./lesson/CustomTextLessonSettings.tsx";
import { GuidedLessonSettings } from "./lesson/GuidedLessonSettings.tsx";
import { LessonPreview } from "./lesson/LessonPreview.tsx";
import { NumbersLessonSettings } from "./lesson/NumbersLessonSettings.tsx";
import * as styles from "./LessonSettings.module.less";

const SUPPORTED_LESSON_TYPES = [
  LessonType.GUIDED,
  LessonType.NUMBERS,
  LessonType.CODE,
  LessonType.CUSTOM,
] as const;

function renderLessonSettings(lesson: Lesson): ReactNode {
  if (lesson instanceof CustomTextLesson) {
    return <CustomTextLessonSettings lesson={lesson} />;
  }
  if (lesson instanceof NumbersLesson) {
    return <NumbersLessonSettings lesson={lesson} />;
  }
  if (lesson instanceof CodeLesson) {
    return <CodeLessonSettings lesson={lesson} />;
  }
  return <GuidedLessonSettings lesson={lesson as GuidedLesson} />;
}

export function LessonSettings(): ReactNode {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const currentType = settings.get(lessonProps.type);
  const isSupported = SUPPORTED_LESSON_TYPES.includes(
    currentType as (typeof SUPPORTED_LESSON_TYPES)[number],
  );
  const activeType = isSupported ? currentType : LessonType.GUIDED;

  // 若老配置中残留了暂未开放的课程类型（书籍/常用词），自动规范回引导课程。
  useEffect(() => {
    if (!isSupported) {
      updateSettings(settings.set(lessonProps.type, LessonType.GUIDED));
    }
  }, [isSupported, settings, updateSettings]);

  const modeLabels: ReadonlyMap<LessonType, string> = new Map([
    [
      LessonType.GUIDED,
      formatMessage({
        id: "t_Guided_lessons",
        defaultMessage: "Guided lessons",
      }),
    ],
    [
      LessonType.NUMBERS,
      formatMessage({
        id: "t_Numbers",
        defaultMessage: "Numbers",
      }),
    ],
    [
      LessonType.CODE,
      formatMessage({
        id: "t_Code",
        defaultMessage: "Code",
      }),
    ],
    [
      LessonType.CUSTOM,
      formatMessage({
        id: "t_Custom_text",
        defaultMessage: "Custom text",
      }),
    ],
  ]);

  return (
    <>
      <div className={styles.modeBar}>
        <div
          className={styles.modeSwitcher}
          role="group"
          data-testid="lesson-mode-switcher"
        >
          {SUPPORTED_LESSON_TYPES.map((type) => {
            const isActive = type === activeType;
            return (
              <button
                key={type.id}
                type="button"
                data-lesson-type={type.id}
                className={clsx(
                  styles.modeButton,
                  isActive && styles.modeButtonActive,
                )}
                aria-pressed={isActive}
                onClick={() => {
                  let nextSettings = settings.set(lessonProps.type, type);
                  if (isTextLessonType(type)) {
                    nextSettings = nextSettings.set(
                      lessonProps.lastTextType,
                      type,
                    );
                  }
                  updateSettings(nextSettings);
                }}
              >
                {modeLabels.get(type)}
              </button>
            );
          })}
        </div>
      </div>
      <LessonLoader>
        {(lesson) => (
          <>
            {renderLessonSettings(lesson)}
            <LessonPreview lesson={lesson} />
          </>
        )}
      </LessonLoader>
    </>
  );
}
