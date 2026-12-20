import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { lessonProps } from "@keybr/lesson";
import { type PageData, PageDataContext } from "@keybr/pages-shared";
import { FakeSettingsContext, Settings } from "@keybr/settings";
import { render, waitFor } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { MemoryRouter } from "react-router";
import { equal, isNotNull, isNull } from "rich-assert";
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

test("render default zh-hans locale when KeyTrace is available", async () => {
  const prevFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/health")) throw new Error("No desktop");
    fetchCalls += 1;
    return {
      ok: true,
      json: async () => ({ status: { available: true, active: true } }),
    } as unknown as Response;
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
    await waitFor(() => equal(fetchCalls, 1));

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
    const issueLink = r.getByRole("link", { name: "反馈 Issue" });
    equal(
      issueLink.getAttribute("href"),
      "https://github.com/428581985-cyber/keytrace-web/issues/new",
    );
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
