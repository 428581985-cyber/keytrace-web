export type MarkdownInline =
  | { readonly type: "text"; readonly value: string }
  | { readonly type: "bold"; readonly children: readonly MarkdownInline[] }
  | { readonly type: "italic"; readonly children: readonly MarkdownInline[] }
  | { readonly type: "strike"; readonly children: readonly MarkdownInline[] }
  | { readonly type: "code"; readonly value: string }
  | { readonly type: "link"; readonly label: string; readonly href: string }
  | { readonly type: "image"; readonly alt: string; readonly src: string }
  | { readonly type: "wikilink"; readonly target: string }
  | {
      readonly type: "math";
      readonly value: string;
      readonly display: boolean;
    };

export type MarkdownListItem = {
  readonly checked?: boolean;
  readonly children: readonly MarkdownInline[];
};

export type MarkdownBlock =
  | {
      readonly type: "heading";
      readonly level: 1 | 2 | 3;
      readonly children: readonly MarkdownInline[];
    }
  | {
      readonly type: "callout";
      readonly kind: "NOTE" | "TIP" | "WARNING" | "IMPORTANT";
      readonly children: readonly MarkdownInline[];
    }
  | {
      readonly type: "blockquote";
      readonly children: readonly MarkdownInline[];
    }
  | {
      readonly type: "codeblock";
      readonly lang: string;
      readonly code: string;
      readonly closed: boolean;
    }
  | {
      readonly type: "table";
      readonly headers: readonly (readonly MarkdownInline[])[];
      readonly rows: readonly (readonly (readonly MarkdownInline[])[])[];
    }
  | {
      readonly type: "list";
      readonly ordered: boolean;
      readonly items: readonly MarkdownListItem[];
    }
  | {
      readonly type: "paragraph";
      readonly children: readonly MarkdownInline[];
    };

function pushText(nodes: MarkdownInline[], text: string): void {
  if (text.length === 0) {
    return;
  }
  const prev = nodes[nodes.length - 1];
  if (prev != null && prev.type === "text") {
    nodes[nodes.length - 1] = { type: "text", value: prev.value + text };
  } else {
    nodes.push({ type: "text", value: text });
  }
}

export function parseInlineMarkdown(text: string): MarkdownInline[] {
  const nodes: MarkdownInline[] = [];
  let i = 0;

  while (i < text.length) {
    // Inline code: `...`
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1) {
        nodes.push({ type: "code", value: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Display math $$...$$ or inline math $...$
    if (text[i] === "$") {
      if (text[i + 1] === "$") {
        const end = text.indexOf("$$", i + 2);
        if (end > i + 2) {
          nodes.push({
            type: "math",
            value: text.slice(i + 2, end),
            display: true,
          });
          i = end + 2;
          continue;
        }
      } else {
        const end = text.indexOf("$", i + 1);
        if (end > i + 1) {
          nodes.push({
            type: "math",
            value: text.slice(i + 1, end),
            display: false,
          });
          i = end + 1;
          continue;
        }
      }
    }

    // Image: ![alt](src)
    if (text[i] === "!" && text[i + 1] === "[") {
      const closeBracket = text.indexOf("]", i + 2);
      if (closeBracket > i + 1 && text[closeBracket + 1] === "(") {
        const closeParen = text.indexOf(")", closeBracket + 2);
        if (closeParen > closeBracket + 2) {
          nodes.push({
            type: "image",
            alt: text.slice(i + 2, closeBracket),
            src: text.slice(closeBracket + 2, closeParen),
          });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Wikilink: [[target]]
    if (text[i] === "[" && text[i + 1] === "[") {
      const end = text.indexOf("]]", i + 2);
      if (end > i + 2) {
        nodes.push({ type: "wikilink", target: text.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    // Link: [label](href)
    if (text[i] === "[") {
      const closeBracket = text.indexOf("]", i + 1);
      if (closeBracket > i + 1 && text[closeBracket + 1] === "(") {
        const closeParen = text.indexOf(")", closeBracket + 2);
        if (closeParen > closeBracket + 2) {
          nodes.push({
            type: "link",
            label: text.slice(i + 1, closeBracket),
            href: text.slice(closeBracket + 2, closeParen),
          });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Bold: **...** or __...__
    if (
      (text[i] === "*" && text[i + 1] === "*") ||
      (text[i] === "_" && text[i + 1] === "_")
    ) {
      const delim = text.slice(i, i + 2);
      const end = text.indexOf(delim, i + 2);
      if (end > i + 2) {
        nodes.push({
          type: "bold",
          children: parseInlineMarkdown(text.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // Strikethrough: ~~...~~
    if (text[i] === "~" && text[i + 1] === "~") {
      const end = text.indexOf("~~", i + 2);
      if (end > i + 2) {
        nodes.push({
          type: "strike",
          children: parseInlineMarkdown(text.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // Italic: *...* or _..._
    if (text[i] === "*" || text[i] === "_") {
      const delim = text[i];
      const end = text.indexOf(delim, i + 1);
      if (end > i + 1) {
        nodes.push({
          type: "italic",
          children: parseInlineMarkdown(text.slice(i + 1, end)),
        });
        i = end + 1;
        continue;
      }
    }

    pushText(nodes, text[i]);
    i += 1;
  }

  return nodes;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) {
    return false;
  }
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().length === 0) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = /^```([a-zA-Z0-9_-]*)\s*$/.exec(line);
    if (fenceMatch != null) {
      const lang = fenceMatch[1] ?? "";
      const codeLines: string[] = [];
      let closed = false;
      i += 1;
      while (i < lines.length) {
        if (/^```\s*$/.test(lines[i])) {
          closed = true;
          i += 1;
          break;
        }
        codeLines.push(lines[i]);
        i += 1;
      }
      blocks.push({
        type: "codeblock",
        lang,
        code: codeLines.join("\n"),
        closed,
      });
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(line);
    if (headingMatch != null) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length as 1 | 2 | 3,
        children: parseInlineMarkdown(headingMatch[2]),
      });
      i += 1;
      continue;
    }

    // GitHub Callout (> [!NOTE] ...)
    const calloutMatch = /^>\s*\[!(NOTE|TIP|WARNING|IMPORTANT)\]\s*(.*)$/.exec(
      line,
    );
    if (calloutMatch != null) {
      const kind = calloutMatch[1] as "NOTE" | "TIP" | "WARNING" | "IMPORTANT";
      blocks.push({
        type: "callout",
        kind,
        children: parseInlineMarkdown(calloutMatch[2]),
      });
      i += 1;
      continue;
    }

    // Blockquote (> ...)
    const quoteMatch = /^>\s+(.*)$/.exec(line);
    if (quoteMatch != null) {
      blocks.push({
        type: "blockquote",
        children: parseInlineMarkdown(quoteMatch[1]),
      });
      i += 1;
      continue;
    }

    // GFM Table
    if (
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(line).map((cell) =>
        parseInlineMarkdown(cell),
      );
      const rows: (readonly (readonly MarkdownInline[])[])[] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(
          splitTableRow(lines[i]).map((cell) => parseInlineMarkdown(cell)),
        );
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Unordered or task list (- item, - [ ] todo, - [x] done)
    if (/^-\s+/.test(line)) {
      const items: MarkdownListItem[] = [];
      while (i < lines.length && /^-\s+/.test(lines[i])) {
        const rest = lines[i].replace(/^-\s+/, "");
        const taskMatch = /^\[([ xX])\]\s*(.*)$/.exec(rest);
        if (taskMatch != null) {
          items.push({
            checked: taskMatch[1].toLowerCase() === "x",
            children: parseInlineMarkdown(taskMatch[2]),
          });
        } else {
          items.push({ children: parseInlineMarkdown(rest) });
        }
        i += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    // Ordered list (1. item)
    if (/^\d+\.\s+/.test(line)) {
      const items: MarkdownListItem[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        const rest = lines[i].replace(/^\d+\.\s+/, "");
        items.push({ children: parseInlineMarkdown(rest) });
        i += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    // Default paragraph
    blocks.push({
      type: "paragraph",
      children: parseInlineMarkdown(line),
    });
    i += 1;
  }

  return blocks;
}
