import {
  isZhLanguage,
  KeyboardOptions,
  KeyboardProvider,
  switchPracticeLanguage,
} from "@keybr/keyboard";
import {
  lessonProps,
  LessonType,
  resolveEffectiveKeyboardOptions,
  switchPracticeMode,
} from "@keybr/lesson";
import { Screen } from "@keybr/pages-shared";
import { type Settings, SettingsContext, useSettings } from "@keybr/settings";
import { TypingSettings } from "@keybr/textinput-ui";
import {
  Button,
  ExplainerBoundary,
  Field,
  FieldList,
  FieldSet,
  Icon,
  Tab,
  TabList,
  useView,
} from "@keybr/widget";
import { mdiCheckCircle, mdiDeleteForever } from "@mdi/js";
import { useEffect, useState } from "react";
import { useIntl } from "react-intl";
import { views } from "../views.tsx";
import { ExplainSettings } from "./ExplainSettings.tsx";
import { KeyboardSettings } from "./KeyboardSettings.tsx";
import { DailyGoalProp } from "./lesson/DailyGoalSettings.tsx";
import { LessonSettings } from "./LessonSettings.tsx";
import { SpeedUnitProp } from "./MiscSettings.tsx";
import * as styles from "./SettingsScreen.module.less";

type PracticeTabMode = "zh" | "en" | "numbers" | "code";

const PRACTICE_TABS: readonly PracticeTabMode[] = [
  "zh",
  "en",
  "numbers",
  "code",
];

const PRACTICE_TAB_INDEX: Record<PracticeTabMode, number> = {
  zh: 0,
  en: 1,
  numbers: 2,
  code: 3,
};

const GENERAL_TAB_INDEX = 4;

function normalizeSupportedLessonSettings(settings: Settings): Settings {
  const type = settings.get(lessonProps.type);
  const typeSupported =
    type === LessonType.GUIDED ||
    type === LessonType.NUMBERS ||
    type === LessonType.CODE;
  let normalized = settings;
  if (!typeSupported) {
    normalized = normalized.set(lessonProps.type, LessonType.GUIDED);
  }
  if (normalized.get(lessonProps.lastTextType) !== LessonType.GUIDED) {
    normalized = normalized.set(lessonProps.lastTextType, LessonType.GUIDED);
  }
  return normalized;
}

function resolveSettingsPracticeMode(settings: Settings): PracticeTabMode {
  const type = settings.get(lessonProps.type);
  if (type === LessonType.NUMBERS) {
    return "numbers";
  }
  if (type === LessonType.CODE) {
    return "code";
  }
  return isZhLanguage(KeyboardOptions.from(settings).language) ? "zh" : "en";
}

function switchSettingsPracticeMode(
  settings: Settings,
  target: PracticeTabMode,
): Settings {
  const base = normalizeSupportedLessonSettings(settings);
  if (target === "numbers" || target === "code") {
    return switchPracticeMode(base, target).set(
      lessonProps.lastTextType,
      LessonType.GUIDED,
    );
  }
  return switchPracticeLanguage(base, target)
    .set(lessonProps.type, LessonType.GUIDED)
    .set(lessonProps.lastTextType, LessonType.GUIDED);
}

export function SettingsScreen() {
  const { settings, updateSettings } = useSettings();
  const { setView } = useView(views);
  const [newSettings, updateNewSettings] = useState(settings);
  return (
    <SettingsContext.Provider
      value={{
        settings: newSettings,
        updateSettings: updateNewSettings,
      }}
    >
      <KeyboardProvider options={resolveEffectiveKeyboardOptions(newSettings)}>
        <Content
          onSubmit={() => {
            updateSettings(normalizeSupportedLessonSettings(newSettings));
            setView("practice");
          }}
        />
      </KeyboardProvider>
    </SettingsContext.Provider>
  );
}

function Content({ onSubmit }: { readonly onSubmit: () => void }) {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const [isGeneralTab, setIsGeneralTab] = useState(false);

  useEffect(() => {
    const normalized = normalizeSupportedLessonSettings(settings);
    if (normalized !== settings) {
      updateSettings(normalized);
    }
  }, [settings, updateSettings]);

  const activePracticeMode = resolveSettingsPracticeMode(settings);
  const selectedIndex = isGeneralTab
    ? GENERAL_TAB_INDEX
    : PRACTICE_TAB_INDEX[activePracticeMode];

  const handleSelectTab = (index: number): void => {
    if (index === GENERAL_TAB_INDEX) {
      setIsGeneralTab(true);
      return;
    }
    setIsGeneralTab(false);
    const targetMode = PRACTICE_TABS[index] ?? "en";
    if (
      targetMode !== activePracticeMode ||
      normalizeSupportedLessonSettings(settings) !== settings
    ) {
      updateSettings(switchSettingsPracticeMode(settings, targetMode));
    }
  };

  return (
    <Screen>
      <ExplainerBoundary>
        <ExplainSettings />

        <div data-testid="settings-sections">
          <TabList selectedIndex={selectedIndex} onSelect={handleSelectTab}>
            <Tab
              label={formatMessage({
                id: "settings.tab.zhPractice",
                defaultMessage: "Chinese",
              })}
            >
              <div data-settings-section="zh">
                <LessonSettings />
              </div>
            </Tab>
            <Tab
              label={formatMessage({
                id: "settings.tab.enPractice",
                defaultMessage: "English",
              })}
            >
              <div data-settings-section="en">
                <LessonSettings />
              </div>
            </Tab>
            <Tab
              label={formatMessage({
                id: "settings.tab.numbersPractice",
                defaultMessage: "Numbers",
              })}
            >
              <div data-settings-section="numbers">
                <LessonSettings />
              </div>
            </Tab>
            <Tab
              label={formatMessage({
                id: "settings.tab.codePractice",
                defaultMessage: "Code",
              })}
            >
              <div data-settings-section="code">
                <LessonSettings />
              </div>
            </Tab>
            <Tab
              label={formatMessage({
                id: "settings.tab.keyboardGeneral",
                defaultMessage: "Keyboard & General",
              })}
            >
              <div data-settings-section="general">
                <KeyboardSettings />
                <TypingSettings
                  showFont={false}
                  appearanceLegend={formatMessage({
                    id: "settings.appearance.cursorSounds",
                    defaultMessage: "Cursor & sounds",
                  })}
                />
                <div
                  className={styles.fieldsetGroup}
                  data-settings-fieldset="general-options"
                >
                  <FieldSet
                    legend={formatMessage({
                      id: "settings.general.options.legend",
                      defaultMessage: "General & goals",
                    })}
                  >
                    <DailyGoalProp />
                    <SpeedUnitProp />
                  </FieldSet>
                </div>
              </div>
            </Tab>
          </TabList>
        </div>

        <div className={styles.footer}>
          <FieldList>
            <Field>
              <Button
                size={16}
                icon={<Icon shape={mdiDeleteForever} />}
                label={formatMessage({
                  id: "t_Reset",
                  defaultMessage: "Reset",
                })}
                onClick={() => {
                  updateSettings(settings.reset());
                }}
              />
            </Field>
            <Field.Filler />
            <Field>
              <Button
                size={16}
                icon={<Icon shape={mdiCheckCircle} />}
                label={formatMessage({
                  id: "t_Done",
                  defaultMessage: "Done",
                })}
                onClick={() => {
                  onSubmit();
                }}
              />
            </Field>
          </FieldList>
        </div>
      </ExplainerBoundary>
    </Screen>
  );
}
