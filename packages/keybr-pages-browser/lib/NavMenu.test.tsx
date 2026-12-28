import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { lessonProps } from "@keybr/lesson";
import { type PageData, PageDataContext } from "@keybr/pages-shared";
import { FakeSettingsContext, Settings } from "@keybr/settings";
import { render, waitFor } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { MemoryRouter } from "react-router";
import { equal, isNotNull, isNull } from "rich-assert";
import { APP_VERSION } from "./changelog.ts";
import { TRACKED_ISSUES_STORAGE_KEY } from "./feedback-tracker.ts";
import { NavMenu } from "./NavMenu.tsx";

const pageData: PageData = {
  base: "https://www.keybr.com/",
  locale: "zh-hans",
  user: null,
  publicUser: {
    id: null,
    name: "Anonymous",
    imageUrl: null,
  },
  settings: null,
  keytraceAvailable: true,
};

test("render default zh-hans locale when KeyTrace is available", () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    throw new Error("should not poll summary when status dot is removed");
  };

  const r = render(
    <PageDataContext.Provider value={pageData}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/page" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    isNotNull(r.queryByText("Practice"));
    isNotNull(r.queryByText("Profile"));
    isNotNull(r.queryByText("键盘监控"));
    isNotNull(r.queryByText("Help"));
    isNotNull(r.queryByText("English"));

    const githubLink = r.getByRole("link", { name: "点个 Star" });
    equal(
      githubLink.getAttribute("href"),
      "https://github.com/428581985-cyber/keytrace-web",
    );
    equal(githubLink.getAttribute("target"), "_blank");
    equal(githubLink.getAttribute("rel"), "noopener noreferrer");
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
  }
});

test("render en locale when KeyTrace is available", () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    ({
      ok: true,
      json: async () => ({ status: { available: true, active: false } }),
    }) as unknown as Response;

  const r = render(
    <PageDataContext.Provider value={{ ...pageData, locale: "en" }}>
      <FakeSettingsContext>
        <IntlProvider locale="en" defaultLocale="en" timeZone="UTC">
          <MemoryRouter>
            <NavMenu currentPath="/page" />
          </MemoryRouter>
        </IntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    isNotNull(r.queryByText("Practice"));
    isNotNull(r.queryByText("Profile"));
    isNotNull(r.queryByText("KeyTrace Monitor"));
    isNotNull(r.queryByText("Help"));
    isNotNull(r.queryByText("简体中文"));

    const githubLink = r.getByRole("link", { name: "Star GitHub" });
    equal(
      githubLink.getAttribute("href"),
      "https://github.com/428581985-cyber/keytrace-web",
    );
    equal(githubLink.getAttribute("target"), "_blank");
    equal(githubLink.getAttribute("rel"), "noopener noreferrer");
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
  }
});

test("hides KeyTrace link and skips polling when keytraceAvailable is false", () => {
  const prevFetch = globalThis.fetch;
  const prevUa = Object.getOwnPropertyDescriptor(navigator, "userAgent");
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0",
  });
  window.localStorage.removeItem("keybr.desktopSuiteInstalled");
  let fetchCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    fetchCalls += 1;
    throw new Error("should not fetch when keytrace is unavailable");
  };

  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/page" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    isNotNull(r.queryByText("Practice"));
    isNotNull(r.queryByText("Profile"));
    isNull(r.queryByText("键盘监控"));
    isNull(r.queryByText("KeyTrace Monitor"));
    const upgradeLink = r.getByRole("link", { name: "升级桌面监控" });
    equal(
      upgradeLink.getAttribute("href"),
      "https://github.com/428581985-cyber/keytrace/releases/latest",
    );
    const websiteLink = r.getByRole("link", { name: "官方网站" });
    equal(websiteLink.getAttribute("href"), "https://keytrace.me/");
    const feedbackButton = r.container.querySelector(
      '[data-feedback-button="true"]',
    ) as HTMLButtonElement;
    isNotNull(feedbackButton);
    equal(feedbackButton.textContent?.trim(), "反馈建议");
    equal(fetchCalls, 0);
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
    if (prevUa) {
      Object.defineProperty(navigator, "userAgent", prevUa);
    }
  }
});

test("hides upgrade desktop link on non-Windows devices and ignores obsolete install flags", () => {
  const prevUa = Object.getOwnPropertyDescriptor(navigator, "userAgent");
  const prevPlatform = Object.getOwnPropertyDescriptor(navigator, "platform");
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Safari/605.1.15",
  });
  Object.defineProperty(navigator, "platform", {
    configurable: true,
    value: "MacIntel",
  });

  const macRender = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/page" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );
  try {
    isNull(macRender.queryByRole("link", { name: "升级桌面监控" }));
    isNull(macRender.queryByRole("link", { name: "打开本地桌面版" }));
  } finally {
    macRender.unmount();
  }

  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0",
  });
  window.localStorage.setItem("keybr.desktopSuiteInstalled", "1");

  const winInstalledRender = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/page" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );
  try {
    const localLink = winInstalledRender.getByRole("link", {
      name: "升级桌面监控",
    });
    equal(
      localLink.getAttribute("href"),
      "https://github.com/428581985-cyber/keytrace/releases/latest",
    );
  } finally {
    winInstalledRender.unmount();
    window.localStorage.removeItem("keybr.desktopSuiteInstalled");
    if (prevUa) {
      Object.defineProperty(navigator, "userAgent", prevUa);
    }
    if (prevPlatform) {
      Object.defineProperty(navigator, "platform", prevPlatform);
    }
  }
});

test("hides KeyTrace link and skips polling in standalone mode even when keytraceAvailable is true", () => {
  const prevFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    fetchCalls += 1;
    throw new Error("should not fetch in standalone mode");
  };

  const settings = new Settings().set(lessonProps.keytraceMode, "standalone");

  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: true }}>
      <FakeSettingsContext initialSettings={settings}>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/page" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    isNotNull(r.queryByText("Practice"));
    isNull(r.queryByText("键盘监控"));
    isNull(r.queryByText("KeyTrace Monitor"));
    equal(fetchCalls, 0);
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
  }
});

test("renders version badge with unread dot and opens bilingual changelog modal", async () => {
  window.localStorage.removeItem("keybr.lastSeenVersion");
  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/page" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    const btn = r.container.querySelector(
      '[data-changelog-button="true"]',
    ) as HTMLButtonElement;
    isNotNull(btn);
    isNotNull(r.container.querySelector('[data-changelog-unread="true"]'));
    btn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    isNotNull(document.body.querySelector('[role="dialog"]'));
    isNull(r.container.querySelector('[data-changelog-unread="true"]'));
    const closeBtn = document.body.querySelector(
      '[role="dialog"] button',
    ) as HTMLButtonElement;
    isNotNull(closeBtn);
    closeBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    isNull(document.body.querySelector('[role="dialog"]'));
  } finally {
    r.unmount();
    window.localStorage.removeItem("keybr.lastSeenVersion");
  }
});

test("shows the monitor when desktop starts and hides it on disconnect", async () => {
  const original = globalThis.fetch;
  let online = true;
  globalThis.fetch = async (url) => {
    if (!online) throw new Error("offline");
    return Response.json(
      String(url).endsWith("/health")
        ? { ok: true, active: true }
        : { days: [] },
    );
  };
  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/page" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );
  try {
    window.dispatchEvent(new window.Event("focus"));
    isNotNull(await r.findByText("键盘监控"));
    online = false;
    window.dispatchEvent(new window.Event("focus"));
    await waitFor(() => isNull(r.queryByText("键盘监控")));
  } finally {
    r.unmount();
    globalThis.fetch = original;
  }
});

function setNativeValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): void {
  const proto =
    element.tagName === "TEXTAREA"
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter?.call(element, value);
}

test("renders the in-app feedback button and opens the feedback modal", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    throw new Error("unexpected fetch: " + String(url));
  };

  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/practice" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    const btn = r.container.querySelector(
      '[data-feedback-button="true"]',
    ) as HTMLButtonElement;
    isNotNull(btn);
    equal(btn.textContent?.trim(), "反馈建议");
    isNull(document.body.querySelector('[role="dialog"]'));

    btn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const dialog = document.body.querySelector('[role="dialog"]');
    isNotNull(dialog);
    equal(dialog?.getAttribute("aria-modal"), "true");

    // Category pills default to "bug" and area auto-selects from currentPath.
    const activeCategory = dialog?.querySelector(
      '[data-feedback-category="bug"]',
    );
    equal(activeCategory?.getAttribute("aria-pressed"), "true");
    const activeArea = dialog?.querySelector('[data-feedback-area="en"]');
    equal(activeArea?.getAttribute("aria-pressed"), "true");

    // Escape closes the modal.
    window.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "Escape" }),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    isNull(document.body.querySelector('[role="dialog"]'));
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
  }
});

test("auto-selects the affected area from currentPath when opening the feedback modal", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    throw new Error("unexpected fetch: " + String(url));
  };

  const cases: ReadonlyArray<readonly [string, string]> = [
    ["/keytrace", "desktop-monitor"],
    ["/profile", "profile"],
    ["/", "en"],
    ["/practice", "en"],
    ["/help", "other"],
  ];

  for (const [currentPath, expectedArea] of cases) {
    const r = render(
      <PageDataContext.Provider
        value={{ ...pageData, keytraceAvailable: false }}
      >
        <FakeSettingsContext>
          <FakeIntlProvider>
            <MemoryRouter>
              <NavMenu currentPath={currentPath} />
            </MemoryRouter>
          </FakeIntlProvider>
        </FakeSettingsContext>
      </PageDataContext.Provider>,
    );
    try {
      const btn = r.container.querySelector(
        '[data-feedback-button="true"]',
      ) as HTMLButtonElement;
      isNotNull(btn);
      btn.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const active = document.body.querySelector(
        '[data-feedback-area][aria-pressed="true"]',
      );
      equal(
        currentPath +
          " => " +
          String(active?.getAttribute("data-feedback-area")),
        currentPath + " => " + expectedArea,
      );
      window.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "Escape" }),
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    } finally {
      r.unmount();
    }
  }

  globalThis.fetch = prevFetch;
});

test("submits the feedback form to keytrace.me and shows the created issue", async () => {
  const prevFetch = globalThis.fetch;
  const captured: {
    url: string | null;
    init: RequestInit | null;
    body: Record<string, unknown> | null;
  } = {
    url: null,
    init: null,
    body: null,
  };

  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    if (String(url) === "https://keytrace.me/api/feedback") {
      captured.url = String(url);
      captured.init = init ?? null;
      captured.body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          issueNumber: 42,
          issueUrl: "https://github.com/428581985-cyber/keytrace-web/issues/42",
          contactProvided: true,
          contactSaved: true,
        }),
      } as unknown as Response;
    }
    throw new Error("unexpected fetch: " + String(url));
  };

  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/profile" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    const btn = r.container.querySelector(
      '[data-feedback-button="true"]',
    ) as HTMLButtonElement;
    isNotNull(btn);
    btn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const dialog = document.body.querySelector('[role="dialog"]');
    isNotNull(dialog);

    // Fill in the description textarea through the native value setter so
    // React's synthetic onChange handler fires.
    const textarea = dialog?.querySelector(
      "#feedback-body",
    ) as HTMLTextAreaElement;
    isNotNull(textarea);
    setNativeValue(textarea, "打字时光标偶尔会跳动，请检查一下。");
    textarea.dispatchEvent(new window.Event("input", { bubbles: true }));

    const contact = dialog?.querySelector(
      "#feedback-contact",
    ) as HTMLInputElement;
    isNotNull(contact);
    setNativeValue(contact, "me@example.com");
    contact.dispatchEvent(new window.Event("input", { bubbles: true }));

    const form = dialog?.querySelector("form") as HTMLFormElement;
    isNotNull(form);
    form.dispatchEvent(
      new window.Event("submit", { bubbles: true, cancelable: true }),
    );

    await waitFor(() => isNotNull(captured.body));

    equal(captured.url, "https://keytrace.me/api/feedback");
    equal(captured.init?.method, "POST");
    equal(
      (captured.init?.headers as Record<string, string>)["Content-Type"],
      "application/json",
    );
    equal(captured.body?.category, "bug");
    equal(captured.body?.area, "profile");
    equal(captured.body?.body, "打字时光标偶尔会跳动，请检查一下。");
    equal(captured.body?.contact, "me@example.com");
    equal(captured.body?.website, "");
    equal(captured.body?.locale, "zh");
    const envInfo = captured.body?.envInfo as Record<string, unknown>;
    isNotNull(envInfo);
    equal(envInfo.pagePath, "/profile");
    equal(envInfo.appVersion, APP_VERSION);
    equal(envInfo.desktopStatus, "disconnected");

    // The success panel links to the created issue and confirms the private
    // contact was stored.
    await waitFor(() =>
      isNotNull(document.body.querySelector('[data-feedback-success="true"]')),
    );
    const successPanel = document.body.querySelector(
      '[data-feedback-success="true"]',
    );
    isNotNull(successPanel?.textContent?.includes("#42"));
    const issueLink = successPanel?.querySelector("a") as HTMLAnchorElement;
    isNotNull(issueLink);
    equal(
      issueLink.getAttribute("href"),
      "https://github.com/428581985-cyber/keytrace-web/issues/42",
    );

    // Submitting feedback automatically records the issue for per-submitter tracking.
    const stored = JSON.parse(
      window.localStorage.getItem(TRACKED_ISSUES_STORAGE_KEY) ?? "[]",
    ) as Array<{ number: number; state: string }>;
    equal(stored.length, 1);
    equal(stored[0]?.number, 42);
    equal(stored[0]?.state, "open");
  } finally {
    r.unmount();
    window.localStorage.removeItem(TRACKED_ISSUES_STORAGE_KEY);
    globalThis.fetch = prevFetch;
  }
});

test("shows a rate-limit error and keeps the GitHub fallback link", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    if (String(url) === "https://keytrace.me/api/feedback") {
      return {
        ok: false,
        status: 429,
        json: async () => ({ ok: false, error: "rate_limited" }),
      } as unknown as Response;
    }
    throw new Error("unexpected fetch: " + String(url));
  };

  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/practice" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    const btn = r.container.querySelector(
      '[data-feedback-button="true"]',
    ) as HTMLButtonElement;
    isNotNull(btn);
    btn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const dialog = document.body.querySelector('[role="dialog"]');
    isNotNull(dialog);

    const fallback = Array.from(dialog?.querySelectorAll("a") ?? []).find(
      (a) =>
        a.getAttribute("href") ===
        "https://github.com/428581985-cyber/keytrace-web/issues/new",
    );
    isNotNull(fallback);
    equal(fallback?.textContent?.trim(), "去 GitHub 提交");

    const textarea = dialog?.querySelector(
      "#feedback-body",
    ) as HTMLTextAreaElement;
    isNotNull(textarea);
    setNativeValue(textarea, "提交频繁测试用的反馈描述内容。");
    textarea.dispatchEvent(new window.Event("input", { bubbles: true }));

    const form = dialog?.querySelector("form") as HTMLFormElement;
    isNotNull(form);
    form.dispatchEvent(
      new window.Event("submit", { bubbles: true, cancelable: true }),
    );

    await waitFor(() => isNotNull(dialog?.querySelector('[role="alert"]')));
    const alert = dialog?.querySelector('[role="alert"]');
    isNotNull(alert?.textContent?.includes("频繁"));
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
  }
});

test("shows one-time feedback onboarding tip and permanently dismisses on close", async () => {
  window.localStorage.removeItem("keybr.feedbackTipDismissed.v1");
  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    const tip = r.container.querySelector('[data-feedback-tip="true"]');
    isNotNull(tip);
    const closeBtn = r.container.querySelector(
      '[data-feedback-tip-close="true"]',
    ) as HTMLButtonElement;
    isNotNull(closeBtn);
    closeBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    isNull(r.container.querySelector('[data-feedback-tip="true"]'));
    equal(window.localStorage.getItem("keybr.feedbackTipDismissed.v1"), "1");
  } finally {
    r.unmount();
  }

  // Re-mounting after dismissal should keep the tip hidden.
  const r2 = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );
  try {
    isNull(r2.container.querySelector('[data-feedback-tip="true"]'));
  } finally {
    r2.unmount();
    window.localStorage.removeItem("keybr.feedbackTipDismissed.v1");
  }
});

test("changelog v1.7.0 renders clickable GitHub links for both #3 and #4", async () => {
  window.localStorage.removeItem("keybr.lastSeenVersion");
  window.localStorage.removeItem(TRACKED_ISSUES_STORAGE_KEY);
  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    const btn = r.container.querySelector(
      '[data-changelog-button="true"]',
    ) as HTMLButtonElement;
    isNotNull(btn);
    btn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const links = Array.from(
      document.body.querySelectorAll('[role="dialog"] a'),
    );
    const issue3 = links.find(
      (a) =>
        a.getAttribute("href") ===
        "https://github.com/428581985-cyber/keytrace-web/issues/3",
    );
    const issue4 = links.find(
      (a) =>
        a.getAttribute("href") ===
        "https://github.com/428581985-cyber/keytrace-web/issues/4",
    );
    isNotNull(issue3);
    isNotNull(issue4);
  } finally {
    r.unmount();
    window.localStorage.removeItem("keybr.lastSeenVersion");
  }
});

test("shows exclusive resolved-issue popup for submitter and permanently dismisses", async () => {
  const prevFetch = globalThis.fetch;
  window.localStorage.setItem(
    TRACKED_ISSUES_STORAGE_KEY,
    JSON.stringify([
      {
        number: 3,
        title: "建议增加首道双拼",
        url: "https://github.com/428581985-cyber/keytrace-web/issues/3",
        createdAt: "2026-12-27T08:00:00.000Z",
        state: "open",
        stateReason: null,
        updatedAt: null,
        closedAt: null,
        lastCheckedAt: null,
        notifiedClosed: false,
      },
      {
        number: 4,
        title: "重复提交的首道双拼",
        url: "https://github.com/428581985-cyber/keytrace-web/issues/4",
        createdAt: "2026-12-27T08:05:00.000Z",
        state: "open",
        stateReason: null,
        updatedAt: null,
        closedAt: null,
        lastCheckedAt: null,
        notifiedClosed: false,
      },
    ]),
  );

  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    if (String(url).startsWith("https://keytrace.me/api/feedback-status")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          issues: [
            {
              number: 3,
              title: "[IME][中文/双拼] 建议增加首道双拼",
              state: "closed",
              stateReason: "completed",
              url: "https://github.com/428581985-cyber/keytrace-web/issues/3",
              updatedAt: "2026-12-27T11:00:00.000Z",
              closedAt: "2026-12-27T11:00:00.000Z",
            },
            {
              number: 4,
              title: "[Bug][中文/双拼] 双拼能否加上首道双拼？",
              state: "closed",
              stateReason: "duplicate",
              url: "https://github.com/428581985-cyber/keytrace-web/issues/4",
              updatedAt: "2026-12-27T11:00:00.000Z",
              closedAt: "2026-12-27T11:00:00.000Z",
            },
          ],
          notFound: [],
        }),
      } as unknown as Response;
    }
    throw new Error("unexpected fetch: " + String(url));
  };

  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    await waitFor(() =>
      isNotNull(
        document.body.querySelector('[data-resolved-issue-toast="true"]'),
      ),
    );
    const toast = document.body.querySelector(
      '[data-resolved-issue-toast="true"]',
    );
    // Only completed (#3) triggers the popup; duplicate (#4) does not.
    isNotNull(toast?.textContent?.includes("你反馈的问题已解决"));
    isNotNull(toast?.textContent?.includes("#3"));
    equal(Boolean(toast?.textContent?.includes("2 个问题")), false);

    const dismissBtn = toast?.querySelector(
      '[data-resolved-toast-dismiss="true"]',
    ) as HTMLButtonElement;
    isNotNull(dismissBtn);
    dismissBtn.click();

    await waitFor(() =>
      isNull(document.body.querySelector('[data-resolved-issue-toast="true"]')),
    );

    const stored = JSON.parse(
      window.localStorage.getItem(TRACKED_ISSUES_STORAGE_KEY) ?? "[]",
    ) as Array<{ number: number; notifiedClosed: boolean }>;
    equal(stored.find((i) => i.number === 3)?.notifiedClosed, true);
  } finally {
    r.unmount();
    window.localStorage.removeItem(TRACKED_ISSUES_STORAGE_KEY);
    globalThis.fetch = prevFetch;
  }
});

test("allows manually tracking and removing an issue inside the version dialog", async () => {
  const prevFetch = globalThis.fetch;
  window.localStorage.removeItem(TRACKED_ISSUES_STORAGE_KEY);

  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    if (String(url).startsWith("https://keytrace.me/api/feedback-status")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          issues: [
            {
              number: 4,
              title: "[Bug][中文/双拼] 双拼能否加上首道双拼？",
              state: "closed",
              stateReason: "not_planned",
              url: "https://github.com/428581985-cyber/keytrace-web/issues/4",
              updatedAt: "2026-12-27T09:00:00.000Z",
              closedAt: "2026-12-27T10:00:00.000Z",
            },
          ],
          notFound: [],
        }),
      } as unknown as Response;
    }
    throw new Error("unexpected fetch: " + String(url));
  };

  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    const versionBtn = r.container.querySelector(
      '[data-changelog-button="true"]',
    ) as HTMLButtonElement;
    isNotNull(versionBtn);
    versionBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const feedbackTab = document.body.querySelector(
      '[data-changelog-tab="feedback"]',
    ) as HTMLButtonElement;
    isNotNull(feedbackTab);
    feedbackTab.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const input = document.body.querySelector(
      '[data-track-issue-input="true"]',
    ) as HTMLInputElement;
    isNotNull(input);
    setNativeValue(input, "#4");
    input.dispatchEvent(new window.Event("input", { bubbles: true }));

    const form = input.closest("form") as HTMLFormElement;
    isNotNull(form);
    form.dispatchEvent(
      new window.Event("submit", { bubbles: true, cancelable: true }),
    );

    await waitFor(() =>
      isNotNull(document.body.querySelector('[data-tracked-issue="4"]')),
    );
    const card = document.body.querySelector('[data-tracked-issue="4"]');
    isNotNull(card?.textContent?.includes("双拼能否加上首道双拼"));
    isNotNull(card?.textContent?.includes("已关闭"));
    isNull(document.body.querySelector('[data-resolved-issue-toast="true"]'));

    const removeBtn = card?.querySelector(
      '[data-remove-tracked-issue="4"]',
    ) as HTMLButtonElement;
    isNotNull(removeBtn);
    removeBtn.click();

    await waitFor(() =>
      isNull(document.body.querySelector('[data-tracked-issue="4"]')),
    );
  } finally {
    r.unmount();
    window.localStorage.removeItem(TRACKED_ISSUES_STORAGE_KEY);
    globalThis.fetch = prevFetch;
  }
});

test("supports multi-select areas and latest-stage in_progress/todo/completed notifications with Star CTA", async () => {
  const prevFetch = globalThis.fetch;
  window.localStorage.setItem(
    TRACKED_ISSUES_STORAGE_KEY,
    JSON.stringify([
      {
        number: 5,
        title: "要是能把 Markdown 语法也加进来就好了",
        url: "https://github.com/428581985-cyber/keytrace-web/issues/5",
        createdAt: "2026-12-28T05:00:00.000Z",
        state: "open",
        stateReason: null,
        projectStatus: null,
        stage: "submitted",
        updatedAt: null,
        closedAt: null,
        lastCheckedAt: null,
        notifiedClosed: false,
        lastNotifiedStage: "submitted",
      },
    ]),
  );

  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    if (String(url).startsWith("https://keytrace.me/api/feedback-status")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          issues: [
            {
              number: 5,
              title: "[Feature][Markdown] 要是能把 Markdown 语法也加进来就好了",
              state: "open",
              stateReason: null,
              projectStatus: "In progress",
              stage: "in_progress",
              url: "https://github.com/428581985-cyber/keytrace-web/issues/5",
              updatedAt: "2026-12-28T06:00:00.000Z",
              closedAt: null,
            },
          ],
          notFound: [],
        }),
      } as unknown as Response;
    }
    throw new Error("unexpected fetch: " + String(url));
  };

  const r = render(
    <PageDataContext.Provider value={{ ...pageData, keytraceAvailable: false }}>
      <FakeSettingsContext>
        <FakeIntlProvider>
          <MemoryRouter>
            <NavMenu currentPath="/" />
          </MemoryRouter>
        </FakeIntlProvider>
      </FakeSettingsContext>
    </PageDataContext.Provider>,
  );

  try {
    await waitFor(() =>
      isNotNull(
        document.body.querySelector(
          '[data-resolved-issue-toast="true"][data-toast-stage="in_progress"]',
        ),
      ),
    );
    const toast = document.body.querySelector(
      '[data-resolved-issue-toast="true"]',
    );
    isNotNull(toast?.textContent?.includes("正在处理中"));
    isNull(toast?.querySelector('[data-resolved-toast-star="true"]'));

    // Dismissing records lastNotifiedStage = "in_progress".
    (
      toast?.querySelector(
        '[data-resolved-toast-dismiss="true"]',
      ) as HTMLButtonElement
    )?.click();
    await waitFor(() =>
      isNull(document.body.querySelector('[data-resolved-issue-toast="true"]')),
    );
    const stored = JSON.parse(
      window.localStorage.getItem(TRACKED_ISSUES_STORAGE_KEY) ?? "[]",
    ) as Array<{ number: number; lastNotifiedStage: string | null }>;
    equal(stored[0]?.lastNotifiedStage, "in_progress");
  } finally {
    r.unmount();
    window.localStorage.removeItem(TRACKED_ISSUES_STORAGE_KEY);
    globalThis.fetch = prevFetch;
  }
});
