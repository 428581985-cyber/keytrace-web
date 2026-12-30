import {
  applyReviewMode,
  getTargetSpeedProp,
  lessonProps,
  resolveReviewMode,
  resolveReviewThreshold,
  type ReviewMode,
} from "@keybr/lesson";
import { useFormatter } from "@keybr/lesson-ui";
import { useSettings } from "@keybr/settings";
import {
  Description,
  Explainer,
  Field,
  FieldList,
  RadioBox,
  Range,
  Value,
} from "@keybr/widget";
import { type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

export function RecoverKeysProp(): ReactNode {
  const { formatMessage, locale } = useIntl();
  const isZh = locale.startsWith("zh");
  const { formatSpeed } = useFormatter();
  const { settings, updateSettings } = useSettings();

  const reviewMode = resolveReviewMode(settings);
  const reviewThreshold = resolveReviewThreshold(settings);
  const thresholdPct = Math.round(reviewThreshold * 100);

  const targetSpeedProp = getTargetSpeedProp(settings);
  const targetSpeed = settings.get(targetSpeedProp);
  const triggerSpeed = targetSpeed * reviewThreshold;

  const selectMode = (mode: ReviewMode): void => {
    updateSettings(applyReviewMode(settings, mode));
  };

  return (
    <div data-settings-field="review-mode">
      <FieldList>
        <Field>
          <FormattedMessage
            id="t_Unlock_a_next_key_:"
            defaultMessage="Unlock a next key only when:"
          />
        </Field>
        <Field>
          <RadioBox
            name="lesson-review-mode"
            label={formatMessage({
              id: "settings.reviewMode.none.label",
              defaultMessage: "Fast unlock",
            })}
            checked={reviewMode === "none"}
            onSelect={() => selectMode("none")}
          />
        </Field>
        <Field>
          <RadioBox
            name="lesson-review-mode"
            label={formatMessage({
              id: "settings.reviewMode.auto.label",
              defaultMessage: "Auto mode",
            })}
            checked={reviewMode === "auto"}
            onSelect={() => selectMode("auto")}
          />
        </Field>
        <Field>
          <RadioBox
            name="lesson-review-mode"
            label={formatMessage({
              id: "settings.reviewMode.strict.label",
              defaultMessage: "Strict mode",
            })}
            checked={reviewMode === "strict"}
            onSelect={() => selectMode("strict")}
          />
        </Field>
      </FieldList>
      {reviewMode === "auto" && (
        <div data-settings-field="review-threshold">
          <FieldList>
            <Field>
              <FormattedMessage
                id="settings.reviewThreshold.label"
                defaultMessage="Review trigger threshold:"
              />
            </Field>
            <Field>
              <Range
                size={16}
                min={50}
                max={95}
                step={5}
                value={thresholdPct}
                onChange={(value) => {
                  updateSettings(
                    settings.set(
                      lessonProps.guided.reviewThreshold,
                      value / 100,
                    ),
                  );
                }}
              />
            </Field>
            <Field>
              <Value value={`${thresholdPct}%`} />
            </Field>
          </FieldList>
        </div>
      )}
      <Explainer>
        <Description>
          {reviewMode === "none"
            ? isZh
              ? "快速解锁：当前目标键达到目标速度即解锁下一个新键，不受旧键回落影响。"
              : "Fast unlock: unlock the next key as soon as the current focused key reaches the target speed."
            : reviewMode === "auto"
              ? isZh
                ? `自动模式：已解锁旧键连续下降且低于 ${thresholdPct}%（${formatSpeed(triggerSpeed)}）时，暂停解锁新键并优先回练，恢复至 ${formatSpeed(targetSpeed)} 后继续解锁。`
                : `Auto mode: pause unlocking and review an unlocked key when it drops consecutively below ${thresholdPct}% (${formatSpeed(triggerSpeed)}), resuming once back to ${formatSpeed(targetSpeed)}.`
              : isZh
                ? "严格模式：所有已解锁旧键均保持在目标速度以上，才解锁下一个新键。"
                : "Strict mode: all previously unlocked keys must stay above the target speed before unlocking a new key."}
        </Description>
      </Explainer>
    </div>
  );
}
