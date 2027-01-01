import { useIntlNumbers } from "@keybr/intl";
import { isZhQuanpin, KeyboardOptions } from "@keybr/keyboard";
import { lessonProps } from "@keybr/lesson";
import { useSettings } from "@keybr/settings";
import { textDisplayProps } from "@keybr/textinput";
import {
  CheckBox,
  Description,
  Explainer,
  Field,
  FieldList,
  Range,
  Value,
} from "@keybr/widget";
import { type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

// 中文专用：成语浓度、拼音/双拼码显示与多音字宽容判定。
// 词表里四字成语与普通词分成两池，按比例抽取。
export function ZhProp(): ReactNode {
  const { formatMessage, locale } = useIntl();
  const isZhLocale = locale.startsWith("zh");
  const { formatPercents } = useIntlNumbers();
  const { settings, updateSettings } = useSettings();
  const isQuanpin = isZhQuanpin(KeyboardOptions.from(settings).language);
  const showCodeProp = isQuanpin
    ? textDisplayProps.zhShowQpCode
    : textDisplayProps.zhShowSpCode;
  return (
    <>
      <FieldList>
        <Field>
          <FormattedMessage
            id="lesson.zh.idioms.label"
            defaultMessage="Idiom ratio:"
          />
        </Field>
        <Field>
          <Range
            size={16}
            min={0}
            max={100}
            step={1}
            value={Math.round(settings.get(lessonProps.idioms) * 100)}
            onChange={(value) => {
              updateSettings(settings.set(lessonProps.idioms, value / 100));
            }}
          />
        </Field>
        <Field>
          <Value value={formatPercents(settings.get(lessonProps.idioms))} />
        </Field>
      </FieldList>
      <Explainer>
        <Description>
          <FormattedMessage
            id="lesson.zh.idioms.description"
            defaultMessage="Ratio of four-character idioms in lesson text. Set to 0 for common words only; raise it for denser multi-character phrases."
          />
        </Description>
      </Explainer>
      <FieldList>
        <Field>
          <CheckBox
            checked={settings.get(showCodeProp)}
            label={
              isQuanpin
                ? formatMessage({
                    id: "practice.zh.showPinyin",
                    defaultMessage: "Show Pinyin",
                  })
                : formatMessage({
                    id: "practice.zh.showCode",
                    defaultMessage: "Show Shuangpin code",
                  })
            }
            onChange={(value) => {
              updateSettings(settings.set(showCodeProp, value));
            }}
          />
        </Field>
      </FieldList>
      <Explainer>
        <Description>
          {isQuanpin
            ? isZhLocale
              ? "在汉字上方显示对应全拼字母，熟练盲打后可关闭以减少视觉干扰。"
              : "Show Full Pinyin letters above each Chinese character; turn off for pure blind typing."
            : isZhLocale
              ? "在汉字上方显示当前方案的双拼两键编码，熟练后可关闭以专注汉字盲打。"
              : "Show two-key Shuangpin codes above each Chinese character; turn off once memorized."}
        </Description>
      </Explainer>
      <FieldList>
        <Field>
          <CheckBox
            checked={settings.get(lessonProps.customText.zhPolyphoneTolerance)}
            label={formatMessage({
              id: "t_Zh_polyphone_tolerance",
              defaultMessage: "Allow any valid polyphone reading",
            })}
            title={formatMessage({
              id: "settings.zhPolyphoneTolerance.description",
              defaultMessage:
                "Accept any valid phonetic reading of a polyphonic character during practice without counting it as an error.",
            })}
            onChange={(value) => {
              updateSettings(
                settings.set(
                  lessonProps.customText.zhPolyphoneTolerance,
                  value,
                ),
              );
            }}
          />
        </Field>
      </FieldList>
      <Explainer>
        <Description>
          <FormattedMessage
            id="settings.zhPolyphoneTolerance.description"
            defaultMessage="Accept any valid phonetic reading of a polyphonic character during practice without counting it as an error."
          />
        </Description>
      </Explainer>
    </>
  );
}
