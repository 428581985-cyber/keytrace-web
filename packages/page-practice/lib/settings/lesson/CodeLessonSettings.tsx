import { normalizeCodeSyntax, Syntax } from "@keybr/code";
import { type CodeLesson, lessonProps } from "@keybr/lesson";
import { useSettings } from "@keybr/settings";
import { FontProp } from "@keybr/textinput-ui";
import {
  CheckBox,
  Description,
  Explainer,
  Field,
  FieldList,
  FieldSet,
  OptionList,
} from "@keybr/widget";
import { type ReactNode } from "react";
import { FormattedMessage, type IntlShape, useIntl } from "react-intl";
import { TargetSpeedProp } from "./TargetSpeedProp.tsx";

function formatCodeFlagLabel(
  formatMessage: IntlShape["formatMessage"],
  flag: string,
): string {
  switch (flag) {
    case "capitals":
      return formatMessage({
        id: "settings.code.flag.capitals",
        defaultMessage: "Uppercase identifiers",
      });
    case "comments":
      return formatMessage({
        id: "settings.code.flag.comments",
        defaultMessage: "Comments",
      });
    case "defs":
      return formatMessage({
        id: "settings.code.flag.defs",
        defaultMessage: "Function & variable definitions",
      });
    case "numbers":
      return formatMessage({
        id: "settings.code.flag.numbers",
        defaultMessage: "Number literals",
      });
    case "strings":
      return formatMessage({
        id: "settings.code.flag.strings",
        defaultMessage: "Strings",
      });
    case "types":
      return formatMessage({
        id: "settings.code.flag.types",
        defaultMessage: "Type annotations",
      });
    default:
      return flag;
  }
}

export function CodeLessonSettings({
  lesson,
}: {
  readonly lesson: CodeLesson;
}): ReactNode {
  const { formatMessage } = useIntl();
  const { settings, updateSettings } = useSettings();
  const syntax = normalizeCodeSyntax(settings.get(lessonProps.code.syntax));
  const flags = settings.get(lessonProps.code.flags);
  return (
    <>
      <Explainer>
        <Description>
          <FormattedMessage
            id="lessonType.code.description"
            defaultMessage="Practice punctuation characters that are specific to a programming language syntax."
          />
        </Description>
      </Explainer>
      <div data-settings-fieldset="practice-options">
        <FieldSet
          legend={formatMessage({
            id: "t_Lesson_options",
            defaultMessage: "Practice options",
          })}
        >
          <FieldList>
            <Field>
              <FormattedMessage id="t_Syntax:" defaultMessage="Syntax:" />
            </Field>
            <Field>
              <OptionList
                options={Syntax.MAINSTREAM.map((item) => ({
                  value: item.id,
                  name: item.name,
                }))}
                value={syntax.id}
                onSelect={(id) => {
                  updateSettings(
                    settings
                      .set(lessonProps.code.syntax, Syntax.ALL.get(id))
                      .set(lessonProps.code.syntaxChosen, true),
                  );
                }}
              />
            </Field>
            {[...syntax.flags].map((flag) => {
              return (
                <Field key={flag}>
                  <CheckBox
                    label={formatCodeFlagLabel(formatMessage, flag)}
                    checked={flags.includes(flag)}
                    onChange={(checked) => {
                      const set = new Set(flags);
                      if (checked) {
                        set.add(flag);
                      } else {
                        set.delete(flag);
                      }
                      updateSettings(
                        settings.set(lessonProps.code.flags, [...set]),
                      );
                    }}
                  />
                </Field>
              );
            })}
          </FieldList>
          <Explainer>
            <Description>
              <FormattedMessage
                id="lessonType.syntax.description"
                defaultMessage="Generate lessons that resemble the specified programming language syntax."
              />
            </Description>
          </Explainer>
          <TargetSpeedProp />
          <FontProp mode="code" />
        </FieldSet>
      </div>
    </>
  );
}
