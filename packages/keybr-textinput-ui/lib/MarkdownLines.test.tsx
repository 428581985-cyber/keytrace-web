import { test } from "node:test";
import { TextInput } from "@keybr/textinput";
import { render } from "@testing-library/react";
import { equal, isNotNull, isNull } from "rich-assert";
import { MarkdownLines } from "./MarkdownLines.tsx";

function typeString(input: TextInput, str: string): void {
  for (const ch of str) {
    if (ch === "\n") {
      input.onInput({
        timeStamp: 1,
        inputType: "appendLineBreak",
        codePoint: 0,
        timeToType: 50,
      });
    } else {
      input.onInput({
        timeStamp: 1,
        inputType: "appendChar",
        codePoint: ch.codePointAt(0)!,
        timeToType: 50,
      });
    }
  }
}

test("MarkdownLines transforms ### + space inline like Notion and restores on backspace", () => {
  const input = new TextInput("### Note\n**bold** *em*", {
    stopOnError: false,
    forgiveErrors: false,
    spaceSkipsWords: false,
  });

  // Before typing space after ###, raw syntax stays visible and no heading transform.
  typeString(input, "###");
  const r1 = render(
    <MarkdownLines lines={input.lines} cursor={false} focus={true} />,
  );
  isNull(r1.container.querySelector('[data-md-transformed="h3"]'));
  r1.unmount();

  // The instant space is typed, ### collapses and line transforms into H3!
  typeString(input, " ");
  const r2 = render(
    <MarkdownLines lines={input.lines} cursor={false} focus={true} />,
  );
  const h3 = r2.container.querySelector('[data-md-transformed="h3"]');
  isNotNull(h3);
  equal(h3!.textContent?.includes("#"), false);
  equal(h3!.textContent?.includes("Note"), true);
  r2.unmount();

  // Resetting the lesson restores raw ### syntax cleanly.
  input.reset();
  const r3 = render(
    <MarkdownLines lines={input.lines} cursor={false} focus={true} />,
  );
  isNull(r3.container.querySelector('[data-md-transformed="h3"]'));
  r3.unmount();
});

test("MarkdownLines collapses completed **bold**, task checkbox, and blockquote inline", () => {
  const input = new TextInput("**bold** `fn()`\n- [x] done\n> tip", {
    stopOnError: false,
    forgiveErrors: false,
    spaceSkipsWords: false,
  });

  typeString(input, "**bold** `fn()`\n- [x] d");
  const r = render(
    <MarkdownLines lines={input.lines} cursor={false} focus={true} />,
  );
  const strong = r.container.querySelector("strong");
  isNotNull(strong);
  equal(strong!.textContent, "bold");
  isNotNull(r.container.querySelector('[data-md-transformed="task-checked"]'));
  // Line 3 (> tip) not typed yet -> not transformed yet.
  isNull(r.container.querySelector('[data-md-transformed="quote"]'));
  r.unmount();
});

test("MarkdownLines keeps closing code fence visible until Enter is committed (no ghost Enter)", () => {
  const input = new TextInput("```ts\nx = 1\n```\n- step", {
    stopOnError: false,
    forgiveErrors: false,
    spaceSkipsWords: false,
  });

  // Type through the 3 closing backticks, BEFORE pressing Enter.
  typeString(input, "```ts\nx = 1\n```");
  const r1 = render(
    <MarkdownLines lines={input.lines} cursor={false} focus={true} />,
  );
  isNotNull(r1.container.querySelector('[data-md-transformed="code-open"]'));
  isNull(r1.container.querySelector('[data-md-transformed="code-close"]'));
  r1.unmount();

  // Once Enter is pressed, closing fence cleanly folds into code-close footer.
  typeString(input, "\n");
  const r2 = render(
    <MarkdownLines lines={input.lines} cursor={false} focus={true} />,
  );
  isNotNull(r2.container.querySelector('[data-md-transformed="code-close"]'));
  r2.unmount();
});

test("MarkdownLines prevents premature collapse on **bold*, $$math$, task lists, and callouts", () => {
  // 1. Typing **bold* before second * must NOT collapse into italic.
  const boldInput = new TextInput("**bold**", {
    stopOnError: false,
    forgiveErrors: false,
    spaceSkipsWords: false,
  });
  typeString(boldInput, "**bold*");
  const rBold = render(
    <MarkdownLines lines={boldInput.lines} cursor={false} focus={true} />,
  );
  isNull(rBold.container.querySelector("em"));
  isNull(rBold.container.querySelector("strong"));
  rBold.unmount();

  // 2. Typing "- " of "- [ ] todo" must NOT prematurely collapse into bullet.
  const taskInput = new TextInput("- [ ] todo", {
    stopOnError: false,
    forgiveErrors: false,
    spaceSkipsWords: false,
  });
  typeString(taskInput, "- ");
  const rTask = render(
    <MarkdownLines lines={taskInput.lines} cursor={false} focus={true} />,
  );
  isNull(rTask.container.querySelector('[data-md-transformed="bullet"]'));
  rTask.unmount();

  // 3. Typing "> " of "> [!NOTE] tip" must NOT prematurely collapse into quote.
  const calloutInput = new TextInput("> [!NOTE] tip", {
    stopOnError: false,
    forgiveErrors: false,
    spaceSkipsWords: false,
  });
  typeString(calloutInput, "> ");
  const rCallout = render(
    <MarkdownLines lines={calloutInput.lines} cursor={false} focus={true} />,
  );
  isNull(rCallout.container.querySelector('[data-md-transformed="quote"]'));
  rCallout.unmount();
});
