import { Portal } from "@keybr/widget";
import { memo, type ReactNode, useEffect } from "react";
import { useIntl } from "react-intl";
import * as styles from "./MarkdownCheatSheet.module.less";

type CheatCard = {
  readonly titleZh: string;
  readonly titleEn: string;
  readonly source: string;
  readonly preview: ReactNode;
  readonly noteZh: string;
  readonly noteEn: string;
};

const CARDS: readonly CheatCard[] = [
  {
    titleZh: "标题",
    titleEn: "Headings",
    source: "# Title\n## Section\n### Sub",
    preview: (
      <div className={styles.previewStack}>
        <div className={styles.demoH1}>Title</div>
        <div className={styles.demoH2}>Section</div>
        <div className={styles.demoH3}>Sub</div>
      </div>
    ),
    noteZh: "1~3 个 # 后加空格触发对应级别标题",
    noteEn: "1-3 # followed by space",
  },
  {
    titleZh: "强调与删除线",
    titleEn: "Emphasis & Strike",
    source: "**bold**  *italic*\n~~old~~  `code`",
    preview: (
      <div className={styles.previewStack}>
        <div>
          <strong>bold</strong> <em>italic</em>
        </div>
        <div>
          <del>old</del> <code className={styles.demoCode}>code</code>
        </div>
      </div>
    ),
    noteZh: "成对闭合符号：* / _ / ~ / 反引号 `",
    noteEn: "Paired delimiters: * / _ / ~ / backticks",
  },
  {
    titleZh: "链接与图片",
    titleEn: "Links & Images",
    source: "[doc](/api)\n![img](a.png)",
    preview: (
      <div className={styles.previewStack}>
        <div>
          <span className={styles.demoLink}>doc</span>
        </div>
        <div>
          <span className={styles.demoChip}>[img: img]</span>
        </div>
      </div>
    ),
    noteZh: "方括号写文字、圆括号写地址，图片前加 !",
    noteEn: "[label](url), prefix ! for images",
  },
  {
    titleZh: "列表与任务清单",
    titleEn: "Lists & Tasks",
    source: "- item\n1. step\n- [ ] todo\n- [x] done",
    preview: (
      <div className={styles.previewStack}>
        <div>• item</div>
        <div>1. step</div>
        <div>☐ todo</div>
        <div>☑ done</div>
      </div>
    ),
    noteZh: "行首 - / 1. / - [ ] / - [x] 加空格",
    noteEn: "Start line with - / 1. / - [ ] / - [x]",
  },
  {
    titleZh: "引用与提示块",
    titleEn: "Quote & Callout",
    source: "> tip: **md**\n> [!NOTE] key",
    preview: (
      <div className={styles.previewStack}>
        <div className={styles.demoQuote}>
          tip: <strong>md</strong>
        </div>
        <div className={styles.demoCallout}>
          <span className={styles.demoBadge}>NOTE</span>
          <span>key</span>
        </div>
      </div>
    ),
    noteZh: "行首 > 加空格；加 [!NOTE] 变提示块",
    noteEn: "> + space; add [!NOTE] for callout",
  },
  {
    titleZh: "多行代码块",
    titleEn: "Fenced Code Block",
    source: "```ts\nconst x = 1\n```",
    preview: (
      <div className={styles.demoCodeBlock}>
        <div className={styles.demoCodeLang}>ts</div>
        <pre className={styles.demoCodePre}>const x = 1</pre>
      </div>
    ),
    noteZh: "三个反引号 + 语言名，回车写代码再闭合",
    noteEn: "Triple backticks + language + Enter",
  },
  {
    titleZh: "GFM 表格",
    titleEn: "GFM Table",
    source: "| k | v |\n| --- | --- |\n| a | 1 |",
    preview: (
      <table className={styles.demoTable}>
        <thead>
          <tr>
            <th>k</th>
            <th>v</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>a</td>
            <td>1</td>
          </tr>
        </tbody>
      </table>
    ),
    noteZh: "竖线 | 分隔列，第二行用 --- 定义表头",
    noteEn: "Pipes | for columns, --- header row",
  },
  {
    titleZh: "进阶：公式与双链",
    titleEn: "Math & Wikilink",
    source: "$$x^2 + y$$\n[[doc]]",
    preview: (
      <div className={styles.previewStack}>
        <div>
          <span className={styles.demoMath}>x^2 + y</span>
        </div>
        <div>
          <span className={styles.demoWiki}>doc</span>
        </div>
      </div>
    ),
    noteZh: "可在设置开启进阶扩展模块练习",
    noteEn: "Enable Extended module in Settings",
  },
];

function renderSourceWithSpaceDots(source: string): ReactNode {
  const parts = source.split(" ");
  return parts.map((part, idx) => (
    <span key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <span className={styles.spaceDot} aria-label=" ">
          ·
        </span>
      )}
    </span>
  ));
}

export const MarkdownCheatSheet = memo(function MarkdownCheatSheet({
  open,
  onClose,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
}): ReactNode {
  const { locale } = useIntl();
  const isZh = locale.startsWith("zh");

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <Portal>
      <div
        className={styles.backdrop}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            onClose();
          }
        }}
      >
        <div
          className={styles.dialog}
          role="dialog"
          aria-modal="true"
          data-testid="markdown-cheatsheet"
        >
          <div className={styles.header}>
            <h2 className={styles.title}>
              {isZh
                ? "Markdown 语法速查（左源码 → 右效果）"
                : "Markdown Cheat Sheet (Source → Result)"}
            </h2>
            <button
              type="button"
              className={styles.closeButton}
              onClick={onClose}
            >
              {isZh ? "关闭" : "Close"}
            </button>
          </div>
          <div className={styles.content}>
            <div className={styles.grid}>
              {CARDS.map((card) => (
                <div key={card.titleEn} className={styles.card}>
                  <div className={styles.cardHead}>
                    <span className={styles.cardTitle}>
                      {isZh ? card.titleZh : card.titleEn}
                    </span>
                    <span className={styles.cardNote}>
                      {isZh ? card.noteZh : card.noteEn}
                    </span>
                  </div>
                  <div className={styles.cardSplit}>
                    <pre className={styles.sourcePane}>
                      {renderSourceWithSpaceDots(card.source)}
                    </pre>
                    <div className={styles.previewPane}>{card.preview}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
});
