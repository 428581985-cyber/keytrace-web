import {
  CodeLesson,
  type GuidedLesson,
  type Lesson,
  lessonProps,
  LessonType,
  MarkdownLesson,
  NumbersLesson,
} from "@keybr/lesson";
import { LessonLoader } from "@keybr/lesson-loader";
import { useSettings } from "@keybr/settings";
import { type ReactNode, useEffect } from "react";
import { CodeLessonSettings } from "./lesson/CodeLessonSettings.tsx";
import { GuidedLessonSettings } from "./lesson/GuidedLessonSettings.tsx";
import { LessonPreview } from "./lesson/LessonPreview.tsx";
import { MarkdownLessonSettings } from "./lesson/MarkdownLessonSettings.tsx";
import { NumbersLessonSettings } from "./lesson/NumbersLessonSettings.tsx";

const SUPPORTED_LESSON_TYPES = [
  LessonType.GUIDED,
  LessonType.NUMBERS,
  LessonType.CODE,
  LessonType.MARKDOWN,
] as const;

function renderLessonSettings(lesson: Lesson): ReactNode {
  if (lesson instanceof NumbersLesson) {
    return <NumbersLessonSettings lesson={lesson} />;
  }
  if (lesson instanceof CodeLesson) {
    return <CodeLessonSettings lesson={lesson} />;
  }
  if (lesson instanceof MarkdownLesson) {
    return <MarkdownLessonSettings lesson={lesson} />;
  }
  return <GuidedLessonSettings lesson={lesson as GuidedLesson} />;
}

export function LessonSettings(): ReactNode {
  const { settings, updateSettings } = useSettings();
  const currentType = settings.get(lessonProps.type);
  const isSupported = SUPPORTED_LESSON_TYPES.includes(
    currentType as (typeof SUPPORTED_LESSON_TYPES)[number],
  );

  // 若老配置中残留了已下线的课程类型（自定义文本/书籍/常用词），自动规范回标准练习。
  useEffect(() => {
    if (!isSupported) {
      updateSettings(
        settings
          .set(lessonProps.type, LessonType.GUIDED)
          .set(lessonProps.lastTextType, LessonType.GUIDED),
      );
    }
  }, [isSupported, settings, updateSettings]);

  if (!isSupported) {
    return null;
  }

  return (
    <LessonLoader>
      {(lesson) => (
        <>
          {renderLessonSettings(lesson)}
          <LessonPreview lesson={lesson} />
        </>
      )}
    </LessonLoader>
  );
}
