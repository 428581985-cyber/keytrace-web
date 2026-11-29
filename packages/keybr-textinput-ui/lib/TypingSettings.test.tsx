import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { KeyboardProvider } from "@keybr/keyboard";
import { FakeSettingsContext } from "@keybr/settings";
import { fireEvent, render } from "@testing-library/react";
import { equal, isNotNull, isNull } from "rich-assert";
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
          <FontProp />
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
  } finally {
    rFont.unmount();
  }
});
