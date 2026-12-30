import { Language } from "@keybr/keyboard";
import { useSettings } from "@keybr/settings";
import {
  Font,
  type LineList,
  textDisplayProps,
  type TextDisplaySettings,
  TextInput,
  type TextInputSettings,
  toTextDisplaySettings,
} from "@keybr/textinput";
import { clsx } from "clsx";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { TextLines } from "./TextLines.tsx";
import * as styles from "./TypingOptionDemos.module.less";

const START_MS = 250;
const END_MS = 3800;
const CYCLE_MS = 5200;
const TICK_MS = 40;
const MAX_VISIBLE_KEYCAPS = 3;

type DemoStep =
  | {
      readonly kind: "char";
      readonly char: string;
      readonly label?: string;
      readonly weight?: number;
    }
  | {
      readonly kind: "backspace";
      readonly weight?: number;
    };

type KeycapItem = {
  readonly label: string;
  readonly kind: "char" | "backspace" | "space";
};

type DemoScript = {
  readonly text: string;
  readonly options: TextInputSettings;
  readonly steps: readonly DemoStep[];
};

type DemoClockContextValue = {
  readonly elapsedMs: number;
  readonly register: () => () => void;
};

const DemoClockContext = createContext<DemoClockContextValue>({
  elapsedMs: END_MS,
  register: () => () => {},
});

function prefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function TypingDemoClockProvider({
  resetKey,
  children,
}: {
  readonly resetKey: string;
  readonly children: ReactNode;
}): ReactNode {
  const isTest = process.env.NODE_ENV === "test";
  const [activeCount, setActiveCount] = useState(0);
  const [clockState, setClockState] = useState<{
    readonly key: string;
    readonly ms: number;
  }>({ key: resetKey, ms: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  const register = useCallback(() => {
    setActiveCount((count) => count + 1);
    return () => {
      setActiveCount((count) => Math.max(0, count - 1));
    };
  }, []);

  useEffect(() => {
    if (isTest || typeof IntersectionObserver === "undefined") {
      return;
    }
    const element = containerRef.current;
    if (element == null) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry != null) {
          setVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [isTest]);

  useEffect(() => {
    if (isTest || activeCount === 0 || prefersReducedMotion() || !visible) {
      return;
    }

    let startTime = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const next = (now - startTime) % CYCLE_MS;
      setClockState({ key: resetKey, ms: next });
    }, TICK_MS);

    const handleVisibility = () => {
      if (!document.hidden) {
        startTime = Date.now();
        setClockState({ key: resetKey, ms: 0 });
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [activeCount, resetKey, visible, isTest]);

  const elapsedMs =
    isTest || prefersReducedMotion()
      ? END_MS
      : activeCount === 0 || clockState.key !== resetKey
        ? 0
        : clockState.ms;

  const value = useMemo<DemoClockContextValue>(
    () => ({ elapsedMs, register }),
    [elapsedMs, register],
  );

  return (
    <DemoClockContext.Provider value={value}>
      <div ref={containerRef} className={styles.demoGroup}>
        {children}
      </div>
    </DemoClockContext.Provider>
  );
}

function computeStepTimes(steps: readonly DemoStep[]): readonly number[] {
  const count = steps.length;
  if (count === 0) {
    return [];
  }
  if (count === 1) {
    return [START_MS];
  }
  const gaps: number[] = [];
  let totalWeight = 0;
  for (let i = 0; i < count - 1; i++) {
    const weight = steps[i].weight ?? 1;
    gaps.push(weight);
    totalWeight += weight;
  }
  const span = END_MS - START_MS;
  const times: number[] = [START_MS];
  let acc = 0;
  for (let i = 0; i < gaps.length; i++) {
    acc += gaps[i];
    times.push(Math.round(START_MS + (acc / totalWeight) * span));
  }
  times[count - 1] = END_MS;
  return times;
}

export function buildDemoFrame(
  script: DemoScript,
  completedSteps: number,
): {
  readonly lines: LineList;
  readonly keycaps: readonly KeycapItem[];
} {
  const textInput = new TextInput(script.text, script.options);
  const keycaps: KeycapItem[] = [];
  const limit = Math.min(completedSteps, script.steps.length);

  for (let i = 0; i < limit; i++) {
    const step = script.steps[i];
    if (step.kind === "backspace") {
      textInput.clearChar();
      keycaps.push({
        label: "\u232B",
        kind: "backspace",
      });
      continue;
    }

    const codePoint = step.char.codePointAt(0)!;
    textInput.appendChar((i + 1) * 100, codePoint, 100);
    const isSpace = step.char === " ";

    keycaps.push({
      label: step.label ?? (isSpace ? "\u2423" : step.char.toUpperCase()),
      kind: isSpace ? "space" : "char",
    });
  }

  return {
    lines: textInput.lines,
    keycaps,
  };
}

function makeStopOnErrorScript(enabled: boolean): DemoScript {
  const options: TextInputSettings = {
    stopOnError: enabled,
    forgiveErrors: false,
    spaceSkipsWords: false,
  };
  if (enabled) {
    return {
      text: "keytrace",
      options,
      steps: [
        { kind: "char", char: "k" },
        { kind: "char", char: "e" },
        { kind: "char", char: "y" },
        { kind: "char", char: "w", weight: 1.6 },
        { kind: "char", char: "t", weight: 1.2 },
        { kind: "char", char: "r" },
        { kind: "char", char: "a" },
        { kind: "char", char: "c" },
        { kind: "char", char: "e" },
      ],
    };
  }
  return {
    text: "keytrace",
    options,
    steps: [
      { kind: "char", char: "k" },
      { kind: "char", char: "e" },
      { kind: "char", char: "y" },
      { kind: "char", char: "w", weight: 1.5 },
      { kind: "backspace", weight: 1.4 },
      { kind: "char", char: "t", weight: 1.2 },
      { kind: "char", char: "r" },
      { kind: "char", char: "a" },
      { kind: "char", char: "c" },
      { kind: "char", char: "e" },
    ],
  };
}

function makeForgiveErrorsScript(enabled: boolean): DemoScript {
  const options: TextInputSettings = {
    stopOnError: true,
    forgiveErrors: enabled,
    spaceSkipsWords: false,
  };
  if (enabled) {
    return {
      text: "keytrace",
      options,
      steps: [
        { kind: "char", char: "k" },
        { kind: "char", char: "e" },
        { kind: "char", char: "y" },
        { kind: "char", char: "r", weight: 1.2 },
        { kind: "char", char: "a", weight: 1.2 },
        { kind: "char", char: "c", weight: 1.5 },
        { kind: "char", char: "e" },
      ],
    };
  }
  return {
    text: "keytrace",
    options,
    steps: [
      { kind: "char", char: "k" },
      { kind: "char", char: "e" },
      { kind: "char", char: "y" },
      { kind: "char", char: "r", weight: 1.2 },
      { kind: "char", char: "a", weight: 1.5 },
      { kind: "char", char: "t", weight: 1.2 },
      { kind: "char", char: "r" },
      { kind: "char", char: "a" },
      { kind: "char", char: "c" },
      { kind: "char", char: "e" },
    ],
  };
}

function makeSpaceSkipsWordsScript(enabled: boolean): DemoScript {
  const options: TextInputSettings = {
    stopOnError: true,
    forgiveErrors: false,
    spaceSkipsWords: enabled,
  };
  if (enabled) {
    return {
      text: "keytrace go",
      options,
      steps: [
        { kind: "char", char: "k" },
        { kind: "char", char: "e" },
        { kind: "char", char: "y" },
        { kind: "char", char: "t" },
        { kind: "char", char: " ", weight: 1.6 },
        { kind: "char", char: "g" },
        { kind: "char", char: "o" },
      ],
    };
  }
  return {
    text: "keytrace go",
    options,
    steps: [
      { kind: "char", char: "k" },
      { kind: "char", char: "e" },
      { kind: "char", char: "y" },
      { kind: "char", char: "t" },
      { kind: "char", char: " ", weight: 1.5 },
      { kind: "char", char: "r" },
      { kind: "char", char: "a" },
      { kind: "char", char: "c" },
      { kind: "char", char: "e" },
      { kind: "char", char: " " },
      { kind: "char", char: "g" },
      { kind: "char", char: "o" },
    ],
  };
}

const EN_FONTS = Font.select(Language.EN);

function TypingOptionDemo({
  demoId,
  script,
}: {
  readonly demoId: string;
  readonly script: DemoScript;
}): ReactNode {
  const { settings } = useSettings();
  const { elapsedMs, register } = useContext(DemoClockContext);

  useEffect(() => register(), [register]);

  const demoDisplaySettings = useMemo<TextDisplaySettings>(() => {
    const base = toTextDisplaySettings(settings);
    const font = Font.find(EN_FONTS, settings.get(textDisplayProps.font));
    return {
      ...base,
      font,
      language: Language.EN,
      layout: undefined,
    };
  }, [settings]);

  const stepTimes = useMemo(
    () => computeStepTimes(script.steps),
    [script.steps],
  );

  let completedSteps = 0;
  for (let i = 0; i < stepTimes.length; i++) {
    if (elapsedMs >= stepTimes[i]) {
      completedSteps = i + 1;
    } else {
      break;
    }
  }

  const { lines, keycaps } = useMemo(
    () => buildDemoFrame(script, completedSteps),
    [script, completedSteps],
  );

  const isHolding = elapsedMs >= END_MS;
  const startIndex = Math.max(0, keycaps.length - MAX_VISIBLE_KEYCAPS);
  const visibleKeycaps = keycaps.slice(startIndex);

  return (
    <div
      className={styles.demoStrip}
      data-typing-demo={demoId}
      aria-hidden={true}
    >
      <div className={styles.typingColumn}>
        <div className={styles.typingStage}>
          <TextLines
            settings={demoDisplaySettings}
            lines={lines}
            cursor={true}
            focus={true}
            wrap={false}
            size="X0"
          />
        </div>
      </div>
      <div className={styles.divider} />
      <div className={styles.keycapColumn} data-typing-demo-keys="1">
        {visibleKeycaps.map((item, index) => {
          const distFromEnd = visibleKeycaps.length - 1 - index;
          const isLatest = !isHolding && distFromEnd === 0;
          return (
            <span
              key={`${startIndex + index}:${item.label}:${item.kind}`}
              data-keycap-kind={item.kind}
              className={clsx(
                styles.keycap,
                item.kind === "backspace" && styles.keycap_backspace,
                item.kind === "space" && styles.keycap_space,
                distFromEnd === 2 && styles.keycap_older,
                distFromEnd === 1 && styles.keycap_prev,
                isLatest && styles.keycap_latest,
              )}
            >
              {item.kind === "space" ? (
                <span className={styles.spaceSymbol} />
              ) : (
                item.label
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function StopOnErrorDemo({
  enabled,
}: {
  readonly enabled: boolean;
}): ReactNode {
  const script = useMemo(() => makeStopOnErrorScript(enabled), [enabled]);
  return <TypingOptionDemo demoId="stopOnError" script={script} />;
}

export function ForgiveErrorsDemo({
  enabled,
}: {
  readonly enabled: boolean;
}): ReactNode {
  const script = useMemo(() => makeForgiveErrorsScript(enabled), [enabled]);
  return <TypingOptionDemo demoId="forgiveErrors" script={script} />;
}

export function SpaceSkipsWordsDemo({
  enabled,
}: {
  readonly enabled: boolean;
}): ReactNode {
  const script = useMemo(() => makeSpaceSkipsWordsScript(enabled), [enabled]);
  return <TypingOptionDemo demoId="spaceSkipsWords" script={script} />;
}

export const demoScriptsForTesting = {
  makeStopOnErrorScript,
  makeForgiveErrorsScript,
  makeSpaceSkipsWordsScript,
  computeStepTimes,
  START_MS,
  END_MS,
  CYCLE_MS,
} as const;
