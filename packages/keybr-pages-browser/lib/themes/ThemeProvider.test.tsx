import { test } from "node:test";
import { useTheme } from "@keybr/themes";
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { equal, includes } from "rich-assert";
import { ThemeProvider } from "./ThemeProvider.tsx";

test.beforeEach(() => {
  window.matchMedia = (query) => {
    return new (class extends EventTarget {
      matches = false;
      media = query;
    })() as MediaQueryList;
  };
});

test.beforeEach(() => {
  document.documentElement.dataset["color"] = "dark";
  document.documentElement.dataset["font"] = "spectral";

  document.cookie =
    "prefs=%7B%22color%22%3A%22dark%22%2C%22font%22%3A%22spectral%22%7D";
});

test.afterEach(() => {
  document.documentElement.dataset["color"] = "";
  document.documentElement.dataset["font"] = "";
});

test("mount and switch styles", async () => {
  // Act.

  const r = render(
    <ThemeProvider>
      <Switcher />
    </ThemeProvider>,
  );

  // Assert.

  equal(document.documentElement.dataset["color"], "dark");
  equal(document.documentElement.dataset["font"], "spectral");

  // Act.

  await userEvent.click(r.getByText("light"));

  // Assert.

  equal(
    document.cookie,
    "prefs=%7B%22color%22%3A%22light%22%2C%22font%22%3A%22spectral%22%7D",
  );
  equal(document.documentElement.dataset["color"], "light");
  equal(document.documentElement.dataset["font"], "spectral");

  // Act.

  await userEvent.click(r.getByText("open-sans"));

  // Assert.

  equal(
    document.cookie,
    "prefs=%7B%22color%22%3A%22light%22%2C%22font%22%3A%22open-sans%22%7D",
  );
  equal(document.documentElement.dataset["color"], "light");
  equal(document.documentElement.dataset["font"], "open-sans");

  // Cleanup.

  r.unmount();
});

test("ignore invalid cookie value", () => {
  // Arrange.

  document.cookie = "prefs=%%%garbage%%%";

  // Act.

  const r = render(
    <ThemeProvider>
      <Switcher />
    </ThemeProvider>,
  );

  // Assert.

  equal(document.cookie, "prefs=%%%garbage%%%");

  // Cleanup.

  r.unmount();
});

test("writes prefs cookie with root Path=/ so theme persists across /en/* and / routes", async () => {
  const desc = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!;
  const writes: string[] = [];
  Object.defineProperty(document, "cookie", {
    configurable: true,
    get() {
      return desc.get!.call(this);
    },
    set(value: string) {
      writes.push(value);
      desc.set!.call(this, value);
    },
  });

  const r = render(
    <ThemeProvider>
      <Switcher />
    </ThemeProvider>,
  );

  try {
    await userEvent.click(r.getByText("light"));
    equal(writes.length, 1);
    includes(writes[0], "Path=/");
    includes(writes[0], "SameSite=Lax");
  } finally {
    r.unmount();
    delete (document as unknown as Record<string, unknown>).cookie;
  }
});

test("populates missing data-color and data-font attributes on mount from prefs or defaults", () => {
  delete document.documentElement.dataset["color"];
  delete document.documentElement.dataset["font"];

  const r1 = render(
    <ThemeProvider>
      <Switcher />
    </ThemeProvider>,
  );

  try {
    equal(document.documentElement.dataset["color"], "dark");
    equal(document.documentElement.dataset["font"], "spectral");
  } finally {
    r1.unmount();
  }

  delete document.documentElement.dataset["color"];
  delete document.documentElement.dataset["font"];
  document.cookie = "prefs=; path=/; max-age=0";

  const r2 = render(
    <ThemeProvider>
      <Switcher />
    </ThemeProvider>,
  );

  try {
    equal(document.documentElement.dataset["color"], "system");
    equal(document.documentElement.dataset["font"], "open-sans");
  } finally {
    r2.unmount();
  }
});

function Switcher() {
  const { switchColor, switchFont } = useTheme();
  return (
    <div>
      <button
        onClick={() => {
          switchColor("light");
        }}
      >
        light
      </button>
      <button
        onClick={() => {
          switchColor("dark");
        }}
      >
        dark
      </button>
      <button
        onClick={() => {
          switchFont("open-sans");
        }}
      >
        open-sans
      </button>
      <button
        onClick={() => {
          switchFont("spectral");
        }}
      >
        spectral
      </button>
    </div>
  );
}
