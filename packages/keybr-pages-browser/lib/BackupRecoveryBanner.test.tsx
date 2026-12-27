import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { lessonProps } from "@keybr/lesson";
import { type Result, ResultContext, ResultFaker } from "@keybr/result";
import { resultToJson } from "@keybr/result-io";
import { Settings, SettingsContext } from "@keybr/settings";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { equal, isNotNull, isNull } from "rich-assert";
import { BackupRecoveryBanner } from "./BackupRecoveryBanner.tsx";

test("BackupRecoveryBanner detects desktop disk backup when browser is empty and restores in one click", async () => {
  window.localStorage.clear();
  const prevFetch = globalThis.fetch;
  const faker = new ResultFaker();
  const sample = faker.nextResult();

  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s === "http://127.0.0.1:18321/v1/health") {
      return Response.json({
        ok: true,
        active: true,
        privacyMode: "zero-plaintext",
        webBackupSupported: true,
        hasWebBackup: true,
      });
    }
    if (s === "http://127.0.0.1:18321/v1/web-backup") {
      return Response.json({
        version: 2,
        exportedAt: "2026-12-27T16:30:00.000Z",
        results: [resultToJson(sample)],
        settings: { "lesson.codeTargetSpeed": 180 },
      });
    }
    throw new Error("unexpected fetch: " + s);
  };

  let restoredResults: readonly Result[] = [];
  let restoredSettings = new Settings();

  const r = render(
    <FakeIntlProvider>
      <SettingsContext.Provider
        value={{
          settings: restoredSettings,
          updateSettings: (next) => {
            restoredSettings = next;
          },
        }}
      >
        <ResultContext.Provider
          value={{
            results: [],
            appendResults: () => {},
            replaceResults: (next) => {
              restoredResults = next;
            },
            clearResults: () => {},
          }}
        >
          <BackupRecoveryBanner />
        </ResultContext.Provider>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    await waitFor(() =>
      isNotNull(
        document.body.querySelector('[data-backup-recovery-banner="true"]'),
      ),
    );
    const restoreBtn = document.body.querySelector(
      '[data-backup-recovery-restore="true"]',
    ) as HTMLButtonElement;
    isNotNull(restoreBtn);
    fireEvent.click(restoreBtn);

    await waitFor(() =>
      isNotNull(
        document.body.querySelector('[data-backup-recovery-done="true"]'),
      ),
    );
    equal(restoredResults.length, 1);
    equal(restoredSettings.get(lessonProps.codeTargetSpeed), 180);
    isNull(document.body.querySelector('[data-backup-recovery-banner="true"]'));
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
    window.localStorage.clear();
  }
});
