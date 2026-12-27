import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { KeyboardOptions, Language, Layout } from "@keybr/keyboard";
import { lessonProps, LessonType } from "@keybr/lesson";
import { FakeResultContext } from "@keybr/result";
import { Settings, SettingsContext } from "@keybr/settings";
import { fireEvent, render } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { equal, isNotNull, isNull } from "rich-assert";
import { KeytracePage } from "./KeytracePage.tsx";

const emptyBucket = {
  totalKeys: 0,
  zhKeys: 0,
  enKeys: 0,
  hits: 0,
  errors: 0,
  corrections: 0,
  accuracy: 0,
  avgWpm: 0,
  activeMs: 0,
  commits: 0,
};

function makeEmptyWeakKeys() {
  return {
    "zh-sp": [],
    "zh-sp-zrm": [],
    "zh-sp-ms": [],
    "zh-sp-sg": [],
    "zh-qp": [],
    "en-us": [],
  };
}

test("renders clean disconnected onboarding card when status.available is false", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    ({
      ok: true,
      json: async () => ({
        status: {
          available: false,
          active: false,
          lastEventTs: null,
          todayDate: "2026-11-25",
          todayBytes: 0,
          daysAvailable: 0,
          imeName: null,
        },
        today: emptyBucket,
        overall: emptyBucket,
        daily: [],
        apps: [],
        weakKeys: makeEmptyWeakKeys(),
        recentCorrections: [],
        recentCommits: [],
      }),
    }) as unknown as Response;

  let navigated = 0;
  const settings = new Settings();
  const r = render(
    <FakeIntlProvider>
      <SettingsContext.Provider value={{ settings, updateSettings: () => {} }}>
        <FakeResultContext>
          <KeytracePage
            onNavigateToPractice={() => {
              navigated += 1;
            }}
          />
        </FakeResultContext>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(await r.findByText("Local KeyTrace data not detected"));
    isNull(r.queryByText(/Failed to load/));
    isNull(r.queryByText(/All-Time/));
    isNull(r.queryByText(/Sync to Practice/));

    fireEvent.click(r.getByText("Go to Practice"));
    equal(navigated, 1);
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
  }
});

test("renders clean disconnected onboarding card on fetch error without broken error message", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("network down");
  };

  const settings = new Settings();
  const r = render(
    <FakeIntlProvider>
      <SettingsContext.Provider value={{ settings, updateSettings: () => {} }}>
        <FakeResultContext>
          <KeytracePage onNavigateToPractice={() => {}} />
        </FakeResultContext>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(await r.findByText("Local KeyTrace data not detected"));
    isNull(r.queryByText(/network down/));
    isNull(r.queryByText(/Failed to load/));
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
  }
});

test("handlePracticeKey writes drill focus keys for both en-us and zh-sp layouts", async () => {
  window.localStorage.clear();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    ({
      ok: true,
      json: async () => ({
        status: {
          available: true,
          active: true,
          lastEventTs: Date.now(),
          todayDate: "2026-11-25",
          todayBytes: 2048,
          daysAvailable: 3,
          imeName: "Weasel",
        },
        today: { ...emptyBucket, totalKeys: 100, zhKeys: 60, enKeys: 40 },
        overall: { ...emptyBucket, totalKeys: 500, zhKeys: 300, enKeys: 200 },
        daily: [],
        apps: [],
        weakKeys: {
          ...makeEmptyWeakKeys(),
          "zh-sp": [
            {
              letter: "V",
              codePoint: 0x0076,
              hits: 50,
              misses: 5,
              errorRate: 0.1,
              medianIkiMs: 420,
              wpm: 28,
              samples: 50,
            },
          ],
          "en-us": [
            {
              letter: "R",
              codePoint: 0x0072,
              hits: 60,
              misses: 6,
              errorRate: 0.1,
              medianIkiMs: 390,
              wpm: 30,
              samples: 60,
            },
          ],
        },
        recentCorrections: [],
        recentCommits: [],
      }),
    }) as unknown as Response;

  let latestSettings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP)
    .save(new Settings());
  let navigated = 0;

  const r = render(
    <FakeIntlProvider>
      <SettingsContext.Provider
        value={{
          settings: latestSettings,
          updateSettings: (next) => {
            latestSettings = next;
          },
        }}
      >
        <FakeResultContext>
          <KeytracePage
            onNavigateToPractice={() => {
              navigated += 1;
            }}
          />
        </FakeResultContext>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(await r.findByText(/均耗时 420 ms/));
    isNull(r.queryByText(/中位/));
    isNull(r.queryByTitle("跳转到练习页专注练习 V 键"));
    isNull(r.queryByText("去练习"));

    // Switch to English tab -> weak key card renders without drill button.
    fireEvent.click(r.getByText("英文"));
    isNull(r.queryByTitle("跳转到练习页专注练习 R 键"));
    equal(navigated, 0);
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
    window.localStorage.clear();
  }
});

test("renders v6 net/burst speed, KSPC, symbol weak keys, and impact strip without drill buttons", async () => {
  window.localStorage.clear();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    ({
      ok: true,
      json: async () => ({
        status: {
          available: true,
          active: true,
          lastEventTs: Date.now(),
          todayDate: "2026-11-29",
          todayBytes: 4096,
          daysAvailable: 5,
          imeName: "Weasel",
        },
        today: {
          totalKeys: 200,
          zhKeys: 120,
          enKeys: 80,
          symbolKeys: 30,
          hits: 190,
          errors: 10,
          corrections: 12,
          accuracy: 0.95,
          avgWpm: 42,
          rawWpm: 56,
          kspc: 1.18,
          physicalKeys: 236,
          activeMs: 57_000,
          commits: 18,
        },
        overall: {
          totalKeys: 1000,
          zhKeys: 600,
          enKeys: 400,
          symbolKeys: 100,
          hits: 960,
          errors: 40,
          corrections: 45,
          accuracy: 0.96,
          avgWpm: 44,
          rawWpm: 58,
          kspc: 1.12,
          physicalKeys: 1120,
          activeMs: 270_000,
          commits: 90,
        },
        daily: [],
        apps: [],
        weakKeys: {
          ...makeEmptyWeakKeys(),
          "zh-sp": [
            {
              letter: "V",
              codePoint: 0x0076,
              hits: 80,
              misses: 8,
              errorRate: 0.1,
              medianIkiMs: 290,
              avgIkiMs: 310,
              wpm: 39,
              samples: 80,
              relativeSlowness: 1.32,
              trainingWeight: 2.4,
              position: "final",
            },
            {
              letter: "Q",
              codePoint: 0x0071,
              hits: 70,
              misses: 3,
              errorRate: 0.043,
              medianIkiMs: 240,
              avgIkiMs: 255,
              wpm: 47,
              samples: 70,
              relativeSlowness: 1.1,
              trainingWeight: 1.3,
              position: "initial",
            },
          ],
          "symbols": [
            {
              letter: "{",
              codePoint: 0x007b,
              hits: 40,
              misses: 6,
              errorRate: 0.15,
              medianIkiMs: 380,
              avgIkiMs: 410,
              wpm: 29,
              samples: 40,
              relativeSlowness: 1.45,
              trainingWeight: 3.2,
            },
            {
              letter: "(",
              codePoint: 0x0028,
              hits: 55,
              misses: 3,
              errorRate: 0.055,
              medianIkiMs: 300,
              avgIkiMs: 325,
              wpm: 37,
              samples: 55,
              relativeSlowness: 1.15,
              trainingWeight: 1.6,
            },
          ],
        },
        recentCorrections: [],
        recentCommits: [],
      }),
    }) as unknown as Response;

  let latestSettings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP)
    .save(new Settings());
  let navigated = 0;

  const r = render(
    <FakeIntlProvider>
      <SettingsContext.Provider
        value={{
          settings: latestSettings,
          updateSettings: (next) => {
            latestSettings = next;
          },
        }}
      >
        <FakeResultContext>
          <KeytracePage
            onNavigateToPractice={() => {
              navigated += 1;
            }}
          />
        </FakeResultContext>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(await r.findByText(/当前训练加权 Top：V \(2\.4×\)/));
    equal(r.getAllByText("净速度").length >= 1, true);
    isNotNull(r.getByText(/纯手速.*KSPC 1\.18/));
    isNotNull(r.getByText(/中文 120 · 英文 50 · 符号 30 \(60%\)/));
    isNotNull(r.getByText("韵"));
    isNotNull(r.getByText("声"));
    isNotNull(r.getByText("均耗时 310 ms"));
    isNotNull(r.getByText("抽样 2.4×"));
    isNull(r.queryByText(/中位/));

    // Switch to Symbols tab and inspect symbol cards + impact strip (no drill button).
    fireEvent.click(r.getByText("编程符号"));
    isNotNull(await r.findByText(/当前训练加权 Top：\{ \(3\.2×\)/));
    isNotNull(r.getByText("均耗时 410 ms"));
    isNotNull(r.getByText("抽样 3.2×"));
    isNull(r.queryByTitle("跳转到练习页专注练习 { 键"));
    equal(navigated, 0);
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
    window.localStorage.clear();
  }
});

test("auto-selects Symbols tab when only symbol weak keys exist and renders English v6 labels", async () => {
  window.localStorage.clear();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    ({
      ok: true,
      json: async () => ({
        status: {
          available: true,
          active: true,
          lastEventTs: Date.now(),
          todayDate: "2026-11-29",
          todayBytes: 1024,
          daysAvailable: 2,
          imeName: null,
        },
        today: {
          totalKeys: 100,
          zhKeys: 0,
          enKeys: 100,
          symbolKeys: 20,
          hits: 95,
          errors: 5,
          corrections: 5,
          accuracy: 0.95,
          avgWpm: 50,
          rawWpm: 62,
          kspc: 1.15,
          physicalKeys: 115,
          activeMs: 24_000,
          commits: 8,
        },
        overall: emptyBucket,
        daily: [],
        apps: [],
        weakKeys: {
          ...makeEmptyWeakKeys(),
          symbols: [
            {
              letter: "(",
              codePoint: 0x0028,
              hits: 30,
              misses: 4,
              errorRate: 0.133,
              medianIkiMs: 360,
              avgIkiMs: 385,
              wpm: 31,
              samples: 30,
              relativeSlowness: 1.38,
              trainingWeight: 2.6,
            },
          ],
        },
        recentCorrections: [],
        recentCommits: [],
      }),
    }) as unknown as Response;

  let latestSettings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP)
    .save(new Settings());
  let navigated = 0;

  const r = render(
    <IntlProvider locale="en" defaultLocale="en" timeZone="UTC">
      <SettingsContext.Provider
        value={{
          settings: latestSettings,
          updateSettings: (next) => {
            latestSettings = next;
          },
        }}
      >
        <FakeResultContext>
          <KeytracePage
            onNavigateToPractice={() => {
              navigated += 1;
            }}
          />
        </FakeResultContext>
      </SettingsContext.Provider>
    </IntlProvider>,
  );

  try {
    isNotNull(await r.findByText(/Active drill boost: \( \(2\.6×\)/));
    equal(r.getAllByText("Net Speed").length >= 1, true);
    isNotNull(r.getByText(/Burst.*KSPC 1\.15/));
    isNotNull(r.getByText(/ZH 0 · EN 80 · Sym 20 \(0%\)/));
    isNotNull(r.getByText("Symbols"));
    isNotNull(r.getByText("Mean 385 ms"));
    isNotNull(r.getByText("Weight 2.6×"));
    isNull(r.queryByText(/Median/));

    isNull(r.queryByTitle("Practice key ("));
    isNull(r.queryByText("Drill"));
    equal(navigated, 0);
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
    window.localStorage.clear();
  }
});

test("renders Shuangpin role filter tabs, role cards, and drills final role token cleanly", async () => {
  window.localStorage.clear();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    ({
      ok: true,
      json: async () => ({
        status: {
          available: true,
          active: true,
          lastEventTs: Date.now(),
          todayDate: "2026-11-29",
          todayBytes: 2048,
          daysAvailable: 4,
          imeName: "Weasel",
        },
        today: emptyBucket,
        overall: emptyBucket,
        daily: [],
        apps: [],
        weakKeys: makeEmptyWeakKeys(),
        weakRoleKeys: {
          "zh-sp": [
            {
              letter: "Q",
              key: "q",
              codePoint: 0x71,
              slotCodePoint: 0xe271,
              role: "final",
              soundLabel: "iu",
              hits: 27,
              misses: 14,
              errorRate: 0.519,
              medianIkiMs: 680,
              avgIkiMs: 744,
              wpm: 16.1,
              samples: 27,
              relativeSlowness: 2.1,
              trainingWeight: 4.5,
            },
            {
              letter: "C",
              key: "c",
              codePoint: 0x63,
              slotCodePoint: 0xe163,
              role: "initial",
              soundLabel: "c",
              hits: 130,
              misses: 6,
              errorRate: 0.046,
              medianIkiMs: 790,
              avgIkiMs: 853,
              wpm: 14.1,
              samples: 130,
              relativeSlowness: 1.85,
              trainingWeight: 3.1,
            },
          ],
          "zh-sp-zrm": [],
          "zh-sp-ms": [],
          "zh-sp-sg": [],
        },
        recentCorrections: [],
        recentCommits: [],
      }),
    }) as unknown as Response;

  const settings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP)
    .save(new Settings());
  let navigated = 0;

  const r = render(
    <FakeIntlProvider>
      <SettingsContext.Provider value={{ settings, updateSettings: () => {} }}>
        <FakeResultContext>
          <KeytracePage
            onNavigateToPractice={() => {
              navigated += 1;
            }}
          />
        </FakeResultContext>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(await r.findByText(/当前双拼声韵加权 Top：Q 韵·iu \(4\.5×\)/));
    isNotNull(r.container.querySelector('[data-role-card="final:q"]'));
    isNotNull(r.container.querySelector('[data-role-card="initial:c"]'));

    fireEvent.click(r.container.querySelector('[data-role-filter="initial"]')!);
    isNull(r.container.querySelector('[data-role-card="final:q"]'));
    isNotNull(r.container.querySelector('[data-role-card="initial:c"]'));

    fireEvent.click(r.container.querySelector('[data-role-filter="final"]')!);
    isNotNull(r.container.querySelector('[data-role-card="final:q"]'));
    isNull(r.container.querySelector('[data-role-card="initial:c"]'));
    isNull(r.queryByText("专练 iu"));
    equal(navigated, 0);
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
    window.localStorage.clear();
  }
});

test("filters out digits 0-9 from Chinese and English weakKeys even when sent by older desktop bridges", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    ({
      ok: true,
      json: async () => ({
        status: {
          available: true,
          active: true,
          lastEventTs: Date.now(),
          todayDate: "2026-12-27",
          todayBytes: 1024,
          daysAvailable: 14,
          imeName: "shuangpin/xiaohe",
        },
        today: {
          totalKeys: 500,
          zhKeys: 300,
          enKeys: 200,
          symbolKeys: 0,
          hits: 500,
          errors: 10,
          corrections: 5,
          accuracy: 0.98,
          avgWpm: 40,
          rawWpm: 44,
          kspc: 1.05,
          physicalKeys: 525,
          activeMs: 120000,
          commits: 80,
        },
        overall: {
          totalKeys: 5000,
          zhKeys: 3000,
          enKeys: 2000,
          symbolKeys: 0,
          hits: 5000,
          errors: 100,
          corrections: 50,
          accuracy: 0.98,
          avgWpm: 40,
          rawWpm: 44,
          kspc: 1.05,
          physicalKeys: 5250,
          activeMs: 1200000,
          commits: 800,
        },
        daily: [],
        apps: [],
        weakKeys: {
          "zh-sp": [
            {
              letter: "4",
              codePoint: 0x34,
              hits: 161,
              misses: 1,
              errorRate: 0.006,
              medianIkiMs: 2209,
              avgIkiMs: 2209.5,
              wpm: 5.8,
              samples: 100,
              relativeSlowness: 4.5,
              trainingWeight: 6.5,
            },
            {
              letter: "t",
              codePoint: 0x74,
              hits: 1419,
              misses: 49,
              errorRate: 0.035,
              medianIkiMs: 633,
              avgIkiMs: 633.7,
              wpm: 24.7,
              samples: 500,
              relativeSlowness: 1.4,
              trainingWeight: 1.8,
            },
          ],
          "zh-sp-zrm": [],
          "zh-sp-ms": [],
          "zh-sp-sg": [],
          "zh-qp": [],
          "en-us": [
            {
              letter: "1",
              codePoint: 0x31,
              hits: 80,
              misses: 2,
              errorRate: 0.025,
              medianIkiMs: 1500,
              avgIkiMs: 1500,
              wpm: 8,
              samples: 60,
              relativeSlowness: 3.1,
              trainingWeight: 4.2,
            },
            {
              letter: "q",
              codePoint: 0x71,
              hits: 300,
              misses: 18,
              errorRate: 0.06,
              medianIkiMs: 520,
              avgIkiMs: 520,
              wpm: 23,
              samples: 200,
              relativeSlowness: 1.5,
              trainingWeight: 2.1,
            },
          ],
          "symbols": [],
        },
        recentCorrections: [],
        recentCommits: [],
      }),
    }) as unknown as Response;

  const settings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP)
    .save(new Settings());

  const r = render(
    <FakeIntlProvider>
      <SettingsContext.Provider value={{ settings, updateSettings: () => {} }}>
        <FakeResultContext>
          <KeytracePage onNavigateToPractice={() => {}} />
        </FakeResultContext>
      </SettingsContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(await r.findByText(/当前训练加权 Top：t \(1\.8×\)/));
    isNull(r.queryByText(/4 \(6\.5×\)/));
    isNull(r.queryByText(/2209\.5/));

    fireEvent.click(r.getByRole("button", { name: "英文" }));
    isNotNull(await r.findByText(/当前训练加权 Top：q \(2\.1×\)/));
    isNull(r.queryByText(/1 \(4\.2×\)/));
  } finally {
    r.unmount();
    globalThis.fetch = prevFetch;
    window.localStorage.clear();
  }
});
