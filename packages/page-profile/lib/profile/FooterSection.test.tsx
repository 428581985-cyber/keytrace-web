import { deepStrictEqual, match, ok } from "node:assert/strict";
import { beforeEach, test, type TestContext } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { keyboardProps, Layout } from "@keybr/keyboard";
import { lessonProps } from "@keybr/lesson";
import { type Result, ResultContext, ResultFaker } from "@keybr/result";
import { resultToJson } from "@keybr/result-io";
import {
  BACKUP_JSON_FILENAME,
  BACKUP_PREV_FILENAME,
  bindAutoBackupFolder,
  buildBackupPayload,
  clearBackupVaultAlert,
  DESKTOP_DOWNLOAD_DIRECT_URL,
  DESKTOP_RELEASES_FALLBACK_URL,
  getBackupReadmeSpec,
  getBackupVaultAlert,
  getBoundBackupFolderInfo,
  unbindAutoBackupFolder,
} from "@keybr/result-loader";
import { Settings, SettingsContext } from "@keybr/settings";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { equal, isNotNull, isNull } from "rich-assert";
import {
  FooterSection,
  type KeyTraceBackupFile,
  parseBackupPayload,
} from "./FooterSection.tsx";

beforeEach(async (context) => {
  const t = context as TestContext;
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Desktop disconnected");
  });
  await unbindAutoBackupFolder();
  clearBackupVaultAlert();
  window.localStorage.clear();
});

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

test("FooterSection hides manual reminder and redundant folder row when desktop v0.6.2+ mirror is active", async () => {
  const faker = new ResultFaker();
  const manyResults: Result[] = [];
  for (let i = 0; i < 60; i++) {
    manyResults.push(faker.nextResult({ layout: Layout.EN_US }));
  }

  const prevFetch = globalThis.fetch;
  const prevPicker = (window as unknown as Record<string, unknown>)
    .showDirectoryPicker;
  (window as unknown as Record<string, unknown>).showDirectoryPicker =
    async () => ({});
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        ok: true,
        active: true,
        version: "v0.6.3",
        webBackupSupported: true,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )) as typeof fetch;

  const view = render(
    <FakeIntlProvider>
      <SettingsContext.Provider
        value={{ settings: new Settings(), updateSettings: () => {} }}
      >
        <ResultContext.Provider
          value={{
            results: manyResults,
            appendResults: () => {},
            replaceResults: () => {},
            clearResults: () => {},
          }}
        >
          <FooterSection />
        </ResultContext.Provider>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    await waitFor(() => {
      isNotNull(view.container.querySelector('[data-vault-desktop="true"]'));
    });
    isNull(view.container.querySelector('[data-backup-reminder="true"]'));
    isNull(
      view.container.querySelector('[data-desktop-upgrade-reminder="true"]'),
    );
    isNull(view.container.querySelector('[data-vault-file-row="true"]'));
  } finally {
    view.unmount();
    globalThis.fetch = prevFetch;
    if (prevPicker === undefined) {
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    } else {
      (window as unknown as Record<string, unknown>).showDirectoryPicker =
        prevPicker;
    }
  }
});

test("FooterSection shows desktop upgrade notice instead of manual JSON nag on legacy desktop", async () => {
  const faker = new ResultFaker();
  const manyResults: Result[] = [];
  for (let i = 0; i < 60; i++) {
    manyResults.push(faker.nextResult({ layout: Layout.EN_US }));
  }

  const prevFetch = globalThis.fetch;
  const prevPicker = (window as unknown as Record<string, unknown>)
    .showDirectoryPicker;
  (window as unknown as Record<string, unknown>).showDirectoryPicker =
    async () => ({});
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        ok: true,
        active: true,
        version: "v0.6.0",
        webBackupSupported: false,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )) as typeof fetch;

  const view = render(
    <FakeIntlProvider>
      <SettingsContext.Provider
        value={{ settings: new Settings(), updateSettings: () => {} }}
      >
        <ResultContext.Provider
          value={{
            results: manyResults,
            appendResults: () => {},
            replaceResults: () => {},
            clearResults: () => {},
          }}
        >
          <FooterSection />
        </ResultContext.Provider>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    await waitFor(() => {
      isNotNull(
        view.container.querySelector('[data-vault-desktop-upgrade="true"]'),
      );
      isNotNull(
        view.container.querySelector('[data-desktop-upgrade-reminder="true"]'),
      );
    });
    isNull(view.container.querySelector('[data-backup-reminder="true"]'));
    const upgrade = view.container.querySelector(
      '[data-desktop-upgrade-reminder="true"]',
    );
    equal(
      upgrade?.querySelector("a")?.getAttribute("href"),
      DESKTOP_DOWNLOAD_DIRECT_URL,
    );
    equal(
      upgrade?.querySelectorAll("a")[1]?.getAttribute("href"),
      DESKTOP_RELEASES_FALLBACK_URL,
    );
    isNull(view.container.querySelector('[data-vault-file-row="true"]'));
  } finally {
    view.unmount();
    globalThis.fetch = prevFetch;
    if (prevPicker === undefined) {
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    } else {
      (window as unknown as Record<string, unknown>).showDirectoryPicker =
        prevPicker;
    }
  }
});

const replacedProperties = new WeakMap<TestContext, Map<object, Set<string>>>();

function replaceProperty(
  t: TestContext,
  target: object,
  key: string,
  value: unknown,
) {
  let targets = replacedProperties.get(t);
  if (targets == null) replacedProperties.set(t, (targets = new Map()));
  let keys = targets.get(target);
  if (keys == null) targets.set(target, (keys = new Set()));
  if (!keys.has(key)) {
    const descriptor = Object.getOwnPropertyDescriptor(target, key);
    t.after(() => {
      if (descriptor != null) Object.defineProperty(target, key, descriptor);
      else Reflect.deleteProperty(target, key);
    });
    keys.add(key);
  }
  Object.defineProperty(target, key, { configurable: true, value });
}

function mockFolder(t: TestContext, initialFiles: Record<string, string> = {}) {
  // Browser handles are cloneable; preserve this in-memory handle's methods in IDB.
  t.mock.method(globalThis, "structuredClone", <T,>(value: T): T => value);
  const files = new Map(Object.entries(initialFiles));
  const state = {
    permission: "granted" as PermissionState,
    missing: false,
    writeFailed: false,
    requests: 0,
  };
  const handle = {
    kind: "directory",
    name: "KeyTrace Backups",
    queryPermission: async () => state.permission,
    requestPermission: async () => {
      state.requests++;
      return (state.permission = "granted");
    },
    async getFileHandle(name: string, options?: { create?: boolean }) {
      if (state.missing || (!files.has(name) && !options?.create)) {
        throw new DOMException("Missing", "NotFoundError");
      }
      return {
        getFile: async () => ({ text: async () => files.get(name) ?? "" }),
        createWritable: async () => {
          let pending = "";
          return {
            write: async (text: string) => {
              if (state.writeFailed) throw new Error("Disk unavailable");
              pending = text;
            },
            close: async () => {
              files.set(name, pending);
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
  return { files, state, picker };
}

function renderFooter(
  t: TestContext,
  {
    results = [] as readonly Result[],
    settings = new Settings(),
    locale = "en",
  } = {},
) {
  const current = { results, settings };
  const view = render(
    <IntlProvider
      locale={locale}
      defaultLocale="en"
      messages={{}}
      onError={() => {}}
    >
      <SettingsContext.Provider
        value={{
          settings,
          updateSettings: (next) => {
            current.settings = next;
          },
        }}
      >
        <ResultContext.Provider
          value={{
            results,
            appendResults: () => {},
            replaceResults: (next) => {
              current.results = next;
            },
            clearResults: () => {},
          }}
        >
          <FooterSection />
        </ResultContext.Provider>
      </SettingsContext.Provider>
    </IntlProvider>,
  );
  t.after(async () => {
    view.unmount();
    await unbindAutoBackupFolder();
  });
  return { view, current };
}

test("FooterSection binds an empty folder, syncs and unbinds without deleting backups", async (t) => {
  const { files, picker } = mockFolder(t);
  const { view } = renderFooter(t, {
    results: [new ResultFaker().nextResult()],
  });
  const bind = await view.findByRole("button", {
    name: "Select backup folder",
  });
  equal(bind.getAttribute("data-bind-backup-file"), "true");
  fireEvent.click(bind);
  await view.findByText(/Bound folder/);
  equal(picker.mock.callCount(), 1);
  equal((await getBoundBackupFolderInfo())?.name, "KeyTrace Backups");
  ok(files.has(BACKUP_JSON_FILENAME));
  ok(files.has(getBackupReadmeSpec("en").filename));
  isNotNull(view.container.querySelector('[data-vault-folder-row="true"]'));
  fireEvent.click(view.getByRole("button", { name: "Sync now" }));
  await view.findByText("Latest backup written.");
  ok(files.has(BACKUP_PREV_FILENAME));
  await waitFor(() => {
    equal(
      view.getByRole("button", { name: "Unbind" }).hasAttribute("disabled"),
      false,
    );
  });
  fireEvent.click(view.getByRole("button", { name: "Unbind" }));
  await view.findByRole("button", { name: "Select backup folder" });
  isNull(await getBoundBackupFolderInfo());
  ok(files.has(BACKUP_JSON_FILENAME));
});

for (const customized of [false, true]) {
  test(`FooterSection merges directory history on binding and ${customized ? "preserves custom" : "restores default"} settings`, async (t) => {
    const faker = new ResultFaker();
    const r1 = faker.nextResult();
    const r2 = faker.nextResult();
    const r3 = faker.nextResult();
    const diskSettings = new Settings().set(lessonProps.codeTargetSpeed, 180);
    const original = JSON.stringify(buildBackupPayload([r1, r2], diskSettings));
    const { files } = mockFolder(t, { [BACKUP_JSON_FILENAME]: original });
    const { view, current } = renderFooter(t, {
      results: [r2, r3],
      settings: customized
        ? new Settings().set(lessonProps.codeTargetSpeed, 145)
        : new Settings(),
      locale: "zh",
    });
    fireEvent.click(
      await view.findByRole("button", { name: "选择备份文件夹" }),
    );
    await view.findByText(
      "已绑定目录「KeyTrace Backups」并合并历史记录，当前共 3 轮。",
    );
    deepStrictEqual(
      current.results.map(resultToJson),
      [r1, r2, r3].map(resultToJson),
    );
    equal(
      current.settings.get(lessonProps.codeTargetSpeed),
      customized ? 145 : 180,
    );
    const saved = JSON.parse(
      files.get(BACKUP_JSON_FILENAME)!,
    ) as KeyTraceBackupFile;
    deepStrictEqual(saved.results, current.results.map(resultToJson));
    equal(saved.settings["lesson.codeTargetSpeed"], customized ? 145 : 180);
    equal(files.get(BACKUP_PREV_FILENAME), original);
  });
}

for (const permission of ["prompt", "denied"] as const) {
  test(`FooterSection offers the correct folder action for ${permission} permission`, async (t) => {
    const { state, picker } = mockFolder(t);
    const result = new ResultFaker().nextResult();
    ok(
      (
        await bindAutoBackupFolder({
          locale: "zh",
          results: [result],
          settings: new Settings(),
        })
      ).ok,
    );
    state.permission = permission;
    const { view } = renderFooter(t, { results: [result], locale: "zh" });
    if (permission === "prompt") {
      await view.findByText(/需重新授权后恢复自动写入/);
      fireEvent.click(
        await view.findByRole("button", { name: "重新授权并同步" }),
      );
      await view.findByText("已写入最新备份。");
      equal(state.requests, 1);
      equal(picker.mock.callCount(), 1);
    } else {
      await view.findByText(/浏览器已拒绝写入权限，当前仅保存于浏览器本地/);
      state.permission = "granted";
      fireEvent.click(view.getByRole("button", { name: "重新选择目录" }));
      await view.findByText(/已绑定目录/);
      equal(picker.mock.callCount(), 2);
      equal(state.requests, 0);
    }
    await view.findByRole("button", { name: "立即同步" });
  });
}

for (const [name, message, expected] of [
  [
    "SecurityError",
    "Sensitive system directory",
    "浏览器不允许直接访问系统目录",
  ],
  ["SecurityError", "Private browsing", "当前浏览环境限制了目录访问"],
  ["NotAllowedError", "Permission denied", "浏览器未授予目录写入权限"],
  ["write_failed", "Disk unavailable", "备份目录写入失败"],
]) {
  test(`FooterSection explains binding failure: ${message}`, async (t) => {
    const { state } = mockFolder(t);
    if (name === "write_failed") state.writeFailed = true;
    else
      replaceProperty(t, window, "showDirectoryPicker", async () => {
        throw new DOMException(message, name);
      });
    const { view } = renderFooter(t, { locale: "zh" });
    fireEvent.click(
      await view.findByRole("button", { name: "选择备份文件夹" }),
    );
    await view.findByText(new RegExp(expected));
    equal(
      view
        .getByRole("button", { name: "选择备份文件夹" })
        .hasAttribute("disabled"),
      false,
    );
  });
}

test("FooterSection reports a missing folder and offers directory reselection", async (t) => {
  const { state } = mockFolder(t);
  const results = [new ResultFaker().nextResult()];
  const settings = new Settings();
  ok((await bindAutoBackupFolder({ locale: "en", results, settings })).ok);
  const { view } = renderFooter(t, { results, settings });
  const sync = await view.findByRole("button", { name: "Sync now" });
  state.missing = true;
  fireEvent.click(sync);
  const reselect = await view.findByRole("button", {
    name: "Select folder again",
  });
  await waitFor(() => equal(reselect.hasAttribute("disabled"), false));
  isNotNull(
    view.container.querySelector('[data-vault-alert="folder_missing"]'),
  );
  state.missing = false;
  fireEvent.click(reselect);
  await view.findByText(/Bound folder/);
  isNull(view.container.querySelector("[data-vault-alert]"));
});

for (const writeFailed of [false, true]) {
  test(`FooterSection merges drop-guard history and ${writeFailed ? "keeps the alert on write failure" : "syncs all records"}`, async (t) => {
    const faker = new ResultFaker();
    const r1 = faker.nextResult();
    const r2 = faker.nextResult();
    const r3 = faker.nextResult();
    const settings = new Settings();
    const { files, state } = mockFolder(t);
    ok(
      (
        await bindAutoBackupFolder({
          locale: "en",
          results: [r1, r2],
          settings,
        })
      ).ok,
    );
    const original = files.get(BACKUP_JSON_FILENAME);
    const { view, current } = renderFooter(t, { results: [r3], settings });
    fireEvent.click(await view.findByRole("button", { name: "Sync now" }));
    const mergeButton = await view.findByRole("button", {
      name: "Merge and restore all records",
    });
    await waitFor(() => equal(mergeButton.hasAttribute("disabled"), false));
    equal(files.get(BACKUP_JSON_FILENAME), original);
    state.writeFailed = writeFailed;
    fireEvent.click(mergeButton);
    await waitFor(() => equal(current.results.length, 3));
    if (writeFailed) {
      const errNode = await view.findByText(/Backup writing failed/);
      equal(errNode.getAttribute("data-status-tone"), "error");
      equal(getBackupVaultAlert()?.type, "drop_guard");
      equal(files.get(BACKUP_JSON_FILENAME), original);
    } else {
      await view.findByText(
        "Merged all records and synced the backup (3 lessons total).",
      );
      isNull(getBackupVaultAlert());
      const saved = JSON.parse(
        files.get(BACKUP_JSON_FILENAME)!,
      ) as KeyTraceBackupFile;
      deepStrictEqual(saved.results, [r1, r2, r3].map(resultToJson));
      equal(files.get(BACKUP_PREV_FILENAME), original);
    }
  });
}

for (const [os, userAgent] of [
  ["macOS", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"],
  ["Linux", "Mozilla/5.0 (X11; Linux x86_64)"],
  ["mobile", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"],
]) {
  for (const directorySupported of [false, true]) {
    for (const locale of ["en", "zh"]) {
      test(`FooterSection uses ${locale} ${os} copy with folder support ${directorySupported}`, async (t) => {
        replaceProperty(t, navigator, "userAgent", userAgent);
        replaceProperty(
          t,
          window,
          "showDirectoryPicker",
          directorySupported ? async () => ({}) : undefined,
        );
        const { view } = renderFooter(t, { locale });
        // Wait until the disconnected bridge probe has finished.
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
        const text =
          view.container.querySelector('[data-backup-vault="true"] p')
            ?.textContent ?? "";
        equal(/Windows|desktop|桌面端/i.test(text), false);
        match(text, /iCloud/);
        match(
          text,
          directorySupported
            ? locale === "zh"
              ? /绑定本地/
              : /Bind a local/
            : locale === "zh"
              ? /手动导出 JSON/
              : /Export a JSON backup manually/,
        );
        equal(
          /自动备份文件|auto-backup file/.test(
            view.container.textContent ?? "",
          ),
          false,
        );
      });
    }
  }
}

test("FooterSection Windows copy includes desktop mirroring and Documents or OneDrive folders", (t) => {
  replaceProperty(
    t,
    navigator,
    "userAgent",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
  );
  const { view } = renderFooter(t);
  const text =
    view.container.querySelector('[data-backup-vault="true"] p')?.textContent ??
    "";
  match(text, /Windows desktop disk mirroring/);
  match(text, /Documents or OneDrive/);
});
