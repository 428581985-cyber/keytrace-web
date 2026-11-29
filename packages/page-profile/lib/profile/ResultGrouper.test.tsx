import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import {
  KeyboardOptions,
  keyboardProps,
  Layout,
  useKeyboard,
} from "@keybr/keyboard";
import { lessonProps } from "@keybr/lesson";
import { FakePhoneticModel } from "@keybr/phonetic-model";
import { PhoneticModelLoader } from "@keybr/phonetic-model-loader";
import {
  FakeResultContext,
  type KeyStatsMap,
  ResultFaker,
  speedToTime,
  useResults,
} from "@keybr/result";
import { FakeSettingsContext, Settings } from "@keybr/settings";
import { Histogram } from "@keybr/textinput";
import { fireEvent, render } from "@testing-library/react";
import { equal, isTrue } from "rich-assert";
import { MasterySection } from "./MasterySection.tsx";
import { ResultGrouper } from "./ResultGrouper.tsx";

const faker = new ResultFaker();

test("empty database", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext
        initialSettings={new Settings().set(
          keyboardProps.layout,
          Layout.EN_DVORAK,
        )}
      >
        <FakeResultContext>
          <ResultGrouper>
            {(keyStatsMap) => <TestChild keyStatsMap={keyStatsMap} />}
          </ResultGrouper>
        </FakeResultContext>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  equal((await r.findByTitle("layout")).textContent, "en-dvorak");

  r.unmount();
});

test("select default layout", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext
        initialSettings={new Settings().set(
          keyboardProps.layout,
          Layout.EN_DVORAK,
        )}
      >
        <FakeResultContext
          initialResults={[faker.nextResult({ layout: Layout.EN_COLEMAK })]}
        >
          <ResultGrouper>
            {(keyStatsMap) => <TestChild keyStatsMap={keyStatsMap} />}
          </ResultGrouper>
        </FakeResultContext>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  equal((await r.findByTitle("layout")).textContent, "en-colemak");

  fireEvent.click(await r.findByTitle("clear"));

  equal((await r.findByTitle("layout")).textContent, "en-dvorak");

  r.unmount();
});

test("select text type via profile tabs", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext
        initialSettings={new Settings().set(keyboardProps.layout, Layout.EN_US)}
      >
        <FakeResultContext
          initialResults={[faker.nextResult({ layout: Layout.EN_US })]}
        >
          <ResultGrouper>
            {(keyStatsMap) => <TestChild keyStatsMap={keyStatsMap} />}
          </ResultGrouper>
        </FakeResultContext>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  equal((await r.findByTitle("alphabet")).textContent, "ABCDEFGHIJ");

  fireEvent.click(await r.findByText("Numbers"));
  equal((await r.findByTitle("alphabet")).textContent, "0123456789");

  fireEvent.click(await r.findByText("Code"));
  equal((await r.findByTitle("alphabet")).textContent?.length, 32);

  fireEvent.click(await r.findByText("English"));
  equal((await r.findByTitle("alphabet")).textContent, "ABCDEFGHIJ");

  r.unmount();
});

test("ResultGrouper and MasterySection include semicolon key with ing label for Microsoft Shuangpin", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext
        initialSettings={new Settings()
          .set(keyboardProps.layout, Layout.ZH_SP_MS)
          .set(keyboardProps.zhScheme, Layout.ZH_SP_MS)}
      >
        <FakeResultContext
          initialResults={[faker.nextResult({ layout: Layout.ZH_SP_MS })]}
        >
          <ResultGrouper>
            {(keyStatsMap) => (
              <>
                <TestChild keyStatsMap={keyStatsMap} />
                <MasterySection keyStatsMap={keyStatsMap} />
              </>
            )}
          </ResultGrouper>
        </FakeResultContext>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  const alphabet = (await r.findByTitle("alphabet")).textContent ?? "";
  isTrue(alphabet.includes(";"));
  const text = r.container.textContent ?? "";
  isTrue(text.includes(";ing"));

  r.unmount();
});

test("ResultGrouper evaluates MasterySection against viewed layout EN vs ZH target speed", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  const letters = FakePhoneticModel.letters;
  const localFaker = new ResultFaker({ letters });
  const hist150 = new Histogram([
    {
      codePoint: 0x0061, // 'a' at 150 CPM (30 WPM)
      hitCount: 20,
      missCount: 0,
      timeToType: speedToTime(150),
    },
  ]);

  const zhResult = localFaker.nextResult({
    layout: Layout.ZH_SP,
    histogram: hist150,
  });
  const enResult = localFaker.nextResult({
    layout: Layout.EN_US,
    histogram: hist150,
  });

  // Active practice language is ZH_SP, with ZH target=100 CPM (20 WPM) and EN target=250 CPM (50 WPM).
  const settings = KeyboardOptions.default()
    .withLanguage(Layout.ZH_SP.language)
    .withLayout(Layout.ZH_SP)
    .save(new Settings())
    .set(lessonProps.zhTargetSpeed, 100)
    .set(lessonProps.targetSpeed, 250);

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext initialSettings={settings}>
        <FakeResultContext initialResults={[zhResult, enResult]}>
          <ResultGrouper>
            {(keyStatsMap) => (
              <>
                <TestChild keyStatsMap={keyStatsMap} />
                <MasterySection keyStatsMap={keyStatsMap} />
              </>
            )}
          </ResultGrouper>
        </FakeResultContext>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  const colorOfKeyA = () => {
    const tile = r.container.querySelector(
      '[data-mastery-tile="A"]',
    ) as HTMLElement | null;
    return tile?.style.backgroundColor ?? null;
  };

  try {
    // Initially viewing ZH_SP on Chinese tab: 150 CPM >= 100 CPM zhTargetSpeed -> done green (rgb(96, 215, 136)).
    equal((await r.findByTitle("layout")).textContent, "zh-sp");
    equal(colorOfKeyA(), "rgb(96, 215, 136)");

    // Switch ResultGrouper tab to English (without changing practice language in settings):
    // 150 CPM vs 250 CPM targetSpeed = 0.60 -> mid color (distinct from done green).
    fireEvent.click(await r.findByText(/English|英文练习/));
    equal((await r.findByTitle("layout")).textContent, "en-us");
    const enColor = colorOfKeyA();
    equal(
      enColor != null && enColor !== "" && enColor !== "rgb(96, 215, 136)",
      true,
    );
  } finally {
    r.unmount();
  }
});

test("ResultGrouper shows sub-layout pills only when multiple Chinese layouts have results", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  const zhSp = faker.nextResult({ layout: Layout.ZH_SP });
  const zhQp = faker.nextResult({ layout: Layout.ZH_QP });

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext
        initialSettings={new Settings()
          .set(keyboardProps.language, Layout.ZH_SP.language)
          .set(keyboardProps.layout, Layout.ZH_SP)}
      >
        <FakeResultContext initialResults={[zhSp, zhQp]}>
          <ResultGrouper>
            {(keyStatsMap) => <TestChild keyStatsMap={keyStatsMap} />}
          </ResultGrouper>
        </FakeResultContext>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  try {
    equal((await r.findByTitle("layout")).textContent, "zh-sp");
    isTrue(r.container.querySelector('[data-profile-sublayout="zh"]') != null);
    fireEvent.click(
      r.container.querySelector(
        '[data-profile-sublayout="zh"] button[data-layout-id="zh-qp"]',
      )!,
    );
    equal((await r.findByTitle("layout")).textContent, "zh-qp");
  } finally {
    r.unmount();
  }
});

function TestChild({ keyStatsMap }: { keyStatsMap: KeyStatsMap }) {
  const { layout } = useKeyboard();
  const { clearResults } = useResults();
  return (
    <div>
      <div title="layout">{layout.id}</div>
      <div title="alphabet">{keyStatsMap.letters.map(String).join("")}</div>
      <button
        title="clear"
        onClick={() => {
          clearResults();
        }}
      >
        clear
      </button>
    </div>
  );
}
