import {
  hasData,
  type Polynomial,
  polynomialRegression,
  r2,
  Vector,
} from "@keybr/math";
import {
  computeKeyStatsPriorMass,
  type KeySample,
  timeToSpeed,
} from "@keybr/result";
import { findSession } from "./learningsession.ts";
import { type Target } from "./target.ts";

export function estimateRemainingLessons(
  samples: readonly KeySample[],
  targetTimeToType: number,
  {
    currentTimeToType,
    fastWarmup = false,
    target,
  }: {
    readonly currentTimeToType: number | null;
    readonly fastWarmup?: boolean;
    readonly target?: Target;
  },
): number | null {
  if (
    currentTimeToType == null ||
    !Number.isFinite(currentTimeToType) ||
    !(currentTimeToType > 0) ||
    !Number.isFinite(targetTimeToType) ||
    !(targetTimeToType > 0)
  ) {
    return null;
  }
  if (currentTimeToType <= targetTimeToType) {
    return null;
  }
  if (samples.length < 2) {
    return null;
  }
  const recentTimes = samples
    .slice(-3)
    .map((s) => s.timeToType)
    .filter((t) => Number.isFinite(t) && t > 0)
    .sort((a, b) => a - b);
  if (recentTimes.length === 0) {
    return null;
  }
  const mid = Math.floor(recentTimes.length / 2);
  const recentMeanTime =
    recentTimes.length % 2 === 1
      ? recentTimes[mid]
      : (recentTimes[mid - 1] + recentTimes[mid]) / 2;
  if (recentMeanTime > 0 && recentMeanTime < targetTimeToType) {
    let sim = currentTimeToType;
    for (let k = 1; k <= 50; k++) {
      const priorMass = computeKeyStatsPriorMass(
        samples.length + k - 1,
        fastWarmup,
      );
      const alpha = 1 / (1 + priorMass);
      sim = alpha * recentMeanTime + (1 - alpha) * sim;
      if (sim <= targetTimeToType) {
        return k;
      }
    }
    return null;
  }
  if (target != null) {
    const lr = LearningRate.from(samples, target);
    if (
      lr != null &&
      Number.isFinite(lr.learningRate) &&
      lr.learningRate > 0 &&
      Number.isFinite(lr.remainingLessons) &&
      lr.remainingLessons >= 1 &&
      lr.remainingLessons <= 50
    ) {
      return Math.ceil(lr.remainingLessons);
    }
  }
  return null;
}

export class LearningRate {
  static from(
    samples: readonly KeySample[],
    target: Target,
  ): LearningRate | null {
    const recent = samples.slice(-30);
    if (hasData(recent)) {
      return new LearningRate(recent, target);
    } else {
      return null;
    }
  }

  static example(target: Target): LearningRate {
    return new LearningRate(
      new Array(14).fill(0).map((value, index) => {
        const timeStamp =
          /* 2001-01-01T12:00:00Z */ 978350400000 + index * 60000;
        const timeToType = 500 - index * 10;
        return {
          index,
          timeStamp: timeStamp,
          hitCount: 30,
          missCount: 0,
          timeToType: timeToType,
          filteredTimeToType: timeToType,
        } satisfies KeySample;
      }),
      target,
    );
  }

  /** A vector of indices which are lesson numbers. */
  readonly vIndex: Vector;
  /** A vector of values which are typing speeds. */
  readonly vSpeed: Vector;
  /** A derived model which approximates values. */
  readonly mSpeed: Polynomial;

  readonly certainty: number = NaN;
  readonly learningRate: number = NaN;
  readonly remainingLessons: number = NaN;

  constructor(
    readonly samples: readonly KeySample[],
    readonly target: Target,
  ) {
    const session = findSession(samples);
    if (hasData(session)) {
      // Replace all samples with the latest learning session
      // of lessons without breaks between them.
      samples = session;
    }
    const { length } = samples;
    const vIndex = new Vector();
    const vSpeed = new Vector();
    for (let index = 0; index < length; index++) {
      const sample = samples[index];
      vIndex.add(sample.index + 1);
      vSpeed.add(timeToSpeed(sample.filteredTimeToType));
    }
    const mSpeed = polynomialRegression(
      vIndex,
      vSpeed,
      getPolynomialDegree(length),
    );
    this.vIndex = vIndex;
    this.vSpeed = vSpeed;
    this.mSpeed = mSpeed;
    const certainty = r2(vIndex, vSpeed, mSpeed);
    if (certainty >= 0.5) {
      const lastIndex = samples[length - 1].index + 1;
      this.certainty = certainty;
      this.learningRate = mSpeed.derivative().eval(lastIndex);
      for (let i = 1; i <= 50; i++) {
        if (mSpeed.eval(lastIndex + i) >= this.target.targetSpeed) {
          this.remainingLessons = i;
          break;
        }
      }
    }
  }
}

function getPolynomialDegree(length: number): number {
  if (length > 20) {
    return 3; // Fit cubic polynomial.
  }
  if (length > 10) {
    return 2; // Fit quadratic polynomial.
  }
  return 1; // Fit linear polynomial.
}
