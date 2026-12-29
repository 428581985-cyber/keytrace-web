import { deepStrictEqual, match, ok } from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { keyboardProps } from "@keybr/keyboard";
import { ResultFaker } from "@keybr/result";
import { Settings } from "@keybr/settings";
import { equal, isNotNull, isNull } from "rich-assert";
import {
  acknowledgeBrowserOnlyBackup,
  BACKUP_JSON_FILENAME,
  BACKUP_ONBOARDING_THRESHOLD,
  BACKUP_PREV_FILENAME,
  BACKUP_REMINDER_THRESHOLD,
  bindAutoBackupFolder,
  buildBackupPayload,
  clearBackupVaultAlert,
  DESKTOP_PENDING_COOLDOWN_MS,
  detectBackupEnvironment,
  dismissBackupReminder,
  getBackupOnboardingState,
  getBackupReadmeSpec,
  getBackupReminderInfo,
  getBackupVaultAlert,
  getBoundBackupFolderInfo,
  getLastMirrorTimestamps,
  hasUserCustomSettings,
  isAutoBackupFolderSupported,
  markDesktopDownloadStarted,
  mergeBackupResults,
  parseBackupPayload,
  recordManualExport,
  resetDesktopDownloadPending,
  shouldShowBackupOnboarding,
  subscribeBackupVault,
  unbindAutoBackupFolder,
  writeBoundBackupFolder,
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

const replacedProperties = new WeakMap<
  TestContext,
  Map<object, Set<PropertyKey>>
>();

function replaceProperty(
  t: TestContext,
  target: object,
  key: PropertyKey,
  value: unknown,
): void {
  let targets = replacedProperties.get(t);
  if (targets == null) replacedProperties.set(t, (targets = new Map()));
  let keys = targets.get(target);
  if (keys == null) targets.set(target, (keys = new Set()));
  if (!keys.has(key)) {
    const descriptor = Object.getOwnPropertyDescriptor(target, key);
    t.after(() => {
      if (descriptor) Object.defineProperty(target, key, descriptor);
      else Reflect.deleteProperty(target, key);
    });
    keys.add(key);
  }
  Object.defineProperty(target, key, {
    configurable: true,
    writable: true,
    value,
  });
}

function backupJson(count: number, settings = new Settings()): string {
  const faker = new ResultFaker();
  return JSON.stringify(
    buildBackupPayload(
      Array.from({ length: count }, () => faker.nextResult()),
      settings,
    ),
  );
}

async function mockBackupFolder(
  t: TestContext,
  initialFiles: Record<string, string> = {},
) {
  // Real directory handles are structured-cloneable. Keep our in-memory methods
  // intact while exercising the browser test environment's actual IndexedDB.
  t.mock.method(globalThis, "structuredClone", <T>(value: T): T => value);
  await unbindAutoBackupFolder();
  window.localStorage.clear();
  const files = new Map(Object.entries(initialFiles));
  const writes: string[] = [];
  const state = {
    permission: "granted" as PermissionState,
    requestedPermission: "granted" as PermissionState,
    accessError: null as Error | null,
    writeError: null as Error | null,
    writeErrorFilename: null as string | null,
    closeError: null as Error | null,
    readError: null as Error | null,
    requestCount: 0,
    abortCount: 0,
  };
  const handle = {
    kind: "directory",
    name: "KeyTrace Backups",
    queryPermission: t.mock.fn(async (descriptor: unknown) => {
      deepStrictEqual(descriptor, { mode: "readwrite" });
      return state.permission;
    }),
    requestPermission: t.mock.fn(async (descriptor: unknown) => {
      deepStrictEqual(descriptor, { mode: "readwrite" });
      state.requestCount++;
      return state.requestedPermission;
    }),
    async getFileHandle(name: string, options?: { readonly create?: boolean }) {
      if (state.accessError) throw state.accessError;
      if (!files.has(name)) {
        if (!options?.create)
          throw new DOMException("Missing file", "NotFoundError");
        files.set(name, "");
      }
      return {
        async getFile() {
          if (state.readError) throw state.readError;
          return { text: async () => files.get(name)! };
        },
        async createWritable() {
          let pending = "";
          return {
            async write(text: string) {
              if (
                state.writeError &&
                (state.writeErrorFilename == null ||
                  state.writeErrorFilename === name)
              )
                throw state.writeError;
              pending = text;
            },
            async close() {
              if (state.closeError && name === BACKUP_JSON_FILENAME)
                throw state.closeError;
              files.set(name, pending);
              writes.push(name);
            },
            async abort() {
              state.abortCount++;
            },
          };
        },
      };
    },
  };
  const picker = t.mock.fn(async (options: unknown) => {
    deepStrictEqual(options, {
      id: "keytrace-backup-dir",
      startIn: "documents",
      mode: "readwrite",
    });
    return handle;
  });
  replaceProperty(t, window, "showDirectoryPicker", picker);
  t.after(async () => {
    await unbindAutoBackupFolder();
    window.localStorage.clear();
  });
  const bind = (
    locale = "zh-CN",
    results = [new ResultFaker().nextResult()],
    settings = new Settings(),
  ) => bindAutoBackupFolder({ locale, results, settings });
  return { files, writes, state, handle, picker, bind };
}

test("backup README uses locale filenames and factual recovery instructions", () => {
  const zh = getBackupReadmeSpec("zh-CN");
  const en = getBackupReadmeSpec("en-US");
  equal(zh.filename, "备份说明-请勿误删.txt");
  equal(getBackupReadmeSpec("ZH-tw").filename, zh.filename);
  equal(en.filename, "README-Backup-Do-Not-Delete.txt");
  equal(getBackupReadmeSpec("fr").filename, en.filename);
  for (const { content } of [zh, en]) {
    ok(!/[!！]/.test(content));
    ok(content.includes("app.keytrace.me"));
    ok(content.includes(BACKUP_JSON_FILENAME));
    ok(content.includes(BACKUP_PREV_FILENAME));
    ok(content.includes("https://app.keytrace.me/profile"));
    match(content, /1\.[\s\S]*2\.[\s\S]*3\./);
  }
  match(zh.content, /本地自动备份/);
  match(zh.content, /最新备份/);
  match(zh.content, /上一次备份/);
  match(zh.content, /「导入数据」/);
  match(zh.content, /「本地防丢保护」.*自动合并并恢复/);
  match(en.content, /local automatic backups/);
  match(en.content, /latest backup/);
  match(en.content, /previous backup/);
  match(en.content, /Import Data/);
  match(en.content, /Local Anti-Loss Protection.*merge and restore/);
});

for (const [ua, os] of [
  ["Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "windows"],
  ["Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)", "macos"],
  ["Mozilla/5.0 (X11; Linux x86_64)", "linux"],
  ["Mozilla/5.0 (Linux; Android 15)", "mobile"],
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "mobile"],
  ["Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)", "mobile"],
  ["Mozilla/5.0 (iPod; CPU iPhone OS 18_0 like Mac OS X)", "mobile"],
] as const) {
  test(`backup environment detects ${os}: ${ua}`, (t) => {
    replaceProperty(t, navigator, "userAgent", ua);
    replaceProperty(t, window, "showDirectoryPicker", () => {});
    deepStrictEqual(detectBackupEnvironment(), {
      os,
      directoryPickerSupported: true,
    });
    replaceProperty(t, window, "showDirectoryPicker", undefined);
    deepStrictEqual(detectBackupEnvironment(), {
      os,
      directoryPickerSupported: false,
    });
  });
}

test("directory support requires window, IndexedDB and a callable directory picker", (t) => {
  replaceProperty(t, window, "showDirectoryPicker", "not a function");
  equal(isAutoBackupFolderSupported(), false);
  replaceProperty(t, window, "showDirectoryPicker", () => {});
  replaceProperty(t, globalThis, "indexedDB", undefined);
  equal(isAutoBackupFolderSupported(), false);
  replaceProperty(t, globalThis, "window", undefined);
  equal(isAutoBackupFolderSupported(), false);
});

test("binding creates a directory backup and localized README once", async (t) => {
  const folder = await mockBackupFolder(t);
  equal(await getBoundBackupFolderInfo(), null);
  const result = await folder.bind();
  ok(result.ok);
  equal(result.name, folder.handle.name);
  equal(result.existingBackup, null);
  equal(result.mergedResultCount, 1);
  equal(folder.picker.mock.callCount(), 1);
  equal(JSON.parse(folder.files.get(BACKUP_JSON_FILENAME)!).results.length, 1);
  const readme = getBackupReadmeSpec("zh-CN");
  equal(folder.files.get(readme.filename), readme.content);
  equal(folder.files.has(BACKUP_PREV_FILENAME), false);
  deepStrictEqual(await getBoundBackupFolderInfo(), {
    name: folder.handle.name,
    permission: "granted",
  });
  isNotNull(getLastMirrorTimestamps().fileAt);
  folder.files.set(readme.filename, "Owner's instructions");
  ok((await folder.bind()).ok);
  equal(folder.files.get(readme.filename), "Owner's instructions");
  equal(folder.writes.filter((name) => name === readme.filename).length, 1);
  await unbindAutoBackupFolder();
  equal(await getBoundBackupFolderInfo(), null);
  ok(folder.files.has(BACKUP_JSON_FILENAME));
});

test("binding merges disk records without duplicates, adopts disk settings and rotates exact original text", async (t) => {
  const faker = new ResultFaker();
  const r1 = faker.nextResult();
  const r2 = faker.nextResult();
  const diskSettings = new Settings().set(
    keyboardProps.zhCustomScheme,
    "disk scheme",
  );
  const original = JSON.stringify(
    buildBackupPayload([r1, r2], diskSettings),
    null,
    4,
  );
  const folder = await mockBackupFolder(t, {
    [BACKUP_JSON_FILENAME]: original,
  });
  const result = await folder.bind("en-US", [r2]);
  ok(result.ok);
  equal(result.mergedResultCount, 2);
  equal(result.existingBackup?.rawResults.length, 2);
  const written = parseBackupPayload(
    JSON.parse(folder.files.get(BACKUP_JSON_FILENAME)!),
  )!;
  equal(mergeBackupResults([], written.rawResults).merged.length, 2);
  deepStrictEqual(written.rawSettings, diskSettings.toJSON());
  equal(folder.files.get(BACKUP_PREV_FILENAME), original);
  equal(
    folder.files.get(getBackupReadmeSpec("en-US").filename),
    getBackupReadmeSpec("en-US").content,
  );
});

test("binding preserves custom local settings over disk settings", async (t) => {
  const folder = await mockBackupFolder(t, {
    [BACKUP_JSON_FILENAME]: backupJson(2, new Settings({ custom: "disk" })),
  });
  const localSettings = new Settings({ custom: "local" });
  ok((await folder.bind("en-US", [], localSettings)).ok);
  deepStrictEqual(
    JSON.parse(folder.files.get(BACKUP_JSON_FILENAME)!).settings,
    localSettings.toJSON(),
  );
});

test("binding restores settings-only backups", async (t) => {
  const folder = await mockBackupFolder(t, {
    [BACKUP_JSON_FILENAME]: backupJson(0, new Settings({ custom: "disk" })),
  });
  const result = await folder.bind("en-US", []);
  ok(result.ok);
  equal(result.mergedResultCount, 0);
  deepStrictEqual(
    JSON.parse(folder.files.get(BACKUP_JSON_FILENAME)!).settings,
    { custom: "disk" },
  );
  ok(folder.files.has(BACKUP_PREV_FILENAME));
});

for (const [name, message, expected] of [
  ["AbortError", "User cancelled", "picker_failed"],
  ["NotAllowedError", "Permission rejected", "permission_denied"],
  ["SecurityError", "System directory", "system_dir_blocked"],
  ["SecurityError", "Sensitive location", "system_dir_blocked"],
  [
    "SecurityError",
    "The directory contains restricted files",
    "system_dir_blocked",
  ],
  ["SecurityError", "Unavailable in private browsing", "incognito_blocked"],
  ["UnknownError", "Unexpected failure", "picker_failed"],
] as const) {
  test(`binding maps ${name}: ${message}`, async (t) => {
    const folder = await mockBackupFolder(t);
    replaceProperty(t, window, "showDirectoryPicker", async () => {
      throw new DOMException(message, name);
    });
    deepStrictEqual(await folder.bind(), {
      ok: false,
      error: expected,
      ...(name === "AbortError" ? { cancelled: true } : {}),
    });
    equal(folder.files.size, 0);
    equal(await getBoundBackupFolderInfo(), null);
  });
}

test("unsupported environments reject binding and writes", async (t) => {
  replaceProperty(t, window, "showDirectoryPicker", undefined);
  deepStrictEqual(
    await bindAutoBackupFolder({
      locale: "en-US",
      results: [],
      settings: new Settings(),
    }),
    { ok: false, error: "unsupported" },
  );
  deepStrictEqual(await writeBoundBackupFolder(backupJson(1)), {
    ok: false,
    reason: "unsupported",
  });
});

test("writing without a stored folder returns no_folder", async (t) => {
  await mockBackupFolder(t);
  deepStrictEqual(await writeBoundBackupFolder(backupJson(1)), {
    ok: false,
    reason: "no_folder",
  });
});

test("folder writes rotate exact valid prior JSON, create locale README once, and clear alerts", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  const original = folder.files.get(BACKUP_JSON_FILENAME)!;
  const payload = backupJson(2);
  deepStrictEqual(await writeBoundBackupFolder(payload, { locale: "en-US" }), {
    ok: true,
  });
  equal(folder.files.get(BACKUP_PREV_FILENAME), original);
  equal(folder.files.get(BACKUP_JSON_FILENAME), payload);
  const readme = getBackupReadmeSpec("en-US");
  equal(folder.files.get(readme.filename), readme.content);
  folder.files.set(readme.filename, "Keep this text");
  ok((await writeBoundBackupFolder(payload, { locale: "en-US" })).ok);
  equal(folder.files.get(readme.filename), "Keep this text");
  equal(getBackupVaultAlert(), null);
});

test("drop guard blocks data loss and exposes recovery payload until explicit force overwrite", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  const disk = backupJson(3);
  folder.files.set(BACKUP_JSON_FILENAME, disk);
  const local = backupJson(1);
  const writesBefore = folder.writes.length;
  const result = await writeBoundBackupFolder(local);
  ok(!result.ok && result.reason === "drop_guard");
  deepStrictEqual(result.dropGuard, {
    diskResultCount: 3,
    localResultCount: 1,
    payload: parseBackupPayload(JSON.parse(disk)),
  });
  deepStrictEqual(getBackupVaultAlert(), {
    type: "drop_guard",
    folderName: folder.handle.name,
    ...result.dropGuard,
  });
  equal(folder.writes.length, writesBefore);
  equal(folder.files.get(BACKUP_JSON_FILENAME), disk);
  equal(getLastMirrorTimestamps().fileAt != null, true);
  deepStrictEqual(
    await writeBoundBackupFolder(local, { forceOverwrite: true }),
    { ok: true },
  );
  equal(folder.files.get(BACKUP_PREV_FILENAME), disk);
  equal(folder.files.get(BACKUP_JSON_FILENAME), local);
  equal(getBackupVaultAlert(), null);
});

for (const invalid of [
  "{broken",
  "null",
  '{"unrelated":true}',
  "[]",
  '{"results":[],"settings":{}}',
]) {
  test(`rotation preserves previous backup when current is invalid or empty: ${invalid}`, async (t) => {
    const folder = await mockBackupFolder(t);
    ok((await folder.bind()).ok);
    folder.files.set(BACKUP_JSON_FILENAME, invalid);
    folder.files.set(BACKUP_PREV_FILENAME, "Earlier valid backup");
    ok((await writeBoundBackupFolder(backupJson(1))).ok);
    equal(folder.files.get(BACKUP_PREV_FILENAME), "Earlier valid backup");
  });
}

test("settings-only valid backups are rotated", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  const disk = backupJson(0, new Settings({ custom: "disk" }));
  folder.files.set(BACKUP_JSON_FILENAME, disk);
  ok((await writeBoundBackupFolder(backupJson(1))).ok);
  equal(folder.files.get(BACKUP_PREV_FILENAME), disk);
});

for (const [name, reason] of [
  ["NotFoundError", "folder_missing"],
  ["NotAllowedError", "permission_denied"],
] as const) {
  test(`writes surface ${reason} and set an alert on ${name}`, async (t) => {
    const folder = await mockBackupFolder(t);
    ok((await folder.bind()).ok);
    const before = folder.files.get(BACKUP_JSON_FILENAME);
    folder.state.accessError = new DOMException("Folder inaccessible", name);
    deepStrictEqual(await writeBoundBackupFolder(backupJson(2)), {
      ok: false,
      reason,
    });
    deepStrictEqual(getBackupVaultAlert(), {
      type: reason,
      folderName: folder.handle.name,
    });
    equal(folder.files.get(BACKUP_JSON_FILENAME), before);
    clearBackupVaultAlert();
    equal(getBackupVaultAlert(), null);
  });
}

test("denied permissions set an alert without requesting permission or writing", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  folder.state.permission = "denied";
  const count = folder.writes.length;
  deepStrictEqual(
    await writeBoundBackupFolder(backupJson(2), { requestPermission: true }),
    { ok: false, reason: "permission_denied" },
  );
  deepStrictEqual(getBackupVaultAlert(), {
    type: "permission_denied",
    folderName: folder.handle.name,
  });
  equal(folder.state.requestCount, 0);
  equal(folder.writes.length, count);
  equal((await getBoundBackupFolderInfo())?.permission, "denied");
});

test("prompt permission requires explicit request and uses its outcome", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  folder.state.permission = "prompt";
  deepStrictEqual(await writeBoundBackupFolder(backupJson(2)), {
    ok: false,
    reason: "permission_prompt",
  });
  equal(folder.state.requestCount, 0);
  folder.state.requestedPermission = "prompt";
  deepStrictEqual(
    await writeBoundBackupFolder(backupJson(2), { requestPermission: true }),
    { ok: false, reason: "permission_prompt" },
  );
  folder.state.requestedPermission = "denied";
  deepStrictEqual(
    await writeBoundBackupFolder(backupJson(2), { requestPermission: true }),
    { ok: false, reason: "permission_denied" },
  );
  folder.state.requestedPermission = "granted";
  ok(
    (await writeBoundBackupFolder(backupJson(2), { requestPermission: true }))
      .ok,
  );
  equal(folder.state.requestCount, 3);
  equal(getBackupVaultAlert(), null);
});

test("failed writes abort the stream and preserve the latest backup", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  const original = folder.files.get(BACKUP_JSON_FILENAME);
  folder.state.writeError = new Error("Disk full");
  folder.state.writeErrorFilename = BACKUP_JSON_FILENAME;
  deepStrictEqual(await writeBoundBackupFolder(backupJson(2)), {
    ok: false,
    reason: "write_failed",
  });
  equal(folder.files.get(BACKUP_JSON_FILENAME), original);
  equal(folder.files.get(BACKUP_PREV_FILENAME), original);
  equal(folder.state.abortCount, 1);
  deepStrictEqual(await folder.bind(), { ok: false, error: "write_failed" });
});

test("failed close preserves the latest backup and its rotated recovery copy", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  const original = folder.files.get(BACKUP_JSON_FILENAME);
  folder.state.closeError = new Error("Commit failed");
  deepStrictEqual(await writeBoundBackupFolder(backupJson(2)), {
    ok: false,
    reason: "write_failed",
  });
  equal(folder.files.get(BACKUP_JSON_FILENAME), original);
  equal(folder.files.get(BACKUP_PREV_FILENAME), original);
  equal(folder.state.abortCount, 1);
});

test("invalid outgoing JSON is rejected before rotation or overwrite", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  const count = folder.writes.length;
  deepStrictEqual(
    await writeBoundBackupFolder("{broken", { forceOverwrite: true }),
    { ok: false, reason: "write_failed" },
  );
  equal(folder.writes.length, count);
});

test("writes recreate a missing backup file without rotating an absent generation", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  folder.files.delete(BACKUP_JSON_FILENAME);
  const payload = backupJson(1);
  ok((await writeBoundBackupFolder(payload)).ok);
  equal(folder.files.get(BACKUP_JSON_FILENAME), payload);
  equal(folder.files.has(BACKUP_PREV_FILENAME), false);
});

test("read failures preserve both generations and never treat an unreadable file as empty", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  const original = folder.files.get(BACKUP_JSON_FILENAME);
  folder.files.set(BACKUP_PREV_FILENAME, "Keep previous");
  folder.state.readError = new DOMException(
    "File disappeared",
    "NotFoundError",
  );
  deepStrictEqual(await writeBoundBackupFolder(backupJson(2)), {
    ok: false,
    reason: "folder_missing",
  });
  folder.state.readError = new DOMException(
    "File is inaccessible",
    "NotAllowedError",
  );
  deepStrictEqual(await writeBoundBackupFolder(backupJson(2)), {
    ok: false,
    reason: "permission_denied",
  });
  equal(folder.files.get(BACKUP_JSON_FILENAME), original);
  equal(folder.files.get(BACKUP_PREV_FILENAME), "Keep previous");
});

test("binding does not overwrite either generation when reading the disk backup fails", async (t) => {
  const original = backupJson(3);
  const folder = await mockBackupFolder(t, {
    [BACKUP_JSON_FILENAME]: original,
    [BACKUP_PREV_FILENAME]: "Keep previous",
  });
  folder.state.readError = new DOMException(
    "Read permission denied",
    "NotAllowedError",
  );
  deepStrictEqual(await folder.bind(), {
    ok: false,
    error: "permission_denied",
  });
  equal(folder.files.get(BACKUP_JSON_FILENAME), original);
  equal(folder.files.get(BACKUP_PREV_FILENAME), "Keep previous");
  equal(folder.writes.length, 0);
  equal(await getBoundBackupFolderInfo(), null);
});

test("handle persistence failures are reported instead of claiming a successful binding", async (t) => {
  const folder = await mockBackupFolder(t);
  t.mock.method(indexedDB, "open", () => {
    throw new Error("IndexedDB unavailable");
  });
  deepStrictEqual(await folder.bind(), { ok: false, error: "write_failed" });
  equal(getLastMirrorTimestamps().fileAt, null);
  // Restore storage before the fixture unbinds in its teardown.
  t.mock.restoreAll();
});

test("stored handles must be directories with a getFileHandle method under auto-backup-dir", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("keytrace-backup-vault", 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    const stored = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction("handles", "readonly");
      const request = tx.objectStore("handles").get("auto-backup-dir");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    equal(stored, folder.handle);
    for (const invalid of [
      { kind: "file", name: "Legacy" },
      { kind: "directory", name: "Incomplete" },
      { ...folder.handle, kind: "file" },
    ]) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("handles", "readwrite");
        tx.objectStore("handles").put(invalid, "auto-backup-dir");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      equal(await getBoundBackupFolderInfo(), null);
      deepStrictEqual(await writeBoundBackupFolder(backupJson(1)), {
        ok: false,
        reason: "no_folder",
      });
    }
  } finally {
    db.close();
  }
});

test("concurrent writes serialize drop guards and preserve the larger backup", async (t) => {
  const folder = await mockBackupFolder(t);
  ok((await folder.bind()).ok);
  const larger = backupJson(3);
  const [first, second] = await Promise.all([
    writeBoundBackupFolder(larger),
    writeBoundBackupFolder(backupJson(2)),
  ]);
  ok(first.ok);
  ok(!second.ok && second.reason === "drop_guard");
  equal(folder.files.get(BACKUP_JSON_FILENAME), larger);
});

test("onboarding starts at five lessons and is suppressed by active mirrors or upgrade reminders", () => {
  window.localStorage.clear();
  const base = {
    resultCount: BACKUP_ONBOARDING_THRESHOLD,
    desktopBackupReady: false,
    desktopNeedsUpgrade: false,
    boundFolder: null,
  };
  equal(getBackupOnboardingState().status, "unseen");
  equal(shouldShowBackupOnboarding({ ...base, resultCount: 4 }), false);
  equal(shouldShowBackupOnboarding(base), true);
  equal(
    shouldShowBackupOnboarding({ ...base, desktopBackupReady: true }),
    false,
  );
  equal(
    shouldShowBackupOnboarding({ ...base, desktopNeedsUpgrade: true }),
    false,
  );
  equal(
    shouldShowBackupOnboarding({
      ...base,
      boundFolder: { name: "Backup", permission: "granted" },
    }),
    false,
  );
  equal(
    shouldShowBackupOnboarding({
      ...base,
      boundFolder: { name: "Backup", permission: "prompt" },
    }),
    true,
  );
  equal(
    shouldShowBackupOnboarding({
      ...base,
      boundFolder: { name: "Backup", permission: "denied" },
    }),
    true,
  );
});

test("browser-only acknowledgement persists and suppresses future onboarding", () => {
  window.localStorage.clear();
  acknowledgeBrowserOnlyBackup(5);
  equal(getBackupOnboardingState().status, "browser_only");
  equal(getBackupOnboardingState().browserOnlyResultCount, 5);
  equal(
    shouldShowBackupOnboarding({
      resultCount: 500,
      desktopBackupReady: false,
      desktopNeedsUpgrade: false,
      boundFolder: null,
    }),
    false,
  );
  resetDesktopDownloadPending();
  equal(getBackupOnboardingState().status, "browser_only");
  window.localStorage.clear();
});

test("desktop download postpones onboarding for exactly three days without mutating eligibility state", (t) => {
  window.localStorage.clear();
  const start = Date.UTC(2026, 11, 29);
  t.mock.method(Date, "now", () => start);
  markDesktopDownloadStarted();
  const state = getBackupOnboardingState();
  equal(state.status, "desktop_pending");
  equal(state.desktopDownloadStartedAt, start);
  const base = {
    resultCount: 5,
    desktopBackupReady: false,
    desktopNeedsUpgrade: false,
    boundFolder: null,
  };
  equal(shouldShowBackupOnboarding(base), false);
  equal(
    shouldShowBackupOnboarding({
      ...base,
      now: start + DESKTOP_PENDING_COOLDOWN_MS - 1,
    }),
    false,
  );
  equal(
    shouldShowBackupOnboarding({
      ...base,
      now: start + DESKTOP_PENDING_COOLDOWN_MS,
    }),
    true,
  );
  deepStrictEqual(getBackupOnboardingState(), state);
  resetDesktopDownloadPending();
  equal(getBackupOnboardingState().status, "unseen");
  equal(getBackupOnboardingState().desktopDownloadStartedAt, null);
  equal(shouldShowBackupOnboarding(base), true);
  window.localStorage.clear();
});

test("vault subscribers receive onboarding and cross-tab backup storage changes once", () => {
  window.localStorage.clear();
  let changes = 0;
  const unsubscribe = subscribeBackupVault(() => {
    changes++;
  });
  const another = subscribeBackupVault(() => {});
  acknowledgeBrowserOnlyBackup(5);
  equal(changes, 1);
  window.dispatchEvent(
    new window.StorageEvent("storage", {
      key: "keybr.backup.onboardingStatus.v1",
    }),
  );
  equal(changes, 2);
  window.dispatchEvent(
    new window.StorageEvent("storage", {
      key: "keybr.backup.lastExportedAt.v1",
    }),
  );
  equal(changes, 3);
  window.dispatchEvent(
    new window.StorageEvent("storage", { key: "unrelated" }),
  );
  equal(changes, 3);
  window.dispatchEvent(new window.StorageEvent("storage", { key: null }));
  equal(changes, 4);
  unsubscribe();
  another();
  window.dispatchEvent(
    new window.StorageEvent("storage", {
      key: "keybr.backup.onboardingStatus.v1",
    }),
  );
  equal(changes, 4);
  window.localStorage.clear();
});
