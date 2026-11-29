import { decodeShuangpinSlotCodePoint } from "@keybr/keyboard";
import { summarizeKeySamples } from "@keybr/result";
import { type LessonKeys } from "./key.ts";

/** Beta-binomial prior pseudo-observations to damp noisy small-sample error rates. */
export const ERROR_PRIOR_HITS = 6;
export const ERROR_PRIOR_MISSES = 0.25;

export type KeyFrictionInput = {
  readonly confidence: number | null;
  readonly relativeSlowness: number;
  readonly errorRate: number;
  readonly totalHits: number;
};

export type KeyTrainingWeightInput = KeyFrictionInput & {
  readonly isFocused?: boolean;
};

/**
 * Empirical-Bayes shrunk error rate: avoids over-weighting keys with 1/1 = 100%
 * miss noise while converging to the observed errorRate as totalHits grows.
 */
export function computeShrunkErrorRate(
  errorRate: number,
  totalHits: number,
): number {
  if (
    !Number.isFinite(errorRate) ||
    !Number.isFinite(totalHits) ||
    errorRate <= 0 ||
    totalHits <= 0
  ) {
    return 0;
  }
  return Math.min(
    1,
    (errorRate * totalHits + ERROR_PRIOR_MISSES) /
      (totalHits + ERROR_PRIOR_HITS),
  );
}

function computeSlowAndError({
  confidence,
  relativeSlowness,
  errorRate,
  totalHits,
}: KeyFrictionInput): {
  readonly effectiveSlow: number;
  readonly shrunkErr: number;
} {
  const absSlow =
    confidence != null && Number.isFinite(confidence) && confidence < 1
      ? 1 - confidence
      : 0;
  const relSlow = Number.isFinite(relativeSlowness)
    ? Math.max(0, Math.min(1.5, relativeSlowness - 1))
    : 0;
  const effectiveSlow = Math.max(absSlow, relSlow * 0.65);
  const shrunkErr = computeShrunkErrorRate(errorRate, totalHits);
  return { effectiveSlow, shrunkErr };
}

/** Combines shrunk error rate and absolute/relative slowness into a focus priority score. */
export function computeKeyFrictionScore(input: KeyFrictionInput): number {
  const { effectiveSlow, shrunkErr } = computeSlowAndError(input);
  return 2.0 * shrunkErr + effectiveSlow;
}

/** Computes a bounded [1, 8] per-key word/fragment sampling weight. */
export function computeKeyTrainingWeight({
  isFocused = false,
  ...rest
}: KeyTrainingWeightInput): number {
  const { effectiveSlow, shrunkErr } = computeSlowAndError(rest);
  let weight = 1 + 4.0 * effectiveSlow + 3.5 * shrunkErr;
  if (isFocused) {
    weight *= 1.5;
  }
  return Math.min(8, Math.max(1, weight));
}

/** Returns the median of finite values, or 0 if empty. */
export function computeMedian(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Builds per-codePoint training weights using relative speed contrast and shrunk error rates. */
export function computeLessonKeyWeights(
  lessonKeys: LessonKeys,
): Map<number, number> {
  const times: number[] = [];
  for (const key of lessonKeys) {
    if (
      key.timeToType != null &&
      Number.isFinite(key.timeToType) &&
      key.timeToType > 0
    ) {
      times.push(key.timeToType);
    }
  }
  const medianTime = computeMedian(times);
  const map = new Map<number, number>();
  for (const key of lessonKeys) {
    const relativeSlowness =
      medianTime > 0 &&
      key.timeToType != null &&
      Number.isFinite(key.timeToType) &&
      key.timeToType > 0
        ? key.timeToType / medianTime
        : 1;
    const { totalHits, errorRate } = summarizeKeySamples(key);
    const weight = computeKeyTrainingWeight({
      confidence: key.confidence,
      relativeSlowness,
      errorRate,
      totalHits,
      isFocused: key.isFocused,
    });
    map.set(key.letter.codePoint, weight);
  }
  return map;
}

/**
 * Builds per-role-slot training weights comparing each Shuangpin initial
 * against the initial peer median and each final against the final peer median.
 */
export function computeShuangpinRoleWeights(
  roleLessonKeys: LessonKeys,
): Map<number, number> {
  const initialTimes: number[] = [];
  const finalTimes: number[] = [];
  for (const key of roleLessonKeys) {
    const decoded = decodeShuangpinSlotCodePoint(key.letter.codePoint);
    if (
      decoded != null &&
      key.timeToType != null &&
      Number.isFinite(key.timeToType) &&
      key.timeToType > 0
    ) {
      if (decoded.role === "initial") {
        initialTimes.push(key.timeToType);
      } else {
        finalTimes.push(key.timeToType);
      }
    }
  }
  const initialMedian = computeMedian(initialTimes);
  const finalMedian = computeMedian(finalTimes);
  const map = new Map<number, number>();
  for (const key of roleLessonKeys) {
    const decoded = decodeShuangpinSlotCodePoint(key.letter.codePoint);
    if (decoded == null) {
      continue;
    }
    const roleMedian = decoded.role === "initial" ? initialMedian : finalMedian;
    const relativeSlowness =
      roleMedian > 0 &&
      key.timeToType != null &&
      Number.isFinite(key.timeToType) &&
      key.timeToType > 0
        ? key.timeToType / roleMedian
        : 1;
    const { totalHits, errorRate } = summarizeKeySamples(key);
    const weight = computeKeyTrainingWeight({
      confidence: key.confidence,
      relativeSlowness,
      errorRate,
      totalHits,
      isFocused: key.isFocused,
    });
    map.set(key.letter.codePoint, weight);
  }
  return map;
}
