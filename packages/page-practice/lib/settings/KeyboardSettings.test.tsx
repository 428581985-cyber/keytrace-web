import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import {
  KeyboardOptions,
  keyboardProps,
  KeyboardProvider,
  Layout,
} from "@keybr/keyboard";
import { Settings, SettingsContext } from "@keybr/settings";
import { fireEvent, render } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { equal, isNotNull, isNull } from "rich-assert";
import { KeyboardSettings } from "./KeyboardSettings.tsx";

function TestSettingsProvider({
  initialSettings,
  onChange,
  children,
}: {
  readonly initialSettings: Settings;
  readonly onChange: (next: Settings) => void;
  readonly children: ReactNode;
}): ReactNode {
  const [settings, setSettings] = useState(initialSettings);
  return (
    <SettingsContext.Provider
      value={{
        settings,
        updateSettings: (next) => {
          setSettings(next);
          onChange(next);
        },
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

test("KeyboardSettings renders only Virtual keyboard preview and physical geometry/key options without language/scheme/fuzzy", () => {
  let latestSettings = KeyboardOptions.default()
    .withLayout(Layout.ZH_SP_MS)
    .save(new Settings());
  const r = render(
    <FakeIntlProvider>
      <TestSettingsProvider
        initialSettings={latestSettings}
        onChange={(next) => {
          latestSettings = next;
        }}
      >
        <KeyboardProvider>
          <KeyboardSettings />
        </KeyboardProvider>
      </TestSettingsProvider>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(r.queryByText("Virtual keyboard"));
    isNotNull(r.queryByText("Geometry:"));
    isNotNull(r.queryByText("Zones:"));
    isNotNull(r.queryByLabelText("Colored keys"));
    isNotNull(r.queryByLabelText("Highlight keys"));

    // Language, Chinese scheme, and Fuzzy pinyin are consolidated into lesson tabs, not here.
    isNull(r.queryByText("Language:"));
    isNull(r.queryByText("Chinese input scheme:"));
    isNull(r.queryByText("Fuzzy pinyin"));
    isNull(r.queryByText("en ↔ eng"));

    const semicolonKey = r.container.querySelector('[data-key="Semicolon"]');
    isNotNull(semicolonKey);
    equal(semicolonKey.textContent, ";ing");

    const colorsCb = r.getByLabelText("Colored keys") as HTMLInputElement;
    const prevColors = colorsCb.checked;
    fireEvent.click(colorsCb);
    equal(latestSettings.get(keyboardProps.colors), !prevColors);
  } finally {
    r.unmount();
  }
});
