import { test } from "node:test";
import { encodeShuangpinSlotCodePoint } from "@keybr/keyboard";
import { Letter } from "@keybr/phonetic-model";
import { makeKeyStatsMap, ResultFaker } from "@keybr/result";
import { Settings } from "@keybr/settings";
import { Histogram } from "@keybr/textinput";
import { equal, isTrue } from "rich-assert";
import { LessonKeys } from "./key.ts";
import { lessonProps } from "./settings.ts";
import { Target } from "./target.ts";
import { computeShuangpinRoleWeights } from "./weights.ts";

test("computeShuangpinRoleWeights normalizes initial and final slots against separate peer medians", () => {
  const letters = [
    new Letter(
      encodeShuangpinSlotCodePoint("b".codePointAt(0)!, "initial"),
      0.2,
    ),
    new Letter(
      encodeShuangpinSlotCodePoint("d".codePointAt(0)!, "initial"),
      0.2,
    ),
    new Letter(
      encodeShuangpinSlotCodePoint("q".codePointAt(0)!, "initial"),
      0.2,
    ),
    new Letter(encodeShuangpinSlotCodePoint("a".codePointAt(0)!, "final"), 0.2),
    new Letter(encodeShuangpinSlotCodePoint("e".codePointAt(0)!, "final"), 0.2),
    new Letter(encodeShuangpinSlotCodePoint("q".codePointAt(0)!, "final"), 0.2),
  ];
  const faker = new ResultFaker({ letters });
  // Fast initial median (~120ms), slower final median (~240ms).
  // Q initial = 120ms (matches initial median), Q final = 420ms (1.75x slower than final median).
  const result = faker.nextResult({
    histogram: new Histogram([
      {
        codePoint: letters[0].codePoint,
        hitCount: 20,
        missCount: 0,
        timeToType: 120,
      },
      {
        codePoint: letters[1].codePoint,
        hitCount: 20,
        missCount: 0,
        timeToType: 120,
      },
      {
        codePoint: letters[2].codePoint,
        hitCount: 20,
        missCount: 0,
        timeToType: 120,
      },
      {
        codePoint: letters[3].codePoint,
        hitCount: 20,
        missCount: 0,
        timeToType: 240,
      },
      {
        codePoint: letters[4].codePoint,
        hitCount: 20,
        missCount: 0,
        timeToType: 240,
      },
      {
        codePoint: letters[5].codePoint,
        hitCount: 20,
        missCount: 3,
        timeToType: 420,
      },
    ]),
  });
  // Fast target (1000 CPM = 60ms -> Wait: set target 300 CPM = 200ms so final 240ms is near target, 120ms initial above target)
  const target = new Target(new Settings().set(lessonProps.targetSpeed, 300));
  const roleKeys = LessonKeys.includeAll(
    makeKeyStatsMap(letters, [result]),
    target,
  );
  const weights = computeShuangpinRoleWeights(roleKeys);
  const qInitW = weights.get(letters[2].codePoint)!;
  const qFinW = weights.get(letters[5].codePoint)!;
  const eFinW = weights.get(letters[4].codePoint)!;

  equal(qInitW, 1);
  isTrue(
    qFinW > eFinW,
    `Expected slow Q final (${qFinW}) > normal E final (${eFinW})`,
  );
  isTrue(
    qFinW > qInitW,
    `Expected slow Q final (${qFinW}) > fast Q initial (${qInitW})`,
  );
});
