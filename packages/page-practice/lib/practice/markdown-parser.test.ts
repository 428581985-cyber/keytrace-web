import { test } from "node:test";
import { deepEqual, equal } from "rich-assert";
import { parseInlineMarkdown, parseMarkdown } from "./markdown-parser.ts";

test("parseInlineMarkdown handles bold, italic, strike, code, link, image, wikilink, math", () => {
  const nodes = parseInlineMarkdown(
    "**bold** *em* ~~old~~ `fn()` [doc](/api) ![pic](a.png) [[note]] $x=1$",
  );
  equal(nodes[0].type, "bold");
  equal(nodes[2].type, "italic");
  equal(nodes[4].type, "strike");
  equal(nodes[6].type, "code");
  equal(nodes[8].type, "link");
  equal(nodes[10].type, "image");
  equal(nodes[12].type, "wikilink");
  equal(nodes[14].type, "math");
});

test("parseInlineMarkdown stays graceful on partial mid-typing input", () => {
  deepEqual(parseInlineMarkdown("**bo"), [{ type: "text", value: "**bo" }]);
  deepEqual(parseInlineMarkdown("[doc](/ap"), [
    { type: "text", value: "[doc](/ap" },
  ]);
  deepEqual(parseInlineMarkdown("`fn"), [{ type: "text", value: "`fn" }]);
});

test("parseMarkdown parses headings, lists, tasks, callouts, code blocks, and tables", () => {
  const doc = [
    "# Note",
    "- [ ] todo",
    "- [x] done",
    "> [!TIP] fast",
    "```ts",
    "const x = 1",
    "```",
    "| k | v |",
    "| --- | --- |",
    "| a | 1 |",
  ].join("\n");

  const blocks = parseMarkdown(doc);
  equal(blocks.length, 5);
  equal(blocks[0].type, "heading");
  equal(blocks[1].type, "list");
  if (blocks[1].type === "list") {
    equal(blocks[1].items[0].checked, false);
    equal(blocks[1].items[1].checked, true);
  }
  equal(blocks[2].type, "callout");
  equal(blocks[3].type, "codeblock");
  if (blocks[3].type === "codeblock") {
    equal(blocks[3].lang, "ts");
    equal(blocks[3].closed, true);
  }
  equal(blocks[4].type, "table");
  if (blocks[4].type === "table") {
    equal(blocks[4].headers.length, 2);
    equal(blocks[4].rows.length, 1);
  }
});

test("parseMarkdown handles partial unclosed code block without throwing", () => {
  const blocks = parseMarkdown("```js\nrun(a)");
  equal(blocks.length, 1);
  equal(blocks[0].type, "codeblock");
  if (blocks[0].type === "codeblock") {
    equal(blocks[0].closed, false);
    equal(blocks[0].code, "run(a)");
  }
});
