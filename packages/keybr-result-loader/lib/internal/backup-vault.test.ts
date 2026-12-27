import { test } from "node:test";
import { keyboardProps } from "@keybr/keyboard";
import { ResultFaker } from "@keybr/result";
import { Settings } from "@keybr/settings";
import { equal, isNotNull, isNull } from "rich-assert";
import {
  BACKUP_REMINDER_THRESHOLD,
  buildBackupPayload,
  dismissBackupReminder,
  getBackupReminderInfo,
  hasUserCustomSettings,
  mergeBackupResults,
  parseBackupPayload,
  recordManualExport,
} from "./backup-vault.ts";
import {
  loadDesktopWebBackup,
  saveDesktopWebBackup,
} from "./keytrace-bridge.ts";

test("parseBackupPayload & mergeBackupResults handle v2 bundle, legacy array & deduplication", () => {
  const faker = new ResultFaker();
  const r1 = faker.nextResult();
  const r2 = faker.nextResult();
  const payload = buildBackupPayload([r1, r2], new Settings());
  const roundTripped: unknown = JSON.parse(JSON.stringify(payload));

  const parsed = parseBackupPayload(roundTripped);
  isNotNull(parsed);
  equal(parsed?.rawResults.length, 2);
  isNotNull(parsed?.rawSettings);

  // Merge into [r1] should only import r2 without duplicating r1.
  const merged = mergeBackupResults([r1], parsed!.rawResults);
  equal(merged.imported.length, 1);
  equal(merged.merged.length, 2);

  // Legacy verbose Result.toJSON() array format exported by older builds
  const legacy = parseBackupPayload(JSON.parse(JSON.stringify([r1])));
  isNotNull(legacy);
  equal(legacy?.rawResults.length, 1);
  isNull(legacy?.rawSettings);
  equal(mergeBackupResults([], legacy!.rawResults).imported.length, 1);

  // Invalid payloads
  isNull(parseBackupPayload(null));
  isNull(parseBackupPayload({ foo: "bar" }));
});

test("hasUserCustomSettings is false for fresh default settings and true when customized", () => {
  const defaults = new Settings();
  equal(hasUserCustomSettings(defaults), false);

  const withEmptyCustomScheme = defaults.set(keyboardProps.zhCustomScheme, "");
  equal(hasUserCustomSettings(withEmptyCustomScheme), false);

  const withCustomScheme = defaults.set(
    keyboardProps.zhCustomScheme,
    '{"name":"我的双拼"}',
  );
  equal(hasUserCustomSettings(withCustomScheme), true);
});

test("backup reminder threshold triggers after 50 new results and resets on export or dismiss", () => {
  window.localStorage.clear();

  equal(getBackupReminderInfo(10).shouldRemind, false);
  equal(getBackupReminderInfo(BACKUP_REMINDER_THRESHOLD).shouldRemind, true);
  equal(
    getBackupReminderInfo(BACKUP_REMINDER_THRESHOLD).unbackedCount,
    BACKUP_REMINDER_THRESHOLD,
  );

  dismissBackupReminder(BACKUP_REMINDER_THRESHOLD);
  equal(getBackupReminderInfo(BACKUP_REMINDER_THRESHOLD).shouldRemind, false);
  equal(
    getBackupReminderInfo(BACKUP_REMINDER_THRESHOLD + 49).shouldRemind,
    false,
  );
  equal(
    getBackupReminderInfo(BACKUP_REMINDER_THRESHOLD + 50).shouldRemind,
    true,
  );

  recordManualExport(BACKUP_REMINDER_THRESHOLD + 50);
  const afterExport = getBackupReminderInfo(BACKUP_REMINDER_THRESHOLD + 50);
  equal(afterExport.shouldRemind, false);
  equal(afterExport.unbackedCount, 0);
  isNotNull(afterExport.lastExportedAt);

  window.localStorage.clear();
});

test("saveDesktopWebBackup & loadDesktopWebBackup talk to /v1/web-backup when supported", async () => {
  const prevFetch = globalThis.fetch;
  let savedBody: string | null = null;
  let hasBackup = false;

  globalThis.fetch = async (url, init) => {
    const s = String(url);
    if (s === "http://127.0.0.1:18321/v1/health") {
      return Response.json({
        ok: true,
        active: true,
        privacyMode: "zero-plaintext",
        webBackupSupported: true,
        hasWebBackup: hasBackup,
      });
    }
    if (
      s === "http://127.0.0.1:18321/v1/web-backup" &&
      init?.method === "PUT"
    ) {
      savedBody = String(init.body ?? "");
      hasBackup = true;
      return Response.json({ ok: true, bytes: savedBody.length });
    }
    if (s === "http://127.0.0.1:18321/v1/web-backup") {
      return Response.json(JSON.parse(savedBody ?? "{}"));
    }
    throw new Error("unreachable");
  };

  try {
    isNull(await loadDesktopWebBackup());
    const sample = JSON.stringify({
      version: 2,
      exportedAt: "2026-12-27T16:00:00.000Z",
      results: [],
      settings: {},
    });
    equal(await saveDesktopWebBackup(sample), true);
    equal(savedBody, sample);
    const loaded = (await loadDesktopWebBackup()) as {
      version?: number;
    } | null;
    equal(loaded?.version, 2);
  } finally {
    globalThis.fetch = prevFetch;
  }
});
