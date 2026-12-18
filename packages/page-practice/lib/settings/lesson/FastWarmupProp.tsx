import { lessonProps } from "@keybr/lesson";
import { useSettings } from "@keybr/settings";
import {
  CheckBox,
  Description,
  Explainer,
  Field,
  FieldList,
} from "@keybr/widget";
import { type ReactNode } from "react";
import { useIntl } from "react-intl";

export function FastWarmupProp(): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { settings, updateSettings } = useSettings();
  return (
    <>
      <FieldList>
        <Field>{isZh ? "新键冷启动加速：" : "New key fast warmup:"}</Field>
        <Field>
          <CheckBox
            label={
              isZh
                ? "前 5 轮提高权重，快速收敛键位速度"
                : "Weight the first 5 lessons higher for faster calibration"
            }
            checked={settings.get(lessonProps.guided.fastWarmup)}
            onChange={(value) => {
              updateSettings(
                settings.set(lessonProps.guided.fastWarmup, value),
              );
            }}
          />
        </Field>
      </FieldList>
      <Explainer>
        <Description>
          {isZh
            ? "启用后，新键位前 5 轮会使用更高权重收敛速度，避免刚开始手生拖慢太久解锁；满 5 轮后自动回归平稳的移动平均。已有历史数据不会丢失。"
            : "When enabled, a new key converges faster over its first 5 lessons so an early slow round does not stall unlocking. After 5 lessons it returns to the standard smooth moving average without altering stored history."}
        </Description>
      </Explainer>
    </>
  );
}
