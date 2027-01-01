import { describe, it } from "node:test";
import { encodePinyinSyllable } from "@keybr/keyboard";
import { equal, isFalse, isNotNull, isTrue } from "rich-assert";
import {
  getZhPolyphoneReadings,
  resolveQuanpinWord,
  ZH_QP_LEXICON,
  ZH_QP_SYLLABLE_TO_CHARS,
} from "./zh-quanpin-lexicon.ts";
import {
  getShuangpinWordList,
  resolveShuangpinChar,
  resolveShuangpinWord,
} from "./zh-shuangpin-lexicon.ts";

describe("zh-shuangpin-lexicon single-source derivation", () => {
  it("encodes every standard pinyin syllable in ZH_QP_SYLLABLE_TO_CHARS across all 4 Shuangpin schemes", () => {
    const syllables = Object.keys(ZH_QP_SYLLABLE_TO_CHARS);
    isTrue(syllables.length >= 400);

    for (const schemeId of [
      "zh-sp",
      "zh-sp-zrm",
      "zh-sp-ms",
      "zh-sp-sg",
    ] as const) {
      for (const s of syllables) {
        const code = encodePinyinSyllable(s, schemeId);
        equal(
          code.length,
          2,
          `${schemeId} failed on syllable '${s}' -> '${code}'`,
        );
        if (schemeId === "zh-sp" || schemeId === "zh-sp-zrm") {
          isTrue(
            /^[a-z]{2}$/.test(code),
            `${schemeId} unexpected code '${code}'`,
          );
        } else {
          isTrue(
            /^[a-z][a-z;]$/.test(code),
            `${schemeId} unexpected code '${code}'`,
          );
        }
      }
    }
  });

  it("derives > 4500 words and resolves words & semicolon syllables cleanly", () => {
    for (const schemeId of ["zh-sp-zrm", "zh-sp-ms", "zh-sp-sg"] as const) {
      const words = getShuangpinWordList(schemeId);
      isTrue(
        words.length > 4500,
        `${schemeId} derived only ${words.length} words`,
      );
    }

    equal(resolveShuangpinWord("jnxy", "zh-sp-zrm"), "进行");
    equal(resolveShuangpinWord("jnx;", "zh-sp-ms"), "进行");
    equal(resolveShuangpinWord("jnx;", "zh-sp-sg"), "进行");

    isTrue(getShuangpinWordList("zh-sp-ms").includes("jnx;"));
    isTrue(getShuangpinWordList("zh-sp-sg").includes("jnx;"));

    isNotNull(resolveShuangpinChar("x;", "zh-sp-ms"));
    isNotNull(resolveShuangpinChar("n;", "zh-sp-sg"));
  });

  it("uses corrected canonical readings and excludes novel/obscure noise", () => {
    equal(resolveQuanpinWord("gongbukemo")?.word, "功不可没");
    equal(resolveShuangpinWord("gsbukemo", "zh-sp"), "功不可没");
    equal(resolveQuanpinWord("changanjie")?.word, "长安街");
    equal(resolveQuanpinWord("quanchang")?.word, "全长");
    equal(resolveQuanpinWord("naxie")?.word, "那些");
    equal(resolveQuanpinWord("yizhenjianxue")?.word, "一针见血");
    equal(resolveQuanpinWord("bunengziyi")?.word, "不能自已");

    const allWords = new Set(
      Object.values(ZH_QP_LEXICON).map((v) => v.slice(v.indexOf(":") + 1)),
    );
    for (const removed of [
      "韦小宝",
      "令狐冲",
      "张无忌",
      "石首市",
      "令狐冲笑",
      "不能自己",
      "别失八里",
    ]) {
      isFalse(allWords.has(removed), `unexpected noise word kept: ${removed}`);
    }

    const meiMo = getZhPolyphoneReadings("没");
    isTrue(meiMo.includes("mei") && meiMo.includes("mo"));
    const xueXie = getZhPolyphoneReadings("血");
    isTrue(xueXie.includes("xue") && xueXie.includes("xie"));
    const xingHang = getZhPolyphoneReadings("行");
    isTrue(xingHang.includes("xing") && xingHang.includes("hang"));
  });
});
