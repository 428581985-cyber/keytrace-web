import {
  Attr,
  type Char,
  type Line,
  type LineList,
  resolveTextFontCss,
  type TextDisplaySettings,
  textDisplaySettings,
} from "@keybr/textinput";
import { clsx } from "clsx";
import { memo, type ReactNode } from "react";
import { renderChars } from "./chars.tsx";
import { Cursor } from "./Cursor.tsx";
import * as styles from "./MarkdownLines.module.less";
import { textItemStyle } from "./styles.ts";
import { type TextLineSize } from "./TextLines.tsx";

function isCommitted(ch: Char): boolean {
  return ch.attrs === Attr.Hit || ch.attrs === Attr.Miss;
}

function allCommitted(
  chars: readonly Char[],
  start: number,
  end: number,
): boolean {
  if (end > chars.length || start >= end) {
    return false;
  }
  for (let i = start; i < end; i++) {
    if (!isCommitted(chars[i])) {
      return false;
    }
  }
  return true;
}

function charsToString(chars: readonly Char[]): string {
  return chars.map((ch) => String.fromCodePoint(ch.codePoint)).join("");
}

function isTableSeparatorText(text: string): boolean {
  const trimmed = text.replace(/\n$/, "").trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) {
    return false;
  }
  const cells = trimmed
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function renderRawTokens(
  settings: TextDisplaySettings,
  chars: readonly Char[],
  keyPrefix: string,
): ReactNode[] {
  if (chars.length === 0) {
    return [];
  }
  const items: Char[][] = [];
  let itemChars: Char[] = [];
  let ws = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (
      ch.codePoint === 0x0009 ||
      ch.codePoint === 0x000a ||
      ch.codePoint === 0x0020
    ) {
      ws = true;
    } else if (ws) {
      if (itemChars.length > 0) {
        items.push(itemChars);
        itemChars = [];
      }
      ws = false;
    }
    itemChars.push(ch);
  }
  if (itemChars.length > 0) {
    items.push(itemChars);
  }
  return items.map((chunk, idx) => (
    <span key={`${keyPrefix}-${idx}`} style={textItemStyle}>
      {renderChars(settings, chunk, false)}
    </span>
  ));
}

function renderFormattedInline(
  settings: TextDisplaySettings,
  chars: readonly Char[],
  keyPrefix: string,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const raw = charsToString(chars);
  let i = 0;
  let plainStart = 0;

  const flushPlain = (end: number) => {
    if (end > plainStart) {
      nodes.push(
        ...renderRawTokens(
          settings,
          chars.slice(plainStart, end),
          `${keyPrefix}-p${plainStart}`,
        ),
      );
    }
  };

  while (i < chars.length) {
    // Only collapse tokens that are fully committed (cursor has moved past closing delimiter).
    if (!isCommitted(chars[i])) {
      i += 1;
      continue;
    }

    // Inline code: `...`
    if (raw[i] === "`") {
      const end = raw.indexOf("`", i + 1);
      if (end > i + 1 && allCommitted(chars, i, end + 1)) {
        flushPlain(i);
        nodes.push(
          <span key={`${keyPrefix}-c${i}`} className={styles.inlineCode}>
            {raw.slice(i + 1, end)}
          </span>,
        );
        i = end + 1;
        plainStart = i;
        continue;
      }
    }

    // Display math $$...$$ or inline math $...$
    if (raw[i] === "$") {
      if (raw[i + 1] === "$") {
        const end = raw.indexOf("$$", i + 2);
        if (end > i + 2 && allCommitted(chars, i, end + 2)) {
          flushPlain(i);
          nodes.push(
            <span key={`${keyPrefix}-m${i}`} className={styles.inlineMath}>
              {raw.slice(i + 2, end)}
            </span>,
          );
          i = end + 2;
          plainStart = i;
          continue;
        }
      } else if (raw[i - 1] !== "$") {
        const end = raw.indexOf("$", i + 1);
        if (
          end > i + 1 &&
          raw[end + 1] !== "$" &&
          allCommitted(chars, i, end + 1)
        ) {
          flushPlain(i);
          nodes.push(
            <span key={`${keyPrefix}-m${i}`} className={styles.inlineMath}>
              {raw.slice(i + 1, end)}
            </span>,
          );
          i = end + 1;
          plainStart = i;
          continue;
        }
      }
    }

    // Image: ![alt](src)
    if (raw[i] === "!" && raw[i + 1] === "[") {
      const cb = raw.indexOf("]", i + 2);
      if (cb > i + 1 && raw[cb + 1] === "(") {
        const cp = raw.indexOf(")", cb + 2);
        if (cp > cb + 2 && allCommitted(chars, i, cp + 1)) {
          flushPlain(i);
          const alt = raw.slice(i + 2, cb);
          const src = raw.slice(cb + 2, cp);
          nodes.push(
            <span
              key={`${keyPrefix}-img${i}`}
              className={styles.inlineImage}
              title={src}
            >
              {`[img: ${alt}]`}
            </span>,
          );
          i = cp + 1;
          plainStart = i;
          continue;
        }
      }
    }

    // Wikilink: [[target]]
    if (raw[i] === "[" && raw[i + 1] === "[") {
      const end = raw.indexOf("]]", i + 2);
      if (end > i + 2 && allCommitted(chars, i, end + 2)) {
        flushPlain(i);
        nodes.push(
          <span key={`${keyPrefix}-w${i}`} className={styles.inlineWiki}>
            {raw.slice(i + 2, end)}
          </span>,
        );
        i = end + 2;
        plainStart = i;
        continue;
      }
    }

    // Link: [label](href)
    if (raw[i] === "[") {
      const cb = raw.indexOf("]", i + 1);
      if (cb > i + 1 && raw[cb + 1] === "(") {
        const cp = raw.indexOf(")", cb + 2);
        if (cp > cb + 2 && allCommitted(chars, i, cp + 1)) {
          flushPlain(i);
          const label = raw.slice(i + 1, cb);
          const href = raw.slice(cb + 2, cp);
          nodes.push(
            <span
              key={`${keyPrefix}-l${i}`}
              className={styles.inlineLink}
              title={href}
            >
              {label}
            </span>,
          );
          i = cp + 1;
          plainStart = i;
          continue;
        }
      }
    }

    // Bold: **...** or __...__
    if (
      (raw[i] === "*" && raw[i + 1] === "*") ||
      (raw[i] === "_" && raw[i + 1] === "_")
    ) {
      const delim = raw.slice(i, i + 2);
      const end = raw.indexOf(delim, i + 2);
      if (end > i + 2 && allCommitted(chars, i, end + 2)) {
        flushPlain(i);
        nodes.push(
          <strong key={`${keyPrefix}-b${i}`} className={styles.inlineBold}>
            {raw.slice(i + 2, end)}
          </strong>,
        );
        i = end + 2;
        plainStart = i;
        continue;
      }
    }

    // Strikethrough: ~~...~~
    if (raw[i] === "~" && raw[i + 1] === "~") {
      const end = raw.indexOf("~~", i + 2);
      if (end > i + 2 && allCommitted(chars, i, end + 2)) {
        flushPlain(i);
        nodes.push(
          <del key={`${keyPrefix}-s${i}`} className={styles.inlineStrike}>
            {raw.slice(i + 2, end)}
          </del>,
        );
        i = end + 2;
        plainStart = i;
        continue;
      }
    }

    // Italic: *...* or _..._ (must not match half of **bold** or __bold__)
    if (
      (raw[i] === "*" || raw[i] === "_") &&
      raw[i - 1] !== raw[i] &&
      raw[i + 1] !== raw[i]
    ) {
      const delim = raw[i];
      const end = raw.indexOf(delim, i + 1);
      if (
        end > i + 1 &&
        raw[end - 1] !== delim &&
        raw[end + 1] !== delim &&
        allCommitted(chars, i, end + 1)
      ) {
        flushPlain(i);
        nodes.push(
          <em key={`${keyPrefix}-i${i}`} className={styles.inlineItalic}>
            {raw.slice(i + 1, end)}
          </em>,
        );
        i = end + 1;
        plainStart = i;
        continue;
      }
    }

    i += 1;
  }

  flushPlain(chars.length);
  return nodes;
}

type LineRole =
  | { readonly kind: "normal" }
  | {
      readonly kind: "codeOpen";
      readonly lang: string;
      readonly committed: boolean;
    }
  | { readonly kind: "codeBody"; readonly active: boolean }
  | {
      readonly kind: "codeClose";
      readonly committed: boolean;
      readonly openCommitted: boolean;
    }
  | { readonly kind: "tableHeader"; readonly active: boolean }
  | { readonly kind: "tableSep"; readonly active: boolean }
  | { readonly kind: "tableRow"; readonly active: boolean };

function analyzeLineRoles(lines: readonly Line[]): LineRole[] {
  const roles: LineRole[] = lines.map(() => ({ kind: "normal" }));

  // Pass 1: Fenced code blocks
  let inCode = false;
  let codeOpenCommitted = false;
  for (let i = 0; i < lines.length; i++) {
    const rawNoNl = lines[i].text.replace(/\n$/, "");
    if (!inCode) {
      const m = /^```([a-zA-Z0-9_-]*)\s*$/.exec(rawNoNl);
      if (m != null) {
        inCode = true;
        codeOpenCommitted = allCommitted(
          lines[i].chars,
          0,
          lines[i].chars.length,
        );
        roles[i] = {
          kind: "codeOpen",
          lang: m[1] ?? "",
          committed: codeOpenCommitted,
        };
      }
    } else if (/^```\s*$/.test(rawNoNl)) {
      const closedCommitted = allCommitted(
        lines[i].chars,
        0,
        lines[i].chars.length,
      );
      roles[i] = {
        kind: "codeClose",
        committed: closedCommitted && codeOpenCommitted,
        openCommitted: codeOpenCommitted,
      };
      inCode = false;
      codeOpenCommitted = false;
    } else {
      roles[i] = { kind: "codeBody", active: codeOpenCommitted };
    }
  }

  // Pass 2: GFM Tables
  for (let i = 0; i < lines.length - 1; i++) {
    if (roles[i].kind !== "normal") {
      continue;
    }
    const headerNoNl = lines[i].text.replace(/\n$/, "").trim();
    if (headerNoNl.startsWith("|") && isTableSeparatorText(lines[i + 1].text)) {
      const sepChars = lines[i + 1].chars;
      const sepCommitted = allCommitted(sepChars, 0, sepChars.length);
      roles[i] = { kind: "tableHeader", active: sepCommitted };
      roles[i + 1] = { kind: "tableSep", active: sepCommitted };
      let j = i + 2;
      while (
        j < lines.length &&
        roles[j].kind === "normal" &&
        lines[j].text.replace(/\n$/, "").trim().startsWith("|")
      ) {
        const rowCommitted =
          sepCommitted &&
          allCommitted(lines[j].chars, 0, lines[j].chars.length);
        roles[j] = { kind: "tableRow", active: rowCommitted };
        j += 1;
      }
      i = j - 1;
    }
  }

  return roles;
}

function splitTableCells(line: string): string[] {
  return line
    .replace(/\n$/, "")
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

export const MarkdownLines = memo(function MarkdownLines({
  settings = textDisplaySettings,
  lines,
  size = "X0",
  cursor,
  focus,
}: {
  readonly lines: LineList;
  readonly settings?: TextDisplaySettings;
  readonly size?: TextLineSize;
  readonly cursor: boolean;
  readonly focus: boolean;
}): ReactNode {
  const roles = analyzeLineRoles(lines.lines);
  const rootClass = clsx(
    styles.root,
    focus ? styles.focus : styles.blur,
    size === "X0" && styles.size_X0,
    size === "X1" && styles.size_X1,
    size === "X2" && styles.size_X2,
    size === "X3" && styles.size_X3,
  );

  const children = lines.lines.map((line, index) => {
    const role = roles[index];
    const chars = line.chars;
    const raw = charsToString(chars);

    // 1. Fenced code block lines
    if (role.kind === "codeOpen" && role.committed) {
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.codeHeader)}
          data-md-transformed="code-open"
        >
          <span className={styles.codeLangBadge}>{role.lang || "code"}</span>
        </div>
      );
    }
    if (role.kind === "codeBody" && role.active) {
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.codeBody)}
          style={resolveTextFontCss(settings)}
          data-md-transformed="code-body"
        >
          {renderRawTokens(settings, chars, `cb-${index}`)}
        </div>
      );
    }
    if (role.kind === "codeClose" && role.committed) {
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.codeFooter)}
          data-md-transformed="code-close"
        />
      );
    }
    if (role.kind === "codeClose" && role.openCommitted) {
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.codeBody)}
          style={resolveTextFontCss(settings)}
        >
          {renderRawTokens(settings, chars, `cc-${index}`)}
        </div>
      );
    }

    // 2. GFM Table lines
    if (role.kind === "tableHeader" && role.active) {
      const cells = splitTableCells(raw);
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.tableRow, styles.tableHeaderRow)}
          data-md-transformed="table-header"
        >
          {cells.map((cell, ci) => (
            <span key={ci} className={styles.tableCell}>
              {cell}
            </span>
          ))}
        </div>
      );
    }
    if (role.kind === "tableSep" && role.active) {
      return null;
    }
    if (role.kind === "tableRow" && role.active) {
      const cells = splitTableCells(raw);
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.tableRow)}
          data-md-transformed="table-row"
        >
          {cells.map((cell, ci) => (
            <span key={ci} className={styles.tableCell}>
              {cell}
            </span>
          ))}
        </div>
      );
    }

    // 3. Heading: # / ## / ### + space
    const headingMatch = /^(#{1,3}) /.exec(raw);
    if (
      headingMatch != null &&
      allCommitted(chars, 0, headingMatch[0].length)
    ) {
      const level = headingMatch[1].length;
      const rest = chars.slice(headingMatch[0].length);
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(
            styles.line,
            level === 1 && styles.mdH1,
            level === 2 && styles.mdH2,
            level === 3 && styles.mdH3,
          )}
          style={resolveTextFontCss(settings)}
          data-md-transformed={`h${level}`}
        >
          {renderFormattedInline(settings, rest, `h-${index}`)}
        </div>
      );
    }

    // 4. GitHub Callout: > [!NOTE] / [!TIP] / [!WARNING] / [!IMPORTANT]
    const calloutMatch = /^> \[!(NOTE|TIP|WARNING|IMPORTANT)\] /.exec(raw);
    if (
      calloutMatch != null &&
      allCommitted(chars, 0, calloutMatch[0].length)
    ) {
      const kind = calloutMatch[1];
      const rest = chars.slice(calloutMatch[0].length);
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(
            styles.line,
            styles.mdCallout,
            kind === "TIP" && styles.mdCalloutTip,
            kind === "WARNING" && styles.mdCalloutWarn,
          )}
          style={resolveTextFontCss(settings)}
          data-md-transformed="callout"
        >
          <span className={styles.calloutBadge}>{kind}</span>
          {renderFormattedInline(settings, rest, `co-${index}`)}
        </div>
      );
    }

    // 5. Blockquote: > + space (skip callouts so they don't flash as quote first)
    if (
      calloutMatch == null &&
      raw.startsWith("> ") &&
      allCommitted(chars, 0, 2)
    ) {
      const rest = chars.slice(2);
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.mdQuote)}
          style={resolveTextFontCss(settings)}
          data-md-transformed="quote"
        >
          {renderFormattedInline(settings, rest, `q-${index}`)}
        </div>
      );
    }

    // 6. Task list: - [ ]  or - [x]
    const taskMatch = /^- \[([ xX])\] /.exec(raw);
    if (taskMatch != null && allCommitted(chars, 0, taskMatch[0].length)) {
      const checked = taskMatch[1].toLowerCase() === "x";
      const rest = chars.slice(taskMatch[0].length);
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.mdList)}
          style={resolveTextFontCss(settings)}
          data-md-transformed={checked ? "task-checked" : "task-unchecked"}
        >
          <span
            className={clsx(styles.checkbox, checked && styles.checkboxChecked)}
            aria-hidden="true"
          >
            {checked ? "✓" : ""}
          </span>
          {renderFormattedInline(settings, rest, `t-${index}`)}
        </div>
      );
    }

    // 7. Unordered list: - + space (skip task lists so they don't flash as bullet first)
    if (
      taskMatch == null &&
      raw.startsWith("- ") &&
      allCommitted(chars, 0, 2)
    ) {
      const rest = chars.slice(2);
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.mdList)}
          style={resolveTextFontCss(settings)}
          data-md-transformed="bullet"
        >
          <span className={styles.bulletDot} aria-hidden="true">
            •
          </span>
          {renderFormattedInline(settings, rest, `ul-${index}`)}
        </div>
      );
    }

    // 8. Ordered list: 1. + space
    const olMatch = /^(\d+)\. /.exec(raw);
    if (olMatch != null && allCommitted(chars, 0, olMatch[0].length)) {
      const rest = chars.slice(olMatch[0].length);
      return (
        <div
          key={`${index}:${line.text}`}
          className={clsx(styles.line, styles.mdList)}
          style={resolveTextFontCss(settings)}
          data-md-transformed="ordered"
        >
          <span className={styles.orderedNum} aria-hidden="true">
            {`${olMatch[1]}.`}
          </span>
          {renderFormattedInline(settings, rest, `ol-${index}`)}
        </div>
      );
    }

    // 9. Default paragraph line (with live inline token transformations)
    return (
      <div
        key={`${index}:${line.text}`}
        className={styles.line}
        style={resolveTextFontCss(settings)}
      >
        {renderFormattedInline(settings, chars, `ln-${index}`)}
      </div>
    );
  });

  const content = (
    <div
      className={rootClass}
      dir={settings.language.direction}
      data-markdown-lines="true"
    >
      {children}
    </div>
  );

  return cursor ? <Cursor settings={settings}>{content}</Cursor> : content;
});
