import { catchError } from "@keybr/debug";
import { KeyboardProvider } from "@keybr/keyboard";
import { schedule } from "@keybr/lang";
import {
  type Lesson,
  resolveEffectiveKeyboardOptions,
  resolvePracticeMode,
} from "@keybr/lesson";
import { LessonLoader } from "@keybr/lesson-loader";
import { LoadingProgress, PageDataContext } from "@keybr/pages-shared";
import {
  hasKeyTraceResults,
  type Result,
  TextType,
  useResults,
} from "@keybr/result";
import { useSettings } from "@keybr/settings";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Controller } from "./Controller.tsx";
import { displayEvent, Progress } from "./state/index.ts";

const TELEMETRY_ENDPOINT = "https://keytrace.me/api/t";

function sendHostedLessonBeacon(result: Result): void {
  try {
    if (
      typeof window === "undefined" ||
      window.location.hostname.toLowerCase() !== "app.keytrace.me"
    ) {
      return;
    }
    if (window.location.search.includes("notrack=1")) {
      window.localStorage.setItem("kt_notrack", "1");
      return;
    }
    if (window.localStorage.getItem("kt_notrack") === "1") return;
    let anonId = window.localStorage.getItem("kt_anon_id");
    if (!anonId || !/^[a-zA-Z0-9_-]{8,36}$/.test(anonId)) {
      const rand =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
          : `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      anonId = `u_${rand}`;
      window.localStorage.setItem("kt_anon_id", anonId);
    }
    const mode =
      result.textType === TextType.CODE
        ? "code"
        : result.textType === TextType.NUMBERS
          ? "numbers"
          : result.layout.language.id.startsWith("zh")
            ? "zh"
            : result.layout.language.id === "en"
              ? "en"
              : "other";
    const payload = JSON.stringify({
      anon_id: anonId,
      host: "app.keytrace.me",
      event: "lesson_complete",
      mode,
      duration_sec: Math.max(1, Math.min(3600, Math.round(result.time / 1000))),
    });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon(
        TELEMETRY_ENDPOINT,
        new Blob([payload], { type: "text/plain" }),
      );
    }
  } catch {
    // Best-effort anonymous telemetry on hosted demo only
  }
}

export function PracticeScreen() {
  const { settings } = useSettings();
  const effectiveOptions = useMemo(
    () => resolveEffectiveKeyboardOptions(settings),
    [settings],
  );
  return (
    <KeyboardProvider options={effectiveOptions}>
      <LessonLoader>
        {(lesson) => <ProgressUpdater lesson={lesson} />}
      </LessonLoader>
    </KeyboardProvider>
  );
}

function ProgressUpdater({ lesson }: { readonly lesson: Lesson }) {
  const { results, appendResults } = useResults();
  const pageData = useContext(PageDataContext);
  const practiceMode = resolvePracticeMode({
    settings: lesson.settings,
    keytraceAvailable: pageData?.keytraceAvailable,
    hasKeyTraceData: hasKeyTraceResults(results),
  });
  const isStandalone = practiceMode === "standalone";
  const effectiveResults = useMemo(
    () =>
      isStandalone
        ? results.filter((result) => result.textType !== TextType.KEYTRACE)
        : results,
    [isStandalone, results],
  );
  const [progress, revision, { total, current }, markLocalAppend] = useProgress(
    lesson,
    effectiveResults,
  );
  const handleResult = useCallback(
    (result: Result) => {
      if (progress != null && result.validate()) {
        progress.append(result, displayEvent);
        markLocalAppend(progress);
        appendResults([result]);
        sendHostedLessonBeacon(result);
      }
    },
    [progress, markLocalAppend, appendResults],
  );
  if (progress == null) {
    return <LoadingProgress total={total} current={current} />;
  } else {
    return (
      <Controller
        progress={progress}
        revision={revision}
        onResult={handleResult}
      />
    );
  }
}

function useProgress(lesson: Lesson, results: readonly Result[]) {
  const [committed, setCommitted] = useState<{
    readonly progress: Progress | null;
    readonly revision: number;
  }>({ progress: null, revision: 0 });
  const [loading, setLoading] = useState({ total: 0, current: 0 });
  const activeProgressRef = useRef<Progress | null>(null);
  const committedVersionRef = useRef<number>(-1);

  const markLocalAppend = useCallback((progress: Progress) => {
    if (activeProgressRef.current === progress) {
      committedVersionRef.current = progress.version;
    }
  }, []);

  useEffect(() => {
    // Populating the progress object can take a long time, so we do this
    // asynchronously, interleaved with the browser event loop to avoid
    // freezing of the UI.
    const controller = new AbortController();
    const { signal } = controller;
    const filteredResults = lesson.filter(results);
    const activeProgress = activeProgressRef.current;
    const canReuse =
      activeProgress != null &&
      activeProgress.lesson === lesson &&
      activeProgress.isAppendOnlyExtension(filteredResults);
    const nextProgress = canReuse
      ? activeProgress
      : new Progress(lesson.settings, lesson);
    schedule(nextProgress.seedAsync(filteredResults, setLoading), {
      signal,
    })
      .then(() => {
        if (!signal.aborted) {
          const isNewProgress = activeProgressRef.current !== nextProgress;
          const versionChanged =
            isNewProgress ||
            nextProgress.version !== committedVersionRef.current;
          activeProgressRef.current = nextProgress;
          if (versionChanged) {
            committedVersionRef.current = nextProgress.version;
            setCommitted((prev) => ({
              progress: nextProgress,
              revision: prev.revision + 1,
            }));
          }
        }
      })
      .catch(catchError);
    return () => {
      controller.abort();
    };
  }, [lesson, results]);
  return [
    committed.progress,
    committed.revision,
    loading,
    markLocalAppend,
  ] as const;
}
