import { test } from "node:test";
import { Syntax } from "@keybr/code";
import { FakeIntlProvider } from "@keybr/intl";
import { KeyboardContext, Layout, loadKeyboard } from "@keybr/keyboard";
import {
  CodeLesson,
  CustomTextLesson,
  lessonProps,
  LessonType,
} from "@keybr/lesson";
import { names } from "@keybr/lesson-ui";
import { FakePhoneticModel } from "@keybr/phonetic-model";
import {
  FakeSettingsContext,
  Settings,
  SettingsContext,
} from "@keybr/settings";
import { PortalContainer } from "@keybr/widget";
import { act, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { equal, includes, isNotNull, isNull } from "rich-assert";
import { Presenter } from "./Presenter.tsx";
import { LessonState, Progress } from "./state/index.ts";

const ZOOMER_STORAGE_KEY = "keybr.zoomer.positions";

function makeState(isNew = false): LessonState {
  const settings = new Settings({}, isNew)
    .set(lessonProps.type, LessonType.CUSTOM)
    .set(lessonProps.customText.content, "abcdefghij");
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel();
  const lesson = new CustomTextLesson(settings, keyboard, model);
  const progress = new Progress(settings, lesson);
  return new LessonState(progress, () => {});
}

function makeFreshState(isNew: boolean): LessonState {
  const base = new Settings({}, isNew);
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel();
  const lesson = new CustomTextLesson(base, keyboard, model);
  const progress = new Progress(base, lesson);
  return new LessonState(progress, () => {});
}

function ensurePortalContainer(): () => void {
  let portal = document.getElementById(PortalContainer.id);
  let created = false;
  if (portal == null) {
    portal = document.createElement("div");
    portal.id = PortalContainer.id;
    document.body.appendChild(portal);
    created = true;
  }
  return () => {
    if (created) {
      portal.remove();
    }
  };
}

function withMockedWindowScroll(
  initialX: number,
  initialY: number,
  fn: (calls: Array<{ readonly x: number; readonly y: number }>) => void,
): void {
  const origScrollTo = window.scrollTo;
  const origXDesc = Object.getOwnPropertyDescriptor(window, "scrollX");
  const origYDesc = Object.getOwnPropertyDescriptor(window, "scrollY");
  let currentX = initialX;
  let currentY = initialY;
  const calls: Array<{ readonly x: number; readonly y: number }> = [];

  Object.defineProperty(window, "scrollX", {
    configurable: true,
    get: () => currentX,
  });
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    get: () => currentY,
  });
  window.scrollTo = ((xOrOpts: number | ScrollToOptions, y?: number) => {
    if (typeof xOrOpts === "number") {
      currentX = xOrOpts;
      currentY = y ?? 0;
    } else {
      currentX = xOrOpts.left ?? 0;
      currentY = xOrOpts.top ?? 0;
    }
    calls.push({ x: currentX, y: currentY });
  }) as typeof window.scrollTo;

  try {
    fn(calls);
  } finally {
    window.scrollTo = origScrollTo;
    if (origXDesc != null) {
      Object.defineProperty(window, "scrollX", origXDesc);
    } else {
      delete (window as unknown as Record<string, unknown>).scrollX;
    }
    if (origYDesc != null) {
      Object.defineProperty(window, "scrollY", origYDesc);
    } else {
      delete (window as unknown as Record<string, unknown>).scrollY;
    }
  }
}

test("help tutorial saves Compact view, scroll, and Zoomer positions, resets to Normal/0,0,1/top, and restores on close", () => {
  window.localStorage.clear();
  window.localStorage.setItem("prefs.practice.hideTourOnStart", "true");
  const cleanupPortal = ensurePortalContainer();
  const state = makeState(false);
  const keyboard = state.lesson.keyboard;

  try {
    withMockedWindowScroll(12, 340, (scrollCalls) => {
      const r = render(
        <FakeIntlProvider>
          <FakeSettingsContext initialSettings={state.settings}>
            <KeyboardContext.Provider value={keyboard}>
              <Presenter
                state={state}
                lines={state.lines}
                depressedKeys={[]}
                onResetLesson={() => {}}
                onSkipLesson={() => {}}
                onKeyDown={() => {}}
                onKeyUp={() => {}}
                onInput={() => {}}
              />
            </KeyboardContext.Provider>
          </FakeSettingsContext>
        </FakeIntlProvider>,
      );

      try {
        // Hide keyboard via layout popover (Compact-equivalent).
        fireEvent.click(r.getByTitle("Switch the current interface layout."));
        fireEvent.click(
          r.container.querySelector('[data-view-toggle="keyboard"]')!,
        );
        fireEvent.click(r.getByTitle("Switch the current interface layout."));
        isNotNull(r.container.querySelector(`#${names.indicators}`));
        isNull(r.container.querySelector(`#${names.keyboard}`));
        const savedPrefBefore = window.localStorage.getItem(
          "prefs.practice.showKeyboard",
        );

        // Drag Indicators/Normal Zoomer to a custom position.
        const indicators = r.container.querySelector(`#${names.indicators}`)!;
        const compactZoomerRoot = indicators.parentElement!;
        fireEvent.mouseDown(indicators);
        fireEvent.mouseMove(document, { movementX: 30, movementY: 20 });
        fireEvent.mouseUp(document);
        equal(compactZoomerRoot.style.left, "30px");
        equal(compactZoomerRoot.style.top, "20px");

        const zoomerStorageBefore =
          window.localStorage.getItem(ZOOMER_STORAGE_KEY);
        isNotNull(zoomerStorageBefore);

        scrollCalls.length = 0;

        // Open Help tutorial.
        fireEvent.click(r.getByTitle("Show a guided tour with help slides."));

        // Switched to NormalLayout with tutorial portal rendered and scrolled to (0, 0).
        isNotNull(r.container.querySelector(`#${names.keyboard}`));
        isNotNull(r.container.querySelector(`#${names.indicators}`));
        const portalEl = document.getElementById(PortalContainer.id)!;
        includes(portalEl.textContent!, "Learn to Type Faster");
        equal(window.scrollX, 0);
        equal(window.scrollY, 0);
        equal(scrollCalls[0].x, 0);
        equal(scrollCalls[0].y, 0);

        // All Zoomers inside NormalLayout are suspended at (0, 0, 1).
        const normalIndicatorsZoomer = r.container.querySelector(
          `#${names.indicators}`,
        )!.parentElement!;
        const normalKeyboardZoomer = r.container.querySelector(
          `#${names.keyboard}`,
        )!.firstElementChild! as HTMLElement;
        equal(normalIndicatorsZoomer.style.left, "0px");
        equal(normalIndicatorsZoomer.style.top, "0px");
        equal(normalIndicatorsZoomer.style.transform, "scale(1)");
        equal(normalKeyboardZoomer.style.left, "0px");
        equal(normalKeyboardZoomer.style.top, "0px");
        equal(normalKeyboardZoomer.style.transform, "scale(1)");

        // LocalStorage Zoomer positions and layout preference must remain untouched.
        equal(
          window.localStorage.getItem(ZOOMER_STORAGE_KEY),
          zoomerStorageBefore,
        );
        equal(
          window.localStorage.getItem("prefs.practice.showKeyboard"),
          savedPrefBefore,
        );

        // Switching layout while tour is open is ignored.
        fireEvent.click(r.getByTitle("Switch the current interface layout."));
        fireEvent.click(
          r.container.querySelector('[data-view-toggle="keyboard"]')!,
        );
        isNotNull(r.container.querySelector(`#${names.keyboard}`));

        // Close tutorial via Escape -> restores Compact view, Zoomer position, and scroll.
        fireEvent.keyDown(document, { key: "Escape" });

        isNull(r.container.querySelector(`#${names.keyboard}`));
        isNotNull(r.container.querySelector(`#${names.indicators}`));
        equal(
          document.getElementById(PortalContainer.id)!.textContent!.trim(),
          "",
        );

        const restoredZoomerRoot = r.container.querySelector(
          `#${names.indicators}`,
        )!.parentElement!;
        equal(restoredZoomerRoot.style.left, "30px");
        equal(restoredZoomerRoot.style.top, "20px");
        equal(window.scrollX, 12);
        equal(window.scrollY, 340);
      } finally {
        r.unmount();
      }
    });
  } finally {
    cleanupPortal();
    window.localStorage.clear();
  }
});

test("isNew auto-open from Bare view switches to Normal and restores Bare on close", () => {
  window.localStorage.clear();
  window.localStorage.setItem("prefs.practice.view", JSON.stringify("bare"));
  const cleanupPortal = ensurePortalContainer();
  const state = makeFreshState(true);

  try {
    withMockedWindowScroll(0, 180, () => {
      const r = render(
        <FakeIntlProvider>
          <FakeSettingsContext initialSettings={state.settings}>
            <KeyboardContext.Provider value={state.lesson.keyboard}>
              <Presenter
                state={state}
                lines={state.lines}
                depressedKeys={[]}
                onResetLesson={() => {}}
                onSkipLesson={() => {}}
                onKeyDown={() => {}}
                onKeyUp={() => {}}
                onInput={() => {}}
              />
            </KeyboardContext.Provider>
          </FakeSettingsContext>
        </FakeIntlProvider>,
      );

      try {
        // Auto-opened with tour active and scroll reset to (0, 0).
        isNotNull(r.container.querySelector(`#${names.keyboard}`));
        const indicatorsWrapper = r.container.querySelector(
          `#${names.indicators}`,
        )!.parentElement!.parentElement!;
        equal(indicatorsWrapper.getAttribute("aria-hidden"), null);
        equal(indicatorsWrapper.hasAttribute("inert"), false);
        includes(
          document.getElementById(PortalContainer.id)!.textContent!,
          "Learn to Type Faster",
        );
        equal(window.scrollY, 0);

        // Close tour -> restores Bare view (#id_keyboard absent, indicators hidden & inert) and scroll.
        fireEvent.keyDown(document, { key: "Escape" });
        isNull(r.container.querySelector(`#${names.keyboard}`));
        equal(indicatorsWrapper.getAttribute("aria-hidden"), "true");
        equal(indicatorsWrapper.hasAttribute("inert"), true);
        equal(window.scrollY, 180);
      } finally {
        r.unmount();
      }
    });
  } finally {
    cleanupPortal();
    window.localStorage.clear();
  }
});

test("batched double-close of help tutorial preserves saved Compact view and scroll", () => {
  window.localStorage.clear();
  window.localStorage.setItem("prefs.practice.hideTourOnStart", "true");
  const cleanupPortal = ensurePortalContainer();
  const state = makeState(false);
  const keyboard = state.lesson.keyboard;

  try {
    withMockedWindowScroll(18, 420, () => {
      const r = render(
        <FakeIntlProvider>
          <FakeSettingsContext initialSettings={state.settings}>
            <KeyboardContext.Provider value={keyboard}>
              <Presenter
                state={state}
                lines={state.lines}
                depressedKeys={[]}
                onResetLesson={() => {}}
                onSkipLesson={() => {}}
                onKeyDown={() => {}}
                onKeyUp={() => {}}
                onInput={() => {}}
              />
            </KeyboardContext.Provider>
          </FakeSettingsContext>
        </FakeIntlProvider>,
      );

      try {
        // Hide keyboard via layout popover.
        fireEvent.click(r.getByTitle("Switch the current interface layout."));
        fireEvent.click(
          r.container.querySelector('[data-view-toggle="keyboard"]')!,
        );
        fireEvent.click(r.getByTitle("Switch the current interface layout."));
        isNotNull(r.container.querySelector(`#${names.indicators}`));
        isNull(r.container.querySelector(`#${names.keyboard}`));

        // Open Help tutorial -> NormalLayout + scroll (0, 0).
        fireEvent.click(r.getByTitle("Show a guided tour with help slides."));
        isNotNull(r.container.querySelector(`#${names.keyboard}`));
        equal(window.scrollX, 0);
        equal(window.scrollY, 0);

        const portalEl = document.getElementById(PortalContainer.id)!;
        const closeButton = Array.from(portalEl.querySelectorAll("a")).find(
          (el) => el.textContent?.trim() === "",
        )!;
        isNotNull(closeButton);

        // Trigger Close click and Escape in a single React batch before commit.
        act(() => {
          fireEvent.click(closeButton);
          fireEvent.keyDown(document, { key: "Escape" });
        });

        // Must restore Compact view (#id_keyboard absent) and original scroll.
        isNull(r.container.querySelector(`#${names.keyboard}`));
        isNotNull(r.container.querySelector(`#${names.indicators}`));
        equal(portalEl.textContent!.trim(), "");
        equal(window.scrollX, 18);
        equal(window.scrollY, 420);
      } finally {
        r.unmount();
      }
    });
  } finally {
    cleanupPortal();
    window.localStorage.clear();
  }
});

test("switching view hides sections in place without remounting or resizing shared elements", () => {
  window.localStorage.clear();
  window.localStorage.setItem("prefs.practice.hideTourOnStart", "true");
  const state = makeState(false);
  const keyboard = state.lesson.keyboard;

  const r = render(
    <FakeIntlProvider>
      <FakeSettingsContext initialSettings={state.settings}>
        <KeyboardContext.Provider value={keyboard}>
          <Presenter
            state={state}
            lines={state.lines}
            depressedKeys={[]}
            onResetLesson={() => {}}
            onSkipLesson={() => {}}
            onKeyDown={() => {}}
            onKeyUp={() => {}}
            onInput={() => {}}
          />
        </KeyboardContext.Provider>
      </FakeSettingsContext>
    </FakeIntlProvider>,
  );

  try {
    const viewButton = r.getByTitle("Switch the current interface layout.");
    const textInputEl = r.container.querySelector(`#${names.textInput}`)!;
    const indicatorsEl = r.container.querySelector(`#${names.indicators}`)!;
    const indicatorsZoomerRoot = indicatorsEl.parentElement!;
    const indicatorsWrapper = indicatorsZoomerRoot.parentElement!;

    // Drag Indicators Zoomer in Normal view from its current offset.
    const startLeft = parseInt(indicatorsZoomerRoot.style.left || "0", 10);
    const startTop = parseInt(indicatorsZoomerRoot.style.top || "0", 10);
    fireEvent.mouseDown(indicatorsEl);
    fireEvent.mouseMove(document, { movementX: 25, movementY: 15 });
    fireEvent.mouseUp(document);
    equal(indicatorsZoomerRoot.style.left, `${startLeft + 25}px`);
    equal(indicatorsZoomerRoot.style.top, `${startTop + 15}px`);

    // Open layout popover and toggle keyboard off -> keyboard unmounted, textInput & indicators same DOM node, offset intact.
    fireEvent.click(viewButton);
    isNotNull(r.getByTestId("view-layout-popover"));
    const kbToggle = r.container.querySelector(
      '[data-view-toggle="keyboard"]',
    )!;
    const indToggle = r.container.querySelector(
      '[data-view-toggle="indicators"]',
    )!;
    const miniToggle = r.container.querySelector('[data-view-toggle="mini"]')!;

    fireEvent.click(kbToggle);
    isNull(r.container.querySelector(`#${names.keyboard}`));
    equal(r.container.querySelector(`#${names.textInput}`), textInputEl);
    equal(r.container.querySelector(`#${names.indicators}`), indicatorsEl);
    equal(indicatorsWrapper.getAttribute("aria-hidden"), null);
    equal(indicatorsWrapper.hasAttribute("inert"), false);
    equal(indicatorsZoomerRoot.style.left, `${startLeft + 25}px`);
    equal(indicatorsZoomerRoot.style.top, `${startTop + 15}px`);
    isNull(textInputEl.querySelector('[class*="size_X1"]'));
    isNull(textInputEl.querySelector('[class*="size_X2"]'));

    // Toggle single-line mini info on -> full indicators hidden & inert, mini strip visible.
    fireEvent.click(miniToggle);
    isNotNull(r.getByTestId("mini-indicators"));
    equal(indicatorsWrapper.getAttribute("aria-hidden"), "true");
    equal(indicatorsWrapper.hasAttribute("inert"), true);

    // Toggle indicators off -> both full and mini indicators hidden, keyboard can still be toggled independently!
    fireEvent.click(indToggle);
    isNull(r.queryByTestId("mini-indicators"));
    equal(indicatorsWrapper.getAttribute("aria-hidden"), "true");
    equal(indicatorsWrapper.hasAttribute("inert"), true);

    // Restore keyboard while indicators stay hidden (focus mode with keyboard!).
    fireEvent.click(kbToggle);
    isNotNull(r.container.querySelector(`#${names.keyboard}`));
    equal(indicatorsWrapper.getAttribute("aria-hidden"), "true");

    // Restore full indicators (turning mini off + indicators on) -> Zoomer offset preserved.
    fireEvent.click(indToggle);
    fireEvent.click(miniToggle);
    isNull(r.queryByTestId("mini-indicators"));
    isNotNull(r.container.querySelector(`#${names.keyboard}`));
    equal(r.container.querySelector(`#${names.textInput}`), textInputEl);
    equal(r.container.querySelector(`#${names.indicators}`), indicatorsEl);
    equal(indicatorsWrapper.getAttribute("aria-hidden"), null);
    equal(indicatorsWrapper.hasAttribute("inert"), false);
    equal(indicatorsZoomerRoot.style.left, `${startLeft + 25}px`);
    equal(indicatorsZoomerRoot.style.top, `${startTop + 15}px`);
  } finally {
    r.unmount();
    window.localStorage.clear();
  }
});

test("CodeLesson renders mandatory picker on first entry, then transitions to CodeLanguageBar + focused TextArea", () => {
  window.localStorage.clear();
  window.localStorage.setItem("prefs.practice.hideTourOnStart", "true");
  const keyboard = loadKeyboard(Layout.EN_US);
  const model = new FakePhoneticModel();

  function makeCodeState(settings: Settings): LessonState {
    const lesson = new CodeLesson(settings, keyboard, model);
    const progress = new Progress(settings, lesson);
    return new LessonState(progress, () => {});
  }

  let latestSettings = new Settings()
    .set(lessonProps.type, LessonType.CODE)
    .set(lessonProps.code.syntaxChosen, false);

  function CodeHarness() {
    const [settings, setSettings] = useState(latestSettings);
    const state = makeCodeState(settings);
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
          <KeyboardContext.Provider value={keyboard}>
            <Presenter
              state={state}
              lines={state.lines}
              depressedKeys={[]}
              onResetLesson={() => {}}
              onSkipLesson={() => {}}
              onKeyDown={() => {}}
              onKeyUp={() => {}}
              onInput={() => {}}
            />
          </KeyboardContext.Provider>
        </SettingsContext.Provider>
      </FakeIntlProvider>
    );
  }

  const r = render(<CodeHarness />);
  try {
    // Before choosing syntax: picker shown with 13 buttons; TextArea unmounted; indicators & keyboard present.
    const picker = r.getByTestId("code-language-picker");
    isNotNull(picker);
    equal(picker.querySelectorAll("button[data-syntax]").length, 13);
    isNull(r.container.querySelector(`#${names.textInput} div[dir="ltr"]`));
    isNull(r.queryByTestId("code-language-bar"));
    isNotNull(r.container.querySelector(`#${names.indicators}`));
    isNotNull(r.container.querySelector(`#${names.keyboard}`));

    // Clicking Rust sets syntax + syntaxChosen=true -> picker gone, focused TextArea rendered without inline CodeLanguageBar.
    fireEvent.click(picker.querySelector('button[data-syntax="rust"]')!);
    equal(latestSettings.get(lessonProps.code.syntax), Syntax.RUST);
    equal(latestSettings.get(lessonProps.code.syntaxChosen), true);

    isNull(r.queryByTestId("code-language-picker"));
    isNull(r.queryByTestId("code-language-bar"));
    isNotNull(r.container.querySelector(`#${names.textInput} div[dir="ltr"]`));
    // componentDidUpdate focused the newly mounted TextArea so prompt overlay is dismissed.
    isNull(r.queryByText("Click or press Enter to activate..."));
  } finally {
    r.unmount();
    window.localStorage.clear();
  }
});

test("auto-opens help tour on every start until user checks don't show again", () => {
  window.localStorage.clear();
  const cleanupPortal = ensurePortalContainer();
  const state = makeState(false);

  try {
    const first = render(
      <FakeIntlProvider>
        <FakeSettingsContext initialSettings={state.settings}>
          <KeyboardContext.Provider value={state.lesson.keyboard}>
            <Presenter
              state={state}
              lines={state.lines}
              depressedKeys={[]}
              onResetLesson={() => {}}
              onSkipLesson={() => {}}
              onKeyDown={() => {}}
              onKeyUp={() => {}}
              onInput={() => {}}
            />
          </KeyboardContext.Provider>
        </FakeSettingsContext>
      </FakeIntlProvider>,
    );

    const portalEl = document.getElementById(PortalContainer.id)!;
    includes(portalEl.textContent!, "Learn to Type Faster");
    const checkbox = portalEl.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    isNotNull(checkbox);
    equal(checkbox.checked, false);

    fireEvent.click(checkbox);
    equal(
      window.localStorage.getItem("prefs.practice.hideTourOnStart"),
      "true",
    );
    first.unmount();

    const second = render(
      <FakeIntlProvider>
        <FakeSettingsContext initialSettings={state.settings}>
          <KeyboardContext.Provider value={state.lesson.keyboard}>
            <Presenter
              state={state}
              lines={state.lines}
              depressedKeys={[]}
              onResetLesson={() => {}}
              onSkipLesson={() => {}}
              onKeyDown={() => {}}
              onKeyUp={() => {}}
              onInput={() => {}}
            />
          </KeyboardContext.Provider>
        </FakeSettingsContext>
      </FakeIntlProvider>,
    );

    try {
      equal(portalEl.textContent, "");
    } finally {
      second.unmount();
    }
  } finally {
    cleanupPortal();
    window.localStorage.clear();
  }
});
