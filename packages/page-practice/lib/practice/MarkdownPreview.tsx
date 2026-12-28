import { clsx } from "clsx";
import { Fragment, memo, type ReactNode, useMemo } from "react";
import { FormattedMessage } from "react-intl";
import {
  type MarkdownBlock,
  type MarkdownInline,
  parseMarkdown,
} from "./markdown-parser.ts";
import * as styles from "./MarkdownPreview.module.less";

function renderInlines(nodes: readonly MarkdownInline[]): ReactNode {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return <Fragment key={index}>{node.value}</Fragment>;
      case "bold":
        return <strong key={index}>{renderInlines(node.children)}</strong>;
      case "italic":
        return <em key={index}>{renderInlines(node.children)}</em>;
      case "strike":
        return <del key={index}>{renderInlines(node.children)}</del>;
      case "code":
        return (
          <code key={index} className={styles.inlineCode}>
            {node.value}
          </code>
        );
      case "link":
        return (
          <span key={index} className={styles.link} title={node.href}>
            {node.label}
          </span>
        );
      case "image":
        return (
          <span key={index} className={styles.imageChip} title={node.src}>
            {`[img: ${node.alt}]`}
          </span>
        );
      case "wikilink":
        return (
          <span key={index} className={styles.wikilink}>
            {node.target}
          </span>
        );
      case "math":
        return (
          <span
            key={index}
            className={clsx(styles.math, node.display && styles.mathDisplay)}
          >
            {node.value}
          </span>
        );
    }
  });
}

function renderBlock(block: MarkdownBlock, index: number): ReactNode {
  switch (block.type) {
    case "heading": {
      if (block.level === 1) {
        return (
          <h1 key={index} className={styles.h1}>
            {renderInlines(block.children)}
          </h1>
        );
      }
      if (block.level === 2) {
        return (
          <h2 key={index} className={styles.h2}>
            {renderInlines(block.children)}
          </h2>
        );
      }
      return (
        <h3 key={index} className={styles.h3}>
          {renderInlines(block.children)}
        </h3>
      );
    }
    case "callout":
      return (
        <div
          key={index}
          className={clsx(
            styles.callout,
            block.kind === "WARNING" && styles.calloutWarn,
            block.kind === "TIP" && styles.calloutTip,
          )}
        >
          <span className={styles.calloutBadge}>{block.kind}</span>
          <span>{renderInlines(block.children)}</span>
        </div>
      );
    case "blockquote":
      return (
        <blockquote key={index} className={styles.blockquote}>
          {renderInlines(block.children)}
        </blockquote>
      );
    case "codeblock":
      return (
        <div key={index} className={styles.codeBlock}>
          {block.lang.length > 0 && (
            <div className={styles.codeLang}>{block.lang}</div>
          )}
          <pre className={styles.codePre}>
            <code>{block.code || " "}</code>
          </pre>
        </div>
      );
    case "table":
      return (
        <table key={index} className={styles.table}>
          <thead>
            <tr>
              {block.headers.map((cell, ci) => (
                <th key={ci}>{renderInlines(cell)}</th>
              ))}
            </tr>
          </thead>
          {block.rows.length > 0 && (
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci}>{renderInlines(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          )}
        </table>
      );
    case "list": {
      const ListTag = block.ordered ? "ol" : "ul";
      return (
        <ListTag key={index} className={styles.list}>
          {block.items.map((item, li) => (
            <li
              key={li}
              className={clsx(
                styles.listItem,
                item.checked != null && styles.taskItem,
              )}
            >
              {item.checked != null && (
                <span
                  className={clsx(
                    styles.checkbox,
                    item.checked && styles.checkboxChecked,
                  )}
                  aria-hidden="true"
                >
                  {item.checked ? "✓" : ""}
                </span>
              )}
              <span>{renderInlines(item.children)}</span>
            </li>
          ))}
        </ListTag>
      );
    }
    case "paragraph":
      return (
        <p key={index} className={styles.paragraph}>
          {renderInlines(block.children)}
        </p>
      );
  }
}

export const MarkdownPreview = memo(function MarkdownPreview({
  source,
  totalLength,
  mode = "live",
}: {
  readonly source: string;
  readonly totalLength: number;
  readonly mode?: "live" | "target";
}): ReactNode {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  const isEmpty = source.trim().length === 0;

  return (
    <aside
      className={styles.root}
      data-testid="markdown-preview"
      data-preview-mode={mode}
      aria-live="polite"
    >
      <div className={styles.header}>
        <span className={styles.title}>
          {mode === "target" ? (
            <FormattedMessage
              id="practice.markdown.preview.targetTitle"
              defaultMessage="Target layout"
            />
          ) : (
            <FormattedMessage
              id="practice.markdown.preview.title"
              defaultMessage="Live preview"
            />
          )}
        </span>
        {mode === "live" && (
          <span className={styles.progress}>
            {`${source.length}/${totalLength}`}
          </span>
        )}
      </div>
      <div className={styles.body}>
        {isEmpty ? (
          <div className={styles.empty}>
            <FormattedMessage
              id="practice.markdown.preview.empty"
              defaultMessage="Start typing to see live Markdown preview"
            />
          </div>
        ) : (
          blocks.map(renderBlock)
        )}
      </div>
    </aside>
  );
});
