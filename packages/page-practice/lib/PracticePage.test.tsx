import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { lessonProps, LessonType } from "@keybr/lesson";
import { type PageData, PageDataContext } from "@keybr/pages-shared";
import { FakePhoneticModel } from "@keybr/phonetic-model";
import { PhoneticModelLoader } from "@keybr/phonetic-model-loader";
import { FakeResultContext, ResultFaker } from "@keybr/result";
import { FakeSettingsContext, Settings } from "@keybr/settings";
import { fireEvent, render } from "@testing-library/react";
import { isNotNull, isNull } from "rich-assert";
import { PracticePage } from "./PracticePage.tsx";

const faker = new ResultFaker();

test("render", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  const r = render(
    <FakeIntlProvider>
      <PageDataContext.Provider
        value={{ publicUser: { id: "abc" } } as PageData}
      >
        <FakeSettingsContext>
          <FakeResultContext initialResults={faker.nextResultList(100)}>
            <PracticePage />
          </FakeResultContext>
        </FakeSettingsContext>
      </PageDataContext.Provider>
    </FakeIntlProvider>,
  );

  fireEvent.click(
    await r.findByTitle("Change practice settings", { exact: false }),
  );
  fireEvent.click(await r.findByText("Done"));

  r.unmount();
});

test("CodeLanguageBar Syntax options navigates to Settings Code tab and back", async () => {
  PhoneticModelLoader.loader = FakePhoneticModel.loader;

  const settings = new Settings()
    .set(lessonProps.type, LessonType.CODE)
    .set(lessonProps.code.syntaxChosen, true);

  const r = render(
    <FakeIntlProvider>
      <PageDataContext.Provider
        value={{ publicUser: { id: "abc" } } as PageData}
      >
        <FakeSettingsContext initialSettings={settings}>
          <FakeResultContext initialResults={[]}>
            <PracticePage />
          </FakeResultContext>
        </FakeSettingsContext>
      </PageDataContext.Provider>
    </FakeIntlProvider>,
  );

  try {
    fireEvent.click(
      await r.findByTitle(
        "Change practice settings, configure language, keyboard layout, etc.",
      ),
    );
    isNotNull(await r.findByText("Syntax:"));
    isNotNull(r.container.querySelector('[data-font-mode="code"]'));
    fireEvent.click(await r.findByText("Done"));
    isNull(r.queryByTestId("code-language-bar"));
  } finally {
    r.unmount();
  }
});
