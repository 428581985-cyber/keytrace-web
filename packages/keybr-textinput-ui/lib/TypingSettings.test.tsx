import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { KeyboardProvider } from "@keybr/keyboard";
import { FakeSettingsContext } from "@keybr/settings";
import { Attr, getModeDefaultFont } from "@keybr/textinput";
import { ExplainerBoundary } from "@keybr/widget";
import { fireEvent, render } from "@testing-library/react";
import { deepEqual, equal, isNotNull, isNull } from "rich-assert";
import { buildDemoFrame, demoScriptsForTesting } from "./TypingOptionDemos.tsx";
import { FontProp, TypingSettings } from "./TypingSettings.tsx";

test("render", () => {
  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext>
        <KeyboardProvider>
          <TypingSettings />
        </KeyboardProvider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  isNotNull(r.queryByText("Text appearance"));
  isNotNull(r.queryByText("Font:"));

  fireEvent.click(r.getByText("Stop cursor on error"));
  fireEvent.click(r.getByText("Forgive errors"));

  fireEvent.click(r.getByText("No whitespace"));
  fireEvent.click(r.getByText("Bar whitespace"));
  fireEvent.click(r.getByText("Bullet whitespace"));

  fireEvent.click(r.getByText("Block cursor"));
  fireEvent.click(r.getByText("Box cursor"));
  fireEvent.click(r.getByText("Line cursor"));
  fireEvent.click(r.getByText("Underline cursor"));

  fireEvent.click(r.getByText("Jumping cursor"));
  fireEvent.click(r.getByText("Smooth cursor"));

  r.unmount();
});

test("TypingSettings supports hiding duplicate FontProp and overriding appearance legend, while FontProp works standalone", () => {
  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext>
        <KeyboardProvider>
          <TypingSettings showFont={false} appearanceLegend="Cursor & sounds" />
        </KeyboardProvider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  try {
    isNull(r.queryByText("Font:"));
    isNotNull(r.queryByText("Cursor & sounds"));
  } finally {
    r.unmount();
  }

  const rFont = render(
    <FakeIntlProvider>
      <FakeSettingsContext>
        <KeyboardProvider>
          <FontProp mode="code" />
        </KeyboardProvider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(rFont.queryByText("Font:"));
    equal(
      rFont.container.querySelectorAll('[data-settings-field="font"]').length,
      1,
    );
    // Switch to custom local font and click a recommendation chip.
    equal(getModeDefaultFont("code").name, "JetBrains Mono");
    fireEvent.click(rFont.getByText(getModeDefaultFont("code").name));
    fireEvent.click(
      rFont.getByRole("menuitem", { name: /Custom local font|自定义本机字体/ }),
    );
    const input = rFont.container.querySelector<HTMLInputElement>(
      '[data-custom-font-input="true"]',
    );
    isNotNull(input);
    equal(input.value, "Fira Code");
    fireEvent.click(rFont.getByText("Maple Mono"));
    equal(input.value, "Maple Mono");
  } finally {
    rFont.unmount();
  }
});

test("Typing option demos are hidden when explainers are collapsed and appear with synchronized scripts when expanded", () => {
  const rCollapsed = render(
    <FakeIntlProvider>
      <FakeSettingsContext>
        <KeyboardProvider>
          <ExplainerBoundary defaultVisible={false}>
            <TypingSettings />
          </ExplainerBoundary>
        </KeyboardProvider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  try {
    equal(
      rCollapsed.container.querySelectorAll("[data-typing-demo]").length,
      0,
    );
  } finally {
    rCollapsed.unmount();
  }

  const rExpanded = render(
    <FakeIntlProvider>
      <FakeSettingsContext>
        <KeyboardProvider>
          <ExplainerBoundary defaultVisible={true}>
            <TypingSettings />
          </ExplainerBoundary>
        </KeyboardProvider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  try {
    equal(rExpanded.container.querySelectorAll("[data-typing-demo]").length, 3);
    isNotNull(
      rExpanded.container.querySelector('[data-typing-demo="stopOnError"]'),
    );
    isNotNull(
      rExpanded.container.querySelector('[data-typing-demo="forgiveErrors"]'),
    );
    isNotNull(
      rExpanded.container.querySelector('[data-typing-demo="spaceSkipsWords"]'),
    );
    // Each demo renders a compact sliding window of at most 3 recent keycaps.
    for (const demoId of ["stopOnError", "forgiveErrors", "spaceSkipsWords"]) {
      const renderedKeys = rExpanded.container.querySelectorAll(
        `[data-typing-demo="${demoId}"] [data-keycap-kind]`,
      );
      equal(renderedKeys.length, 3);
    }
    // Toggling Stop cursor on error updates live without errors and stays capped at 3 visible keycaps.
    fireEvent.click(rExpanded.getByText("Stop cursor on error"));
    equal(
      rExpanded.container.querySelectorAll(
        '[data-typing-demo="stopOnError"] [data-keycap-kind]',
      ).length,
      3,
    );
  } finally {
    rExpanded.unmount();
  }
});

test("All 6 typing option demo scripts synchronize start/end timestamps and complete authentically through TextInput", () => {
  const {
    makeStopOnErrorScript,
    makeForgiveErrorsScript,
    makeSpaceSkipsWordsScript,
    computeStepTimes,
    START_MS,
    END_MS,
  } = demoScriptsForTesting;

  const scripts = [
    makeStopOnErrorScript(true),
    makeStopOnErrorScript(false),
    makeForgiveErrorsScript(true),
    makeForgiveErrorsScript(false),
    makeSpaceSkipsWordsScript(true),
    makeSpaceSkipsWordsScript(false),
  ];

  for (const script of scripts) {
    const times = computeStepTimes(script.steps);
    equal(times[0], START_MS);
    equal(times[times.length - 1], END_MS);

    const frame = buildDemoFrame(script, script.steps.length);
    const chars = frame.lines.lines[0].chars;
    // Completed: no Attr.Cursor or Attr.Normal left at the end of the script.
    equal(
      chars.every((c) => c.attrs === Attr.Hit || c.attrs === Attr.Miss),
      true,
    );
  }

  // Row 3 (Space skips words) uses "keytrace go": ON skips "race" as Attr.Miss, OFF keeps all Hit.
  const skipOn = makeSpaceSkipsWordsScript(true);
  equal(skipOn.text, "keytrace go");
  const skipOnFrame = buildDemoFrame(skipOn, skipOn.steps.length);
  deepEqual(
    skipOnFrame.keycaps.map((k) => k.label),
    ["K", "E", "Y", "T", "\u2423", "G", "O"],
  );
  equal(
    skipOnFrame.lines.lines[0].chars.filter((c) => c.attrs === Attr.Miss)
      .length,
    4,
  );

  const skipOff = makeSpaceSkipsWordsScript(false);
  equal(skipOff.text, "keytrace go");
  const skipOffFrame = buildDemoFrame(skipOff, skipOff.steps.length);
  deepEqual(
    skipOffFrame.keycaps.map((k) => k.label),
    ["K", "E", "Y", "T", "\u2423", "R", "A", "C", "E", "\u2423", "G", "O"],
  );
  equal(
    skipOffFrame.lines.lines[0].chars.every((c) => c.attrs === Attr.Hit),
    true,
  );
});
