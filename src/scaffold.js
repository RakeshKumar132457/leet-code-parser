import { extractExpectedOutputs } from "./htmlToText.js";
import { LC_UTILS_H } from "./templates/lcUtils.js";

export { LC_UTILS_H };

export function parseMetaData(rawMeta) {
  if (!rawMeta) return null;
  try {
    return JSON.parse(rawMeta);
  } catch {
    return null;
  }
}

export function parseExampleTestCases(exampleTestcases, paramCount) {
  if (!exampleTestcases || !paramCount || paramCount <= 0) return [];
  const lines = String(exampleTestcases)
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const cases = [];
  for (let i = 0; i + paramCount <= lines.length; i += paramCount) {
    cases.push(lines.slice(i, i + paramCount));
  }
  return cases;
}

function tryJsonParse(raw) {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false, value: raw };
  }
}

function escapeChar(ch) {
  return String(ch).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function cppLiteral(type, raw) {
  const parsed = tryJsonParse(raw);
  if (!parsed.ok) return null;
  const v = parsed.value;

  const converters = {
    integer: () => ({ decl: "int", expr: String(v) }),
    long: () => ({ decl: "long long", expr: `${v}LL` }),
    double: () => ({ decl: "double", expr: String(v) }),
    boolean: () => ({ decl: "bool", expr: v ? "true" : "false" }),
    character: () => ({ decl: "char", expr: `'${escapeChar(v)}'` }),
    string: () => ({ decl: "string", expr: JSON.stringify(String(v)) }),
    "integer[]": () => (Array.isArray(v) ? { decl: "vector<int>", expr: `{${v.join(", ")}}` } : null),
    "long[]": () =>
      Array.isArray(v) ? { decl: "vector<long long>", expr: `{${v.map((x) => `${x}LL`).join(", ")}}` } : null,
    "string[]": () =>
      Array.isArray(v) ? { decl: "vector<string>", expr: `{${v.map((s) => JSON.stringify(String(s))).join(", ")}}` } : null,
    "character[]": () =>
      Array.isArray(v) ? { decl: "vector<char>", expr: `{${v.map((c) => `'${escapeChar(c)}'`).join(", ")}}` } : null,
    "integer[][]": () =>
      Array.isArray(v) ? { decl: "vector<vector<int>>", expr: `{${v.map((r) => `{${r.join(", ")}}`).join(", ")}}` } : null,
    "string[][]": () =>
      Array.isArray(v)
        ? { decl: "vector<vector<string>>", expr: `{${v.map((r) => `{${r.map((s) => JSON.stringify(String(s))).join(", ")}}`).join(", ")}}` }
        : null,
    "character[][]": () =>
      Array.isArray(v)
        ? { decl: "vector<vector<char>>", expr: `{${v.map((r) => `{${r.map((c) => `'${escapeChar(c)}'`).join(", ")}}`).join(", ")}}` }
        : null,
    ListNode: () => (Array.isArray(v) ? { decl: "ListNode*", expr: `buildList({${v.join(", ")}})` } : null),
    TreeNode: () =>
      Array.isArray(v)
        ? { decl: "TreeNode*", expr: `buildTree({${v.map((x) => (x === null ? "INT_MIN" : String(x))).join(", ")}})` }
        : null,
  };

  return converters[type] ? converters[type]() : null;
}

function goLiteral(type, raw) {
  const parsed = tryJsonParse(raw);
  if (!parsed.ok) return null;
  const v = parsed.value;

  const converters = {
    integer: () => String(v),
    long: () => `int64(${v})`,
    double: () => `float64(${v})`,
    boolean: () => (v ? "true" : "false"),
    string: () => JSON.stringify(String(v)),
    "integer[]": () => (Array.isArray(v) ? `[]int{${v.join(", ")}}` : null),
    "string[]": () => (Array.isArray(v) ? `[]string{${v.map((s) => JSON.stringify(String(s))).join(", ")}}` : null),
    "integer[][]": () => (Array.isArray(v) ? `[][]int{${v.map((r) => `{${r.join(", ")}}`).join(", ")}}` : null),
  };

  return converters[type] ? converters[type]() : null;
}

function pyLiteral(type, raw) {
  if (type === "ListNode" || type === "TreeNode") return null;
  const parsed = tryJsonParse(raw);
  if (!parsed.ok) return null;
  return JSON.stringify(parsed.value)
    .replace(/\btrue\b/g, "True")
    .replace(/\bfalse\b/g, "False")
    .replace(/\bnull\b/g, "None");
}

function jsLiteral(type, raw) {
  if (type === "ListNode" || type === "TreeNode") return null;
  const parsed = tryJsonParse(raw);
  return parsed.ok ? JSON.stringify(parsed.value) : null;
}

function rustLiteral(type, raw) {
  const parsed = tryJsonParse(raw);
  if (!parsed.ok) return null;
  const v = parsed.value;

  const converters = {
    integer: () => `${v}`,
    long: () => `${v}_i64`,
    double: () => `${Number(v).toFixed(1)}_f64`,
    boolean: () => (v ? "true" : "false"),
    string: () => `String::from(${JSON.stringify(String(v))})`,
    "integer[]": () => (Array.isArray(v) ? `vec![${v.join(", ")}]` : null),
    "string[]": () =>
      Array.isArray(v) ? `vec![${v.map((s) => `String::from(${JSON.stringify(String(s))})`).join(", ")}]` : null,
    "integer[][]": () => (Array.isArray(v) ? `vec![${v.map((r) => `vec![${r.join(", ")}]`).join(", ")}]` : null),
  };

  return converters[type] ? converters[type]() : null;
}

function toSnakeCase(name) {
  return String(name || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();
}

function isStandardMethod(meta) {
  return Boolean(meta?.name && Array.isArray(meta.params) && !meta.classname);
}

function mapCases(meta, cases, literalFn) {
  if (!isStandardMethod(meta)) return [];
  const mapped = [];
  for (let idx = 0; idx < cases.length; idx++) {
    const rawArgs = cases[idx];
    const values = [];
    let ok = true;
    for (let p = 0; p < meta.params.length; p++) {
      const converted = literalFn(meta.params[p].type, rawArgs[p]);
      if (converted === null) {
        ok = false;
        break;
      }
      values.push({ param: meta.params[p], value: converted });
    }
    if (ok) mapped.push({ index: idx, args: values });
  }
  return mapped;
}

function buildHeaderComment(question, commentPrefix) {
  const tags = (question.topicTags || []).map((t) => t.name).join(", ");
  const lines = [
    `${commentPrefix} Problem ${question.questionFrontendId}: ${question.title} [${question.difficulty}]`,
    `${commentPrefix} URL: https://leetcode.com/problems/${question.titleSlug}/`,
  ];
  if (tags) lines.push(`${commentPrefix} Topics: ${tags}`);
  return lines.join("\n");
}

/** Strategy registry mapping LeetCode langSlug -> full file assembler. */
const FILE_STRATEGIES = {
  cpp({ header, snippet, meta, cases, expected }) {
    const mapped = mapCases(meta, cases, cppLiteral);
    if (mapped.length === 0) {
      return `${header}\n\n#include "lc_utils.h"\n\n${snippet}\n\nint main() {\n  // TODO: add local test cases\n  return 0;\n}\n`;
    }

    const returnType = meta.return?.type || "void";
    const blocks = mapped.map(({ index, args }) => {
      const decls = args.map((a) => `    ${a.value.decl} ${a.param.name} = ${a.value.expr};`);
      const names = args.map((a) => a.param.name);
      const exp = expected[index] ? ` (expected: ${expected[index]})` : "";
      const call = `sol.${meta.name}(${names.join(", ")})`;
      let invoke;
      if (returnType === "void") {
        invoke =
          names.length > 0
            ? `    ${call};\n    cout << "Case ${index + 1}: ";\n    print(${names[0]});`
            : `    ${call};`;
      } else {
        invoke = `    cout << "Case ${index + 1}: ";\n    print(${call});`;
      }
      return `  // Example ${index + 1}${exp}\n  {\n${decls.join("\n")}\n${invoke}\n  }`;
    });

    return `${header}\n\n#include "lc_utils.h"\n\n${snippet}\n\nint main() {\n  Solution sol;\n\n${blocks.join("\n\n")}\n\n  return 0;\n}\n`;
  },

  golang({ header, snippet, meta, cases, expected }) {
    const mapped = mapCases(meta, cases, goLiteral);
    const lines = mapped.map(({ index, args }) => {
      const argStr = args.map((a) => a.value).join(", ");
      const exp = expected[index] ? ` // expected: ${expected[index]}` : "";
      return meta.return?.type === "void"
        ? `\t${meta.name}(${argStr})${exp}`
        : `\tfmt.Println("Case ${index + 1}:", ${meta.name}(${argStr}))${exp}`;
    });
    const body = lines.length ? lines.join("\n") : `\tfmt.Println("TODO: add test cases")`;
    return `${header}\n\npackage main\n\nimport "fmt"\n\n${snippet}\n\nfunc main() {\n${body}\n}\n`;
  },

  python3({ header, snippet, meta, cases, expected }) {
    const mapped = mapCases(meta, cases, pyLiteral);
    const lines = mapped.map(({ index, args }) => {
      const argStr = args.map((a) => a.value).join(", ");
      const exp = expected[index] ? `  # expected: ${expected[index]}` : "";
      return `    print("Case ${index + 1}:", sol.${meta.name}(${argStr}))${exp}`;
    });
    const body = lines.length ? lines.join("\n") : `    # TODO: add local test cases`;
    return `${header}\n\nfrom typing import List, Optional\n\n${snippet}\n\nif __name__ == "__main__":\n    sol = Solution()\n${body}\n`;
  },

  javascript({ header, snippet, meta, cases, expected }) {
    const mapped = mapCases(meta, cases, jsLiteral);
    const lines = mapped.map(({ index, args }) => {
      const argStr = args.map((a) => a.value).join(", ");
      const exp = expected[index] ? ` // expected: ${expected[index]}` : "";
      return `console.log("Case ${index + 1}:", ${meta.name}(${argStr}));${exp}`;
    });
    const body = lines.length ? `\n${lines.join("\n")}\n` : `\n// TODO: add local test cases\n`;
    return `${header}\n\n${snippet}\n${body}`;
  },

  typescript(ctx) {
    return FILE_STRATEGIES.javascript(ctx);
  },

  rust({ header, snippet, meta, cases, expected }) {
    const mapped = mapCases(meta, cases, rustLiteral);
    const fnName = meta?.name ? toSnakeCase(meta.name) : "";
    const lines = mapped.map(({ index, args }) => {
      const argStr = args.map((a) => a.value).join(", ");
      const exp = expected[index] ? ` // expected: ${expected[index]}` : "";
      return `    println!("Case ${index + 1}: {:?}", Solution::${fnName}(${argStr}));${exp}`;
    });
    const body = lines.length ? lines.join("\n") : `    // TODO: add local test cases`;
    return `${header}\n\nstruct Solution;\n\n${snippet}\n\nfn main() {\n${body}\n}\n`;
  },

  java({ header, snippet }) {
    return `${header}\n\nimport java.util.*;\n\n${snippet}\n`;
  },

  c({ header, snippet }) {
    return `${header}\n\n#include <stdio.h>\n#include <stdlib.h>\n#include <stdbool.h>\n\n${snippet}\n\nint main(void) {\n  // TODO: add local test cases\n  return 0;\n}\n`;
  },
};

export function buildSolutionFile({ question, langInfo, raw = false }) {
  const snippetObj = (question.codeSnippets || []).find(
    (s) => s.langSlug === langInfo.langSlug
  );
  if (!snippetObj) {
    const avail = (question.codeSnippets || []).map((s) => s.langSlug).join(", ");
    throw new Error(
      `No "${langInfo.langSlug}" code snippet available for "${question.title}". Available: ${avail || "none"}`
    );
  }

  const header = buildHeaderComment(question, langInfo.comment);
  const snippet = snippetObj.code.trimEnd();
  if (raw) return `${header}\n\n${snippet}\n`;

  const meta = parseMetaData(question.metaData);
  const paramCount = Array.isArray(meta?.params) ? meta.params.length : 0;
  const cases = parseExampleTestCases(question.exampleTestcases, paramCount);
  const expected = extractExpectedOutputs(question.content);

  const strategy = FILE_STRATEGIES[langInfo.langSlug];
  return strategy
    ? strategy({ header, snippet, meta, cases, expected })
    : `${header}\n\n${snippet}\n`;
}
