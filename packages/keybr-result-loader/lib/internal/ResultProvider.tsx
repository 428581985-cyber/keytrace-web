import { lessonProps } from "@keybr/lesson";
import { PageDataContext } from "@keybr/pages-shared";
import { type Result, ResultContext } from "@keybr/result";
import { SettingsContext } from "@keybr/settings";
import {
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  buildBackupPayload,
  hasUserCustomSettings,
  recordDesktopMirrorSuccess,
  requestPersistentStorage,
  writeBoundBackupFolder,
} from "./backup-vault.ts";
import { catchError } from "./debug.tsx";
import { saveDesktopWebBackup } from "./keytrace-bridge.ts";
import { syncKeyTraceResults } from "./keytrace-sync.ts";
import { type ResultStorage } from "./types.ts";

const AUTO_MIRROR_DEBOUNCE_MS = 3000;

export function ResultProvider({
  storage,
  initialResults,
  children,
}: {
  readonly storage: ResultStorage;
  readonly initialResults: readonly Result[];
  readonly children: ReactNode;
}): ReactNode {
  const [results, setResults] = useState(initialResults);
  const pageData = useContext(PageDataContext);
  const settingsContext = useContext(SettingsContext);
  const keytraceAvailable = pageData?.keytraceAvailable ?? false;
  const keytraceMode =
    settingsContext?.settings.get(lessonProps.keytraceMode) ?? "auto";
  const shouldSyncKeyTrace = keytraceAvailable && keytraceMode !== "standalone";

  const appendResults = useCallback(
    (newResults: readonly Result[]) => {
      setResults((prev) => [...prev, ...newResults]);
      storage.append(newResults).catch(catchError);
    },
    [storage],
  );
  const replaceResults = useCallback(
    (newResults: readonly Result[]) => {
      const next = [...newResults];
      setResults(next);
      storage
        .clear()
        .then(() => (next.length > 0 ? storage.append(next) : undefined))
        .catch(catchError);
    },
    [storage],
  );
  const clearResults = useCallback(() => {
    setResults([]);
    storage.clear().catch(catchError);
  }, [storage]);

  // Layer 1: Quietly request persistent browser storage to reduce eviction risk.
  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  const syncedRef = useRef(false);
  const resultsRef = useRef(results);
  useEffect(() => {
    resultsRef.current = results;
  }, [results]);
  useEffect(() => {
    if (!shouldSyncKeyTrace || syncedRef.current) {
      return;
    }
    syncedRef.current = true;
    syncKeyTraceResults(
      resultsRef.current,
      appendResults,
      replaceResults,
    ).catch(() => {});
  }, [shouldSyncKeyTrace, appendResults, replaceResults]);

  // Layers 2 & 3: Debounced silent mirror to local desktop disk (~/.keytrace/web-backup.json)
  // and user-bound File System Access backup folder. Never overwrites with an empty dataset.
  const currentSettings = settingsContext?.settings ?? null;
  const lastMirroredDigestRef = useRef<string | null>(null);
  useEffect(() => {
    if (currentSettings == null) {
      return;
    }
    const hasMeaningfulData =
      results.length > 0 || hasUserCustomSettings(currentSettings);
    if (!hasMeaningfulData) {
      return;
    }
    const settingsJson = JSON.stringify(currentSettings.toJSON());
    const lastTs =
      results.length > 0 ? results[results.length - 1].timeStamp : 0;
    const digest = `${results.length}:${lastTs}:${settingsJson}`;
    if (digest === lastMirroredDigestRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      lastMirroredDigestRef.current = digest;
      const payloadJson = JSON.stringify(
        buildBackupPayload(results, currentSettings),
        null,
        2,
      );
      if (keytraceAvailable) {
        void saveDesktopWebBackup(payloadJson)
          .then((ok) => {
            if (ok) {
              recordDesktopMirrorSuccess();
            }
          })
          .catch(() => {});
      }
      const locale = document.documentElement.lang || "zh";
      void writeBoundBackupFolder(payloadJson, { locale }).catch(() => {});
    }, AUTO_MIRROR_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [results, currentSettings, keytraceAvailable]);

  const value = useMemo(
    () => ({
      results,
      appendResults,
      replaceResults,
      clearResults,
    }),
    [results, appendResults, replaceResults, clearResults],
  );

  return (
    <ResultContext.Provider value={value}>{children}</ResultContext.Provider>
  );
}
