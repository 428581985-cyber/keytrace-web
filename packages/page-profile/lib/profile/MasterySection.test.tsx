import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import {
  encodeShuangpinSlotCodePoint,
  KeyboardOptions,
  KeyboardProvider,
  Layout,
} from "@keybr/keyboard";
import { lessonProps } from "@keybr/lesson";
import { Letter } from "@keybr/phonetic-model";
import { makeKeyStatsMap, ResultFaker, speedToTime } from "@keybr/result";
import { FakeSettingsContext, Settings } from "@keybr/settings";
import { Histogram } from "@keybr/textinput";
import { render } from "@testing-library/react";
import { equal, isNotNull } from "rich-assert";
import { MasterySection } from "./MasterySection.tsx";

const letters = [..."abcdefghijklmnopqrstuvwxyz"].map(
  (ch, i) => new Letter(ch.codePointAt(0)!, i / 26, ch.toUpperCase()),
);

function tileBgForKey(container: HTMLElement, ch: string): string | null {
  const tile = container.querySelector(
    `[data-mastery-tile="${ch.toUpperCase()}"]`,
  ) as HTMLElement | null;
  return tile?.style.backgroundColor ?? null;
}

function isWeakRedColor(bg: string | null): boolean {
  const m = bg?.match(/\d+/g)?.map(Number);
  return (
    m != null &&
    m.length >= 3 &&
    m[0] >= 180 &&
    m[1] < 100 &&
    bg !== "rgb(96, 215, 136)"
  );
}

test("MasterySection uses real-time timeToType for Chinese layout even when recoverKeys=false", () => {
  const faker = new ResultFaker({ letters });
  const rFast = faker.nextResult({
    timeStamp: 1000,
    length: 50,
    time: 10000,
    errors: 0,
    histogram: new Histogram([
      {
        codePoint: 0x0061, // 'a' fast initially (300 CPM = 200ms)
        hitCount: 20,
        missCount: 0,
        timeToType: speedToTime(300),
      },
    ]),
  });
  // Many slow sessions pull EMA timeToType below target while bestTimeToType stays 200ms
  const slowSessions = Array.from({ length: 20 }, (_, i) =>
    faker.nextResult({
      timeStamp: 2000 + i * 1000,
      length: 50,
      time: 40000,
      errors: 0,
      histogram: new Histogram([
        {
          codePoint: 0x0061,
          hitCount: 20,
          missCount: 0,
          timeToType: speedToTime(60),
        },
      ]),
    }),
  );
  const keyStatsMap = makeKeyStatsMap(letters, [rFast, ...slowSessions]);

  const settings = KeyboardOptions.default()
    .withLanguage(Layout.ZH_SP.language)
    .withLayout(Layout.ZH_SP)
    .save(new Settings())
    .set(lessonProps.guided.recoverKeys, false);

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext initialSettings={settings}>
        <KeyboardProvider>
          <MasterySection keyStatsMap={keyStatsMap} />
        </KeyboardProvider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  // Continuous red gradient when below target speed, NOT done green (#60d788 -> rgb(96, 215, 136))
  equal(isWeakRedColor(tileBgForKey(r.container, "a")), true);

  r.unmount();
});

test("MasterySection gates by error rate and minimum sample count, and renders practice-page colors directly on tiles", () => {
  const faker = new ResultFaker({ letters });
  const fastTime = speedToTime(300);
  const res = faker.nextResult({
    timeStamp: 1000,
    length: 100,
    time: 20000,
    errors: 15,
    histogram: new Histogram([
      // 'a': fast, 15% errors -> weak red (#cc0000 -> rgb(204, 0, 0))
      { codePoint: 0x0061, hitCount: 100, missCount: 15, timeToType: fastTime },
      // 'b': fast, only 2 hits -> weak red (#cc0000)
      { codePoint: 0x0062, hitCount: 2, missCount: 0, timeToType: fastTime },
      // 'c': fast, 20 hits, 0 errors -> done green (#60d788 -> rgb(96, 215, 136))
      { codePoint: 0x0063, hitCount: 20, missCount: 0, timeToType: fastTime },
      // 'd': ~90% of target speed (160 CPM vs 175), 20 hits, 0 errors -> intermediate color
      {
        codePoint: 0x0064,
        hitCount: 20,
        missCount: 0,
        timeToType: speedToTime(160),
      },
    ]),
  });

  const keyStatsMap = makeKeyStatsMap(letters, [res]);
  const settings = KeyboardOptions.default()
    .withLanguage(Layout.EN_US.language)
    .withLayout(Layout.EN_US)
    .save(new Settings());

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext initialSettings={settings}>
        <KeyboardProvider>
          <MasterySection keyStatsMap={keyStatsMap} />
        </KeyboardProvider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  equal(isWeakRedColor(tileBgForKey(r.container, "a")), true);
  equal(isWeakRedColor(tileBgForKey(r.container, "b")), true);
  equal(tileBgForKey(r.container, "c"), "rgb(96, 215, 136)");
  const dBg = tileBgForKey(r.container, "d");
  equal(
    dBg != null &&
      dBg !== "" &&
      dBg !== "rgb(204, 0, 0)" &&
      dBg !== "rgb(96, 215, 136)",
    true,
  );
  // No data key has no inline backgroundColor and relies on CSS uncalibrated class
  equal(tileBgForKey(r.container, "z"), "");
  isNotNull(r.container.querySelector('[title^="C · "]'));

  r.unmount();
});

test("MasterySection renders decoupled 23-initial and 26-final role matrices without redundant 3rd physical board", () => {
  const qCp = "q".codePointAt(0)!;
  const roleRes = new ResultFaker({ letters }).nextResult({
    layout: Layout.ZH_SP,
    timeStamp: 5000,
    length: 60,
    time: 12000,
    errors: 2,
    histogram: new Histogram([
      { codePoint: qCp, hitCount: 30, missCount: 2, timeToType: 200 },
      {
        codePoint: encodeShuangpinSlotCodePoint(qCp, "initial"),
        hitCount: 30,
        missCount: 0,
        timeToType: speedToTime(300),
      },
      {
        codePoint: encodeShuangpinSlotCodePoint(qCp, "final"),
        hitCount: 30,
        missCount: 6,
        timeToType: speedToTime(70),
      },
    ]),
  });

  const keyStatsMap = makeKeyStatsMap(letters, [roleRes]);
  const settings = KeyboardOptions.default()
    .withLanguage(Layout.ZH_SP.language)
    .withLayout(Layout.ZH_SP)
    .save(new Settings());

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext initialSettings={settings}>
        <KeyboardProvider>
          <MasterySection keyStatsMap={keyStatsMap} />
        </KeyboardProvider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(
      r.container.querySelector('[data-shuangpin-role-mastery="true"]'),
    );
    const initGroup = r.container.querySelector(
      '[data-shuangpin-role-group="initial"]',
    )!;
    const finGroup = r.container.querySelector(
      '[data-shuangpin-role-group="final"]',
    )!;
    isNotNull(initGroup);
    isNotNull(finGroup);
    equal(initGroup.querySelectorAll("[data-role-slot]").length, 23);
    equal(finGroup.querySelectorAll("[data-role-slot]").length, 26);
    // Redundant 3rd physical keyboard is omitted when role matrices exist
    equal(r.container.querySelectorAll("[data-mastery-tile]").length, 0);

    const qInitTile = initGroup.querySelector(
      '[data-role-slot="initial:q"]',
    ) as HTMLElement;
    const qFinTile = finGroup.querySelector(
      '[data-role-slot="final:q"]',
    ) as HTMLElement;
    equal(qInitTile.style.backgroundColor, "rgb(96, 215, 136)");
    equal(isWeakRedColor(qFinTile.style.backgroundColor), true);
  } finally {
    r.unmount();
  }
});

test("MasterySection renders full-tile backgrounds for Numbers digits grid", () => {
  const numRes = new ResultFaker({ letters: Letter.digits }).nextResult({
    layout: Layout.EN_US,
    timeStamp: 5000,
    length: 40,
    time: 8000,
    errors: 0,
    histogram: new Histogram([
      {
        codePoint: 0x0031, // '1'
        hitCount: 25,
        missCount: 0,
        timeToType: speedToTime(300),
      },
      {
        codePoint: 0x0039, // '9'
        hitCount: 20,
        missCount: 5,
        timeToType: speedToTime(60),
      },
    ]),
  });

  const keyStatsMap = makeKeyStatsMap(Letter.digits, [numRes]);
  const settings = new Settings();
  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext initialSettings={settings}>
        <KeyboardProvider>
          <MasterySection keyStatsMap={keyStatsMap} />
        </KeyboardProvider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  try {
    equal(r.container.querySelectorAll("[data-mastery-tile]").length, 10);
    equal(tileBgForKey(r.container, "1"), "rgb(96, 215, 136)");
    equal(isWeakRedColor(tileBgForKey(r.container, "9")), true);
    equal(tileBgForKey(r.container, "0"), "");
  } finally {
    r.unmount();
  }
});
