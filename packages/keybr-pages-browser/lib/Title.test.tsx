import { test } from "node:test";
import { FakeIntlProvider } from "@keybr/intl";
import { Pages } from "@keybr/pages-shared";
import { render } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { equal, isNotNull, isNull } from "rich-assert";
import { resolvePageTitle, Title } from "./Title.tsx";

test("resolvePageTitle includes KeyTrace brand suffix in zh and en", () => {
  equal(
    resolvePageTitle(Pages.practice, "zh-hans", "练习"),
    "在线打字练习 - KeyTrace",
  );
  equal(
    resolvePageTitle(Pages.help, "zh-hans", "帮助"),
    "打字练习使用指南 - KeyTrace",
  );
  equal(
    resolvePageTitle(Pages.profile, "zh-hans", "个人资料"),
    "练习记录 - KeyTrace",
  );
  equal(
    resolvePageTitle(Pages.keytrace, "zh-hans", "键盘监控"),
    "日常打字统计 - KeyTrace",
  );
  equal(
    resolvePageTitle(Pages.practice, "en", "Practice"),
    "Adaptive Online Typing Practice - KeyTrace",
  );
});

test("Title updates document.title and toggles robots noindex on tool pages", () => {
  const rProfile = render(
    <FakeIntlProvider>
      <Title page={Pages.profile} />
    </FakeIntlProvider>,
  );
  try {
    equal(document.title, "练习记录 - KeyTrace");
    const robots = document.head.querySelector('meta[name="robots"]');
    isNotNull(robots);
    equal(robots?.getAttribute("content"), "noindex, nofollow");
  } finally {
    rProfile.unmount();
  }

  const rPractice = render(
    <IntlProvider locale="en" defaultLocale="en" timeZone="UTC">
      <Title page={Pages.practice} />
    </IntlProvider>,
  );
  try {
    equal(document.title, "Adaptive Online Typing Practice - KeyTrace");
    isNull(document.head.querySelector('meta[name="robots"]'));
    equal(
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href"),
      "https://app.keytrace.me/en/",
    );
  } finally {
    rPractice.unmount();
  }

  const rHelp = render(
    <FakeIntlProvider>
      <Title page={Pages.help} />
    </FakeIntlProvider>,
  );
  try {
    equal(document.title, "打字练习使用指南 - KeyTrace");
    equal(
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href"),
      "https://app.keytrace.me/help",
    );
    isNotNull(
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute("content")
        ?.includes("指法"),
    );
  } finally {
    rHelp.unmount();
  }
});
