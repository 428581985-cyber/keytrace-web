import {
  isZhLanguage,
  KeyboardOptions,
  Language,
  useKeyboard,
} from "@keybr/keyboard";
import { Tasks } from "@keybr/lang";
import { Settings, useSettings } from "@keybr/settings";
import {
  CaretMovementStyle,
  CaretShapeStyle,
  encodeCustomFontValue,
  encodePresetFontValue,
  Feedback,
  Font,
  type PracticeFontMode,
  resolveModeFont,
  textDisplayProps,
  textInputProps,
  toTextDisplaySettings,
  WhitespaceStyle,
} from "@keybr/textinput";
import {
  makeSoundPlayer,
  PlaySounds,
  soundProps,
  SoundTheme,
} from "@keybr/textinput-sounds";
import {
  CheckBox,
  Description,
  Explainer,
  Field,
  FieldList,
  FieldSet,
  Icon,
  IconButton,
  OptionList,
  RadioBox,
  Range,
} from "@keybr/widget";
import { mdiPlayCircleOutline, mdiStopCircleOutline } from "@mdi/js";
import { useEffect, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { AnimatedText } from "./AnimatedText.tsx";
import {
  ForgiveErrorsDemo,
  SpaceSkipsWordsDemo,
  StopOnErrorDemo,
  TypingDemoClockProvider,
} from "./TypingOptionDemos.tsx";
import * as styles from "./TypingSettings.module.less";

export function TypingSettings({
  showFont = true,
  appearanceLegend,
}: {
  readonly showFont?: boolean;
  readonly appearanceLegend?: string;
} = {}) {
  const { formatMessage } = useIntl();
  const { settings } = useSettings();
  const demoResetKey = `${settings.get(textInputProps.stopOnError)}-${settings.get(textInputProps.forgiveErrors)}-${settings.get(textInputProps.spaceSkipsWords)}`;
  return (
    <>
      <FieldSet
        legend={formatMessage({
          id: "t_Typing_options",
          defaultMessage: "Typing options",
        })}
      >
        <Explainer>
          <Description className={styles.introDescription}>
            <FormattedMessage
              id="settings.typingAssists.description"
              defaultMessage="These are the typing assists which help your preserve your concentration and keep the flow by automatically correcting your errors."
            />
          </Description>
        </Explainer>
        <TypingDemoClockProvider resetKey={demoResetKey}>
          <StopOnErrorProp />
          <ForgiveErrorsProp />
          <SpaceSkipsWordsProp />
        </TypingDemoClockProvider>
      </FieldSet>
      <FieldSet
        legend={
          appearanceLegend ??
          formatMessage({
            id: "t_Text_appearance",
            defaultMessage: "Text appearance",
          })
        }
      >
        <ExampleText />
        {showFont && <FontProp alignLabel={true} />}
        <WhitespaceProp />
        <CursorShapeProp />
        <CursorMovementProp />
        <SoundsProp />
        <SoundsThemeProp />
      </FieldSet>
    </>
  );
}

function ExampleText() {
  const { settings } = useSettings();
  const keyboard = useKeyboard();
  const displaySettings = {
    ...toTextDisplaySettings(settings),
    language: keyboard.layout.language,
    layout: keyboard.layout,
  };
  return (
    <div className={styles.exampleText}>
      <AnimatedText
        settings={displaySettings}
        text={keyboard.getExampleText()}
      />
    </div>
  );
}

function StopOnErrorProp() {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const enabled = settings.get(textInputProps.stopOnError);
  return (
    <>
      <FieldList>
        <Field>
          <CheckBox
            label={formatMessage({
              id: "t_Stop_cursor_on_error",
              defaultMessage: "Stop cursor on error",
            })}
            checked={enabled}
            onChange={(value) => {
              updateSettings(settings.set(textInputProps.stopOnError, value));
            }}
          />
        </Field>
      </FieldList>
      <Explainer>
        <Description>
          <FormattedMessage
            id="settings.stopCursorOnError.description"
            defaultMessage="If enabled, the text cursor stops advancing until the right key is pressed at the current position. If disabled, all errors will be accumulated in the text input field and must be cleared with the delete key."
          />
        </Description>
        <StopOnErrorDemo enabled={enabled} />
      </Explainer>
    </>
  );
}

function ForgiveErrorsProp() {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const enabled = settings.get(textInputProps.forgiveErrors);
  return (
    <>
      <FieldList>
        <Field>
          <CheckBox
            label={formatMessage({
              id: "t_Forgive_errors:",
              defaultMessage: "Forgive errors",
            })}
            checked={enabled}
            onChange={(value) => {
              updateSettings(settings.set(textInputProps.forgiveErrors, value));
            }}
          />
        </Field>
      </FieldList>
      <Explainer>
        <Description>
          <FormattedMessage
            id="settings.forgiveErrors.description"
            defaultMessage="If enabled, the text input field will forgive some kinds of errors by automatically fixing them. These are errors such as typing a wrong character or skipping a character."
          />
        </Description>
        <ForgiveErrorsDemo enabled={enabled} />
      </Explainer>
    </>
  );
}

function SpaceSkipsWordsProp() {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const enabled = settings.get(textInputProps.spaceSkipsWords);
  return (
    <>
      <FieldList>
        <Field>
          <CheckBox
            label={formatMessage({
              id: "t_Space_skips_words",
              defaultMessage: "Space skips words",
            })}
            checked={enabled}
            onChange={(value) => {
              updateSettings(
                settings.set(textInputProps.spaceSkipsWords, value),
              );
            }}
          />
        </Field>
      </FieldList>
      <Explainer>
        <Description>
          <FormattedMessage
            id="settings.spaceSkipsWords.description"
            defaultMessage="If enabled, pressing the space key in the middle of a word will skip the remaining characters of the word and position cursor at the beginning of the next word."
          />
        </Description>
        <SpaceSkipsWordsDemo enabled={enabled} />
      </Explainer>
    </>
  );
}

const CUSTOM_FONT_OPTION_ID = "__custom__";

const CUSTOM_FONT_RECOMMENDATIONS: Readonly<
  Record<
    PracticeFontMode,
    readonly { readonly label: string; readonly value: string }[]
  >
> = {
  code: [
    { label: "Fira Code", value: "Fira Code" },
    { label: "Cascadia Code", value: "Cascadia Code" },
    { label: "Maple Mono", value: "Maple Mono" },
    { label: "Consolas", value: "Consolas" },
    { label: "Source Code Pro", value: "Source Code Pro" },
    { label: "Iosevka", value: "Iosevka" },
  ],
  numbers: [
    { label: "Cascadia Mono", value: "Cascadia Mono" },
    { label: "Consolas", value: "Consolas" },
    { label: "Fira Code", value: "Fira Code" },
    { label: "Maple Mono", value: "Maple Mono" },
  ],
  markdown: [
    { label: "JetBrains Mono", value: "JetBrains Mono" },
    { label: "Cascadia Code", value: "Cascadia Code" },
    { label: "LXGW WenKai", value: "LXGW WenKai" },
    { label: "Inter", value: "Inter" },
    { label: "Segoe UI", value: "Segoe UI" },
  ],
  zh: [
    { label: "霞鹜文楷", value: "LXGW WenKai" },
    { label: "微软雅黑", value: "Microsoft YaHei" },
    { label: "思源黑体", value: "Source Han Sans SC" },
    { label: "思源宋体", value: "Source Han Serif SC" },
    { label: "苹方", value: "PingFang SC" },
  ],
  en: [
    { label: "Inter", value: "Inter" },
    { label: "Segoe UI", value: "Segoe UI" },
    { label: "JetBrains Mono", value: "JetBrains Mono" },
    { label: "Georgia", value: "Georgia" },
    { label: "SF Pro Text", value: "SF Pro Text" },
  ],
};

export function FontProp({
  alignLabel = false,
  mode,
}: {
  readonly alignLabel?: boolean;
  readonly mode?: PracticeFontMode;
} = {}) {
  const { locale } = useIntl();
  const isZhLocale = locale.startsWith("zh");
  const { settings, updateSettings } = useSettings();
  const { language } = KeyboardOptions.from(settings);
  const resolvedMode: PracticeFontMode =
    mode ?? (isZhLanguage(language) ? "zh" : "en");
  const fontLang = resolvedMode === "zh" ? Language.ZH_SP : Language.EN;
  const rawFonts = [...Font.select(fontLang)];
  if (resolvedMode === "code" || resolvedMode === "numbers") {
    rawFonts.sort((a, b) => {
      const aMono = String(a.cssProperties.fontFamily ?? "").includes(
        "monospace",
      )
        ? 0
        : 1;
      const bMono = String(b.cssProperties.fontFamily ?? "").includes(
        "monospace",
      )
        ? 0
        : 1;
      return aMono - bMono;
    });
  }
  const { font, customFamily, isCustom } = resolveModeFont(
    settings,
    resolvedMode,
  );
  const modeProp = textDisplayProps.modeFont[resolvedMode];
  const recommendations = CUSTOM_FONT_RECOMMENDATIONS[resolvedMode];
  const selectedValue = isCustom ? CUSTOM_FONT_OPTION_ID : font.id;

  return (
    <div data-settings-field="font" data-font-mode={resolvedMode}>
      <FieldList>
        <Field size={alignLabel ? 10 : undefined}>
          <FormattedMessage id="t_Font:" defaultMessage="Font:" />
        </Field>
        <Field>
          <OptionList
            options={[
              ...rawFonts.map((item) => ({
                value: item.id,
                name: <span style={item.cssProperties}>{item.name}</span>,
              })),
              {
                value: CUSTOM_FONT_OPTION_ID,
                name: isZhLocale ? "自定义本机字体…" : "Custom local font…",
              },
            ]}
            value={selectedValue}
            onSelect={(id) => {
              if (id === CUSTOM_FONT_OPTION_ID) {
                const seed =
                  customFamily.trim() !== ""
                    ? customFamily
                    : (recommendations[0]?.value ?? "");
                updateSettings(
                  settings.set(modeProp, encodeCustomFontValue(seed)),
                );
                return;
              }
              let next = settings.set(modeProp, encodePresetFontValue(id));
              if (resolvedMode === "zh" || resolvedMode === "en") {
                const chosen = Font.ALL.find((item) => item.id === id);
                if (chosen != null) {
                  next = next.set(textDisplayProps.font, chosen);
                }
              }
              updateSettings(next);
            }}
          />
        </Field>
      </FieldList>
      {isCustom && (
        <>
          <div className={styles.customFontRow}>
            <input
              type="text"
              className={styles.customFontInput}
              data-custom-font-input="true"
              value={customFamily}
              placeholder={
                isZhLocale
                  ? `输入本机字体名（如 ${recommendations[0]?.value ?? "JetBrains Mono"}）`
                  : `Local font name (e.g. ${recommendations[0]?.value ?? "JetBrains Mono"})`
              }
              aria-label={
                isZhLocale ? "自定义本机字体名称" : "Custom local font family"
              }
              onChange={(event) => {
                updateSettings(
                  settings.set(
                    modeProp,
                    encodeCustomFontValue(event.currentTarget.value),
                  ),
                );
              }}
            />
          </div>
          <div className={styles.customFontPresets}>
            {recommendations.map((rec) => {
              const active =
                customFamily.trim().toLowerCase() === rec.value.toLowerCase();
              return (
                <button
                  key={rec.value}
                  type="button"
                  className={
                    active
                      ? `${styles.customFontChip} ${styles.customFontChipActive}`
                      : styles.customFontChip
                  }
                  onClick={() => {
                    updateSettings(
                      settings.set(modeProp, encodeCustomFontValue(rec.value)),
                    );
                  }}
                >
                  {rec.label}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function WhitespaceProp() {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  return (
    <FieldList>
      <Field size={10}>
        <FormattedMessage id="t_Whitespace:" defaultMessage="Whitespace:" />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_ws_No_whitespace",
            defaultMessage: "No whitespace",
          })}
          name="whitespace-style"
          checked={
            settings.get(textDisplayProps.whitespaceStyle) ===
            WhitespaceStyle.Space
          }
          onSelect={() => {
            updateSettings(
              settings.set(
                textDisplayProps.whitespaceStyle,
                WhitespaceStyle.Space,
              ),
            );
          }}
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_ws_Bar_whitespace",
            defaultMessage: "Bar whitespace",
          })}
          name="whitespace-style"
          checked={
            settings.get(textDisplayProps.whitespaceStyle) ===
            WhitespaceStyle.Bar
          }
          onSelect={() => {
            updateSettings(
              settings.set(
                textDisplayProps.whitespaceStyle,
                WhitespaceStyle.Bar,
              ),
            );
          }}
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_ws_Bullet_whitespace",
            defaultMessage: "Bullet whitespace",
          })}
          name="whitespace-style"
          checked={
            settings.get(textDisplayProps.whitespaceStyle) ===
            WhitespaceStyle.Bullet
          }
          onSelect={() => {
            updateSettings(
              settings.set(
                textDisplayProps.whitespaceStyle,
                WhitespaceStyle.Bullet,
              ),
            );
          }}
        />
      </Field>
    </FieldList>
  );
}

function CursorShapeProp() {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  return (
    <FieldList>
      <Field size={10}>
        <FormattedMessage id="t_Cursor_shape:" defaultMessage="Cursor shape:" />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_cur_Block_cursor",
            defaultMessage: "Block cursor",
          })}
          name="cursor-shape-style"
          checked={
            settings.get(textDisplayProps.caretShapeStyle) ===
            CaretShapeStyle.Block
          }
          onSelect={() => {
            updateSettings(
              settings.set(
                textDisplayProps.caretShapeStyle,
                CaretShapeStyle.Block,
              ),
            );
          }}
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_cur_Box_cursor",
            defaultMessage: "Box cursor",
          })}
          name="cursor-shape-style"
          checked={
            settings.get(textDisplayProps.caretShapeStyle) ===
            CaretShapeStyle.Box
          }
          onSelect={() => {
            updateSettings(
              settings.set(
                textDisplayProps.caretShapeStyle,
                CaretShapeStyle.Box,
              ),
            );
          }}
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_cur_Line_cursor",
            defaultMessage: "Line cursor",
          })}
          name="cursor-shape-style"
          checked={
            settings.get(textDisplayProps.caretShapeStyle) ===
            CaretShapeStyle.Line
          }
          onSelect={() => {
            updateSettings(
              settings.set(
                textDisplayProps.caretShapeStyle,
                CaretShapeStyle.Line,
              ),
            );
          }}
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_cur_Underline_cursor",
            defaultMessage: "Underline cursor",
          })}
          name="cursor-shape-style"
          checked={
            settings.get(textDisplayProps.caretShapeStyle) ===
            CaretShapeStyle.Underline
          }
          onSelect={() => {
            updateSettings(
              settings.set(
                textDisplayProps.caretShapeStyle,
                CaretShapeStyle.Underline,
              ),
            );
          }}
        />
      </Field>
    </FieldList>
  );
}

function CursorMovementProp() {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  return (
    <FieldList>
      <Field size={10}>
        <FormattedMessage
          id="t_Cursor_movement:"
          defaultMessage="Cursor movement:"
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_cur_Jumping_cursor",
            defaultMessage: "Jumping cursor",
          })}
          name="cursor-movement-style"
          checked={
            settings.get(textDisplayProps.caretMovementStyle) ===
            CaretMovementStyle.Jumping
          }
          onSelect={() => {
            updateSettings(
              settings.set(
                textDisplayProps.caretMovementStyle,
                CaretMovementStyle.Jumping,
              ),
            );
          }}
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_cur_Smooth_cursor",
            defaultMessage: "Smooth cursor",
          })}
          name="cursor-movement-style"
          checked={
            settings.get(textDisplayProps.caretMovementStyle) ===
            CaretMovementStyle.Smooth
          }
          onChange={() => {
            updateSettings(
              settings.set(
                textDisplayProps.caretMovementStyle,
                CaretMovementStyle.Smooth,
              ),
            );
          }}
        />
      </Field>
    </FieldList>
  );
}

function SoundsProp() {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  return (
    <FieldList>
      <Field size={10}>
        <FormattedMessage id="t_Play_sounds:" defaultMessage="Play sounds:" />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_No_sounds:",
            defaultMessage: "No sounds",
          })}
          name="play-sounds"
          checked={settings.get(soundProps.playSounds) === PlaySounds.None}
          onSelect={() => {
            updateSettings(
              settings.set(soundProps.playSounds, PlaySounds.None),
            );
          }}
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_Error_sounds_only:",
            defaultMessage: "Error sounds only",
          })}
          name="play-sounds"
          checked={
            settings.get(soundProps.playSounds) === PlaySounds.ErrorsOnly
          }
          onChange={() => {
            updateSettings(
              settings.set(soundProps.playSounds, PlaySounds.ErrorsOnly),
            );
          }}
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_Key_sounds_only:",
            defaultMessage: "Key sounds only",
          })}
          name="play-sounds"
          checked={settings.get(soundProps.playSounds) === PlaySounds.KeysOnly}
          onChange={() => {
            updateSettings(
              settings.set(soundProps.playSounds, PlaySounds.KeysOnly),
            );
          }}
        />
      </Field>
      <Field>
        <RadioBox
          label={formatMessage({
            id: "t_All_sounds:",
            defaultMessage: "All sounds",
          })}
          name="play-sounds"
          checked={settings.get(soundProps.playSounds) === PlaySounds.All}
          onChange={() => {
            updateSettings(settings.set(soundProps.playSounds, PlaySounds.All));
          }}
        />
      </Field>
      <Field>
        <FormattedMessage id="t_Sound_volume:" defaultMessage="Volume:" />
      </Field>
      <Field>
        <Range
          min={0}
          max={100}
          step={1}
          value={Math.round(settings.get(soundProps.soundVolume) * 100)}
          onChange={(value) => {
            updateSettings(settings.set(soundProps.soundVolume, value / 100));
          }}
        />
      </Field>
    </FieldList>
  );
}

function SoundsThemeProp() {
  const { settings, updateSettings } = useSettings();
  return (
    <FieldList>
      <Field size={10}>
        <FormattedMessage id="t_Sound_theme:" defaultMessage="Sound theme:" />
      </Field>
      <Field>
        <OptionList
          options={SoundTheme.ALL.map((item) => ({
            value: item.id,
            name: item.name,
          }))}
          value={settings.get(soundProps.soundTheme).id}
          onSelect={(id) => {
            updateSettings(
              settings.set(soundProps.soundTheme, SoundTheme.ALL.get(id)),
            );
          }}
        />
      </Field>
      <Field>
        <SoundThemePreview />
      </Field>
    </FieldList>
  );
}

function SoundThemePreview() {
  const { settings } = useSettings();
  const soundVolume = settings.get(soundProps.soundVolume);
  const soundTheme = settings.get(soundProps.soundTheme);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) {
      return;
    }
    const player =
      process.env.NODE_ENV === "test"
        ? // Do not load sound assets in tests.
          () => {}
        : makeSoundPlayer(
            new Settings()
              .set(soundProps.playSounds, PlaySounds.All)
              .set(soundProps.soundVolume, soundVolume)
              .set(soundProps.soundTheme, soundTheme),
          );
    const tasks = new Tasks();
    tasks.repeated(300, () => {
      player(Feedback.Succeeded);
    });
    return () => {
      tasks.cancelAll();
    };
  }, [playing, soundVolume, soundTheme]);
  return (
    <IconButton
      icon={
        <Icon shape={playing ? mdiStopCircleOutline : mdiPlayCircleOutline} />
      }
      onClick={() => {
        setPlaying(!playing);
      }}
    />
  );
}
