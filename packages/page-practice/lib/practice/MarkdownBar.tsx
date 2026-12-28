import { lessonProps } from "@keybr/lesson";
import { useSettings } from "@keybr/settings";
import { clsx } from "clsx";
import { memo, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import * as styles from "./MarkdownBar.module.less";

export const MarkdownBar = memo(function MarkdownBar({
  onOpenCheatSheet,
  onAfterToggle,
}: {
  readonly onOpenCheatSheet: () => void;
  readonly onAfterToggle?: () => void;
}): ReactNode {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const showPreview = settings.get(lessonProps.markdown.showPreview);
  const inlineFormat = settings.get(lessonProps.markdown.inlineFormat);

  return (
    <div data-testid="markdown-bar" className={styles.bar}>
      <button
        type="button"
        data-testid="md-toggle-inline"
        className={clsx(styles.chip, inlineFormat && styles.chipActive)}
        aria-pressed={inlineFormat}
        title={formatMessage({
          id: "practice.markdown.bar.inlineFormatHint",
          defaultMessage:
            "Transform completed Markdown syntax into live formatting directly inside the typing area",
        })}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          updateSettings(
            settings.set(lessonProps.markdown.inlineFormat, !inlineFormat),
          );
          onAfterToggle?.();
        }}
      >
        <FormattedMessage
          id="practice.markdown.bar.inlineFormat"
          defaultMessage="Live format"
        />
      </button>
      <button
        type="button"
        data-testid="md-toggle-preview"
        className={clsx(styles.chip, showPreview && styles.chipActive)}
        aria-pressed={showPreview}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          updateSettings(
            settings.set(lessonProps.markdown.showPreview, !showPreview),
          );
          onAfterToggle?.();
        }}
      >
        {inlineFormat ? (
          <FormattedMessage
            id="practice.markdown.bar.targetPreview"
            defaultMessage="Target layout"
          />
        ) : (
          <FormattedMessage
            id="practice.markdown.bar.preview"
            defaultMessage="Live preview"
          />
        )}
      </button>
      <button
        type="button"
        data-testid="md-open-cheatsheet"
        className={styles.linkButton}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={onOpenCheatSheet}
      >
        <FormattedMessage
          id="practice.markdown.bar.cheatSheet"
          defaultMessage="Cheat sheet"
        />
      </button>
    </div>
  );
});
