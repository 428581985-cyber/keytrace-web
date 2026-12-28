import { useCollator } from "@keybr/intl";
import {
  isZhLayout,
  KeyboardContext,
  keyboardProps,
  Layout,
  loadKeyboard,
  resolveZhScheme,
  useFormattedNames,
} from "@keybr/keyboard";
import { getLayoutLetters, lessonProps, LessonType } from "@keybr/lesson";
import { Letter } from "@keybr/phonetic-model";
import { PhoneticModelLoader } from "@keybr/phonetic-model-loader";
import {
  type KeyStatsMap,
  makeKeyStatsMap,
  ResultGroups,
  TextType,
  useResults,
} from "@keybr/result";
import { useSettings } from "@keybr/settings";
import { Tab, TabList } from "@keybr/widget";
import { clsx } from "clsx";
import { type ReactNode, useState } from "react";
import { useIntl } from "react-intl";
import * as styles from "./ResultGrouper.module.less";

type ProfileTab = "zh" | "en" | "numbers" | "code" | "markdown";

const PROFILE_TABS: readonly ProfileTab[] = [
  "zh",
  "en",
  "numbers",
  "code",
  "markdown",
];

export function ResultGrouper({
  children,
}: {
  children: (keyStatsMap: KeyStatsMap) => ReactNode;
}) {
  const { formatMessage } = useIntl();
  const { formatFullLayoutName } = useFormattedNames();
  const { compare } = useCollator();
  const { settings } = useSettings();
  const { results } = useResults();

  const textResults = results.filter(
    (r) =>
      r.textType !== TextType.NUMBERS &&
      r.textType !== TextType.CODE &&
      r.textType !== TextType.MARKDOWN,
  );
  const numbersResults = results.filter((r) => r.textType === TextType.NUMBERS);
  const codeResults = results.filter(
    (r) =>
      r.textType === TextType.CODE ||
      (r.textType === TextType.KEYTRACE && !isZhLayout(r.layout)),
  );
  const markdownResults = results.filter(
    (r) =>
      r.textType === TextType.MARKDOWN ||
      (r.textType === TextType.KEYTRACE && !isZhLayout(r.layout)),
  );

  const textGroups = ResultGroups.byLayout(textResults);
  const sortLayouts = (list: Layout[]) =>
    list.sort((a, b) =>
      compare(formatFullLayoutName(a), formatFullLayoutName(b)),
    );
  const zhResultLayouts = sortLayouts(
    [...textGroups.keys()].filter((l) => isZhLayout(l)),
  );
  const enResultLayouts = sortLayouts(
    [...textGroups.keys()].filter((l) => !isZhLayout(l)),
  );

  const configuredLayout = settings.get(keyboardProps.layout);
  const configuredZhLayout = isZhLayout(configuredLayout)
    ? configuredLayout
    : resolveZhScheme(settings);
  const configuredEnLayout = !isZhLayout(configuredLayout)
    ? configuredLayout
    : Layout.EN_US;

  const defaultZhLayout = zhResultLayouts.includes(configuredZhLayout)
    ? configuredZhLayout
    : (zhResultLayouts[0] ?? configuredZhLayout);
  const defaultEnLayout = enResultLayouts.includes(configuredEnLayout)
    ? configuredEnLayout
    : (enResultLayouts[0] ?? configuredEnLayout);

  const [activeTab, setActiveTab] = useState<ProfileTab>(() => {
    const lessonType = settings.get(lessonProps.type);
    if (lessonType === LessonType.NUMBERS) {
      return "numbers";
    }
    if (lessonType === LessonType.CODE) {
      return "code";
    }
    if (lessonType === LessonType.MARKDOWN) {
      return "markdown";
    }
    if (isZhLayout(configuredLayout)) {
      return zhResultLayouts.length > 0 || enResultLayouts.length === 0
        ? "zh"
        : "en";
    }
    return enResultLayouts.length > 0 || zhResultLayouts.length === 0
      ? "en"
      : "zh";
  });

  const [selectedZhLayout, setSelectedZhLayout] =
    useState<Layout>(defaultZhLayout);
  const [selectedEnLayout, setSelectedEnLayout] =
    useState<Layout>(defaultEnLayout);

  const effectiveZhLayout = zhResultLayouts.includes(selectedZhLayout)
    ? selectedZhLayout
    : defaultZhLayout;
  const effectiveEnLayout = enResultLayouts.includes(selectedEnLayout)
    ? selectedEnLayout
    : defaultEnLayout;

  const renderSubLayoutBar = (
    groupKey: "zh" | "en",
    layouts: readonly Layout[],
    selected: Layout,
    onPick: (layout: Layout) => void,
  ) => {
    if (layouts.length <= 1) {
      return null;
    }
    return (
      <div className={styles.subLayoutBar} data-profile-sublayout={groupKey}>
        {layouts.map((item) => {
          const active = item === selected;
          return (
            <button
              key={item.id}
              type="button"
              data-layout-id={item.id}
              className={clsx(
                styles.subLayoutButton,
                active && styles.subLayoutButtonActive,
              )}
              aria-pressed={active}
              onClick={() => {
                onPick(item);
              }}
            >
              {formatFullLayoutName(item)}
            </button>
          );
        })}
      </div>
    );
  };

  const renderAlphabetPanel = (
    panelKey: "zh" | "en",
    layouts: readonly Layout[],
    selected: Layout,
    onPick: (layout: Layout) => void,
  ) => {
    const keyboard = loadKeyboard(selected);
    const group = textGroups.get(selected);
    return (
      <div data-profile-panel={panelKey}>
        {renderSubLayoutBar(panelKey, layouts, selected, onPick)}
        <KeyboardContext.Provider value={keyboard}>
          <PhoneticModelLoader language={selected.language}>
            {({ letters }) =>
              children(
                makeKeyStatsMap(
                  Letter.restrict(
                    getLayoutLetters(selected, letters),
                    keyboard.getCodePoints(),
                  ),
                  group,
                ),
              )
            }
          </PhoneticModelLoader>
        </KeyboardContext.Provider>
      </div>
    );
  };

  return (
    <div
      className={styles.tabs}
      data-profile-tabs="true"
      data-active-tab={activeTab}
    >
      <TabList
        selectedIndex={PROFILE_TABS.indexOf(activeTab)}
        onSelect={(index) => {
          setActiveTab(PROFILE_TABS[index] ?? "zh");
        }}
      >
        <Tab
          label={formatMessage({
            id: "settings.tab.zhPractice",
            defaultMessage: "Chinese",
          })}
        >
          {renderAlphabetPanel(
            "zh",
            zhResultLayouts,
            effectiveZhLayout,
            setSelectedZhLayout,
          )}
        </Tab>
        <Tab
          label={formatMessage({
            id: "settings.tab.enPractice",
            defaultMessage: "English",
          })}
        >
          {renderAlphabetPanel(
            "en",
            enResultLayouts,
            effectiveEnLayout,
            setSelectedEnLayout,
          )}
        </Tab>
        <Tab
          label={formatMessage({
            id: "settings.tab.numbersPractice",
            defaultMessage: "Numbers",
          })}
        >
          <div data-profile-panel="numbers">
            <KeyboardContext.Provider value={loadKeyboard(Layout.EN_US)}>
              {children(makeKeyStatsMap(Letter.digits, numbersResults))}
            </KeyboardContext.Provider>
          </div>
        </Tab>
        <Tab
          label={formatMessage({
            id: "settings.tab.codePractice",
            defaultMessage: "Code",
          })}
        >
          <div data-profile-panel="code">
            <KeyboardContext.Provider value={loadKeyboard(Layout.EN_US)}>
              {children(makeKeyStatsMap(Letter.programming, codeResults))}
            </KeyboardContext.Provider>
          </div>
        </Tab>
        <Tab
          label={formatMessage({
            id: "settings.tab.markdownPractice",
            defaultMessage: "Markdown",
          })}
        >
          <div data-profile-panel="markdown">
            <KeyboardContext.Provider value={loadKeyboard(Layout.EN_US)}>
              {children(makeKeyStatsMap(Letter.markdown, markdownResults))}
            </KeyboardContext.Provider>
          </div>
        </Tab>
      </TabList>
    </div>
  );
}
