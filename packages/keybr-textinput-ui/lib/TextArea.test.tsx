import { test } from "node:test";
import { Language, Layout } from "@keybr/keyboard";
import { textDisplaySettings, toLine } from "@keybr/textinput";
import { render } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { equal } from "rich-assert";
import { TextArea } from "./TextArea.tsx";

test("render empty text", () => {
  const r = render(
    <IntlProvider locale="en">
      <TextArea
        settings={textDisplaySettings}
        lines={{ text: "", lines: [] }}
      />
    </IntlProvider>,
  );

  equal(r.container.textContent, "");

  r.unmount();
});

test("render simple text", () => {
  const r = render(
    <IntlProvider locale="en">
      <TextArea
        settings={textDisplaySettings}
        lines={{ text: "abcxyz", lines: [toLine("abc"), toLine("xyz")] }}
      />
    </IntlProvider>,
  );

  equal(r.container.textContent, "abcxyz");

  r.unmount();
});

test("render styled text", () => {
  const r = render(
    <IntlProvider locale="en">
      <TextArea
        settings={textDisplaySettings}
        lines={{
          text: "abcxyz",
          lines: [
            toLine({ text: "abc", cls: "keyword" }),
            toLine({ text: "xyz", cls: "comment" }),
          ],
        }}
      />
    </IntlProvider>,
  );

  equal(r.container.textContent, "abcxyz");

  r.unmount();
});

test("render text with line template", () => {
  const r = render(
    <IntlProvider locale="en">
      <TextArea
        settings={textDisplaySettings}
        lines={{ text: "abcxyz", lines: [toLine("abc"), toLine("xyz")] }}
        lineTemplate={({ children }) => <div>[{children}]</div>}
      />
    </IntlProvider>,
  );

  equal(r.container.textContent, "[abc][xyz]");

  r.unmount();
});

test("Enter focuses TextArea from body without hijacking focused buttons", () => {
  const r = render(
    <div>
      <button type="button">Theme</button>
      <IntlProvider locale="en">
        <TextArea
          settings={textDisplaySettings}
          lines={{ text: "abc", lines: [toLine("abc")] }}
        />
      </IntlProvider>
    </div>,
  );

  try {
    const button = r.container.querySelector("button")!;
    button.focus();
    equal(document.activeElement, button);

    const btnEnter = new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    const notCancelled = button.dispatchEvent(btnEnter);
    equal(notCancelled, true);
    equal(document.activeElement === button, true);

    button.blur();
    const bodyEnter = new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    const bodyNotCancelled = document.body.dispatchEvent(bodyEnter);
    equal(bodyNotCancelled, false);
    const inputEl = r.container.querySelector(
      '[role="textbox"], textarea, input',
    );
    equal(inputEl != null && document.activeElement === inputEl, true);
  } finally {
    r.unmount();
  }
});

test("bypasses OS IME for EN_US while keeping textarea for non-US layouts", () => {
  const enRender = render(
    <IntlProvider locale="en">
      <TextArea
        settings={{
          ...textDisplaySettings,
          language: Language.EN,
          layout: Layout.EN_US,
        }}
        lines={{ text: "abc", lines: [toLine("abc")] }}
      />
    </IntlProvider>,
  );
  try {
    equal(enRender.container.querySelector('[role="textbox"]') != null, true);
    equal(enRender.container.querySelector("textarea"), null);
  } finally {
    enRender.unmount();
  }

  const deRender = render(
    <IntlProvider locale="en">
      <TextArea
        settings={{
          ...textDisplaySettings,
          language: Language.DE,
          layout: Layout.DE_DE,
        }}
        lines={{ text: "abc", lines: [toLine("abc")] }}
      />
    </IntlProvider>,
  );
  try {
    equal(deRender.container.querySelector("textarea") != null, true);
    equal(deRender.container.querySelector('[role="textbox"]'), null);
  } finally {
    deRender.unmount();
  }
});
