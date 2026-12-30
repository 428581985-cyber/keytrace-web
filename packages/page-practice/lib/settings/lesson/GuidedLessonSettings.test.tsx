import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import {
  KeyboardOptions,
  Language,
  Layout,
  loadKeyboard,
} from "@keybr/keyboard";
import { GuidedLesson, lessonProps } from "@keybr/lesson";
import { type PageData, PageDataContext } from "@keybr/pages-shared";
import { FakePhoneticModel } from "@keybr/phonetic-model";
import { FakeResultContext, ResultFaker, TextType } from "@keybr/result";
import { Settings, SettingsContext } from "@keybr/settings";
import { fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { equal, isNotNull, isNull } from "rich-assert";
import { GuidedLessonSettings } from "./GuidedLessonSettings.tsx";

class LangFakePhoneticModel extends FakePhoneticModel {
  override readonly language: Language;

  constructor(language: Language) {
    super(["ab", "cd", "ef", "gh"]);
    this.language = language;
  }
}

function makeLesson(settings: Settings, layout: Layout): GuidedLesson {
  const keyboard = loadKeyboard(layout);
  const model = new LangFakePhoneticModel(layout.language);
  return new GuidedLesson(settings, keyboard, model, ["ab", "cd", "ef"]);
}

test("standalone ZH shows scheme, target speed, font, fuzzy pinyin, and progressive unlock controls", async () => {
  let latestSettings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP)
    .save(new Settings());

  function StatefulZhView() {
    const [settings, setSettings] = useState(latestSettings);
    const layout = KeyboardOptions.from(settings).layout;
    const lesson = makeLesson(settings, layout);
    return (
      <FakeIntlProvider>
        <SettingsContext.Provider
          value={{
            settings,
            updateSettings: (next) => {
              latestSettings = next;
              setSettings(next);
            },
          }}
        >
          <GuidedLessonSettings lesson={lesson} />
        </SettingsContext.Provider>
      </FakeIntlProvider>
    );
  }

  const r = render(<StatefulZhView />);

  try {
    isNotNull(r.queryByText("Chinese input scheme:"));
    isNotNull(r.queryByText("Target typing speed (Chinese):"));
    isNotNull(r.queryByText("Font:"));
    isNotNull(r.queryByText("Fuzzy pinyin"));
    isNotNull(r.queryByText("en ↔ eng"));
    isNotNull(r.queryByText("Unlock a next key only when:"));
    isNotNull(r.queryByText("Sort letters in the order of keyboard keys"));
    isNotNull(r.queryByText("Unlock more letters:"));
    isNull(r.queryByText("Prefer natural words"));
    isNull(r.queryByText("Practice mode:"));

    // Switch scheme to Full Pinyin -> Fuzzy pinyin updates live to Quanpin groups.
    fireEvent.click(r.getByText("Xiaohe Shuangpin"));
    fireEvent.click(await r.findByText("Full Pinyin"));
    equal(KeyboardOptions.from(latestSettings).layout, Layout.ZH_QP);
    isNotNull(r.queryByText("Retroflex"));
    isNotNull(r.queryByText("Nasals"));
  } finally {
    r.unmount();
  }
});

test("EN KeyTrace mode shows EN target speed, font, practice mode selector, and progressive unlock controls", async () => {
  let latestSettings = new Settings();

  function StatefulView() {
    const [settings, setSettings] = useState(latestSettings);
    const lesson = makeLesson(settings, Layout.EN_US);
    return (
      <FakeIntlProvider>
        <PageDataContext.Provider
          value={{ keytraceAvailable: true } as PageData}
        >
          <SettingsContext.Provider
            value={{
              settings,
              updateSettings: (next) => {
                latestSettings = next;
                setSettings(next);
              },
            }}
          >
            <GuidedLessonSettings lesson={lesson} />
          </SettingsContext.Provider>
        </PageDataContext.Provider>
      </FakeIntlProvider>
    );
  }

  const r = render(<StatefulView />);
  try {
    // Initially auto + keytraceAvailable=true -> progressive unlock controls remain visible.
    isNotNull(r.queryByText("Target typing speed (English):"));
    isNotNull(r.queryByText("Font:"));
    isNull(r.queryByText("Chinese input scheme:"));
    isNull(r.queryByText("Fuzzy pinyin"));
    isNotNull(r.queryByText("Practice mode:"));
    isNotNull(r.queryByText("Prefer natural words"));
    isNotNull(r.queryByText("Unlock a next key only when:"));
    isNotNull(r.queryByText("Sort letters in the order of keyboard keys"));
    isNotNull(r.queryByText("Unlock more letters:"));

    // Switch mode selector (OptionList) to standalone.
    fireEvent.click(r.getByText("Auto detect"));
    fireEvent.click(await r.findByText("Standalone web course"));
    equal(latestSettings.get(lessonProps.keytraceMode), "standalone");

    isNotNull(r.queryByText("Practice mode:"));
    isNotNull(r.queryByText("Unlock a next key only when:"));
    isNotNull(r.queryByText("Sort letters in the order of keyboard keys"));
    isNotNull(r.queryByText("Unlock more letters:"));
  } finally {
    r.unmount();
  }
});

test("offline KeyTrace results expose mode selector and progressive unlock controls even when keytraceAvailable is false", () => {
  const settings = new Settings();
  const lesson = makeLesson(settings, Layout.EN_US);
  const faker = new ResultFaker();
  const ktResult = faker.nextResult({
    layout: Layout.EN_US,
    textType: TextType.KEYTRACE,
  });

  const r = render(
    <FakeIntlProvider>
      <PageDataContext.Provider
        value={{ keytraceAvailable: false } as PageData}
      >
        <SettingsContext.Provider
          value={{ settings, updateSettings: () => {} }}
        >
          <FakeResultContext initialResults={[ktResult]}>
            <GuidedLessonSettings lesson={lesson} />
          </FakeResultContext>
        </SettingsContext.Provider>
      </PageDataContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    isNotNull(r.queryByText("Practice mode:"));
    isNotNull(r.queryByText("Unlock a next key only when:"));
    isNotNull(r.queryByText("Unlock more letters:"));
  } finally {
    r.unmount();
  }
});

test("review mode selector shows custom threshold slider ONLY when auto-review tier is selected", () => {
  let latestSettings = new Settings();

  function StatefulView() {
    const [settings, setSettings] = useState(latestSettings);
    const lesson = makeLesson(settings, Layout.EN_US);
    return (
      <FakeIntlProvider>
        <SettingsContext.Provider
          value={{
            settings,
            updateSettings: (next) => {
              latestSettings = next;
              setSettings(next);
            },
          }}
        >
          <GuidedLessonSettings lesson={lesson} />
        </SettingsContext.Provider>
      </FakeIntlProvider>
    );
  }

  const r = render(<StatefulView />);
  try {
    // Default ("none"): threshold slider is hidden.
    isNull(
      r.container.querySelector('[data-settings-field="review-threshold"]'),
    );

    // Switch to tier 2 ("auto"): threshold slider appears with default 80%.
    fireEvent.click(r.getByText("Auto mode"));
    equal(latestSettings.get(lessonProps.guided.reviewMode), "auto");
    equal(latestSettings.get(lessonProps.guided.recoverKeys), false);
    isNotNull(
      r.container.querySelector('[data-settings-field="review-threshold"]'),
    );
    isNotNull(r.queryByText("80%"));

    // Switch to tier 3 ("strict"): threshold slider hides again, legacy recoverKeys=true synced.
    fireEvent.click(r.getByText("Strict mode"));
    equal(latestSettings.get(lessonProps.guided.reviewMode), "strict");
    equal(latestSettings.get(lessonProps.guided.recoverKeys), true);
    isNull(
      r.container.querySelector('[data-settings-field="review-threshold"]'),
    );
  } finally {
    r.unmount();
  }
});
