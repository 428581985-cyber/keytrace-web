import {
  createCustomShuangpinConfig,
  getZhSchemeFromLayout,
  isZhLanguage,
  isZhPresetShuangpinSchemeId,
  KeyboardOptions,
  keyboardProps,
  Layout,
  parseCustomShuangpinJson,
  resolveZhScheme,
  serializeCustomShuangpinConfig,
  setZhScheme,
  syncCustomShuangpinFromSettings,
} from "@keybr/keyboard";
import { useSettings } from "@keybr/settings";
import { Button, Field, FieldList, OptionList } from "@keybr/widget";
import { type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useOpenCustomShuangpinTab } from "../CustomShuangpinSettings.tsx";

const OPEN_CUSTOM_EDITOR_VALUE = "__open_custom_shuangpin__";

export function ZhSchemeProp(): ReactNode {
  const { formatMessage, locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { settings, updateSettings } = useSettings();
  const openCustomTab = useOpenCustomShuangpinTab();
  const options = KeyboardOptions.from(settings);
  const zhScheme = isZhLanguage(options.language)
    ? options.layout
    : resolveZhScheme(settings);

  const customRaw = settings.get(keyboardProps.zhCustomScheme).trim();
  const parsedCustom =
    customRaw.length > 0 ? parseCustomShuangpinJson(customRaw) : null;
  const hasSavedCustom = parsedCustom != null;
  const customLabel =
    parsedCustom?.name != null && parsedCustom.name.trim().length > 0
      ? parsedCustom.name.trim()
      : isZh
        ? "自定义双拼"
        : "Custom Shuangpin";

  const quanpinOption = {
    value: Layout.ZH_QP.id,
    name: formatMessage({
      id: "settings.keyboard.scheme.quanpin",
      defaultMessage: "Full Pinyin",
    }),
  };

  // 双拼内置预设按社区热度降序排列：小鹤 > 自然码 > 微软 > 搜狗 > 拼音加加 > 智能 ABC > 紫光 > 首道
  const builtinShuangpinOptions = [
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
      value: Layout.ZH_SP_JJ.id,
      name: formatMessage({
        id: "settings.keyboard.scheme.pyjj",
        defaultMessage: "Pinyin++ Shuangpin",
      }),
    },
    {
      value: Layout.ZH_SP_ABC.id,
      name: formatMessage({
        id: "settings.keyboard.scheme.abc",
        defaultMessage: "Smart ABC Shuangpin",
      }),
    },
    {
      value: Layout.ZH_SP_ZG.id,
      name: formatMessage({
        id: "settings.keyboard.scheme.ziguang",
        defaultMessage: "Ziguang Shuangpin",
      }),
    },
    {
      value: Layout.ZH_SP_SD.id,
      name: formatMessage({
        id: "settings.keyboard.scheme.shoudao",
        defaultMessage: "Shoudao Shuangpin",
      }),
    },
  ];

  // 顺序：全拼 -> 用户自定义双拼（已定制时）-> 主流双拼（按热度降序）-> 其他（自定义双拼，始终保留）
  const otherCustomOption = {
    value: OPEN_CUSTOM_EDITOR_VALUE,
    name: formatMessage({
      id: "settings.keyboard.scheme.custom",
      defaultMessage: "Other (Custom Shuangpin)",
    }),
  };

  const schemeOptions = hasSavedCustom
    ? [
        quanpinOption,
        {
          value: Layout.ZH_SP_CUSTOM.id,
          name: customLabel,
        },
        ...builtinShuangpinOptions,
        otherCustomOption,
      ]
    : [quanpinOption, ...builtinShuangpinOptions, otherCustomOption];

  const handleSelectScheme = (value: string) => {
    if (value === OPEN_CUSTOM_EDITOR_VALUE) {
      const snapshotBeforeOpen = settings;
      let next = setZhScheme(settings, Layout.ZH_SP_CUSTOM);
      const mode = hasSavedCustom ? "edit" : "create";
      if (!hasSavedCustom) {
        const prevScheme = getZhSchemeFromLayout(zhScheme);
        const seedPreset =
          prevScheme != null && isZhPresetShuangpinSchemeId(prevScheme)
            ? prevScheme
            : "zh-sp";
        const seeded = serializeCustomShuangpinConfig(
          createCustomShuangpinConfig(seedPreset),
        );
        next = next.set(keyboardProps.zhCustomScheme, seeded);
      }
      syncCustomShuangpinFromSettings(next);
      updateSettings(next);
      openCustomTab?.(mode, snapshotBeforeOpen);
      return;
    }

    const targetLayout = Layout.ALL.get(value);
    const next = setZhScheme(settings, targetLayout);
    if (targetLayout === Layout.ZH_SP_CUSTOM) {
      syncCustomShuangpinFromSettings(next);
    }
    updateSettings(next);
  };

  const isCustomSelected = zhScheme === Layout.ZH_SP_CUSTOM && hasSavedCustom;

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
            onSelect={handleSelectScheme}
          />
        </Field>
        {openCustomTab != null && isCustomSelected && (
          <>
            <Field>
              <Button
                label={isZh ? "修改" : "Edit"}
                title={
                  isZh
                    ? "打开自定义双拼编辑器修改当前方案"
                    : "Edit your custom Shuangpin scheme"
                }
                data-custom-scheme-edit="true"
                onClick={() => {
                  const snapshotBeforeOpen = settings;
                  const next = setZhScheme(settings, Layout.ZH_SP_CUSTOM);
                  syncCustomShuangpinFromSettings(next);
                  updateSettings(next);
                  openCustomTab("edit", snapshotBeforeOpen);
                }}
              />
            </Field>
            <Field>
              <Button
                label={isZh ? "删除" : "Delete"}
                title={
                  isZh
                    ? "删除已保存的自定义双拼方案"
                    : "Delete your custom Shuangpin scheme"
                }
                data-custom-scheme-delete="true"
                onClick={() => {
                  const ok = window.confirm(
                    isZh
                      ? `确定要删除自定义双拼方案「${customLabel}」吗？`
                      : `Delete custom Shuangpin scheme "${customLabel}"?`,
                  );
                  if (!ok) {
                    return;
                  }
                  let next = settings.set(keyboardProps.zhCustomScheme, "");
                  next = setZhScheme(next, Layout.ZH_QP);
                  syncCustomShuangpinFromSettings(next);
                  updateSettings(next);
                }}
              />
            </Field>
          </>
        )}
      </FieldList>
    </div>
  );
}
