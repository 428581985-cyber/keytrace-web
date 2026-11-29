import {
  isZhLanguage,
  KeyboardOptions,
  Layout,
  resolveZhScheme,
  setZhScheme,
} from "@keybr/keyboard";
import { useSettings } from "@keybr/settings";
import { Field, FieldList, OptionList } from "@keybr/widget";
import { type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

export function ZhSchemeProp(): ReactNode {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const options = KeyboardOptions.from(settings);
  const zhScheme = isZhLanguage(options.language)
    ? options.layout
    : resolveZhScheme(settings);

  const schemeOptions = [
    {
      value: Layout.ZH_SP.id,
      name: formatMessage({
        id: "settings.keyboard.scheme.shuangpin",
        defaultMessage: "Xiaohe Shuangpin",
      }),
    },
    {
      value: Layout.ZH_SP_ZRM.id,
      name: formatMessage({
        id: "settings.keyboard.scheme.ziranma",
        defaultMessage: "Ziranma Shuangpin",
      }),
    },
    {
      value: Layout.ZH_SP_MS.id,
      name: formatMessage({
        id: "settings.keyboard.scheme.microsoft",
        defaultMessage: "Microsoft Shuangpin",
      }),
    },
    {
      value: Layout.ZH_SP_SG.id,
      name: formatMessage({
        id: "settings.keyboard.scheme.sogou",
        defaultMessage: "Sogou Shuangpin",
      }),
    },
    {
      value: Layout.ZH_QP.id,
      name: formatMessage({
        id: "settings.keyboard.scheme.quanpin",
        defaultMessage: "Full Pinyin",
      }),
    },
  ];

  return (
    <div data-settings-field="zh-scheme">
      <FieldList>
        <Field>
          <FormattedMessage
            id="settings.keyboard.scheme.label"
            defaultMessage="Chinese input scheme:"
          />
        </Field>
        <Field>
          <OptionList
            options={schemeOptions}
            value={zhScheme.id}
            onSelect={(value) => {
              updateSettings(setZhScheme(settings, Layout.ALL.get(value)));
            }}
          />
        </Field>
      </FieldList>
    </div>
  );
}
