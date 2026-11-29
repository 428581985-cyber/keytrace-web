import { test } from "node:test";
import { encodeShuangpinSlotCodePoint } from "@keybr/keyboard";
import { deepEqual, equal, isFalse, isTrue } from "rich-assert";
import { Histogram } from "./histogram.ts";

const A = /* "a" */ 0x0061;
const B = /* "b" */ 0x0062;
const C = /* "c" */ 0x0063;
const X = /* "x" */ 0x0078;

test("empty histogram", () => {
  const histogram = Histogram.from([]);

  equal(histogram.complexity, 0);
  deepEqual([...histogram], []);
});

test("histogram", () => {
  const histogram = Histogram.from([
    { timeStamp: 100, codePoint: A, timeToType: 100.1, typo: false },
    { timeStamp: 200, codePoint: B, timeToType: 100.1, typo: false },
    { timeStamp: 300, codePoint: C, timeToType: 100.1, typo: false },
    { timeStamp: 600, codePoint: A, timeToType: 300.1, typo: false },
    { timeStamp: 700, codePoint: A, timeToType: 100.1, typo: true },
    { timeStamp: 801, codePoint: X, timeToType: 1, typo: false }, // Invalid step.
  ]);

  equal(histogram.complexity, 3);
  deepEqual(
    [...histogram],
    [
      { codePoint: A, hitCount: 3, missCount: 1, timeToType: 200 },
      { codePoint: B, hitCount: 1, missCount: 0, timeToType: 100 },
      { codePoint: C, hitCount: 1, missCount: 0, timeToType: 100 },
    ],
  );
});

test("ignore typos", () => {
  const histogram = Histogram.from([
    { timeStamp: 100, codePoint: A, timeToType: 100.1, typo: true },
    { timeStamp: 200, codePoint: B, timeToType: 100.1, typo: true },
    { timeStamp: 300, codePoint: C, timeToType: 100.1, typo: true },
    { timeStamp: 301, codePoint: X, timeToType: 1, typo: false }, // Invalid step.
  ]);

  equal(histogram.complexity, 3);
  deepEqual(
    [...histogram],
    [
      { codePoint: A, hitCount: 1, missCount: 1, timeToType: 0 },
      { codePoint: B, hitCount: 1, missCount: 1, timeToType: 0 },
      { codePoint: C, hitCount: 1, missCount: 1, timeToType: 0 },
    ],
  );
});

test("validate histogram", () => {
  // Too few characters.

  isFalse(new Histogram([]).validate());

  isFalse(
    new Histogram([
      { codePoint: A, hitCount: 10, missCount: 0, timeToType: 100 },
      { codePoint: B, hitCount: 10, missCount: 0, timeToType: 100 },
    ]).validate(),
  );

  // Too slow.

  isFalse(
    new Histogram([
      { codePoint: A, hitCount: 10, missCount: 0, timeToType: 100 },
      { codePoint: B, hitCount: 10, missCount: 0, timeToType: 100 },
      { codePoint: C, hitCount: 10, missCount: 0, timeToType: 12001 },
    ]).validate(),
  );

  // Too fast.

  isFalse(
    new Histogram([
      { codePoint: A, hitCount: 10, missCount: 0, timeToType: 100 },
      { codePoint: B, hitCount: 10, missCount: 0, timeToType: 100 },
      { codePoint: C, hitCount: 10, missCount: 0, timeToType: 39 },
    ]).validate(),
  );

  // Valid.

  isTrue(
    new Histogram([
      { codePoint: A, hitCount: 10, missCount: 0, timeToType: 100 },
      { codePoint: B, hitCount: 10, missCount: 0, timeToType: 100 },
      { codePoint: C, hitCount: 10, missCount: 0, timeToType: 40 },
    ]).validate(),
  );

  isTrue(
    new Histogram([
      { codePoint: A, hitCount: 10, missCount: 0, timeToType: 100 },
      { codePoint: B, hitCount: 10, missCount: 0, timeToType: 100 },
      { codePoint: C, hitCount: 10, missCount: 0, timeToType: 12000 },
    ]).validate(),
  );

  isTrue(
    new Histogram([
      { codePoint: A, hitCount: 10, missCount: 10, timeToType: 0 },
      { codePoint: B, hitCount: 10, missCount: 10, timeToType: 0 },
      { codePoint: C, hitCount: 10, missCount: 10, timeToType: 0 },
    ]).validate(),
  );
});

test("shuangpin role slot samples do not inflate complexity", () => {
  const Q = "q".codePointAt(0)!;
  const U = "u".codePointAt(0)!;
  const J = "j".codePointAt(0)!;
  const histogram = Histogram.from([
    {
      timeStamp: 100,
      codePoint: Q,
      timeToType: 150,
      typo: false,
      zhSpRole: "initial",
    },
    {
      timeStamp: 250,
      codePoint: U,
      timeToType: 200,
      typo: false,
      zhSpRole: "final",
    },
    {
      timeStamp: 400,
      codePoint: J,
      timeToType: 180,
      typo: false,
      zhSpRole: "initial",
    },
    {
      timeStamp: 700,
      codePoint: Q,
      timeToType: 450,
      typo: true,
      zhSpRole: "final",
    },
  ]);

  // Only 3 distinct physical keys (q, u, j) even with 4 role slot samples.
  equal(histogram.complexity, 3);
  isTrue(histogram.validate());
  deepEqual(histogram.get(encodeShuangpinSlotCodePoint(Q, "initial")), {
    codePoint: encodeShuangpinSlotCodePoint(Q, "initial"),
    hitCount: 1,
    missCount: 0,
    timeToType: 150,
  });
  deepEqual(histogram.get(encodeShuangpinSlotCodePoint(Q, "final")), {
    codePoint: encodeShuangpinSlotCodePoint(Q, "final"),
    hitCount: 1,
    missCount: 1,
    timeToType: 0,
  });

  // Fewer than 3 physical keys still fails validation despite 4 total samples (2 physical + 2 PUA).
  const onlyTwoPhysical = Histogram.from([
    {
      timeStamp: 100,
      codePoint: Q,
      timeToType: 150,
      typo: false,
      zhSpRole: "initial",
    },
    {
      timeStamp: 250,
      codePoint: U,
      timeToType: 200,
      typo: false,
      zhSpRole: "final",
    },
  ]);
  equal(onlyTwoPhysical.complexity, 2);
  isFalse(onlyTwoPhysical.validate());
});
