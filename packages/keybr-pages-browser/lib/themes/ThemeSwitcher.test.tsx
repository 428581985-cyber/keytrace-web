import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { ThemePrefs } from "@keybr/themes";
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { deepEqual, equal, isNull } from "rich-assert";
import { ThemeProvider } from "./ThemeProvider.tsx";
import { ThemeSwitcher } from "./ThemeSwitcher.tsx";

const originalMatchMedia = window.matchMedia;
const originalStartViewTransition = document.startViewTransition;
const originalAnimate = document.documentElement.animate;

function mockMatchMediaByQuery(options: {
  readonly prefersDark?: boolean;
  readonly reducedMotion?: boolean;
}) {
  window.matchMedia = (query) => {
    const matches = query.includes("prefers-reduced-motion")
      ? Boolean(options.reducedMotion)
      : query.includes("prefers-color-scheme")
        ? Boolean(options.prefersDark)
        : false;
    return new (class extends EventTarget {
      matches = matches;
      media = query;
    })() as MediaQueryList;
  };
}

function mockMatchMedia(matches: boolean) {
  window.matchMedia = (query) => {
    return new (class extends EventTarget {
      matches = matches;
      media = query;
    })() as MediaQueryList;
  };
}

function setPrefsCookie(color: string, font = "open-sans") {
  const prefs = new ThemePrefs({ color, font });
  document.cookie = `${ThemePrefs.cookieKey}=${encodeURIComponent(ThemePrefs.serialize(prefs))}`;
  document.documentElement.dataset["color"] = prefs.color;
  document.documentElement.dataset["font"] = prefs.font;
}

test.beforeEach(() => {
  mockMatchMedia(false);
  setPrefsCookie("system", "open-sans");
});

test.afterEach(() => {
  window.matchMedia = originalMatchMedia;
  document.startViewTransition = originalStartViewTransition;
  document.documentElement.animate = originalAnimate;
  document.cookie = `${ThemePrefs.cookieKey}=; max-age=0`;
  document.documentElement.dataset["color"] = "";
  document.documentElement.dataset["font"] = "";
});

test("renders two buttons without font button or menu popover", async () => {
  const r = render(
    <FakeIntlProvider>
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    </FakeIntlProvider>,
  );

  try {
    equal(r.getAllByRole("button").length, 2);
    isNull(r.queryByRole("menu"));

    await userEvent.click(r.getByTitle("Switch to dark theme."));

    equal(r.getAllByRole("button").length, 2);
    isNull(r.queryByRole("menu"));
  } finally {
    r.unmount();
  }
});

test("toggles directly between dark and light from system when OS is light", async () => {
  mockMatchMedia(false);
  setPrefsCookie("system");

  const r = render(
    <FakeIntlProvider>
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    </FakeIntlProvider>,
  );

  try {
    await userEvent.click(r.getByTitle("Switch to dark theme."));
    equal(document.documentElement.dataset["color"], "dark");
    equal(
      document.cookie.includes(
        encodeURIComponent(
          ThemePrefs.serialize(
            new ThemePrefs({ color: "dark", font: "open-sans" }),
          ),
        ),
      ),
      true,
    );

    await userEvent.click(r.getByTitle("Switch to light theme."));
    equal(document.documentElement.dataset["color"], "light");

    await userEvent.click(r.getByTitle("Switch to dark theme."));
    equal(document.documentElement.dataset["color"], "dark");
  } finally {
    r.unmount();
  }
});

test("toggles directly to light from system when OS is dark", async () => {
  mockMatchMedia(true);
  setPrefsCookie("system");

  const r = render(
    <FakeIntlProvider>
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    </FakeIntlProvider>,
  );

  try {
    await userEvent.click(r.getByTitle("Switch to light theme."));
    equal(document.documentElement.dataset["color"], "light");

    await userEvent.click(r.getByTitle("Switch to dark theme."));
    equal(document.documentElement.dataset["color"], "dark");
  } finally {
    r.unmount();
  }
});

test("normalizes legacy presets and preserves data-font across toggles", async () => {
  setPrefsCookie("gray", "spectral");

  const r1 = render(
    <FakeIntlProvider>
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    </FakeIntlProvider>,
  );

  try {
    await userEvent.click(r1.getByTitle("Switch to dark theme."));
    equal(document.documentElement.dataset["color"], "dark");
    equal(document.documentElement.dataset["font"], "spectral");
    equal(
      document.cookie.includes(
        encodeURIComponent(
          ThemePrefs.serialize(
            new ThemePrefs({ color: "dark", font: "spectral" }),
          ),
        ),
      ),
      true,
    );
  } finally {
    r1.unmount();
  }

  setPrefsCookie("chocolate", "spectral");

  const r2 = render(
    <FakeIntlProvider>
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    </FakeIntlProvider>,
  );

  try {
    await userEvent.click(r2.getByTitle("Switch to light theme."));
    equal(document.documentElement.dataset["color"], "light");
    equal(document.documentElement.dataset["font"], "spectral");
    equal(
      document.cookie.includes(
        encodeURIComponent(
          ThemePrefs.serialize(
            new ThemePrefs({ color: "light", font: "spectral" }),
          ),
        ),
      ),
      true,
    );
  } finally {
    r2.unmount();
  }
});

test("renders safely when window.matchMedia is undefined", () => {
  window.matchMedia = undefined as unknown as typeof window.matchMedia;

  const r = render(
    <FakeIntlProvider>
      <ThemeSwitcher />
    </FakeIntlProvider>,
  );

  try {
    equal(r.getAllByRole("button").length, 2);
  } finally {
    r.unmount();
  }
});

test("triggers circular View Transition animation from theme button center", async () => {
  mockMatchMediaByQuery({ prefersDark: false, reducedMotion: false });
  setPrefsCookie("light", "open-sans");

  let viewTransitionCount = 0;
  const animateCalls: Array<{
    readonly keyframes: unknown;
    readonly options: unknown;
  }> = [];

  document.startViewTransition = ((callback) => {
    viewTransitionCount += 1;
    if (typeof callback === "function") {
      callback();
    }
    const done = Promise.resolve();
    return {
      ready: done,
      finished: done,
      updateCallbackDone: done,
      skipTransition() {},
      types: new Set<string>(),
    } as unknown as ViewTransition;
  }) as typeof document.startViewTransition;

  document.documentElement.animate = ((
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ) => {
    animateCalls.push({ keyframes, options });
    return {} as Animation;
  }) as typeof document.documentElement.animate;

  const r = render(
    <FakeIntlProvider>
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    </FakeIntlProvider>,
  );

  try {
    const button = r.getByTitle("Switch to dark theme.");
    button.getBoundingClientRect = () =>
      ({
        left: 1620,
        top: 20,
        width: 40,
        height: 40,
        right: 1660,
        bottom: 60,
        x: 1620,
        y: 20,
        toJSON() {
          return {};
        },
      }) as DOMRect;

    await userEvent.click(button);
    await Promise.resolve();

    equal(viewTransitionCount, 1);
    equal(document.documentElement.dataset["color"], "dark");
    equal(animateCalls.length, 1);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const expectedX = 1640;
    const expectedY = 40;
    const expectedRadius = Math.hypot(
      Math.max(expectedX, vw - expectedX),
      Math.max(expectedY, vh - expectedY),
    );
    deepEqual(animateCalls[0].keyframes, {
      clipPath: [
        `circle(0px at ${expectedX}px ${expectedY}px)`,
        `circle(${expectedRadius}px at ${expectedX}px ${expectedY}px)`,
      ],
    });
    deepEqual(animateCalls[0].options, {
      duration: 500,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      pseudoElement: "::view-transition-new(root)",
    });
  } finally {
    r.unmount();
  }
});

test("skips View Transition when prefers-reduced-motion is reduce", async () => {
  mockMatchMediaByQuery({ prefersDark: false, reducedMotion: true });
  setPrefsCookie("light", "open-sans");

  let viewTransitionCount = 0;
  document.startViewTransition = (() => {
    viewTransitionCount += 1;
    throw new Error("should not be called");
  }) as typeof document.startViewTransition;

  const r = render(
    <FakeIntlProvider>
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    </FakeIntlProvider>,
  );

  try {
    await userEvent.click(r.getByTitle("Switch to dark theme."));
    equal(viewTransitionCount, 0);
    equal(document.documentElement.dataset["color"], "dark");
  } finally {
    r.unmount();
  }
});

test("maintains toggle parity across rapid clicks with async View Transitions", async () => {
  mockMatchMediaByQuery({ prefersDark: false, reducedMotion: false });
  setPrefsCookie("light", "open-sans");

  const pendingCallbacks: Array<() => void> = [];
  document.startViewTransition = ((callback) => {
    let resolveDone!: () => void;
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    pendingCallbacks.push(() => {
      if (typeof callback === "function") {
        callback();
      }
      resolveDone();
    });
    const readyReject = Promise.reject(
      new DOMException("Aborted", "AbortError"),
    );
    return {
      ready: readyReject,
      finished: done,
      updateCallbackDone: done,
      skipTransition() {},
      types: new Set<string>(),
    } as unknown as ViewTransition;
  }) as typeof document.startViewTransition;

  const r = render(
    <FakeIntlProvider>
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    </FakeIntlProvider>,
  );

  try {
    const button = r.container.querySelector("button")!;
    await userEvent.click(button);
    await userEvent.click(button);
    await userEvent.click(button);

    for (const run of pendingCallbacks.splice(0)) {
      run();
    }
    await Promise.resolve();
    equal(document.documentElement.dataset["color"], "dark");

    await userEvent.click(button);
    for (const run of pendingCallbacks.splice(0)) {
      run();
    }
    await Promise.resolve();
    equal(document.documentElement.dataset["color"], "light");
  } finally {
    r.unmount();
  }
});
