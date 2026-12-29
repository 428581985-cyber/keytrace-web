import { equal, match, ok } from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { lessonProps } from "@keybr/lesson";
import { type Result, ResultContext, ResultFaker } from "@keybr/result";
import {
  BACKUP_JSON_FILENAME,
  bindAutoBackupFolder,
  buildBackupPayload,
  clearBackupVaultAlert,
  DESKTOP_DOWNLOAD_DIRECT_URL,
  DESKTOP_RELEASES_FALLBACK_URL,
  getBackupOnboardingState,
  getBackupVaultAlert,
  getLastMirrorTimestamps,
  unbindAutoBackupFolder,
  writeBoundBackupFolder,
} from "@keybr/result-loader";
import { Settings, SettingsContext } from "@keybr/settings";
import {
  act,
  fireEvent,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { IntlProvider } from "react-intl";
import { BackupOnboardingBanner } from "./BackupOnboardingBanner.tsx";

function property(
  t: TestContext,
  target: object,
  name: string,
  value: unknown,
) {
  const previous = Object.getOwnPropertyDescriptor(target, name);
  Object.defineProperty(target, name, {
    configurable: true,
    writable: true,
    value,
  });
  t.after(() => {
    if (previous) Object.defineProperty(target, name, previous);
    else Reflect.deleteProperty(target, name);
  });
}

async function fixture(
  t: TestContext,
  {
    os = "Windows NT 10.0",
    picker = true,
    count = 5,
    desktop = false,
    settings = new Settings(),
  } = {},
) {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearBackupVaultAlert();
  await unbindAutoBackupFolder();
  t.mock.method(globalThis, "structuredClone", <T,>(value: T): T => value);
  property(t, navigator, "userAgent", `Mozilla/5.0 (${os})`);
  const state = {
    permission: "granted" as PermissionState,
    requestedPermission: "granted" as PermissionState,
    pickerError: null as DOMException | null,
    accessError: null as DOMException | null,
    desktop,
    saveOk: true,
    saved: [] as string[],
  };
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith("/health") && state.desktop) {
        return Response.json({ ok: true, webBackupSupported: true });
      }
      if (String(url).endsWith("/web-backup") && init?.method === "PUT") {
        state.saved.push(String(init.body));
        return Response.json(
          { ok: state.saveOk },
          { status: state.saveOk ? 200 : 500 },
        );
      }
      throw new Error("Desktop unavailable");
    },
  );
  const files = new Map<string, string>();
  const requestPermission = t.mock.fn(async () => {
    state.permission = state.requestedPermission;
    return state.permission;
  });
  const handle = {
    kind: "directory",
    name: "KeyTrace备份",
    queryPermission: async () => state.permission,
    requestPermission,
    async getFileHandle(name: string, options?: { create?: boolean }) {
      if (state.accessError) throw state.accessError;
      if (!files.has(name)) {
        if (!options?.create)
          throw new DOMException("Missing", "NotFoundError");
        files.set(name, "");
      }
      return {
        getFile: async () => ({ text: async () => files.get(name)! }),
        createWritable: async () => {
          let pending = "";
          return {
            write: async (text: string) => {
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
  property(
    t,
    window,
    "showDirectoryPicker",
    picker
      ? async () => {
          if (state.pickerError) throw state.pickerError;
          return handle;
        }
      : undefined,
  );
  const faker = new ResultFaker();
  const results = Array.from({ length: count }, () => faker.nextResult());
  const observed = { results: results as readonly Result[], settings };
  const mounts: ReturnType<typeof render>[] = [];
  function mount(locale = "zh-CN") {
    function Harness() {
      const [currentResults, setResults] = useState(observed.results);
      const [currentSettings, setSettings] = useState(observed.settings);
      return (
        <IntlProvider locale={locale} defaultLocale="en" timeZone="UTC">
          <SettingsContext.Provider
            value={{
              settings: currentSettings,
              updateSettings: (next) => {
                observed.settings = next;
                setSettings(next);
              },
            }}
          >
            <ResultContext.Provider
              value={{
                results: currentResults,
                replaceResults: (next) => {
                  observed.results = next;
                  setResults(next);
                },
                appendResults: () => {},
                clearResults: () => {},
              }}
            >
              <BackupOnboardingBanner />
            </ResultContext.Provider>
          </SettingsContext.Provider>
        </IntlProvider>
      );
    }
    const mounted = render(<Harness />);
    mounts.push(mounted);
    return mounted;
  }
  const bind = () =>
    bindAutoBackupFolder({ locale: "zh-CN", results, settings });
  t.after(async () => {
    for (const mounted of mounts) mounted.unmount();
    await unbindAutoBackupFolder();
    clearBackupVaultAlert();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  return {
    state,
    files,
    results,
    observed,
    mount,
    bind,
    requestPermission,
    faker,
  };
}

const banner = () =>
  document.body.querySelector<HTMLElement>("[data-backup-onboarding-banner]");
async function card(state = "onboarding") {
  await waitFor(() => equal(banner()?.dataset.backupState, state));
  return within(banner()!);
}
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

for (const count of [0, 4]) {
  test(`hidden with ${count} lessons`, async (t) => {
    const f = await fixture(t, { count });
    f.mount();
    await settle();
    equal(banner(), null);
  });
}

test("hidden when the desktop mirror is available", async (t) => {
  const f = await fixture(t, { desktop: true });
  f.mount();
  await settle();
  equal(banner(), null);
});

test("Windows Chromium offers folder, desktop and skip; acknowledgment persists the actual count", async (t) => {
  const f = await fixture(t, { count: 7 });
  const input = document.createElement("input");
  document.body.appendChild(input);
  input.focus();
  t.after(() => input.remove());
  f.mount();
  const c = await card();
  ok(c.getByRole("button", { name: "选择本地备份文件夹" }));
  ok(c.getByRole("button", { name: "下载 Windows 桌面端" }));
  match(banner()!.textContent!, /7 轮/);
  match(banner()!.textContent!, /新建 KeyTrace 文件夹 → 选择文件夹 → 确定/);
  equal(banner()!.parentElement?.id, "keybr-bottom-right-toast-stack");
  equal(document.activeElement, input);
  fireEvent.click(c.getByRole("button", { name: "暂不设置" }));
  const ack = await card("browser_only");
  match(banner()!.textContent!, /Cookie 及网站数据/);
  match(banner()!.textContent!, /个人资料/);
  equal(getBackupOnboardingState().status, "unseen");
  fireEvent.click(ack.getByRole("button", { name: "知道了" }));
  await waitFor(() => equal(banner(), null));
  equal(getBackupOnboardingState().status, "browser_only");
  equal(getBackupOnboardingState().browserOnlyResultCount, 7);
});

test("macOS Chromium offers a folder and skip without a Windows download", async (t) => {
  const f = await fixture(t, { os: "Macintosh; Intel Mac OS X" });
  f.mount("en");
  const c = await card();
  ok(c.getByRole("button", { name: "Select local backup folder" }));
  ok(c.getByRole("button", { name: "Skip" }));
  equal(c.queryByRole("button", { name: /Windows/ }), null);
  match(banner()!.textContent!, /iCloud or OneDrive/);
});

for (const os of ["Macintosh; Safari", "iPhone; Mobile", "Linux; Firefox"]) {
  test(`${os} without a picker shows the browser-only acknowledgment`, async (t) => {
    const f = await fixture(t, { os, picker: false });
    f.mount("en");
    const c = await card();
    equal(c.getAllByRole("button").length, 1);
    match(banner()!.textContent!, /5 practice records/);
    match(banner()!.textContent!, /cookies and site data for app.keytrace.me/);
    fireEvent.click(c.getByRole("button", { name: "Got it" }));
    equal(getBackupOnboardingState().status, "browser_only");
  });
}

test("Windows without a picker offers desktop and skip", async (t) => {
  const f = await fixture(t, { picker: false });
  f.mount("en");
  const c = await card();
  equal(c.queryByRole("button", { name: /folder/ }), null);
  ok(c.getByRole("button", { name: "Download Windows desktop" }));
  ok(c.getByRole("button", { name: "Skip" }));
});

for (const locale of ["zh-CN", "en"]) {
  test(`entry re-authorization appears below threshold and resumes sync (${locale})`, async (t) => {
    const f = await fixture(t, { count: 1 });
    await f.bind();
    f.state.permission = "prompt";
    f.mount(locale);
    const c = await card("reauth");
    match(
      banner()!.textContent!,
      /在浏览器弹窗中选择允许|allow access in the browser prompt/,
    );
    equal(f.requestPermission.mock.callCount(), 0);
    fireEvent.click(c.getByRole("button", { name: /恢复同步|Resume sync/ }));
    await card("success");
    equal(f.requestPermission.mock.callCount(), 1);
    equal(f.state.permission, "granted");
    match(banner()!.textContent!, /已恢复自动写入|has resumed/);
  });
}

test("denied resume transitions in place and acknowledgment silences this session", async (t) => {
  const f = await fixture(t);
  await f.bind();
  f.state.permission = "prompt";
  f.state.requestedPermission = "denied";
  const mounted = f.mount();
  fireEvent.click(
    (await card("reauth")).getByRole("button", { name: "恢复同步" }),
  );
  const c = await card("permission_denied");
  match(banner()!.textContent!, /已暂停向「KeyTrace备份」自动写入/);
  match(banner()!.textContent!, /Cookie 及网站数据/);
  ok(c.getByRole("button", { name: "下载 Windows 桌面端" }));
  fireEvent.click(c.getByRole("button", { name: "知道了" }));
  equal(getBackupVaultAlert(), null);
  mounted.unmount();
  f.mount();
  await settle();
  equal(banner(), null);
});

test("Not now suppresses entry re-authorization across page mounts for this session", async (t) => {
  const f = await fixture(t);
  await f.bind();
  f.state.permission = "prompt";
  const mounted = f.mount("en");
  fireEvent.click(
    (await card("reauth")).getByRole("button", { name: "Not now" }),
  );
  mounted.unmount();
  f.mount("en");
  await settle();
  equal(banner(), null);
  equal(f.requestPermission.mock.callCount(), 0);
});

test("non-Windows permission denial offers selecting a folder", async (t) => {
  const f = await fixture(t, { os: "Macintosh" });
  await f.bind();
  f.state.permission = "denied";
  await writeBoundBackupFolder(
    JSON.stringify(buildBackupPayload(f.results, new Settings())),
  );
  f.mount("en");
  const c = await card("permission_denied");
  ok(c.getByRole("button", { name: "Select backup folder" }));
  equal(c.queryByRole("button", { name: /Windows/ }), null);
});

test("folder missing notice offers reselecting and a browser-only acknowledgment", async (t) => {
  const f = await fixture(t);
  await f.bind();
  f.state.accessError = new DOMException("Moved", "NotFoundError");
  await writeBoundBackupFolder(
    JSON.stringify(buildBackupPayload(f.results, new Settings())),
  );
  f.mount();
  const c = await card("folder_missing");
  match(banner()!.textContent!, /已移动或删除/);
  ok(c.getByRole("button", { name: "重新选择备份目录" }));
  fireEvent.click(c.getByRole("button", { name: "暂不设置" }));
  await card("browser_only");
});

for (const customized of [false, true]) {
  test(`drop guard merges and immediately rewrites all records; custom settings=${customized}`, async (t) => {
    const initialSettings = customized
      ? new Settings().set(lessonProps.codeTargetSpeed, 240)
      : new Settings();
    const f = await fixture(t, { settings: initialSettings });
    await f.bind();
    const disk = [...f.results, f.faker.nextResult(), f.faker.nextResult()];
    f.files.set(
      BACKUP_JSON_FILENAME,
      JSON.stringify(
        buildBackupPayload(
          disk,
          new Settings().set(lessonProps.codeTargetSpeed, 180),
        ),
      ),
    );
    await writeBoundBackupFolder(
      JSON.stringify(buildBackupPayload(f.results, initialSettings)),
    );
    f.mount();
    const c = await card("drop_guard");
    match(banner()!.textContent!, /7 轮记录.*5 轮/);
    fireEvent.click(c.getByRole("button", { name: "合并恢复全部记录" }));
    await waitFor(() => equal(getBackupVaultAlert(), null));
    equal(f.observed.results.length, 7);
    equal(
      f.observed.settings.get(lessonProps.codeTargetSpeed),
      customized ? 240 : 180,
    );
    const saved = JSON.parse(f.files.get(BACKUP_JSON_FILENAME)!);
    equal(saved.results.length, 7);
    equal(
      saved.settings[lessonProps.codeTargetSpeed.key],
      customized ? 240 : 180,
    );
  });
}

test("zero records suppresses even a vault alert", async (t) => {
  const f = await fixture(t, { count: 0 });
  await f.bind();
  f.state.permission = "denied";
  await writeBoundBackupFolder(
    JSON.stringify(buildBackupPayload([], new Settings())),
  );
  f.mount();
  await settle();
  equal(banner(), null);
});

test("selecting a folder merges existing records and settings", async (t) => {
  const f = await fixture(t);
  f.files.set(
    BACKUP_JSON_FILENAME,
    JSON.stringify(
      buildBackupPayload(
        [...f.results, f.faker.nextResult()],
        new Settings().set(lessonProps.codeTargetSpeed, 180),
      ),
    ),
  );
  f.mount();
  fireEvent.click(
    (await card()).getByRole("button", { name: "选择本地备份文件夹" }),
  );
  await card("success");
  equal(f.observed.results.length, 6);
  equal(f.observed.settings.get(lessonProps.codeTargetSpeed), 180);
  match(banner()!.textContent!, /合并历史记录，当前共 6 轮/);
});

test("selecting an empty folder confirms the first backup", async (t) => {
  const f = await fixture(t);
  f.mount();
  fireEvent.click(
    (await card()).getByRole("button", { name: "选择本地备份文件夹" }),
  );
  await card("success");
  match(banner()!.textContent!, /并写入首次备份/);
  equal(JSON.parse(f.files.get(BACKUP_JSON_FILENAME)!).results.length, 5);
});

for (const [name, message, expected] of [
  ["AbortError", "Cancelled", null],
  ["SecurityError", "system directory", /系统根目录.*新建 KeyTrace 文件夹/],
  ["SecurityError", "private mode", /隐私或无痕模式.*普通窗口/],
] as const) {
  test(`folder picker ${message} keeps the onboarding card`, async (t) => {
    const f = await fixture(t);
    f.state.pickerError = new DOMException(message, name);
    f.mount();
    fireEvent.click(
      (await card()).getByRole("button", { name: "选择本地备份文件夹" }),
    );
    await settle();
    equal(banner()?.dataset.backupState, "onboarding");
    if (expected) match(banner()!.textContent!, expected);
    equal(getBackupOnboardingState().status, "unseen");
  });
}

test("desktop download keeps the SPA open, polls and saves the first local disk backup", async (t) => {
  const f = await fixture(t);
  let poll: (() => void) | undefined;
  t.mock.method(
    window,
    "setInterval",
    (callback: () => void, delay: number) => {
      equal(delay, 5000);
      poll = callback;
      return 123;
    },
  );
  t.mock.method(window, "clearInterval", () => {});
  const clicks: HTMLAnchorElement[] = [];
  t.mock.method(
    window.HTMLAnchorElement.prototype,
    "click",
    function (this: HTMLAnchorElement) {
      clicks.push(this);
    },
  );
  f.mount();
  fireEvent.click(
    (await card()).getByRole("button", { name: "下载 Windows 桌面端" }),
  );
  const c = await card("waiting");
  equal(clicks[0]?.href, DESKTOP_DOWNLOAD_DIRECT_URL);
  equal(clicks[0]?.hidden, true);
  equal(clicks[0]?.hasAttribute("download"), true);
  equal(clicks[0]?.isConnected, false);
  equal(
    c.getByRole("link", { name: "GitHub Releases" }).getAttribute("href"),
    DESKTOP_RELEASES_FALLBACK_URL,
  );
  equal(getBackupOnboardingState().status, "desktop_pending");
  f.state.desktop = true;
  await act(async () => {
    poll!();
  });
  await card("success");
  equal(f.state.saved.length, 1);
  equal(JSON.parse(f.state.saved[0]!).results.length, 5);
  ok(getLastMirrorTimestamps().desktopAt);
  equal(getBackupOnboardingState().desktopDownloadStartedAt, null);
  match(banner()!.textContent!, /完成首次本机硬盘备份/);
});

test("onboarding waits for the bridge check without flashing", async (t) => {
  const f = await fixture(t);
  let resolve!: () => void;
  const gate = new Promise<void>((done) => {
    resolve = done;
  });
  t.mock.method(globalThis, "fetch", async () => {
    await gate;
    return Response.json({ ok: true, webBackupSupported: true });
  });
  f.mount();
  await settle();
  equal(banner(), null);
  await act(async () => {
    resolve();
  });
  await settle();
  equal(banner(), null);
});

test("re-authorization confirmation hides after three seconds", async (t) => {
  const f = await fixture(t, { count: 1 });
  await f.bind();
  f.state.permission = "prompt";
  f.mount();
  const c = await card("reauth");
  let hide: (() => void) | undefined;
  const setTimeout = window.setTimeout.bind(window);
  t.mock.method(
    window,
    "setTimeout",
    (callback: TimerHandler, delay?: number) => {
      if (delay === 3000) {
        hide = callback as () => void;
        return 123;
      }
      return setTimeout(callback, delay);
    },
  );
  fireEvent.click(c.getByRole("button", { name: "恢复同步" }));
  await card("success");
  ok(hide);
  act(() => hide!());
  equal(banner(), null);
});

test("a failed desktop backup stays in waiting state without recording success", async (t) => {
  const f = await fixture(t);
  let poll!: () => void;
  t.mock.method(window, "setInterval", (callback: () => void) => {
    poll = callback;
    return 123;
  });
  t.mock.method(window, "clearInterval", () => {});
  t.mock.method(window.HTMLAnchorElement.prototype, "click", () => {});
  const mounted = f.mount();
  fireEvent.click(
    (await card()).getByRole("button", { name: "下载 Windows 桌面端" }),
  );
  await card("waiting");
  f.state.desktop = true;
  f.state.saveOk = false;
  await act(async () => {
    poll();
  });
  await waitFor(() => equal(f.state.saved.length, 1));
  equal(banner()?.dataset.backupState, "waiting");
  equal(getLastMirrorTimestamps().desktopAt, null);
  equal(getBackupOnboardingState().status, "desktop_pending");
  const clear = t.mock.method(window, "clearInterval", () => {});
  mounted.unmount();
  equal(clear.mock.callCount(), 1);
});

test("desktop polling stops after sixty attempts and dismissing closes the card", async (t) => {
  const f = await fixture(t);
  let poll!: () => void;
  t.mock.method(window, "setInterval", (callback: () => void) => {
    poll = callback;
    return 123;
  });
  const clear = t.mock.method(window, "clearInterval", () => {});
  t.mock.method(window.HTMLAnchorElement.prototype, "click", () => {});
  f.mount();
  fireEvent.click(
    (await card()).getByRole("button", { name: "下载 Windows 桌面端" }),
  );
  const c = await card("waiting");
  for (let i = 0; i < 59; i++) {
    await act(async () => {
      poll();
    });
  }
  equal(clear.mock.callCount(), 0);
  await act(async () => {
    poll();
  });
  equal(clear.mock.callCount(), 1);
  fireEvent.click(c.getByRole("button", { name: "关闭" }));
  equal(banner(), null);
});

for (const hostname of ["localhost", "127.0.0.1", "app.keytrace.me"]) {
  for (const [demo, state] of [
    ["onboarding", "onboarding"],
    ["reauth", "reauth"],
    ["denied", "permission_denied"],
    ["drop_guard", "drop_guard"],
  ]) {
    test(`demo ${demo} is ${hostname === "app.keytrace.me" ? "ignored" : "available"} on ${hostname}`, async (t) => {
      const f = await fixture(t, { count: 1 });
      const originalWindow = window;
      property(
        t,
        globalThis,
        "window",
        new Proxy(originalWindow, {
          get(target, key) {
            if (
              [
                "addEventListener",
                "removeEventListener",
                "setTimeout",
                "clearTimeout",
                "setInterval",
                "clearInterval",
              ].includes(String(key))
            ) {
              return Reflect.get(target, key, target).bind(target);
            }
            return key === "location"
              ? { hostname, search: `?demoBackupPrompt=${demo}` }
              : Reflect.get(target, key, target);
          },
        }),
      );
      f.mount();
      if (hostname === "app.keytrace.me") {
        await settle();
        equal(banner(), null);
      } else {
        await card(state);
        ok(!/[!！啦哦]/.test(banner()!.textContent!));
      }
    });
  }
}
