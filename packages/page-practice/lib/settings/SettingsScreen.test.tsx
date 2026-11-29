import { test } from "node:test";
import { Syntax } from "@keybr/code";
import { FakeIntlProvider } from "@keybr/intl";
import { KeyboardOptions, Language, Layout } from "@keybr/keyboard";
import { lessonProps, LessonType } from "@keybr/lesson";
import { FakePhoneticModel } from "@keybr/phonetic-model";
import { PhoneticModelLoader } from "@keybr/phonetic-model-loader";
import { FakeResultContext, ResultFaker } from "@keybr/result";
import {
  FakeSettingsContext,
  Settings,
  SettingsContext,
} from "@keybr/settings";
import { fireEvent, render, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { equal, isNotNull, isNull } from "rich-assert";
import { SettingsScreen } from "./SettingsScreen.tsx";

const faker = new ResultFaker();

test("render", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext>
        <FakeResultContext initialResults={faker.nextResultList(100)}>
          <SettingsScreen />
        </FakeResultContext>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  try {
    // Top-level 3 tabs; legacy Miscellaneous heading removed.
    isNotNull(await r.findByText("Practice"));
    isNotNull(await r.findByText("Language & Keyboard"));
    isNotNull(await r.findByText("Typing & General"));
    isNull(r.queryByText("Miscellaneous"));

    // Tab 0 ("Practice"): 4 segmented mode buttons + ONLY 2 fieldsets, zero global/duplicate sections.
    const modeSwitcher = r.container.querySelector<HTMLElement>(
      '[data-testid="lesson-mode-switcher"]',
    )!;
    isNotNull(modeSwitcher);
    equal(modeSwitcher.querySelectorAll("button").length, 4);
    isNotNull(await within(modeSwitcher).findByText("Guided lessons"));
    isNotNull(within(modeSwitcher).queryByText("Numbers"));
    isNotNull(within(modeSwitcher).queryByText("Code"));
    isNotNull(within(modeSwitcher).queryByText("Custom text"));
    isNull(r.queryByText("Word list"));
    isNull(r.queryByText("Books"));

    equal(r.container.querySelectorAll("fieldset").length, 2);
    isNotNull(r.queryByText("Practice options"));
    isNotNull(r.queryByText("Practice preview"));
    isNull(r.queryByText("Daily goal:"));
    isNull(r.queryByText(/Target typing speed/));
    isNull(r.queryByText("Fuzzy pinyin:"));
    isNull(r.queryByText("Typing options"));
    isNull(r.queryByText("Interface options"));

    // Tab 1 ("Language & Keyboard"): Language & input + Preview; Fuzzy pinyin hidden in EN mode.
    fireEvent.click(r.getByText("Language & Keyboard"));
    isNotNull(await r.findByText("Language & input"));
    isNotNull(r.queryByText("Preview"));
    isNull(r.queryByText("Fuzzy pinyin"));
    isNull(r.queryByText("Practice preview"));

    // Tab 2 ("Typing & General"): Practice goals + Typing options + Text appearance + Interface options.
    fireEvent.click(r.getByText("Typing & General"));
    isNotNull(await r.findByText("Practice goals"));
    isNotNull(r.queryByText(/Target typing speed/));
    isNotNull(r.queryByText("Daily goal:"));
    isNotNull(r.queryByText("Typing options"));
    isNotNull(r.queryByText("Text appearance"));
    isNotNull(r.queryByText("Interface options"));
  } finally {
    r.unmount();
  }
});

test("LessonSettings mode switcher supports Numbers/Code/Custom text under zh-sp-ms with ASCII preview, Fuzzy pinyin on Tab 1, and cross-tab Done commit", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  let committedSettings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP_MS)
    .save(new Settings())
    .set(lessonProps.type, LessonType.GUIDED);

  function TestHarness() {
    const [settings, setSettings] = useState(committedSettings);
    return (
      <FakeIntlProvider>
        <SettingsContext.Provider
          value={{
            settings,
            updateSettings: (next) => {
              committedSettings = next;
              setSettings(next);
            },
          }}
        >
          <FakeResultContext initialResults={[]}>
            <SettingsScreen />
          </FakeResultContext>
        </SettingsContext.Provider>
      </FakeIntlProvider>
    );
  }

  const r = render(<TestHarness />);

  try {
    // Guided lessons: only 2 fieldsets, shows Current key and zh-sp-ms preview, zero TargetSpeed/FuzzyPinyin/DailyGoal.
    const guidedPreview = (await r.findByText("Practice preview")).closest(
      "fieldset",
    )!;
    isNotNull(within(guidedPreview).queryByText(/Current key/));
    isNotNull(guidedPreview.querySelector('[data-scheme="zh-sp-ms"]'));
    equal(r.container.querySelectorAll("fieldset").length, 2);
    isNull(r.queryByText("Daily goal:"));
    isNull(r.queryByText(/Target typing speed/));
    isNull(r.queryByText("Fuzzy pinyin:"));

    // Switch to Numbers mode via segmented bar -> only 2 fieldsets.
    fireEvent.click(r.getByText("Numbers"));
    const benfordCheckbox = await r.findByLabelText("Benford’s law");
    isNotNull(benfordCheckbox);
    equal(r.container.querySelectorAll("fieldset").length, 2);
    const numbersPreview = r.getByText("Practice preview").closest("fieldset")!;
    isNull(within(numbersPreview).queryByText(/Current key/));
    isNull(numbersPreview.querySelector("[data-scheme]"));

    fireEvent.click(benfordCheckbox);

    // Switch to Custom text -> still only 2 fieldsets, no Fuzzy/TargetSpeed/DailyGoal; then Numbers -> preserves lastTextType=CUSTOM.
    fireEvent.click(r.getByText("Custom text"));
    await r.findByPlaceholderText("Custom text");
    equal(r.container.querySelectorAll("fieldset").length, 2);
    isNull(r.queryByText(/Target typing speed/));
    isNull(r.queryByText("Fuzzy pinyin:"));
    isNull(r.queryByText("Daily goal:"));
    fireEvent.click(r.getByText("Numbers"));
    await r.findByLabelText("Benford’s law");

    // Switch to Code mode -> 2 fieldsets, 13 mainstream options, translated flags.
    fireEvent.click(r.getByText("Code"));
    equal(r.container.querySelectorAll("fieldset").length, 2);
    const syntaxTrigger = await r.findByText("Python");
    isNotNull(syntaxTrigger);
    const codePreview = r.getByText("Practice preview").closest("fieldset")!;
    isNull(within(codePreview).queryByText(/Current key/));
    isNull(codePreview.querySelector("[data-scheme]"));

    isNotNull(r.queryByText("Function & variable definitions"));
    isNotNull(r.queryByText("Strings"));
    isNotNull(r.queryByText("Number literals"));
    isNotNull(r.queryByText("Comments"));
    isNotNull(r.queryByText("Type annotations"));
    isNull(r.queryByText("defs"));
    isNull(r.queryByText("types"));

    fireEvent.click(syntaxTrigger);
    const menuItems = await r.findAllByRole("menuitem");
    equal(menuItems.length, 13);
    fireEvent.click(r.getByRole("menuitem", { name: "TypeScript" }));

    await waitFor(() => {
      isNull(r.queryByText("Function & variable definitions"));
      isNotNull(r.queryByText("Comments"));
    });

    const commentsCheckbox = r.getByLabelText("Comments") as HTMLInputElement;
    equal(commentsCheckbox.checked, false);
    fireEvent.click(commentsCheckbox);

    // Tab 1 ("Language & Keyboard") shows Fuzzy pinyin for ZH.
    fireEvent.click(r.getByText("Language & Keyboard"));
    isNotNull(await r.findByText("Fuzzy pinyin"));
    isNotNull(r.queryByText("en ↔ eng"));

    // Tab 2 ("Typing & General") shows Practice goals (Target speed + Daily goal) & preserves cross-tab edits.
    fireEvent.click(r.getByText("Typing & General"));
    isNotNull(await r.findByText("Practice goals"));
    const targetSlider = r.container.querySelector(
      'input[type="range"][max="750"]',
    ) as HTMLInputElement;
    isNotNull(targetSlider);
    fireEvent.change(targetSlider, { target: { value: "250" } });

    // Save via Done -> persists edits from ALL tabs together!
    fireEvent.click(r.getByText("Done"));
    equal(committedSettings.get(lessonProps.type), LessonType.CODE);
    equal(committedSettings.get(lessonProps.lastTextType), LessonType.CUSTOM);
    equal(committedSettings.get(lessonProps.code.syntax), Syntax.TYPESCRIPT);
    equal(committedSettings.get(lessonProps.code.syntaxChosen), true);
    equal(
      committedSettings.get(lessonProps.code.flags).includes("comments"),
      true,
    );
    equal(committedSettings.get(lessonProps.numbers.benford), false);
    equal(committedSettings.get(lessonProps.targetSpeed), 250);
  } finally {
    r.unmount();
  }
});
