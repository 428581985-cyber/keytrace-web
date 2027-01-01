import {
  getUnboundCustomShuangpinItems,
  isZhLanguage,
  KeyboardOptions,
  keyboardProps,
  KeyboardProvider,
  Layout,
  parseCustomShuangpinJson,
  resolveZhScheme,
  setZhScheme,
  switchPracticeLanguage,
  syncCustomShuangpinFromSettings,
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
import { mdiCheckCircle, mdiClose, mdiDeleteForever } from "@mdi/js";
import { useEffect, useState } from "react";
import { useIntl } from "react-intl";
import { views } from "../views.tsx";
import {
  type CustomShuangpinOpenMode,
  CustomShuangpinSettings,
  CustomShuangpinTabContext,
} from "./CustomShuangpinSettings.tsx";
import { ExplainSettings } from "./ExplainSettings.tsx";
import { KeyboardSettings } from "./KeyboardSettings.tsx";
import { DailyGoalProp } from "./lesson/DailyGoalSettings.tsx";
import { FastWarmupProp } from "./lesson/FastWarmupProp.tsx";
import { LessonSettings } from "./LessonSettings.tsx";
import { SpeedUnitProp } from "./MiscSettings.tsx";
import * as styles from "./SettingsScreen.module.less";

type PracticeTabMode = "zh" | "en" | "numbers" | "code" | "markdown";

const PRACTICE_TABS: readonly PracticeTabMode[] = [
  "zh",
  "en",
  "numbers",
  "code",
  "markdown",
];

const PRACTICE_TAB_INDEX: Record<PracticeTabMode, number> = {
  zh: 0,
  en: 1,
  numbers: 2,
  code: 3,
  markdown: 4,
};

const GENERAL_TAB_INDEX = 5;
const CUSTOM_SHUANGPIN_TAB_INDEX = 6;

function normalizeSupportedLessonSettings(settings: Settings): Settings {
  const type = settings.get(lessonProps.type);
  const typeSupported =
    type === LessonType.GUIDED ||
    type === LessonType.NUMBERS ||
    type === LessonType.CODE ||
    type === LessonType.MARKDOWN;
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
  if (type === LessonType.MARKDOWN) {
    return "markdown";
  }
  return isZhLanguage(KeyboardOptions.from(settings).language) ? "zh" : "en";
}

function switchSettingsPracticeMode(
  settings: Settings,
  target: PracticeTabMode,
): Settings {
  const base = normalizeSupportedLessonSettings(settings);
  if (target === "numbers" || target === "code" || target === "markdown") {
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
          onSaveIntermediate={(next) => {
            updateSettings(normalizeSupportedLessonSettings(next));
          }}
          onSubmit={() => {
            updateSettings(normalizeSupportedLessonSettings(newSettings));
            setView("practice");
          }}
        />
      </KeyboardProvider>
    </SettingsContext.Provider>
  );
}

function Content({
  onSaveIntermediate,
  onSubmit,
}: {
  readonly onSaveIntermediate: (next: Settings) => void;
  readonly onSubmit: () => void;
}) {
  const { formatMessage, locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { settings, updateSettings } = useSettings();
  const [extraTab, setExtraTab] = useState<
    "none" | "general" | "customShuangpin"
  >("none");
  const [customEntryMode, setCustomEntryMode] =
    useState<CustomShuangpinOpenMode>("edit");
  const [customSnapshotBeforeOpen, setCustomSnapshotBeforeOpen] =
    useState<Settings | null>(null);
  const [showValidationError, setShowValidationError] = useState(false);

  useEffect(() => {
    const normalized = normalizeSupportedLessonSettings(settings);
    if (normalized !== settings) {
      updateSettings(normalized);
    }
  }, [settings, updateSettings]);

  const activePracticeMode = resolveSettingsPracticeMode(settings);
  const activeZhScheme = isZhLanguage(KeyboardOptions.from(settings).language)
    ? KeyboardOptions.from(settings).layout
    : resolveZhScheme(settings);
  const showCustomShuangpinTab =
    activeZhScheme === Layout.ZH_SP_CUSTOM || extraTab === "customShuangpin";

  const customSchemeRaw = settings.get(keyboardProps.zhCustomScheme);
  const unboundCustom =
    activeZhScheme === Layout.ZH_SP_CUSTOM
      ? getUnboundCustomShuangpinItems(customSchemeRaw)
      : { initials: [], finals: [] };
  const hasUnboundCustom =
    unboundCustom.initials.length > 0 || unboundCustom.finals.length > 0;

  const missingLabels = hasUnboundCustom
    ? [
        ...unboundCustom.initials,
        ...unboundCustom.finals.map((f) =>
          f === "v" ? "ü" : f === "ve" ? "üe" : f,
        ),
      ].join(" / ")
    : "";

  const validationError =
    showValidationError && hasUnboundCustom
      ? isZh
        ? `请先为所有声母和韵母绑定键位后再点击完成（当前未绑定：${missingLabels}）。`
        : `Please assign a key to every initial and final before clicking Done (unbound: ${missingLabels}).`
      : null;

  const handleDone = (): void => {
    if (hasUnboundCustom) {
      setExtraTab("customShuangpin");
      setShowValidationError(true);
      return;
    }
    setShowValidationError(false);
    // 在「自定义双拼」Tab 点击完成：先保存并选中自定义双拼，跳回「中文练习」Tab 供确认。
    if (extraTab === "customShuangpin") {
      const next = switchSettingsPracticeMode(settings, "zh");
      updateSettings(next);
      onSaveIntermediate(next);
      setExtraTab("none");
      return;
    }
    onSubmit();
  };

  const selectedIndex =
    extraTab === "customShuangpin" && showCustomShuangpinTab
      ? CUSTOM_SHUANGPIN_TAB_INDEX
      : extraTab === "general"
        ? GENERAL_TAB_INDEX
        : PRACTICE_TAB_INDEX[activePracticeMode];

  const handleSelectTab = (index: number): void => {
    if (index === GENERAL_TAB_INDEX) {
      setExtraTab("general");
      return;
    }
    if (index === CUSTOM_SHUANGPIN_TAB_INDEX && showCustomShuangpinTab) {
      setExtraTab("customShuangpin");
      return;
    }
    setExtraTab("none");
    const targetMode = PRACTICE_TABS[index] ?? "en";
    if (
      targetMode !== activePracticeMode ||
      normalizeSupportedLessonSettings(settings) !== settings
    ) {
      updateSettings(switchSettingsPracticeMode(settings, targetMode));
    }
  };

  const handleOpenCustomShuangpinTab = (
    mode: CustomShuangpinOpenMode,
    snapshotBeforeOpen: Settings,
  ): void => {
    setCustomEntryMode(mode);
    setCustomSnapshotBeforeOpen(snapshotBeforeOpen);
    setShowValidationError(false);
    setExtraTab("customShuangpin");
  };

  const handleCancelCreateCustom = (): void => {
    const restored =
      customSnapshotBeforeOpen ??
      setZhScheme(settings.set(keyboardProps.zhCustomScheme, ""), Layout.ZH_QP);
    syncCustomShuangpinFromSettings(restored);
    updateSettings(restored);
    setCustomSnapshotBeforeOpen(null);
    setShowValidationError(false);
    setExtraTab("none");
  };

  const handleDeleteCustomInTab = (): void => {
    const parsed = parseCustomShuangpinJson(customSchemeRaw);
    const label =
      parsed?.name != null && parsed.name.trim().length > 0
        ? parsed.name.trim()
        : isZh
          ? "自定义双拼"
          : "Custom Shuangpin";
    const ok = window.confirm(
      isZh
        ? `确定要删除自定义双拼方案「${label}」吗？`
        : `Delete custom Shuangpin scheme "${label}"?`,
    );
    if (!ok) {
      return;
    }
    let next = settings.set(keyboardProps.zhCustomScheme, "");
    next = setZhScheme(next, Layout.ZH_QP);
    syncCustomShuangpinFromSettings(next);
    updateSettings(next);
    onSaveIntermediate(next);
    setCustomSnapshotBeforeOpen(null);
    setShowValidationError(false);
    setExtraTab("none");
  };

  const tabs = [
    <Tab
      key="zh"
      label={formatMessage({
        id: "settings.tab.zhPractice",
        defaultMessage: "Chinese",
      })}
    >
      <div data-settings-section="zh">
        <LessonSettings />
      </div>
    </Tab>,
    <Tab
      key="en"
      label={formatMessage({
        id: "settings.tab.enPractice",
        defaultMessage: "English",
      })}
    >
      <div data-settings-section="en">
        <LessonSettings />
      </div>
    </Tab>,
    <Tab
      key="numbers"
      label={formatMessage({
        id: "settings.tab.numbersPractice",
        defaultMessage: "Numbers",
      })}
    >
      <div data-settings-section="numbers">
        <LessonSettings />
      </div>
    </Tab>,
    <Tab
      key="code"
      label={formatMessage({
        id: "settings.tab.codePractice",
        defaultMessage: "Code",
      })}
    >
      <div data-settings-section="code">
        <LessonSettings />
      </div>
    </Tab>,
    <Tab
      key="markdown"
      label={formatMessage({
        id: "settings.tab.markdownPractice",
        defaultMessage: "Markdown",
      })}
    >
      <div data-settings-section="markdown">
        <LessonSettings />
      </div>
    </Tab>,
    <Tab
      key="general"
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
            <FastWarmupProp />
          </FieldSet>
        </div>
      </div>
    </Tab>,
  ];

  if (showCustomShuangpinTab) {
    tabs.push(
      <Tab
        key="customShuangpin"
        label={formatMessage({
          id: "settings.tab.customShuangpin",
          defaultMessage: "Custom Shuangpin",
        })}
      >
        <CustomShuangpinSettings />
      </Tab>,
    );
  }

  return (
    <CustomShuangpinTabContext.Provider value={handleOpenCustomShuangpinTab}>
      <Screen>
        <ExplainerBoundary>
          <ExplainSettings />

          <div data-testid="settings-sections">
            <TabList selectedIndex={selectedIndex} onSelect={handleSelectTab}>
              {tabs}
            </TabList>
          </div>

          <div className={styles.footer}>
            {validationError != null && (
              <div
                role="alert"
                data-settings-validation-error="true"
                style={{
                  marginBottom: "0.75rem",
                  padding: "0.65rem 0.9rem",
                  border: "1px solid rgba(224, 108, 117, 0.7)",
                  borderRadius: "0.35rem",
                  color: "#e06c75",
                  backgroundColor: "rgba(224, 108, 117, 0.1)",
                  fontSize: "0.95rem",
                  fontWeight: 600,
                }}
              >
                {validationError}
              </div>
            )}
            <FieldList>
              {extraTab === "customShuangpin" &&
                customEntryMode === "create" && (
                  <Field>
                    <Button
                      size={16}
                      icon={<Icon shape={mdiClose} />}
                      label={isZh ? "取消" : "Cancel"}
                      data-custom-tab-cancel="true"
                      onClick={handleCancelCreateCustom}
                    />
                  </Field>
                )}
              {extraTab === "customShuangpin" && customEntryMode === "edit" && (
                <Field>
                  <Button
                    size={16}
                    icon={<Icon shape={mdiDeleteForever} />}
                    label={isZh ? "删除" : "Delete"}
                    data-custom-tab-delete="true"
                    onClick={handleDeleteCustomInTab}
                  />
                </Field>
              )}
              <Field.Filler />
              <Field>
                <Button
                  size={16}
                  icon={<Icon shape={mdiCheckCircle} />}
                  label={formatMessage({
                    id: "t_Done",
                    defaultMessage: "Done",
                  })}
                  onClick={handleDone}
                />
              </Field>
            </FieldList>
          </div>
        </ExplainerBoundary>
      </Screen>
    </CustomShuangpinTabContext.Provider>
  );
}
