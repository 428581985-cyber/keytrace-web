import { test } from "node:test";
import { computeKeyStatsPriorMass, generateKeySamples } from "@keybr/result";
import { Settings } from "@keybr/settings";
import { equal, isNaN, isNotNull, isNull } from "rich-assert";
import { estimateRemainingLessons, LearningRate } from "./learningrate.ts";
import { lessonProps } from "./settings.ts";
import { Target } from "./target.ts";

test("too few samples", () => {
  const settings = new Settings().set(lessonProps.targetSpeed, /* 35WPM */ 175);
  const target = new Target(settings);
  isNull(LearningRate.from([], target));
  isNull(LearningRate.from(generateKeySamples(0), target));
  isNull(LearningRate.from(generateKeySamples(1), target));
  isNull(LearningRate.from(generateKeySamples(2), target));
  isNull(LearningRate.from(generateKeySamples(3), target));
  isNull(LearningRate.from(generateKeySamples(4), target));
  isNotNull(LearningRate.from(generateKeySamples(5), target));
});

test("decreasing time", () => {
  const settings = new Settings().set(lessonProps.targetSpeed, /* 35WPM */ 175);
  const target = new Target(settings);
  const learningRate = LearningRate.from(
    generateKeySamples(5, {
      timeToTypeStart: 400,
      timeToTypeStep: +10,
    }),
    target,
  ) as LearningRate;
  equal(learningRate.certainty, 0.9990293383742471);
  equal(learningRate.learningRate, 4.164934164934164);
  equal(learningRate.remainingLessons, 3);
});

test("increasing time", () => {
  const settings = new Settings().set(lessonProps.targetSpeed, /* 35WPM */ 175);
  const target = new Target(settings);
  const learningRate = LearningRate.from(
    generateKeySamples(5, {
      timeToTypeStart: 400,
      timeToTypeStep: -10,
    }),
    target,
  ) as LearningRate;
  equal(learningRate.certainty, 0.9992055903829036);
  equal(learningRate.learningRate, -3.4079306966431178);
  isNaN(learningRate.remainingLessons);
});

test("learning rate of the example data", () => {
  const settings = new Settings().set(lessonProps.targetSpeed, /* 35WPM */ 175);
  const target = new Target(settings);
  const learningRate = LearningRate.example(target);
  equal(learningRate.certainty, 0.9999559701751027);
  equal(learningRate.learningRate, 4.1890206530121485);
  equal(learningRate.remainingLessons, 3);
});

test("computeKeyStatsPriorMass accelerates first 5 samples when fastWarmup is enabled", () => {
  equal(computeKeyStatsPriorMass(1, false), 9);
  equal(computeKeyStatsPriorMass(1, true), 1);
  equal(computeKeyStatsPriorMass(4, true), 4);
  equal(computeKeyStatsPriorMass(5, true), 9);
  equal(computeKeyStatsPriorMass(20, true), 9);
});

test("estimateRemainingLessons uses EMA inversion when recent speed exceeds target and returns null when negative", () => {
  const settings = new Settings().set(
    lessonProps.targetSpeed,
    /* 35WPM = 342.8ms */ 175,
  );
  const target = new Target(settings);
  const targetTime = 60000 / 175;

  // Recent 3 rounds average 280ms (< 342.8ms target), current EMA is 420ms -> exact positive ETA.
  const fastRecentSamples = [
    {
      index: 0,
      timeStamp: 1000,
      hitCount: 20,
      missCount: 0,
      timeToType: 550,
      filteredTimeToType: 550,
    },
    {
      index: 1,
      timeStamp: 2000,
      hitCount: 20,
      missCount: 0,
      timeToType: 280,
      filteredTimeToType: 420,
    },
    {
      index: 2,
      timeStamp: 3000,
      hitCount: 20,
      missCount: 0,
      timeToType: 280,
      filteredTimeToType: 420,
    },
  ];
  const etaFast = estimateRemainingLessons(fastRecentSamples, targetTime, {
    currentTimeToType: 420,
    fastWarmup: true,
    target,
  });
  const etaSlow = estimateRemainingLessons(fastRecentSamples, targetTime, {
    currentTimeToType: 420,
    fastWarmup: false,
    target,
  });
  isNotNull(etaFast);
  isNotNull(etaSlow);
  equal(etaFast! < etaSlow!, true);

  // Negative learning rate (getting slower) -> returns null ("需要更多样本").
  const slowingSamples = generateKeySamples(5, {
    timeToTypeStart: 400,
    timeToTypeStep: -10,
  });
  isNull(
    estimateRemainingLessons(slowingSamples, targetTime, {
      currentTimeToType: 440,
      fastWarmup: true,
      target,
    }),
  );

  // Too few samples (< 2) -> returns null.
  isNull(
    estimateRemainingLessons(fastRecentSamples.slice(0, 1), targetTime, {
      currentTimeToType: 550,
      fastWarmup: true,
      target,
    }),
  );
});
