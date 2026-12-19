import { isZhLanguage, useKeyboard } from "@keybr/keyboard";
import { lessonProps } from "@keybr/lesson";
import { type NamedUser, Screen, usePageData } from "@keybr/pages-shared";
import {
  activeDayCount,
  DailyStatsMap,
  type KeyStatsMap,
  makeKeyStatsMap,
  makeWeightedSummaryStats,
  selectChartSeries,
  TextType,
  totalCharacters,
} from "@keybr/result";
import { useSettings } from "@keybr/settings";
import { ExplainerBoundary } from "@keybr/widget";
import { AccuracyStreaksSection } from "./profile/AccuracyStreaksSection.tsx";
import { CalendarSection } from "./profile/CalendarSection.tsx";
import { DataScript } from "./profile/DataScript.tsx";
import { ExplainProfile } from "./profile/ExplainProfile.tsx";
import { FooterSection } from "./profile/FooterSection.tsx";
import { HistogramsSection } from "./profile/HistogramsSection.tsx";
import { KeyFrequencyHeatmapSection } from "./profile/KeyFrequencyHeatmapSection.tsx";
import { KeyFrequencyHistogramSection } from "./profile/KeyFrequencyHistogramSection.tsx";
import { KeySpeedChartSection } from "./profile/KeySpeedChartSection.tsx";
import { KeySpeedHistogramSection } from "./profile/KeySpeedHistogramSection.tsx";
import { KeyTraceSyncBar } from "./profile/KeyTraceSyncBar.tsx";
import { MasterySection } from "./profile/MasterySection.tsx";
import { ProgressOverviewSection } from "./profile/ProgressOverviewSection.tsx";
import { ResultGrouper } from "./profile/ResultGrouper.tsx";
import { ShareProfileLink } from "./profile/ShareProfileLink.tsx";
import { SpeedChartSection } from "./profile/SpeedChartSection.tsx";
import { AllTimeSummary, TodaySummary } from "./profile/Summary.tsx";

export function ProfilePage() {
  return (
    <Screen>
      <ExplainerBoundary>
        <ExplainProfile />
        <ResultGrouper>
          {(keyStatsMap) => <Content keyStatsMap={keyStatsMap} />}
        </ResultGrouper>
      </ExplainerBoundary>
    </Screen>
  );
}

function Content({ keyStatsMap }: { keyStatsMap: KeyStatsMap }) {
  const { publicUser, keytraceAvailable } = usePageData();
  const { settings } = useSettings();
  const keyboard = useKeyboard();
  const isZh = isZhLanguage(keyboard.layout.language);
  const keytraceMode = settings.get(lessonProps.keytraceMode);
  const showKeytraceSync =
    Boolean(keytraceAvailable) && keytraceMode !== "standalone";
  const { results } = keyStatsMap;
  const webResults = results.filter((r) => r.textType !== TextType.KEYTRACE);
  // 速度/准确度趋势图与汇总指标优先使用纯网页练习数据，避免日常 KeyTrace（思考停顿/极小样本）
  // 拉歪进步曲线；若该布局尚无网页练习，则回退展示全部数据。
  const trendResults = webResults.length > 0 ? webResults : results;
  const stats = makeWeightedSummaryStats(trendResults);
  const dailyStatsMap = new DailyStatsMap(results);
  const trendDailyStatsMap = new DailyStatsMap(trendResults);
  const chartSeries = selectChartSeries(trendResults);
  const chartKeyStatsMap =
    chartSeries.mode === "date"
      ? makeKeyStatsMap(keyStatsMap.letters, chartSeries.results)
      : makeKeyStatsMap(keyStatsMap.letters, trendResults);
  const activeDays = activeDayCount(trendResults);
  const totalChars = totalCharacters(trendResults);
  const todayChars = totalCharacters(trendDailyStatsMap.today.results);

  return (
    <>
      <DataScript stats={stats} dailyStatsMap={trendDailyStatsMap} />

      {showKeytraceSync && <KeyTraceSyncBar />}

      <AllTimeSummary
        stats={stats}
        activeDays={activeDays}
        characters={totalChars}
      />

      <TodaySummary
        stats={trendDailyStatsMap.today.stats}
        characters={todayChars}
      />

      <AccuracyStreaksSection
        results={chartSeries.results}
        unit={chartSeries.mode === "date" ? "days" : "sessions"}
      />

      {!isZh && <HistogramsSection stats={stats} />}

      <ProgressOverviewSection keyStatsMap={chartKeyStatsMap} />

      {/* 每个键的掌握深度，独立一块，比逐键点开看速度图直观 */}
      <MasterySection keyStatsMap={keyStatsMap} />

      <SpeedChartSection results={chartSeries.results} showComplexity={!isZh} />

      <KeySpeedChartSection
        keyStatsMap={chartKeyStatsMap}
        summaryKeyStatsMap={keyStatsMap}
      />

      <KeySpeedHistogramSection keyStatsMap={keyStatsMap} />

      <KeyFrequencyHistogramSection keyStatsMap={keyStatsMap} />

      <KeyFrequencyHeatmapSection keyStatsMap={keyStatsMap} />

      <CalendarSection dailyStatsMap={dailyStatsMap} />

      {publicUser.id != null && (
        <ShareProfileLink user={publicUser as NamedUser} />
      )}

      <FooterSection />
    </>
  );
}
