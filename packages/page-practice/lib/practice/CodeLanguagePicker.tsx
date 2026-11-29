import { normalizeCodeSyntax, Syntax } from "@keybr/code";
import { lessonProps } from "@keybr/lesson";
import { useSettings } from "@keybr/settings";
import { useView } from "@keybr/widget";
import { clsx } from "clsx";
import { memo, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { views } from "../views.tsx";
import * as styles from "./CodeLanguagePicker.module.less";

export const CodeLanguagePicker = memo(function CodeLanguagePicker({
  onSelected,
}: {
  readonly onSelected?: () => void;
}): ReactNode {
  const { settings, updateSettings } = useSettings();
  const currentSyntax = normalizeCodeSyntax(
    settings.get(lessonProps.code.syntax),
  );

  return (
    <div data-testid="code-language-picker" className={styles.picker}>
      <h2 className={styles.pickerTitle}>
        <FormattedMessage
          id="practice.code.picker.title"
          defaultMessage="Choose a programming language"
        />
      </h2>
      <p className={styles.pickerDescription}>
        <FormattedMessage
          id="practice.code.picker.description"
          defaultMessage="Pick a language to start practicing code. You can switch anytime."
        />
      </p>
      <div className={styles.pickerGrid}>
        {Syntax.MAINSTREAM.map((item) => {
          const isSelected = item === currentSyntax;
          return (
            <button
              key={item.id}
              type="button"
              data-syntax={item.id}
              className={clsx(
                styles.languageButton,
                isSelected && styles.languageButtonActive,
              )}
              aria-pressed={isSelected}
              onClick={() => {
                updateSettings(
                  settings
                    .set(lessonProps.code.syntax, item)
                    .set(lessonProps.code.syntaxChosen, true),
                );
                onSelected?.();
              }}
            >
              {item.name}
            </button>
          );
        })}
      </div>
    </div>
  );
});

export const CodeLanguageBar = memo(function CodeLanguageBar({
  onSelected,
}: {
  readonly onSelected?: () => void;
}): ReactNode {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const { setView } = useView(views);
  const syntax = normalizeCodeSyntax(settings.get(lessonProps.code.syntax));

  return (
    <div data-testid="code-language-bar" className={styles.bar}>
      <span className={styles.barLabel}>
        <FormattedMessage
          id="practice.code.switcher.label"
          defaultMessage="Language:"
        />
      </span>
      <select
        data-testid="code-language-select"
        className={styles.select}
        aria-label={formatMessage({
          id: "practice.code.switcher.ariaLabel",
          defaultMessage: "Programming language",
        })}
        value={syntax.id}
        onChange={(event) => {
          const nextSyntax = Syntax.ALL.get(event.currentTarget.value);
          updateSettings(
            settings
              .set(lessonProps.code.syntax, nextSyntax)
              .set(lessonProps.code.syntaxChosen, true),
          );
          event.currentTarget.blur();
          onSelected?.();
        }}
      >
        {Syntax.MAINSTREAM.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={styles.optionsButton}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          setView("settings");
        }}
      >
        <FormattedMessage
          id="practice.code.switcher.options"
          defaultMessage="Syntax options"
        />
      </button>
    </div>
  );
});
