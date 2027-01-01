import {
  type Char,
  charArraysAreEqual,
  type Line,
  type LineList,
  resolveTextFontCss,
  type TextDisplaySettings,
  textDisplaySettings,
} from "@keybr/textinput";
import { clsx } from "clsx";
import {
  type ComponentType,
  type CSSProperties,
  memo,
  type ReactNode,
} from "react";
import { renderChars } from "./chars.tsx";
import { Cursor } from "./Cursor.tsx";
import { textItemStyle } from "./styles.ts";
import * as styles from "./TextLines.module.less";

export type TextLineSize = "X0" | "X1" | "X2" | "X3";

export const TextLines = memo(function TextLines({
  settings = textDisplaySettings,
  lines,
  wrap = true,
  size = "X0",
  lineTemplate: LineTemplate,
  cursor,
  focus,
  inlineFormat = false,
}: {
  readonly lines: LineList;
  readonly settings?: TextDisplaySettings;
  readonly wrap?: boolean;
  readonly size?: TextLineSize;
  readonly lineTemplate?: ComponentType<any>;
  readonly cursor: boolean;
  readonly focus: boolean;
  readonly inlineFormat?: boolean;
}): ReactNode {
  const className = clsx(
    styles.root,
    wrap ? styles.wrap : styles.nowrap,
    focus ? styles.focus : styles.blur,
    size === "X0" && styles.size_X0,
    size === "X1" && styles.size_X1,
    size === "X2" && styles.size_X2,
    size === "X3" && styles.size_X3,
  );
  const children = lines.lines.map(({ text, chars, ...props }: Line, index) =>
    LineTemplate != null ? (
      <LineTemplate key={`${index}:${text}`} {...props}>
        <TextLine
          key={`${index}:${text}`}
          settings={settings}
          chars={chars}
          className={className}
          style={resolveTextFontCss(settings)}
          inlineFormat={inlineFormat}
        />
      </LineTemplate>
    ) : (
      <TextLine
        key={`${index}:${text}`}
        settings={settings}
        chars={chars}
        className={className}
        style={resolveTextFontCss(settings)}
        inlineFormat={inlineFormat}
      />
    ),
  );
  return cursor ? <Cursor settings={settings}>{children}</Cursor> : children;
});

const TextLine = memo(
  function TextLine({
    settings,
    chars,
    className,
    style,
    inlineFormat = false,
  }: {
    readonly settings: TextDisplaySettings;
    readonly chars: readonly Char[];
    readonly className: string;
    readonly style: CSSProperties;
    readonly inlineFormat?: boolean;
  }): ReactNode {
    const items: Char[][] = [];
    let itemChars: Char[] = [];
    let ws = false;
    for (let i = 0; i < chars.length; i++) {
      const char = chars[i];
      switch (char.codePoint) {
        case 0x0009:
        case 0x000a:
        case 0x0020:
          ws = true;
          break;
        default:
          if (ws) {
            if (itemChars.length > 0) {
              items.push(itemChars);
              itemChars = [];
            }
            ws = false;
          }
          break;
      }
      itemChars.push(char);
    }
    if (itemChars.length > 0) {
      items.push(itemChars);
      itemChars = [];
    }
    return (
      <div
        className={className}
        style={style}
        dir={settings.language.direction}
      >
        {items.map((chars, index) => (
          <TextItem
            key={index}
            settings={settings}
            chars={chars}
            inlineFormat={inlineFormat}
          />
        ))}
      </div>
    );
  },
  (prevProps, nextProps) =>
    prevProps.settings === nextProps.settings &&
    charArraysAreEqual(prevProps.chars, nextProps.chars) && // deep equality
    prevProps.className === nextProps.className &&
    prevProps.inlineFormat === nextProps.inlineFormat,
);

const TextItem = memo(
  function TextItem({
    settings,
    chars,
    inlineFormat = false,
  }: {
    readonly settings: TextDisplaySettings;
    readonly chars: readonly Char[];
    readonly inlineFormat?: boolean;
  }): ReactNode {
    return (
      <span style={textItemStyle}>
        {renderChars(settings, chars, inlineFormat)}
      </span>
    );
  },
  (prevProps, nextProps) =>
    prevProps.settings === nextProps.settings &&
    charArraysAreEqual(prevProps.chars, nextProps.chars) && // deep equality
    prevProps.inlineFormat === nextProps.inlineFormat,
);
