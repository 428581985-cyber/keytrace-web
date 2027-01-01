import { Attr, CaretShapeStyle } from "@keybr/textinput";
import { type CSSProperties } from "react";

const cursorStyles = {
  block: {
    color: "var(--textinput-cursor__color)",
    backgroundColor: "var(--textinput-cursor__background-color)",
  } satisfies CSSProperties,
  box: {
    borderStyle: "solid",
    borderColor: "var(--textinput-cursor__background-color)",
  } satisfies CSSProperties,
  line: {
    backgroundColor: "var(--textinput-cursor__background-color)",
  } satisfies CSSProperties,
  underline: {
    backgroundColor: "var(--textinput-cursor__background-color)",
  } satisfies CSSProperties,
} as const;

export const textItemStyle = {
  display: "inline-block",
  whiteSpace: "nowrap",
} satisfies CSSProperties;

const textStyles = {
  normal: {
    color: "var(--textinput__color)",
  } satisfies CSSProperties,
  special: {
    color: "var(--textinput--special__color)",
  } satisfies CSSProperties,
  hit: {
    color: "var(--textinput--hit__color)",
  } satisfies CSSProperties,
  miss: {
    color: "var(--textinput--miss__color)",
  } satisfies CSSProperties,
  garbage: {
    color: "var(--textinput__color)",
    backgroundColor: "var(--textinput--miss__color)",
  } satisfies CSSProperties,
} as const;

const syntaxStyles = {
  "keyword": { color: "var(--syntax-keyword)" },
  "string": { color: "var(--syntax-string)" },
  "number": { color: "var(--syntax-number)" },
  "comment": { color: "var(--syntax-comment)", fontStyle: "italic" },
  "md-syntax": { color: "var(--syntax-keyword)" },
  "md-inline-syntax": { color: "var(--syntax-number)" },
  "md-heading": { color: "var(--textinput__color)" },
  "md-bold": { color: "var(--textinput__color)" },
  "md-italic": { color: "var(--textinput__color)" },
  "md-strike": { color: "var(--textinput__color)" },
  "md-code": { color: "var(--syntax-string)" },
  "md-link": { color: "var(--textinput__color)" },
  "md-url": { color: "var(--syntax-comment)" },
  "md-quote": { color: "var(--textinput__color)" },
} as Record<string, CSSProperties>;

const inlineFormatHitStyles = {
  "md-syntax": { color: "var(--textinput--hit__color)", opacity: 0.35 },
  "md-inline-syntax": { color: "var(--textinput--hit__color)", opacity: 0.35 },
  "md-heading": { color: "var(--syntax-keyword)", fontWeight: 700 },
  "md-bold": { color: "var(--text-color)", fontWeight: 700 },
  "md-italic": { color: "var(--text-color)", fontStyle: "italic" },
  "md-strike": {
    color: "var(--textinput--hit__color)",
    textDecoration: "line-through",
    opacity: 0.72,
  },
  "md-code": {
    color: "var(--syntax-string)",
    backgroundColor: "rgba(128, 128, 128, 0.16)",
    borderRadius: "3px",
  },
  "md-link": {
    color: "var(--syntax-keyword)",
    textDecoration: "underline",
  },
  "md-url": { color: "var(--syntax-comment)" },
  "md-quote": { color: "var(--syntax-comment)", fontStyle: "italic" },
} as Record<string, CSSProperties>;

export function getCursorStyle(
  caretShapeStyle: CaretShapeStyle,
): CSSProperties {
  switch (caretShapeStyle) {
    case CaretShapeStyle.Block:
      return cursorStyles.block;
    case CaretShapeStyle.Box:
      return cursorStyles.box;
    case CaretShapeStyle.Line:
      return cursorStyles.line;
    case CaretShapeStyle.Underline:
      return cursorStyles.underline;
  }
}

export function getTextStyle(
  {
    attrs,
    cls,
    errorCount = 0,
  }: {
    readonly attrs: number;
    readonly cls: string | null;
    readonly errorCount?: number;
  },
  special: boolean,
  inlineFormat: boolean = false,
): CSSProperties | undefined {
  switch (attrs) {
    case Attr.Normal: {
      if (special) {
        return textStyles.special;
      }
      return syntaxStyles[cls ?? ""] ?? textStyles.normal;
    }
    case Attr.Cursor: {
      if (errorCount > 0) {
        return textStyles.miss;
      }
      if (special) {
        return textStyles.special;
      }
      return syntaxStyles[cls ?? ""] ?? textStyles.normal;
    }
    case Attr.Hit:
      if (inlineFormat && cls != null && inlineFormatHitStyles[cls] != null) {
        return inlineFormatHitStyles[cls];
      }
      return textStyles.hit;
    case Attr.Miss:
      return textStyles.miss;
    case Attr.Garbage:
      return textStyles.garbage;
  }
  return undefined;
}
