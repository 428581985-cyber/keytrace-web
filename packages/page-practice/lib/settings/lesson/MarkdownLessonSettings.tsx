import {
  lessonProps,
  MARKDOWN_FLAGS,
  type MarkdownLesson,
} from "@keybr/lesson";
import { useSettings } from "@keybr/settings";
import { FontProp } from "@keybr/textinput-ui";
import {
  CheckBox,
  Description,
  Explainer,
  Field,
  FieldList,
  FieldSet,
} from "@keybr/widget";
import { type ReactNode } from "react";
import { FormattedMessage, type IntlShape, useIntl } from "react-intl";
import * as styles from "./MarkdownLessonSettings.module.less";
import { RecoverKeysProp } from "./RecoverKeysProp.tsx";
import { TargetSpeedProp } from "./TargetSpeedProp.tsx";

function formatMarkdownFlagLabel(
  formatMessage: IntlShape["formatMessage"],
  flag: string,
): string {
  switch (flag) {
    case "basic":
      return formatMessage({
        id: "settings.markdown.flag.basic",
        defaultMessage: "Basic formatting (headings / bold / italic / strike)",
      });
    case "links":
      return formatMessage({
        id: "settings.markdown.flag.links",
        defaultMessage: "Links & images ([doc](/api), image syntax)",
      });
    case "lists":
      return formatMessage({
        id: "settings.markdown.flag.lists",
        defaultMessage: "Lists, tasks & blockquotes",
      });
    case "codeTable":
      return formatMessage({
        id: "settings.markdown.flag.codeTable",
        defaultMessage: "Code & tables (inline code / fenced blocks / tables)",
      });
    case "extended":
      return formatMessage({
        id: "settings.markdown.flag.extended",
        defaultMessage: "Extended syntax (LaTeX math / callouts / wikilinks)",
      });
    default:
      return flag;
  }
}

export function MarkdownLessonSettings({
  lesson: _lesson,
}: {
  readonly lesson: MarkdownLesson;
}): ReactNode {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const flags = settings.get(lessonProps.markdown.flags);
  const progressive = settings.get(lessonProps.markdown.progressive);
  const minimal = settings.get(lessonProps.markdown.minimal);

  return (
    <>
      <Explainer>
        <Description>
          <FormattedMessage
            id="lessonType.markdown.description"
            defaultMessage="Practice Markdown syntax symbols and multi-line document structures with live preview and weak-symbol weighting."
          />
        </Description>
      </Explainer>
      <div data-settings-fieldset="practice-options">
        <FieldSet
          legend={formatMessage({
            id: "settings.markdown.section.modules",
            defaultMessage: "Syntax modules",
          })}
        >
          <div className={styles.moduleGrid}>
            {MARKDOWN_FLAGS.map((flag) => {
              const checked = flags.includes(flag);
              return (
                <CheckBox
                  key={flag}
                  label={formatMarkdownFlagLabel(formatMessage, flag)}
                  checked={checked}
                  onChange={(nextChecked) => {
                    const set = new Set(flags);
                    if (nextChecked) {
                      set.add(flag);
                    } else if (set.size > 1) {
                      set.delete(flag);
                    }
                    updateSettings(
                      settings.set(lessonProps.markdown.flags, [...set]),
                    );
                  }}
                />
              );
            })}
          </div>
        </FieldSet>

        <FieldSet
          legend={formatMessage({
            id: "t_Lesson_options",
            defaultMessage: "Practice options",
          })}
        >
          <FieldList>
            <Field>
              <CheckBox
                label={formatMessage({
                  id: "settings.markdown.progressive",
                  defaultMessage: "Progressive symbol unlock",
                })}
                checked={progressive}
                onChange={(checked) => {
                  updateSettings(
                    settings.set(lessonProps.markdown.progressive, checked),
                  );
                }}
              />
            </Field>
          </FieldList>
          <Explainer>
            <Description>
              <FormattedMessage
                id="settings.markdown.progressive.hint"
                defaultMessage="Unlock Markdown symbols one by one as each reaches your target speed; disable to practice all enabled symbols together."
              />
            </Description>
          </Explainer>

          <FieldList>
            <Field>
              <CheckBox
                label={formatMessage({
                  id: "settings.markdown.minimal",
                  defaultMessage: "Minimal placeholders",
                })}
                checked={minimal}
                onChange={(checked) => {
                  updateSettings(
                    settings.set(lessonProps.markdown.minimal, checked),
                  );
                }}
              />
            </Field>
          </FieldList>
          <Explainer>
            <Description>
              <FormattedMessage
                id="settings.markdown.minimal.hint"
                defaultMessage="Replace short words with a / x / url to maximize pure symbol density."
              />
            </Description>
          </Explainer>

          <TargetSpeedProp />
          <FontProp mode="markdown" />
          {progressive && <RecoverKeysProp />}
        </FieldSet>
      </div>
    </>
  );
}
