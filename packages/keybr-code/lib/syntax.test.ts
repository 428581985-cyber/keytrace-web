import { test } from "node:test";
import { LCG } from "@keybr/rand";
import { flattenStyledText } from "@keybr/textinput";
import { deepEqual, equal, isFalse, isTrue } from "rich-assert";
import { findFlags } from "./find-flags.ts";
import { flagSet } from "./flags.ts";
import { normalizeCodeSyntax, Syntax } from "./syntax.ts";

for (const syntax of Syntax.ALL) {
  test(`syntax ${syntax.name}/check flags`, () => {
    for (const flag of findFlags(syntax.grammar.rules)) {
      isTrue(Syntax.FLAGS.includes(flag));
    }
  });

  test(`syntax ${syntax.name}/no flags`, () => {
    const text = syntax.generate(flagSet([]), LCG(1));
    isTrue(flattenStyledText(text).length > 0);
  });

  test(`syntax ${syntax.name}/all flags`, () => {
    const text = syntax.generate(flagSet(["*"]), LCG(1));
    isTrue(flattenStyledText(text).length > 0);
  });
}

test("Syntax.MAINSTREAM and JavaScript display name", () => {
  equal(Syntax.ALL.size, 16);
  equal(Syntax.JAVASCRIPT_EXP.id, "javascript_exp");
  equal(Syntax.JAVASCRIPT_EXP.name, "JavaScript");

  equal(Syntax.MAINSTREAM.length, 13);
  deepEqual(Syntax.MAINSTREAM, [
    Syntax.PYTHON,
    Syntax.TYPESCRIPT,
    Syntax.JAVASCRIPT_EXP,
    Syntax.CPP,
    Syntax.CSHARP,
    Syntax.GO,
    Syntax.RUST,
    Syntax.JAVA,
    Syntax.HTML,
    Syntax.CSS,
    Syntax.SHELL,
    Syntax.REGEX,
    Syntax.PHP,
  ]);
  isFalse(Syntax.MAINSTREAM.includes(Syntax.CPP_FPROTO));
  isFalse(Syntax.MAINSTREAM.includes(Syntax.CPP_STMT));
  isFalse(Syntax.MAINSTREAM.includes(Syntax.PHP_LARAVEL));
});

test("normalizeCodeSyntax maps pruned legacy syntaxes to mainstream equivalents", () => {
  equal(normalizeCodeSyntax(Syntax.CPP_FPROTO), Syntax.CPP);
  equal(normalizeCodeSyntax(Syntax.CPP_STMT), Syntax.CPP);
  equal(normalizeCodeSyntax(Syntax.PHP_LARAVEL), Syntax.PHP);
  for (const syntax of Syntax.MAINSTREAM) {
    equal(normalizeCodeSyntax(syntax), syntax);
  }
});
