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
    isNotNull(await r.findByText("Practice"));
    isNotNull(await r.findByText("Typing"));
    isNotNull(await r.findByText("Keyboard"));
    isNotNull(await r.findByText("Miscellaneous"));

    fireEvent.click(r.getByText("Practice"));

    isNotNull(r.queryByText("Practice options"));
    isNotNull(r.queryByText("Practice preview"));

    // All 4 V1 tabs exist in order.
    isNotNull(await r.findByText("Guided lessons"));
    isNotNull(r.queryByText("Numbers"));
    isNotNull(r.queryByText("Code"));
    isNotNull(r.queryByText("Custom text"));
    isNull(r.queryByText("Word list"));
    isNull(r.queryByText("Books"));

    fireEvent.click(r.getByText("Typing"));

    isNotNull(r.queryByText("Typing options"));

    fireEvent.click(r.getByText("Keyboard"));

    isNotNull(r.queryByText("Options"));
    isNotNull(r.queryByText("Preview"));

    fireEvent.click(r.getByText("Miscellaneous"));

    isNotNull(r.queryByText("Interface options"));
  } finally {
    r.unmount();
  }
});

test("LessonSettings supports Numbers and Code tabs under zh-sp-ms with translated flags, syntaxChosen persistence, and ASCII preview", async () => {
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
    // Guided lessons tab shows Current key and zh-sp-ms preview initially.
    const guidedPreview = (await r.findByText("Practice preview")).closest(
      "fieldset",
    )!;
    isNotNull(within(guidedPreview).queryByText(/Current key/));
    isNotNull(guidedPreview.querySelector('[data-scheme="zh-sp-ms"]'));

    // Switch to Numbers tab.
    fireEvent.click(r.getByText("Numbers"));
    const benfordCheckbox = await r.findByLabelText("Benford’s law");
    isNotNull(benfordCheckbox);
    const numbersPreview = r.getByText("Practice preview").closest("fieldset")!;
    isNull(within(numbersPreview).queryByText(/Current key/));
    isNull(numbersPreview.querySelector("[data-scheme]"));

    fireEvent.click(benfordCheckbox);

    // Switch to Custom text -> Numbers -> verify lastTextType stays CUSTOM, then switch to Code.
    fireEvent.click(r.getByText("Custom text"));
    await r.findByPlaceholderText("Custom text");
    fireEvent.click(r.getByText("Numbers"));
    await r.findByLabelText("Benford’s law");

    // Switch to Code tab.
    fireEvent.click(r.getByText("Code"));
    const syntaxTrigger = await r.findByText("Python");
    isNotNull(syntaxTrigger);
    const codePreview = r.getByText("Practice preview").closest("fieldset")!;
    isNull(within(codePreview).queryByText(/Current key/));
    isNull(codePreview.querySelector("[data-scheme]"));

    // Translated flag labels appear for Python (not raw internal flag keys).
    isNotNull(r.queryByText("Function & variable definitions"));
    isNotNull(r.queryByText("Strings"));
    isNotNull(r.queryByText("Number literals"));
    isNotNull(r.queryByText("Comments"));
    isNotNull(r.queryByText("Type annotations"));
    isNull(r.queryByText("defs"));
    isNull(r.queryByText("types"));

    // Open OptionList menu -> 13 mainstream options; select TypeScript -> syntax flags update.
    fireEvent.click(syntaxTrigger);
    const menuItems = await r.findAllByRole("menuitem");
    equal(menuItems.length, 13);
    fireEvent.click(r.getByRole("menuitem", { name: "TypeScript" }));

    await waitFor(() => {
      isNull(r.queryByText("Function & variable definitions"));
      isNotNull(r.queryByText("Comments"));
    });

    // Toggle "Comments" checkbox on -> persists in lessonProps.code.flags.
    const commentsCheckbox = r.getByLabelText("Comments") as HTMLInputElement;
    equal(commentsCheckbox.checked, false);
    fireEvent.click(commentsCheckbox);

    // Save via Done -> persists syntax, syntaxChosen=true, flags, benford=false, and lastTextType=CUSTOM.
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
  } finally {
    r.unmount();
  }
});
