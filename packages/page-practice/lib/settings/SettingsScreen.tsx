import { KeyboardProvider } from "@keybr/keyboard";
import { Screen } from "@keybr/pages-shared";
import { SettingsContext, useSettings } from "@keybr/settings";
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
import { useState } from "react";
import { useIntl } from "react-intl";
import { views } from "../views.tsx";
import { ExplainSettings } from "./ExplainSettings.tsx";
import { KeyboardSettings } from "./KeyboardSettings.tsx";
import { DailyGoalProp } from "./lesson/DailyGoalSettings.tsx";
import { TargetSpeedProp } from "./lesson/TargetSpeedProp.tsx";
import { LessonSettings } from "./LessonSettings.tsx";
import { MiscSettings } from "./MiscSettings.tsx";
import * as styles from "./SettingsScreen.module.less";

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
      <KeyboardProvider>
        <Content
          onSubmit={() => {
            updateSettings(newSettings);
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
  const [sectionIndex, setSectionIndex] = useState(0);
  return (
    <Screen>
      <ExplainerBoundary>
        <ExplainSettings />

        <div data-testid="settings-sections">
          <TabList selectedIndex={sectionIndex} onSelect={setSectionIndex}>
            <Tab
              label={formatMessage({
                id: "settings.tab.practice",
                defaultMessage: "Practice",
              })}
            >
              <div data-settings-section="practice">
                <LessonSettings />
              </div>
            </Tab>
            <Tab
              label={formatMessage({
                id: "settings.tab.languageKeyboard",
                defaultMessage: "Language & Keyboard",
              })}
            >
              <div data-settings-section="keyboard">
                <KeyboardSettings />
              </div>
            </Tab>
            <Tab
              label={formatMessage({
                id: "settings.tab.typingGeneral",
                defaultMessage: "Typing & General",
              })}
            >
              <div data-settings-section="general">
                <div
                  className={styles.goalsGroup}
                  data-settings-fieldset="practice-goals"
                >
                  <FieldSet
                    legend={formatMessage({
                      id: "settings.goals.legend",
                      defaultMessage: "Practice goals",
                    })}
                  >
                    <TargetSpeedProp />
                    <DailyGoalProp />
                  </FieldSet>
                </div>
                <TypingSettings />
                <MiscSettings />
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
