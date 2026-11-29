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
import { Tab, TabList } from "@keybr/widget";
import { type ReactNode, useEffect } from "react";
import { useIntl } from "react-intl";
import { CodeLessonSettings } from "./lesson/CodeLessonSettings.tsx";
import { CustomTextLessonSettings } from "./lesson/CustomTextLessonSettings.tsx";
import { DailyGoalSettings } from "./lesson/DailyGoalSettings.tsx";
import { GuidedLessonSettings } from "./lesson/GuidedLessonSettings.tsx";
import { LessonPreview } from "./lesson/LessonPreview.tsx";
import { NumbersLessonSettings } from "./lesson/NumbersLessonSettings.tsx";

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
  const rawIndex = SUPPORTED_LESSON_TYPES.indexOf(
    currentType as (typeof SUPPORTED_LESSON_TYPES)[number],
  );
  const selectedIndex = rawIndex >= 0 ? rawIndex : 0;

  // 若老配置中残留了暂未开放的课程类型（书籍/常用词），自动规范回引导课程。
  useEffect(() => {
    if (rawIndex < 0) {
      updateSettings(settings.set(lessonProps.type, LessonType.GUIDED));
    }
  }, [rawIndex, settings, updateSettings]);

  const tabBody = (
    <LessonLoader>
      {(lesson) => (
        <>
          {renderLessonSettings(lesson)}
          <LessonPreview lesson={lesson} />
          <DailyGoalSettings />
        </>
      )}
    </LessonLoader>
  );

  return (
    <TabList
      selectedIndex={selectedIndex}
      onSelect={(index) => {
        const nextType = SUPPORTED_LESSON_TYPES[index] ?? LessonType.GUIDED;
        let nextSettings = settings.set(lessonProps.type, nextType);
        if (isTextLessonType(nextType)) {
          nextSettings = nextSettings.set(lessonProps.lastTextType, nextType);
        }
        updateSettings(nextSettings);
      }}
    >
      <Tab
        label={formatMessage({
          id: "t_Guided_lessons",
          defaultMessage: "Guided lessons",
        })}
      >
        {tabBody}
      </Tab>
      <Tab
        label={formatMessage({
          id: "t_Numbers",
          defaultMessage: "Numbers",
        })}
      >
        {tabBody}
      </Tab>
      <Tab
        label={formatMessage({
          id: "t_Code",
          defaultMessage: "Code",
        })}
      >
        {tabBody}
      </Tab>
      <Tab
        label={formatMessage({
          id: "t_Custom_text",
          defaultMessage: "Custom text",
        })}
      >
        {tabBody}
      </Tab>
    </TabList>
  );
}
