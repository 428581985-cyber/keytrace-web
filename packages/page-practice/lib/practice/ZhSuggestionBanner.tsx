import { KeyboardOptions, Layout } from "@keybr/keyboard";
import { useSettings } from "@keybr/settings";
import { clsx } from "clsx";
import { type ReactNode } from "react";
import { useIntl } from "react-intl";
import {
  dismissFuzzyPair,
  dismissImeSuggestion,
  SHUANGPIN_SCHEME_CHOICES,
  type ZhSuggestion,
} from "./zh-auto-detect.ts";
import * as styles from "./ZhSuggestionBanner.module.less";

export function ZhSuggestionBanner({
  suggestion,
  onClear,
  onAfterAction,
}: {
  readonly suggestion: ZhSuggestion;
  readonly onClear: () => void;
  readonly onAfterAction?: () => void;
}): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { settings, updateSettings } = useSettings();

  if (suggestion.kind === "shuangpin") {
    const orderedChoices = [...SHUANGPIN_SCHEME_CHOICES].sort((a, b) =>
      a.schemeId === suggestion.recommendedSchemeId
        ? -1
        : b.schemeId === suggestion.recommendedSchemeId
          ? 1
          : 0,
    );
    return (
      <div className={styles.banner} data-zh-suggestion="shuangpin">
        <span className={styles.text}>
          {isZh
            ? "检测到双拼按键，选择你的双拼方案："
            : "Shuangpin input detected. Choose your scheme:"}
        </span>
        {orderedChoices.map((choice, idx) => (
          <button
            key={choice.schemeId}
            type="button"
            className={clsx(
              styles.actionBtn,
              idx === 0 && styles.actionBtnPrimary,
            )}
            onClick={() => {
              updateSettings(
                KeyboardOptions.from(settings)
                  .withLayout(choice.layout)
                  .save(settings),
              );
              onClear();
              onAfterAction?.();
            }}
          >
            {isZh ? choice.labelZh : choice.labelEn}
          </button>
        ))}
        <button
          type="button"
          className={styles.dismissBtn}
          onClick={() => {
            dismissImeSuggestion();
            onClear();
            onAfterAction?.();
          }}
        >
          {isZh ? "忽略" : "Ignore"}
        </button>
      </div>
    );
  }

  if (suggestion.kind === "quanpin") {
    return (
      <div className={styles.banner} data-zh-suggestion="quanpin">
        <span className={styles.text}>
          {isZh
            ? "检测到全拼输入，是否切换为全拼？"
            : "Quanpin input detected. Switch to Quanpin?"}
        </span>
        <button
          type="button"
          className={clsx(styles.actionBtn, styles.actionBtnPrimary)}
          onClick={() => {
            updateSettings(
              KeyboardOptions.from(settings)
                .withLayout(Layout.ZH_QP)
                .save(settings),
            );
            onClear();
            onAfterAction?.();
          }}
        >
          {isZh ? "切换为全拼" : "Switch to Quanpin"}
        </button>
        <button
          type="button"
          className={styles.dismissBtn}
          onClick={() => {
            dismissImeSuggestion();
            onClear();
            onAfterAction?.();
          }}
        >
          {isZh ? "忽略" : "Ignore"}
        </button>
      </div>
    );
  }

  return (
    <div
      className={styles.banner}
      data-zh-suggestion={`fuzzy:${suggestion.pair.id}`}
    >
      <span className={styles.text}>
        {isZh
          ? `检测到常混淆 ${suggestion.pair.label}，是否添加模糊音？`
          : `Frequent ${suggestion.pair.label} confusion detected. Add fuzzy pinyin?`}
      </span>
      <button
        type="button"
        className={clsx(styles.actionBtn, styles.actionBtnPrimary)}
        onClick={() => {
          updateSettings(settings.set(suggestion.pair.prop, true));
          onClear();
          onAfterAction?.();
        }}
      >
        {isZh ? "添加模糊音" : "Add fuzzy pinyin"}
      </button>
      <button
        type="button"
        className={styles.dismissBtn}
        onClick={() => {
          dismissFuzzyPair(suggestion.pair.id);
          onClear();
          onAfterAction?.();
        }}
      >
        {isZh ? "忽略" : "Ignore"}
      </button>
    </div>
  );
}
