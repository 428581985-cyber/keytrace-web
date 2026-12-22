import { type KeyId } from "@keybr/keyboard";
import { type Result } from "@keybr/result";
import { type LineList } from "@keybr/textinput";
import { addKey, deleteKey, emulateLayout } from "@keybr/textinput-events";
import { makeSoundPlayer } from "@keybr/textinput-sounds";
import {
  useDocumentEvent,
  useHotkeys,
  useTimeout,
  useWindowEvent,
} from "@keybr/widget";
import { memo, type ReactNode, useMemo, useState } from "react";
import { Presenter } from "./Presenter.tsx";
import {
  type LastLesson,
  LessonState,
  makeLastLesson,
  type Progress,
} from "./state/index.ts";
import { ZhAutoDetector, type ZhSuggestion } from "./zh-auto-detect.ts";

export const Controller = memo(function Controller({
  progress,
  revision = 0,
  onResult,
}: {
  readonly progress: Progress;
  readonly revision?: number;
  readonly onResult: (result: Result) => void;
}): ReactNode {
  const {
    state,
    zhSuggestion,
    handleClearZhSuggestion,
    handleResetLesson,
    handleSkipLesson,
    handleKeyDown,
    handleKeyUp,
    handleInput,
  } = useLessonState(progress, revision, onResult);
  useHotkeys({
    ["Ctrl+ArrowLeft"]: handleResetLesson,
    ["Ctrl+ArrowRight"]: handleSkipLesson,
    ["Escape"]: handleResetLesson,
  });
  useWindowEvent("focus", handleResetLesson);
  useWindowEvent("blur", handleResetLesson);
  useDocumentEvent("visibilitychange", handleResetLesson);
  return (
    <Presenter
      state={state}
      lines={state.lines}
      depressedKeys={state.depressedKeys}
      zhSuggestion={zhSuggestion}
      onClearZhSuggestion={handleClearZhSuggestion}
      onResetLesson={handleResetLesson}
      onSkipLesson={handleSkipLesson}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onInput={handleInput}
    />
  );
});

function useLessonState(
  progress: Progress,
  revision: number,
  onResult: (result: Result) => void,
) {
  const timeout = useTimeout();
  const [zhDetector] = useState(() => new ZhAutoDetector());
  const [zhSuggestion, setZhSuggestion] = useState<ZhSuggestion | null>(null);
  const [applied, setApplied] = useState({ progress, revision, onResult });
  const [isMidLesson, setIsMidLesson] = useState(false);
  const [key, setKey] = useState(0); // Creates new LessonState instances.
  const [, setLines] = useState<LineList>({ text: "", lines: [] }); // Forces UI update.
  const [, setDepressedKeys] = useState<readonly KeyId[]>([]); // Forces UI update.
  const [lastLessonState, setLastLessonState] = useState<{
    readonly progress: Progress;
    readonly revision: number;
    readonly value: LastLesson | null;
  }>({ progress, revision, value: null });

  // 正在打字中途（已输入字符且未完成当前轮）收到后台 KeyTrace 同步更新时，
  // 不打断当前轮也不换词；等本轮打完、跳过或重置后再应用最新进度与回调。
  const sameLesson = applied.progress.lesson === progress.lesson;
  if (
    (applied.progress !== progress ||
      applied.revision !== revision ||
      applied.onResult !== onResult) &&
    (!isMidLesson || !sameLesson)
  ) {
    setApplied({ progress, revision, onResult });
    if (!sameLesson && isMidLesson) {
      setIsMidLesson(false);
    }
  }

  const activeProgress = applied.progress;
  const activeRevision = applied.revision;
  const activeOnResult = applied.onResult;
  const keyboard = activeProgress.lesson.keyboard;
  const lastLesson =
    lastLessonState.progress === activeProgress &&
    lastLessonState.revision === activeRevision
      ? lastLessonState.value
      : null;

  const handlers = useMemo(() => {
    // New lesson.
    const state = new LessonState(activeProgress, (result, textInput) => {
      setIsMidLesson(false);
      setKey(key + 1);
      setLastLessonState({
        progress: activeProgress,
        revision: activeRevision,
        value: makeLastLesson(result, textInput.steps),
      });
      activeOnResult(result);
    });
    state.lastLesson = lastLesson;
    const handleResetLesson = () => {
      setIsMidLesson(false);
      state.resetLesson();
      setLines(state.lines);
      setDepressedKeys((state.depressedKeys = []));
      timeout.cancel();
    };
    const handleSkipLesson = () => {
      setIsMidLesson(false);
      state.skipLesson();
      setLines(state.lines);
      setDepressedKeys((state.depressedKeys = []));
      timeout.cancel();
    };
    const playSounds = makeSoundPlayer(state.settings);
    const { onKeyDown, onKeyUp, onInput } = emulateLayout(
      state.settings,
      keyboard,
      {
        onKeyDown: (event) => {
          setDepressedKeys(
            (state.depressedKeys = addKey(state.depressedKeys, event.code)),
          );
        },
        onKeyUp: (event) => {
          setDepressedKeys(
            (state.depressedKeys = deleteKey(state.depressedKeys, event.code)),
          );
        },
        onInput: (event) => {
          state.lastLesson = null;
          const prevChars = state.textInput.chars;
          const prevPos = state.textInput.pos;
          const feedback = state.onInput(event);
          if (event.codePoint != null && prevPos < prevChars.length) {
            const detected = zhDetector.observeMismatch({
              layout: keyboard.layout,
              chars: prevChars,
              pos: prevPos,
              typedCodePoint: event.codePoint,
              settings: state.settings,
            });
            if (detected != null) {
              setZhSuggestion(detected);
            }
          }
          setIsMidLesson(
            state.textInput.steps.length > 0 && !state.textInput.completed,
          );
          setLines(state.lines);
          playSounds(feedback);
          timeout.schedule(handleResetLesson, 10000);
        },
      },
    );
    const handleClearZhSuggestion = () => {
      zhDetector.reset();
      setZhSuggestion(null);
    };
    return {
      state,
      handleClearZhSuggestion,
      handleResetLesson,
      handleSkipLesson,
      handleKeyDown: onKeyDown,
      handleKeyUp: onKeyUp,
      handleInput: onInput,
    };
  }, [
    activeProgress,
    activeRevision,
    activeOnResult,
    keyboard,
    timeout,
    key,
    lastLesson,
    zhDetector,
  ]);
  return { ...handlers, zhSuggestion };
}
