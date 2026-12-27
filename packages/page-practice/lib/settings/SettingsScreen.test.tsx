import { test } from "node:test";
import { Syntax } from "@keybr/code";
import { FakeIntlProvider } from "@keybr/intl";
import {
  KeyboardOptions,
  keyboardProps,
  Language,
  Layout,
} from "@keybr/keyboard";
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

test("renders flat 5 tabs with zero nested mode switcher, zero custom text/guided course, and zero duplicate settings", async () => {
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
    // Top-level 5 flat tabs; legacy tabs and nested mode switcher removed.
    isNotNull(await r.findByText("Chinese"));
    isNotNull(await r.findByText("English"));
    isNotNull(await r.findByText("Numbers"));
    isNotNull(await r.findByText("Code"));
    isNotNull(await r.findByText("Keyboard & General"));
    isNull(r.queryByText("Guided lessons"));
    isNull(r.queryByText("Custom text"));
    isNull(r.queryByText("Word list"));
    isNull(r.queryByText("Books"));
    isNull(r.queryByText("Language & Keyboard"));
    isNull(r.queryByText("Typing & General"));
    isNull(r.queryByText("Miscellaneous"));
    isNull(r.container.querySelector('[data-testid="lesson-mode-switcher"]'));

    // Default EN settings auto-open Tab 1 ("English") with target speed + font + preview (2 fieldsets).
    isNotNull(r.container.querySelector('[data-settings-section="en"]'));
    await r.findByText("Practice preview");
    equal(r.container.querySelectorAll("fieldset").length, 2);
    isNotNull(r.queryByText("Target typing speed (English):"));
    isNotNull(r.queryByText("Font:"));
    isNull(r.queryByText("Chinese input scheme:"));
    isNull(r.queryByText("Fuzzy pinyin"));
    isNull(r.queryByText("Daily goal:"));
    isNull(r.queryByText("Virtual keyboard"));

    // Tab 0 ("Chinese"): Scheme + ZH target speed + Font + Fuzzy pinyin + Preview (3 fieldsets).
    fireEvent.click(r.getByText("Chinese"));
    isNotNull(await r.findByText("Chinese input scheme:"));
    isNotNull(r.container.querySelector('[data-settings-section="zh"]'));
    equal(r.container.querySelectorAll("fieldset").length, 3);
    isNotNull(r.queryByText("Target typing speed (Chinese):"));
    isNotNull(r.queryByText("Font:"));
    isNotNull(r.queryByText("Fuzzy pinyin"));
    isNull(r.queryByText("Daily goal:"));

    // Tab 4 ("Keyboard & General"): Virtual keyboard + Typing options + Cursor & sounds (no Font!) + General & goals (no Target speed!).
    fireEvent.click(r.getByText("Keyboard & General"));
    isNotNull(await r.findByText("Virtual keyboard"));
    isNotNull(r.container.querySelector('[data-settings-section="general"]'));
    equal(r.container.querySelectorAll("fieldset").length, 4);
    isNotNull(r.queryByText("Typing options"));
    isNotNull(r.queryByText("Cursor & sounds"));
    isNotNull(r.queryByText("General & goals"));
    isNotNull(r.queryByText("Daily goal:"));
    isNotNull(r.queryByText("Measure typing speed in:"));
    isNull(r.queryByText("Font:"));
    isNull(r.queryByText(/Target typing speed/));
    isNull(r.queryByText("Chinese input scheme:"));
    isNull(r.queryByText("Fuzzy pinyin"));
  } finally {
    r.unmount();
  }
});

test("SettingsScreen integrates ZH scheme/target speed/fuzzy pinyin, isolates Numbers/Code, normalizes legacy CUSTOM, and commits cross-tab edits on Done", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  let committedSettings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP_MS)
    .save(new Settings())
    .set(lessonProps.type, LessonType.CUSTOM)
    .set(lessonProps.lastTextType, LessonType.CUSTOM);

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
    // Legacy LessonType.CUSTOM auto-normalizes to GUIDED on Chinese tab, preserving zh-sp-ms.
    const zhSection = r.container.querySelector('[data-settings-section="zh"]');
    isNotNull(zhSection);
    const zhPreview = (await r.findByText("Practice preview")).closest(
      "fieldset",
    )!;
    isNotNull(within(zhPreview).queryByText(/Current key/));
    isNotNull(zhPreview.querySelector('[data-scheme="zh-sp-ms"]'));
    isNotNull(r.queryByText("Microsoft Shuangpin"));
    isNotNull(r.queryByText("Fuzzy pinyin"));
    const zhSpeedSlider = r.container.querySelector(
      'input[type="range"][max="750"]',
    ) as HTMLInputElement;
    isNotNull(zhSpeedSlider);
    fireEvent.change(zhSpeedSlider, { target: { value: "160" } });

    // Switch to English tab -> sets EN + GUIDED, adjusts EN target speed independently, keeps zhScheme.
    fireEvent.click(r.getByText("English"));
    isNotNull(await r.findByText("Target typing speed (English):"));
    isNull(r.queryByText("Fuzzy pinyin"));
    const enSpeedSlider = r.container.querySelector(
      'input[type="range"][max="750"]',
    ) as HTMLInputElement;
    fireEvent.change(enSpeedSlider, { target: { value: "250" } });

    // Switch to Numbers tab -> 2 fieldsets, Benford toggle.
    fireEvent.click(r.getByText("Numbers"));
    const benfordCheckbox = await r.findByLabelText("Benford’s law");
    equal(r.container.querySelectorAll("fieldset").length, 2);
    const numbersPreview = r.getByText("Practice preview").closest("fieldset")!;
    isNull(within(numbersPreview).queryByText(/Current key/));
    isNull(numbersPreview.querySelector("[data-scheme]"));
    fireEvent.click(benfordCheckbox);

    // Switch to Code tab -> 2 fieldsets, 13 mainstream options, translated flags, select TypeScript + Comments.
    fireEvent.click(r.getByText("Code"));
    equal(r.container.querySelectorAll("fieldset").length, 2);
    const syntaxTrigger = await r.findByText("Python");
    isNotNull(syntaxTrigger);
    isNotNull(r.queryByText("Function & variable definitions"));
    isNotNull(r.queryByText("Strings"));
    isNotNull(r.queryByText("Number literals"));
    isNotNull(r.queryByText("Comments"));
    isNull(r.queryByText("defs"));

    fireEvent.click(syntaxTrigger);
    const menuItems = await r.findAllByRole("menuitem");
    equal(menuItems.length, 13);
    fireEvent.click(r.getByRole("menuitem", { name: "TypeScript" }));

    await waitFor(() => {
      isNull(r.queryByText("Function & variable definitions"));
      isNotNull(r.queryByText("Comments"));
    });
    const commentsCheckbox = r.getByLabelText("Comments") as HTMLInputElement;
    fireEvent.click(commentsCheckbox);
    const codeSpeedSlider = r.container.querySelector(
      '[data-settings-field="target-speed"] input[type="range"]',
    ) as HTMLInputElement;
    isNotNull(codeSpeedSlider);
    fireEvent.change(codeSpeedSlider, { target: { value: "160" } });

    // Switch to Keyboard & General -> toggle Colored keys without losing Code selection.
    fireEvent.click(r.getByText("Keyboard & General"));
    const colorsCheckbox = await r.findByLabelText("Colored keys");
    const prevColors = (colorsCheckbox as HTMLInputElement).checked;
    fireEvent.click(colorsCheckbox);

    // Save via Done -> commits all cross-tab edits together and normalizes lastTextType to GUIDED.
    fireEvent.click(r.getByText("Done"));
    equal(committedSettings.get(lessonProps.type), LessonType.CODE);
    equal(committedSettings.get(lessonProps.lastTextType), LessonType.GUIDED);
    equal(committedSettings.get(keyboardProps.zhScheme), Layout.ZH_SP_MS);
    equal(committedSettings.get(lessonProps.zhTargetSpeed), 160);
    equal(committedSettings.get(lessonProps.targetSpeed), 250);
    equal(committedSettings.get(lessonProps.codeTargetSpeed), 160);
    equal(committedSettings.get(lessonProps.numbers.benford), false);
    equal(committedSettings.get(lessonProps.code.syntax), Syntax.TYPESCRIPT);
    equal(committedSettings.get(lessonProps.code.syntaxChosen), true);
    equal(
      committedSettings.get(lessonProps.code.flags).includes("comments"),
      true,
    );
    equal(committedSettings.get(keyboardProps.colors), !prevColors);
  } finally {
    r.unmount();
  }
});

test("selecting Other (Custom Shuangpin) jumps to Custom Shuangpin tab and persists custom mapping on Done", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;
  let committedSettings = KeyboardOptions.default()
    .withLanguage(Language.ZH_SP)
    .withLayout(Layout.ZH_SP)
    .save(new Settings())
    .set(keyboardProps.zhScheme, Layout.ZH_SP);

  function Harness() {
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

  const r = render(<Harness />);

  try {
    const schemeField = await waitFor(() => {
      const el = r.container.querySelector('[data-settings-field="zh-scheme"]');
      if (el == null) {
        throw new Error("waiting for zh-scheme field");
      }
      return el;
    });
    const schemeTrigger = within(schemeField as HTMLElement).getByText(
      "Xiaohe Shuangpin",
    );
    fireEvent.click(schemeTrigger);

    // Should list expanded presets including Shoudao, Smart ABC, Ziguang, Pinyin++, and Other.
    isNotNull(await r.findByRole("menuitem", { name: "Shoudao Shuangpin" }));
    isNotNull(await r.findByRole("menuitem", { name: "Smart ABC Shuangpin" }));
    isNotNull(await r.findByRole("menuitem", { name: "Ziguang Shuangpin" }));
    isNotNull(await r.findByRole("menuitem", { name: "Pinyin++ Shuangpin" }));
    const customItem = await r.findByRole("menuitem", {
      name: "Other (Custom Shuangpin)",
    });
    fireEvent.click(customItem);

    // Automatically navigates to the dedicated Custom Shuangpin tab with Cancel button (first-time create).
    await waitFor(() => {
      isNotNull(
        r.container.querySelector('[data-settings-section="custom-shuangpin"]'),
      );
    });
    isNotNull(r.container.querySelector('[data-custom-tab-cancel="true"]'));
    isNull(r.container.querySelector('[data-custom-tab-delete="true"]'));

    // Customize sh -> e by clicking KeyE on the reused VirtualKeyboard, then clicking the `sh` chip.
    const keyE = r.container.querySelector('[data-key="KeyE"]');
    isNotNull(keyE);
    fireEvent.click(keyE!);

    const shChip = r.container.querySelector(
      '[data-custom-initial="sh"]',
    ) as HTMLButtonElement;
    isNotNull(shChip);
    fireEvent.click(shChip);

    const preview = r.container.querySelector(
      '[data-custom-shuangpin-preview="true"]',
    );
    isNotNull(preview?.textContent?.includes("euru"));

    // Clicking an active chip again unbinds it and shows unbound warning;
    // clicking Done while unbound blocks submission and displays validation error.
    fireEvent.click(shChip);
    isNotNull(r.container.querySelector('[data-custom-unbound="true"]'));
    fireEvent.click(r.getByText("Done"));
    isNotNull(
      r.container.querySelector('[data-settings-validation-error="true"]'),
    );
    equal(committedSettings.get(keyboardProps.zhScheme), Layout.ZH_SP);

    // Rebinding clears warning; clicking Done on Custom Shuangpin tab commits & jumps back to Chinese tab
    // with the new custom scheme placed first and selected by default.
    fireEvent.click(shChip);
    isNull(r.container.querySelector('[data-custom-unbound="true"]'));
    isNull(
      r.container.querySelector('[data-settings-validation-error="true"]'),
    );

    fireEvent.click(r.getByText("Done"));
    const zhSchemeAfter = await waitFor(() => {
      const el = r.container.querySelector('[data-settings-field="zh-scheme"]');
      if (el == null) {
        throw new Error("waiting for zh-scheme after Done");
      }
      return el;
    });
    equal(committedSettings.get(keyboardProps.zhScheme), Layout.ZH_SP_CUSTOM);
    equal(
      committedSettings.get(keyboardProps.zhCustomScheme).includes('"sh":"e"'),
      true,
    );

    // Full Pinyin is first, followed by custom scheme, then mainstream Shuangpin by popularity.
    const triggerAfter = within(zhSchemeAfter as HTMLElement).getByText(
      "自定义双拼",
    );
    fireEvent.click(triggerAfter);
    const itemsAfter = await r.findAllByRole("menuitem");
    equal(itemsAfter[0].textContent, "Full Pinyin");
    equal(itemsAfter[1].textContent, "自定义双拼");
    equal(itemsAfter[2].textContent, "Xiaohe Shuangpin");
    equal(itemsAfter[3].textContent, "Ziranma Shuangpin");
    equal(itemsAfter[4].textContent, "Microsoft Shuangpin");
    equal(itemsAfter[5].textContent, "Sogou Shuangpin");
    equal(itemsAfter[6].textContent, "Pinyin++ Shuangpin");
    equal(itemsAfter[7].textContent, "Smart ABC Shuangpin");
    equal(itemsAfter[8].textContent, "Ziguang Shuangpin");
    equal(itemsAfter[9].textContent, "Shoudao Shuangpin");
    equal(itemsAfter[10].textContent, "Other (Custom Shuangpin)");

    // Close menu, click Edit -> enters Custom Shuangpin tab with Delete button (edit mode), then Delete works.
    fireEvent.click(triggerAfter);
    const editBtn = r.container.querySelector(
      '[data-custom-scheme-edit="true"]',
    ) as HTMLButtonElement;
    isNotNull(editBtn);
    isNotNull(r.container.querySelector('[data-custom-scheme-delete="true"]'));

    fireEvent.click(editBtn);
    await waitFor(() => {
      isNotNull(r.container.querySelector('[data-custom-tab-delete="true"]'));
    });
    isNull(r.container.querySelector('[data-custom-tab-cancel="true"]'));

    const tabDeleteBtn = r.container.querySelector(
      '[data-custom-tab-delete="true"]',
    ) as HTMLButtonElement;
    const prevConfirm = window.confirm;
    window.confirm = () => true;
    try {
      fireEvent.click(tabDeleteBtn);
    } finally {
      window.confirm = prevConfirm;
    }

    await waitFor(() => {
      isNotNull(r.container.querySelector('[data-settings-section="zh"]'));
      isNull(r.container.querySelector('[data-custom-scheme-delete="true"]'));
      isNull(r.container.querySelector('[data-custom-scheme-edit="true"]'));
    });
  } finally {
    r.unmount();
  }
});
