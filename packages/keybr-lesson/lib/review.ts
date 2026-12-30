import { type Settings } from "@keybr/settings";
import { type LessonKey } from "./key.ts";
import { lessonProps, type ReviewMode } from "./settings.ts";

/** Number of consecutive slower / below-threshold samples required to trigger auto-review. */
export const AUTO_REVIEW_CONSECUTIVE_DROPS = 3;
/** Default second threshold for auto-review (80% of target speed). */
export const DEFAULT_AUTO_REVIEW_THRESHOLD = 0.8;
/** Recent sample lookback window so an active auto-review persists until recovery. */
const AUTO_REVIEW_LOOKBACK_SAMPLES = 8;
/** Minimum relative slowdown (3%) or absolute slowdown (8ms) over the drop streak. */
const AUTO_REVIEW_MIN_REL_DROP = 0.03;
const AUTO_REVIEW_MIN_ABS_DROP_MS = 8;

export type ReviewPolicyOptions = {
  readonly reviewThreshold?: number;
  readonly everPassed?: boolean;
};

/**
 * Resolves the effective review mode while staying 100% backward-compatible with
 * the legacy boolean `lesson.guided.recoverKeys` setting.
 */
export function resolveReviewMode(settings: Settings): ReviewMode {
  const explicit = settings.get(lessonProps.guided.reviewMode);
  if (explicit === "auto" || explicit === "strict") {
    return explicit;
  }
  if (settings.get(lessonProps.guided.recoverKeys)) {
    return "strict";
  }
  return "none";
}

export function resolveReviewThreshold(settings: Settings): number {
  const raw = settings.get(lessonProps.guided.reviewThreshold);
  return Math.min(0.95, Math.max(0.5, raw));
}

/**
 * Updates both `reviewMode` and legacy `recoverKeys` together so older code and
 * persisted configs remain consistent.
 */
export function applyReviewMode(
  settings: Settings,
  mode: ReviewMode,
): Settings {
  return settings
    .set(lessonProps.guided.reviewMode, mode)
    .set(lessonProps.guided.recoverKeys, mode === "strict");
}

/**
 * Checks whether a key experienced `minDrops` consecutive speed drops (increasing
 * filteredTimeToType) ending at index `endIdx`, with a non-trivial slowdown.
 */
function hasDropStreakEndingAt(
  samples: LessonKey["samples"],
  endIdx: number,
  minDrops: number,
): boolean {
  const startIdx = endIdx - minDrops;
  if (startIdx < 0 || endIdx >= samples.length) {
    return false;
  }
  for (let i = startIdx + 1; i <= endIdx; i++) {
    const prev = samples[i - 1].filteredTimeToType;
    const curr = samples[i].filteredTimeToType;
    if (!(curr > prev)) {
      return false;
    }
  }
  const first = samples[startIdx].filteredTimeToType;
  const last = samples[endIdx].filteredTimeToType;
  if (!(first > 0)) {
    return false;
  }
  const absDelta = last - first;
  const relDelta = absDelta / first;
  return (
    absDelta >= AUTO_REVIEW_MIN_ABS_DROP_MS ||
    relDelta >= AUTO_REVIEW_MIN_REL_DROP
  );
}

/**
 * Checks whether a key stayed below the second threshold (`filteredTimeToType > triggerMs`)
 * for `minCount` consecutive samples ending at `endIdx`, catching prolonged low-speed stalls.
 */
function hasSustainedBelowThresholdEndingAt(
  samples: LessonKey["samples"],
  endIdx: number,
  triggerTimeToType: number,
  minCount: number,
): boolean {
  const startIdx = endIdx - minCount + 1;
  if (startIdx < 0 || endIdx >= samples.length) {
    return false;
  }
  for (let i = startIdx; i <= endIdx; i++) {
    if (!(samples[i].filteredTimeToType > triggerTimeToType)) {
      return false;
    }
  }
  return true;
}

/**
 * Returns true if the key's most recent samples show `minDrops` consecutive
 * speed declines.
 */
export function hasConsecutiveSpeedDrop(
  key: Pick<LessonKey, "samples">,
  minDrops = AUTO_REVIEW_CONSECUTIVE_DROPS,
): boolean {
  if (key.samples.length < minDrops + 1) {
    return false;
  }
  return hasDropStreakEndingAt(key.samples, key.samples.length - 1, minDrops);
}

/**
 * Dual-threshold hysteresis auto-review trigger (ONLY used in `reviewMode === "auto"`):
 * - Safe fluctuation band (`threshold <= confidence < 1.0`, default 80%–100%): normal dip
 *   while focusing on new keys, does NOT interrupt unlocking.
 * - Trigger (`confidence < threshold`, default < 80%): within the unresolved window since
 *   the last at-target sample, the key fell below `threshold` via either `minDrops`
 *   consecutive speed drops OR `minDrops` consecutive rounds stuck below `threshold`.
 * - Exit (`confidence >= 1.0`): once triggered, review continues until the key recovers
 *   back to 100% target speed, then clears prior regression history.
 */
export function needsAutoReview(
  key: Pick<
    LessonKey,
    "samples" | "timeToType" | "confidence" | "bestConfidence"
  >,
  reviewThreshold = DEFAULT_AUTO_REVIEW_THRESHOLD,
  minDrops = AUTO_REVIEW_CONSECUTIVE_DROPS,
): boolean {
  if ((key.bestConfidence ?? 0) < 1) {
    return false;
  }
  if ((key.confidence ?? 0) >= 1) {
    return false;
  }
  const len = key.samples.length;
  if (len < minDrops) {
    return false;
  }
  const clampedThreshold = Math.min(0.95, Math.max(0.5, reviewThreshold));
  const targetTimeToType =
    key.timeToType != null &&
    key.timeToType > 0 &&
    key.confidence != null &&
    key.confidence > 0
      ? key.timeToType * key.confidence
      : null;
  const triggerTimeToType =
    targetTimeToType != null ? targetTimeToType / clampedThreshold : null;

  const earliestEnd = Math.max(
    minDrops - 1,
    len - AUTO_REVIEW_LOOKBACK_SAMPLES,
  );
  for (let endIdx = len - 1; endIdx >= earliestEnd; endIdx--) {
    const sampleTime = key.samples[endIdx].filteredTimeToType;
    // Stop scanning once we reach an earlier recovered (at-or-above-100%-target) sample,
    // so an old resolved regression never causes a false trigger after recovery.
    if (targetTimeToType != null && sampleTime <= targetTimeToType) {
      break;
    }
    if (triggerTimeToType != null && !(sampleTime > triggerTimeToType)) {
      continue;
    }
    if (
      hasDropStreakEndingAt(key.samples, endIdx, minDrops) ||
      (triggerTimeToType != null &&
        hasSustainedBelowThresholdEndingAt(
          key.samples,
          endIdx,
          triggerTimeToType,
          minDrops,
        ))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Unified pass check across English, Chinese Quanpin, Chinese Shuangpin, and
 * Markdown progressive tracks. `reviewThreshold` ONLY takes effect in `"auto"`.
 */
export function isKeyPassedForReviewMode(
  key: Pick<
    LessonKey,
    "samples" | "timeToType" | "confidence" | "bestConfidence"
  >,
  reviewMode: ReviewMode,
  {
    everPassed,
    reviewThreshold = DEFAULT_AUTO_REVIEW_THRESHOLD,
  }: ReviewPolicyOptions = {},
): boolean {
  const hasEverPassed = everPassed ?? (key.bestConfidence ?? 0) >= 1;
  switch (reviewMode) {
    case "none":
      return hasEverPassed;
    case "strict":
      return hasEverPassed && (key.confidence ?? 0) >= 1;
    case "auto":
      return hasEverPassed && !needsAutoReview(key, reviewThreshold);
  }
}

/**
 * Effective confidence score used for focus prioritization under `reviewMode`.
 */
export function reviewConfidenceOf(
  key: Pick<
    LessonKey,
    "samples" | "timeToType" | "confidence" | "bestConfidence"
  >,
  reviewMode: ReviewMode,
  reviewThreshold = DEFAULT_AUTO_REVIEW_THRESHOLD,
): number {
  if (reviewMode === "strict") {
    return key.confidence ?? 0;
  }
  if (reviewMode === "auto" && needsAutoReview(key, reviewThreshold)) {
    return key.confidence ?? 0;
  }
  return key.bestConfidence ?? 0;
}
