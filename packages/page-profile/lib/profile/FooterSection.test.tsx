import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { keyboardProps, Layout } from "@keybr/keyboard";
import { lessonProps } from "@keybr/lesson";
import { type Result, ResultContext, ResultFaker } from "@keybr/result";
import { resultToJson } from "@keybr/result-io";
import { Settings, SettingsContext } from "@keybr/settings";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { equal, isNotNull, isNull } from "rich-assert";
import { FooterSection, parseBackupPayload } from "./FooterSection.tsx";

test("parseBackupPayload handles v2 bundle and legacy array formats", () => {
  const legacy = parseBackupPayload([{ a: 1 }]);
  isNotNull(legacy);
  equal(legacy?.rawResults.length, 1);
  isNull(legacy?.rawSettings);

  const v2 = parseBackupPayload({
    version: 2,
    results: [{ a: 1 }, { b: 2 }],
    settings: { "lesson.codeTargetSpeed": 155 },
  });
  isNotNull(v2);
  equal(v2?.rawResults.length, 2);
  equal(v2?.rawSettings?.["lesson.codeTargetSpeed"], 155);

  const settingsOnly = parseBackupPayload({
    version: 2,
    settings: { "lesson.zhTargetSpeed": 110 },
  });
  isNotNull(settingsOnly);
  equal(settingsOnly?.rawResults.length, 0);
  equal(settingsOnly?.rawSettings?.["lesson.zhTargetSpeed"], 110);

  isNull(parseBackupPayload("invalid"));
  isNull(parseBackupPayload({}));
});

test("FooterSection exports and imports both typing results and user settings", async () => {
  const faker = new ResultFaker();
  const r1 = faker.nextResult({ layout: Layout.EN_US });
  const r2 = faker.nextResult({ layout: Layout.ZH_SP_SD });
  let currentResults: readonly Result[] = [r1];
  let currentSettings = new Settings()
    .set(lessonProps.codeTargetSpeed, 145)
    .set(keyboardProps.zhScheme, Layout.ZH_SP_CUSTOM)
    .set(keyboardProps.zhCustomScheme, '{"initials":{"sh":"e"}}');

  const prevCreateObjectURL = URL.createObjectURL;
  const prevAlert = window.alert;
  const alerts: string[] = [];
  const captured: { blob: Blob | null } = { blob: null };

  URL.createObjectURL = ((blob: Blob) => {
    captured.blob = blob;
    return "blob:mock";
  }) as typeof URL.createObjectURL;
  window.alert = (msg?: unknown) => {
    alerts.push(String(msg ?? ""));
  };

  const view = render(
    <FakeIntlProvider>
      <SettingsContext.Provider
        value={{
          settings: currentSettings,
          updateSettings: (next) => {
            currentSettings = next;
          },
        }}
      >
        <ResultContext.Provider
          value={{
            results: currentResults,
            appendResults: () => {},
            replaceResults: (next) => {
              currentResults = next;
            },
            clearResults: () => {
              currentResults = [];
            },
          }}
        >
          <FooterSection />
        </ResultContext.Provider>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    // 1) Export backup containing both results and settings.
    fireEvent.click(view.getByText("Download data"));
    isNotNull(captured.blob);
    const exportedJson = JSON.parse(await captured.blob!.text()) as {
      version: number;
      results: unknown[];
      settings: Record<string, unknown>;
    };
    equal(exportedJson.version, 2);
    equal(exportedJson.results.length, 1);
    equal(exportedJson.settings["lesson.codeTargetSpeed"], 145);
    equal(exportedJson.settings["keyboard.zhScheme"], "zh-sp-custom");
    equal(
      exportedJson.settings["keyboard.zhCustomScheme"],
      '{"initials":{"sh":"e"}}',
    );

    // 2) Import a v2 backup with 1 duplicate + 1 new result + updated settings.
    const importPayload = JSON.stringify({
      version: 2,
      results: [resultToJson(r1), resultToJson(r2)],
      settings: new Settings()
        .set(lessonProps.codeTargetSpeed, 180)
        .set(keyboardProps.zhScheme, Layout.ZH_SP_SD)
        .toJSON(),
    });
    const fileInput = view.container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    isNotNull(fileInput);
    const mockFile = { text: async () => importPayload } as unknown as File;
    Object.defineProperty(fileInput, "files", {
      configurable: true,
      value: [mockFile],
    });
    fireEvent.change(fileInput);

    await waitFor(() => {
      equal(currentResults.length, 2);
      equal(currentSettings.get(lessonProps.codeTargetSpeed), 180);
      equal(currentSettings.get(keyboardProps.zhScheme), Layout.ZH_SP_SD);
    });
    equal(alerts.length, 1);
  } finally {
    view.unmount();
    URL.createObjectURL = prevCreateObjectURL;
    window.alert = prevAlert;
  }
});
