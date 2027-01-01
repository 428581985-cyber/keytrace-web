import { useIntlNumbers } from "@keybr/intl";
import {
  decodeShuangpinSlotCodePoint,
  getShuangpinRoleSoundLabel,
} from "@keybr/keyboard";
import { Tasks } from "@keybr/lang";
import {
  CodeLesson,
  estimateRemainingLessons,
  GuidedLesson,
  type LessonKey,
  lessonProps,
  MarkdownLesson,
  NumbersLesson,
  Target,
} from "@keybr/lesson";
import {
  CurrentKeyRow,
  DailyGoalRow,
  GaugeRow,
  KeySetRow,
  names,
  StreakListRow,
  useFormatter,
} from "@keybr/lesson-ui";
import { PageDataContext, Pages } from "@keybr/pages-shared";
import { speedToTime } from "@keybr/result";
import {
  fetchKeyTraceSummary,
  useKeyTraceBridgeAvailable,
} from "@keybr/result-loader";
import { useSettings } from "@keybr/settings";
import { Popup, Portal, useView, type ZoomableProps } from "@keybr/widget";
import { memo, type ReactNode, useContext, useEffect, useState } from "react";
import { useIntl } from "react-intl";
import { views } from "../views.tsx";
import * as styles from "./Indicators.module.less";
import { KeyExtendedDetails } from "./KeyExtendedDetails.tsx";
import { type LessonState } from "./state/index.ts";
import { getEnabledShuangpinFuzzyPairs } from "./zh-auto-detect.ts";

export const Indicators = memo(function Indicators({
  state: {
    lesson,
    keyStatsMap,
    summaryStats,
    lessonKeys,
    streakList,
    dailyGoal,
    lastLesson,
  },
  hidden = false,
  moving = false,
}: {
  readonly state: LessonState;
  readonly hidden?: boolean;
} & ZoomableProps): ReactNode {
  const { formatMessage, locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { settings } = useSettings();
  const pageData = useContext(PageDataContext);
  const keytraceAvailable =
    useKeyTraceBridgeAvailable() || Boolean(pageData?.keytraceAvailable);
  const keytraceMode = settings.get(lessonProps.keytraceMode);
  const showKeytracePill = keytraceAvailable && keytraceMode !== "standalone";
  const { setView } = useView(views);
  const shuangpinRoleState =
    lesson instanceof GuidedLesson ? lesson.shuangpinRoleState : null;
  const focusedKey = lessonKeys.findFocusedKey();
  const focusedRole =
    shuangpinRoleState?.focusedRole != null &&
    focusedKey != null &&
    focusedKey.letter.codePoint ===
      shuangpinRoleState.focusedRole.asciiCodePoint
      ? shuangpinRoleState.focusedRole
      : null;
  const activeKey = focusedRole?.lessonKey ?? focusedKey;
  const fastWarmup = settings.get(lessonProps.guided.fastWarmup);
  const target = new Target(settings, lesson.keyboard.layout);
  const goalTimeToType = speedToTime(target.targetSpeed);
  const keyProgress =
    activeKey == null
      ? null
      : Math.max(0, Math.min(1, activeKey.confidence ?? 0));
  const remainingLessons =
    activeKey != null
      ? estimateRemainingLessons(activeKey.samples, goalTimeToType, {
          currentTimeToType: activeKey.timeToType,
          fastWarmup,
          target,
        })
      : null;
  const showStuckHint =
    lastLesson != null &&
    activeKey != null &&
    (activeKey.confidence ?? 0) < 0.85 &&
    isKeyProgressStalled(activeKey.samples, remainingLessons);
  const initialFuzzyPairs =
    shuangpinRoleState != null
      ? getEnabledShuangpinFuzzyPairs(
          shuangpinRoleState.schemeId,
          "initial",
          shuangpinRoleState.initialLessonKeys,
          settings,
        )
      : undefined;
  const finalFuzzyPairs =
    shuangpinRoleState != null
      ? getEnabledShuangpinFuzzyPairs(
          shuangpinRoleState.schemeId,
          "final",
          shuangpinRoleState.finalLessonKeys,
          settings,
        )
      : undefined;
  const roleBadge =
    focusedRole != null ? (
      <>
        <span
          className={styles.roleBadge}
          data-shuangpin-role={focusedRole.role}
          data-shuangpin-sound={focusedRole.soundLabel}
        >
          {locale.startsWith("zh")
            ? `${focusedRole.role === "initial" ? "声母" : "韵母"} · ${focusedRole.soundLabel}`
            : `${focusedRole.role === "initial" ? "Init" : "Fin"} · ${focusedRole.soundLabel}`}
        </span>
        {focusedRole.fuzzyPartner != null && (
          <span
            className={styles.roleBadge}
            data-shuangpin-fuzzy-partner={focusedRole.fuzzyPartner.key}
            title={focusedRole.fuzzyPartner.pairLabel}
          >
            {isZh
              ? `模糊音绑定 ↔ ${focusedRole.fuzzyPartner.key.toUpperCase()} (${focusedRole.fuzzyPartner.soundLabel})`
              : `Fuzzy pair ↔ ${focusedRole.fuzzyPartner.key.toUpperCase()} (${focusedRole.fuzzyPartner.soundLabel})`}
          </span>
        )}
      </>
    ) : null;

  type State = Readonly<
    | { type: "hidden" }
    | { type: "visible-in"; key: LessonKey; elem: Element }
    | { type: "visible"; key: LessonKey; elem: Element }
    | { type: "visible-out"; key: LessonKey; elem: Element }
  >;
  const [state, setState] = useState<State>({ type: "hidden" });
  useEffect(() => {
    const tasks = new Tasks();
    if (moving || hidden) {
      if (state.type !== "hidden") {
        tasks.delayed(0, () => {
          setState({ type: "hidden" });
        });
      }
      return () => {
        tasks.cancelAll();
      };
    }
    switch (state.type) {
      case "visible-in":
        tasks.delayed(300, () => {
          setState({ ...state, type: "visible" });
        });
        break;
      case "visible-out":
        tasks.delayed(300, () => {
          setState({ type: "hidden" });
        });
        break;
    }
    return () => {
      tasks.cancelAll();
    };
  }, [state, moving, hidden]);
  const getRoleKeyTitle = (key: LessonKey): string | undefined => {
    if (shuangpinRoleState == null) {
      return undefined;
    }
    const decoded = decodeShuangpinSlotCodePoint(key.letter.codePoint);
    if (decoded == null) {
      return undefined;
    }
    const sound = getShuangpinRoleSoundLabel(
      shuangpinRoleState.schemeId,
      decoded.key,
      decoded.role,
    );
    const roleText = isZh
      ? decoded.role === "initial"
        ? "声母"
        : "韵母"
      : decoded.role === "initial"
        ? "Initial"
        : "Final";
    return sound != null
      ? `${decoded.key.toUpperCase()} · ${roleText} ${sound}`
      : `${decoded.key.toUpperCase()} · ${roleText}`;
  };

  const handleKeyHoverIn = (key: LessonKey, elem: Element) => {
    if (!moving && !hidden) {
      setState({ type: "visible-in", key, elem });
    }
  };

  const handleKeyHoverOut = () => {
    switch (state.type) {
      case "visible-in":
        setState({ type: "hidden" });
        break;
      case "visible":
        setState({ ...state, type: "visible-out" });
        break;
    }
  };

  const hoveredDecoded =
    state.type !== "hidden"
      ? decodeShuangpinSlotCodePoint(state.key.letter.codePoint)
      : null;
  const hoveredKeyStats =
    state.type !== "hidden"
      ? hoveredDecoded != null && shuangpinRoleState != null
        ? shuangpinRoleState.roleStatsMap.get(state.key.letter)
        : keyStatsMap.get(state.key.letter)
      : null;
  const hoveredRoleSound =
    hoveredDecoded != null && shuangpinRoleState != null
      ? getShuangpinRoleSoundLabel(
          shuangpinRoleState.schemeId,
          hoveredDecoded.key,
          hoveredDecoded.role,
        )
      : null;

  return (
    <div id={names.indicators} className={styles.indicators}>
      <GaugeRow summaryStats={summaryStats} names={names} />
      {shuangpinRoleState != null ? (
        <div id={names.keySet} data-shuangpin-dual-keyset="true">
          <KeySetRow
            lessonKeys={shuangpinRoleState.initialLessonKeys}
            fuzzyPairs={initialFuzzyPairs}
            label={formatMessage({
              id: "t_Shuangpin_initial_keys",
              defaultMessage: "Initial keys",
            })}
            dataRole="initial"
            getKeyTitle={getRoleKeyTitle}
            onKeyHoverIn={handleKeyHoverIn}
            onKeyHoverOut={handleKeyHoverOut}
          />
          <KeySetRow
            lessonKeys={shuangpinRoleState.finalLessonKeys}
            fuzzyPairs={finalFuzzyPairs}
            label={formatMessage({
              id: "t_Shuangpin_final_keys",
              defaultMessage: "Final keys",
            })}
            dataRole="final"
            getKeyTitle={getRoleKeyTitle}
            onKeyHoverIn={handleKeyHoverIn}
            onKeyHoverOut={handleKeyHoverOut}
          />
        </div>
      ) : (
        <KeySetRow
          lessonKeys={lessonKeys}
          names={names}
          onKeyHoverIn={handleKeyHoverIn}
          onKeyHoverOut={handleKeyHoverOut}
        />
      )}
      {!(
        lesson instanceof CodeLesson ||
        lesson instanceof NumbersLesson ||
        (lesson instanceof MarkdownLesson &&
          !settings.get(lessonProps.markdown.progressive))
      ) && (
        <CurrentKeyRow
          lessonKeys={lessonKeys}
          names={names}
          focusedKeyOverride={focusedRole?.lessonKey ?? null}
          roleBadge={roleBadge}
          progressSlot={
            (lesson instanceof GuidedLesson ||
              lesson instanceof MarkdownLesson) &&
            activeKey != null &&
            keyProgress != null ? (
              <span
                className={styles.progressInline}
                data-key-progress-row="true"
                data-remaining-lessons={remainingLessons ?? ""}
              >
                <span
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(keyProgress * 100)}
                >
                  <span
                    className={styles.progressFill}
                    style={{ inlineSize: `${Math.round(keyProgress * 100)}%` }}
                  />
                </span>
                <span className={styles.progressPercent}>
                  {`${Math.round(keyProgress * 100)}%`}
                </span>
                <span className={styles.progressEta}>
                  {remainingLessons != null
                    ? isZh
                      ? `预计 ${remainingLessons} 轮达标`
                      : `Est. ${remainingLessons} ${remainingLessons === 1 ? "lesson" : "lessons"}`
                    : isZh
                      ? "需要更多样本"
                      : "Need more samples"}
                </span>
                {showStuckHint && (
                  <button
                    type="button"
                    className={styles.stuckHint}
                    onClick={() => {
                      setView("settings");
                    }}
                  >
                    {isZh
                      ? "目标偏高？调低目标速度 →"
                      : "Target too high? Lower target speed →"}
                  </button>
                )}
              </span>
            ) : null
          }
        />
      )}
      <StreakListRow streakList={streakList} names={names} />
      {dailyGoal.goal > 0 && (
        <DailyGoalRow dailyGoal={dailyGoal} names={names} />
      )}
      {showKeytracePill && <KeyTracePracticePill />}
      {!moving &&
        !hidden &&
        hoveredKeyStats != null &&
        (state.type === "visible" || state.type === "visible-out") && (
          <Portal>
            <Popup
              anchor={state.elem}
              onMouseEnter={() => {
                setState({ ...state, type: "visible" });
              }}
              onMouseLeave={() => {
                setState({ ...state, type: "visible-out" });
              }}
            >
              <KeyExtendedDetails
                lessonKey={state.key}
                keyStats={hoveredKeyStats}
                activeRole={hoveredDecoded?.role ?? null}
                activeRoleSound={hoveredRoleSound}
              />
            </Popup>
          </Portal>
        )}
    </div>
  );
});

function medianOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function isKeyProgressStalled(
  samples: readonly { readonly filteredTimeToType: number }[],
  remainingLessons: number | null,
): boolean {
  if (samples.length < 10) {
    return false;
  }
  if (remainingLessons != null && remainingLessons > 40) {
    return true;
  }
  const prev5 = samples
    .slice(-10, -5)
    .map((s) => (s.filteredTimeToType > 0 ? 12000 / s.filteredTimeToType : 0));
  const recent5 = samples
    .slice(-5)
    .map((s) => (s.filteredTimeToType > 0 ? 12000 / s.filteredTimeToType : 0));
  return medianOf(recent5) - medianOf(prev5) < 0.5;
}

type KeyTraceInfo = {
  readonly active: boolean;
  readonly todayKeys: number;
  readonly lastEventTs: number | null;
};

let cachedKeyTraceInfo: KeyTraceInfo | null = null;

export function resetKeyTraceInfoCache(): void {
  cachedKeyTraceInfo = null;
}

export const MiniIndicators = memo(function MiniIndicators({
  state: { lesson, summaryStats, lessonKeys, dailyGoal },
}: {
  readonly state: LessonState;
}): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { formatSpeed } = useFormatter();
  const { formatPercents } = useIntlNumbers();
  const { settings } = useSettings();
  const isSimpleMode =
    lesson instanceof NumbersLesson ||
    lesson instanceof CodeLesson ||
    (lesson instanceof MarkdownLesson &&
      !settings.get(lessonProps.markdown.progressive));
  const shuangpinRoleState =
    lesson instanceof GuidedLesson ? lesson.shuangpinRoleState : null;
  const focusedKey = lessonKeys.findFocusedKey();
  const focusedRole =
    shuangpinRoleState?.focusedRole != null &&
    focusedKey != null &&
    focusedKey.letter.codePoint ===
      shuangpinRoleState.focusedRole.asciiCodePoint
      ? shuangpinRoleState.focusedRole
      : null;
  const activeKey = isSimpleMode
    ? null
    : (focusedRole?.lessonKey ?? focusedKey);
  const keyProgress =
    activeKey == null
      ? null
      : Math.max(0, Math.min(1, activeKey.confidence ?? 0));
  const dailyPct =
    dailyGoal.goal > 0 ? Math.min(1, dailyGoal.value / dailyGoal.goal) : null;

  return (
    <div className={styles.miniIndicators} data-testid="mini-indicators">
      <span>
        {isZh ? "速度 " : "Speed "}
        <span className={styles.miniValue}>
          {formatSpeed(summaryStats.speed.last)}
        </span>
      </span>
      <span className={styles.miniSep}>·</span>
      <span>
        {isZh ? "准确度 " : "Acc "}
        <span className={styles.miniValue}>
          {formatPercents(summaryStats.accuracy.last, 1)}
        </span>
      </span>
      {activeKey != null && (
        <>
          <span className={styles.miniSep}>·</span>
          <span>
            {isZh ? "当前键 " : "Key "}
            <span className={styles.miniValue}>
              {focusedKey?.letter.label ?? activeKey.letter.label}
            </span>
            {focusedRole != null && (
              <span>
                {isZh
                  ? ` (${focusedRole.role === "initial" ? "声" : "韵"}·${focusedRole.soundLabel})`
                  : ` (${focusedRole.role === "initial" ? "Init" : "Fin"}·${focusedRole.soundLabel})`}
              </span>
            )}
            {keyProgress != null && (
              <span className={styles.miniValue}>
                {` ${Math.round(keyProgress * 100)}%`}
              </span>
            )}
          </span>
        </>
      )}
      {dailyPct != null && (
        <>
          <span className={styles.miniSep}>·</span>
          <span>
            {isZh ? "每日 " : "Daily "}
            <span className={styles.miniValue}>
              {`${Math.round(dailyPct * 100)}%`}
            </span>
          </span>
        </>
      )}
    </div>
  );
});

function KeyTracePracticePill(): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const [info, setInfo] = useState<KeyTraceInfo | null>(cachedKeyTraceInfo);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const json = await fetchKeyTraceSummary(1);
        if (!json) return;
        if (alive) {
          if (json.status?.available === false) {
            cachedKeyTraceInfo = null;
            setInfo(null);
            return;
          }
          const nextInfo: KeyTraceInfo = {
            active: Boolean(json.status?.active),
            todayKeys: json.today?.totalKeys ?? 0,
            lastEventTs: json.status?.lastEventTs ?? null,
          };
          cachedKeyTraceInfo = nextInfo;
          setInfo(nextInfo);
        }
      } catch {
        // Ignore in offline/test environments.
      }
    };
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void load();
      }
    }, 30000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  if (info == null) {
    return <div className={styles.keytracePill} aria-hidden={true} />;
  }

  const href = Pages.intlPath(Pages.keytrace.path, locale);
  const timeStr =
    info.lastEventTs != null
      ? `${String(new Date(info.lastEventTs).getHours()).padStart(2, "0")}:${String(
          new Date(info.lastEventTs).getMinutes(),
        ).padStart(2, "0")}`
      : null;

  return (
    <div className={styles.keytracePill}>
      <span
        style={{
          display: "inline-block",
          inlineSize: "6px",
          blockSize: "6px",
          borderRadius: "999px",
          backgroundColor: info.active
            ? "var(--LessonKey--hit__color, #7fae8f)"
            : "var(--Name-color, #888)",
        }}
      />
      <span>
        {isZh
          ? info.active
            ? `日常监控录制中 · 今日已录 ${info.todayKeys.toLocaleString()} 键${timeStr ? ` (${timeStr})` : ""}`
            : `日常监控 · 今日 ${info.todayKeys.toLocaleString()} 键`
          : info.active
            ? `KeyTrace active · ${info.todayKeys.toLocaleString()} keys today${timeStr ? ` (${timeStr})` : ""}`
            : `KeyTrace · ${info.todayKeys.toLocaleString()} keys today`}
      </span>
      <a
        href={href}
        style={{
          color: "var(--Value-color)",
          textDecoration: "underline",
        }}
      >
        {isZh ? "查看监控面板 →" : "Monitor →"}
      </a>
    </div>
  );
}
