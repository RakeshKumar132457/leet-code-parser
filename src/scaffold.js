import { extractExpectedOutputs } from "./htmlToText.js";

export const LC_UTILS_H = `#ifndef LC_UTILS_H
#define LC_UTILS_H

#include <algorithm>
#include <climits>
#include <cmath>
#include <cstdint>
#include <deque>
#include <iostream>
#include <limits>
#include <map>
#include <numeric>
#include <queue>
#include <set>
#include <sstream>
#include <stack>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <vector>

using namespace std;

struct ListNode {
  int val;
  ListNode *next;
  ListNode() : val(0), next(nullptr) {}
  explicit ListNode(int x) : val(x), next(nullptr) {}
  ListNode(int x, ListNode *next) : val(x), next(next) {}
};

struct TreeNode {
  int val;
  TreeNode *left;
  TreeNode *right;
  TreeNode() : val(0), left(nullptr), right(nullptr) {}
  explicit TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
  TreeNode(int x, TreeNode *left, TreeNode *right)
      : val(x), left(left), right(right) {}
};

inline ListNode *buildList(const vector<int> &nums) {
  ListNode dummy(0);
  ListNode *tail = &dummy;
  for (int x : nums) {
    tail->next = new ListNode(x);
    tail = tail->next;
  }
  return dummy.next;
}

inline TreeNode *buildTree(const vector<int> &nums) {
  if (nums.empty() || nums[0] == INT_MIN) return nullptr;
  TreeNode *root = new TreeNode(nums[0]);
  queue<TreeNode *> q;
  q.push(root);
  size_t i = 1;
  while (!q.empty() && i < nums.size()) {
    TreeNode *curr = q.front();
    q.pop();
    if (i < nums.size() && nums[i] != INT_MIN) {
      curr->left = new TreeNode(nums[i]);
      q.push(curr->left);
    }
    i++;
    if (i < nums.size() && nums[i] != INT_MIN) {
      curr->right = new TreeNode(nums[i]);
      q.push(curr->right);
    }
    i++;
  }
  return root;
}

inline void print(bool v) { cout << (v ? "true" : "false") << "\\n"; }
inline void print(int v) { cout << v << "\\n"; }
inline void print(long long v) { cout << v << "\\n"; }
inline void print(double v) { cout << v << "\\n"; }
inline void print(char v) { cout << "'" << v << "'\\n"; }
inline void print(const string &v) { cout << "\\"" << v << "\\"\\n"; }

template <typename T>
inline void print(const vector<T> &nums) {
  cout << "[";
  for (size_t i = 0; i < nums.size(); ++i) {
    if (i > 0) cout << ", ";
    cout << nums[i];
  }
  cout << "]\\n";
}

inline void print(const vector<string> &items) {
  cout << "[";
  for (size_t i = 0; i < items.size(); ++i) {
    if (i > 0) cout << ", ";
    cout << "\\"" << items[i] << "\\"";
  }
  cout << "]\\n";
}

template <typename T>
inline void print(const vector<vector<T>> &grid) {
  cout << "[";
  for (size_t i = 0; i < grid.size(); ++i) {
    if (i > 0) cout << ", ";
    cout << "[";
    for (size_t j = 0; j < grid[i].size(); ++j) {
      if (j > 0) cout << ", ";
      cout << grid[i][j];
    }
    cout << "]";
  }
  cout << "]\\n";
}

inline void print(ListNode *head) {
  cout << "[";
  bool first = true;
  while (head) {
    if (!first) cout << " -> ";
    cout << head->val;
    first = false;
    head = head->next;
  }
  cout << "]\\n";
}

inline void print(TreeNode *root) {
  if (!root) {
    cout << "[]\\n";
    return;
  }
  queue<TreeNode *> q;
  q.push(root);
  vector<string> out;
  while (!q.empty()) {
    TreeNode *node = q.front();
    q.pop();
    if (node) {
      out.push_back(to_string(node->val));
      q.push(node->left);
      q.push(node->right);
    } else {
      out.push_back("null");
    }
  }
  while (!out.empty() && out.back() == "null") out.pop_back();
  cout << "[";
  for (size_t i = 0; i < out.size(); ++i) {
    if (i > 0) cout << ", ";
    cout << out[i];
  }
  cout << "]\\n";
}

#endif
`;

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

function cppLiteral(type, raw) {
  const parsed = tryJsonParse(raw);
  if (!parsed.ok) return null;
  const v = parsed.value;

  switch (type) {
    case "integer":
      return { decl: "int", expr: String(v) };
    case "long":
      return { decl: "long long", expr: `${v}LL` };
    case "double":
      return { decl: "double", expr: String(v) };
    case "boolean":
      return { decl: "bool", expr: v ? "true" : "false" };
    case "character":
      return { decl: "char", expr: `'${String(v).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'` };
    case "string":
      return { decl: "string", expr: JSON.stringify(String(v)) };
    case "integer[]":
      if (!Array.isArray(v)) return null;
      return { decl: "vector<int>", expr: `{${v.join(", ")}}` };
    case "long[]":
      if (!Array.isArray(v)) return null;
      return { decl: "vector<long long>", expr: `{${v.map((x) => `${x}LL`).join(", ")}}` };
    case "string[]":
      if (!Array.isArray(v)) return null;
      return { decl: "vector<string>", expr: `{${v.map((s) => JSON.stringify(String(s))).join(", ")}}` };
    case "character[]":
      if (!Array.isArray(v)) return null;
      return { decl: "vector<char>", expr: `{${v.map((c) => `'${String(c).replace(/'/g, "\\'")}'`).join(", ")}}` };
    case "integer[][]":
      if (!Array.isArray(v)) return null;
      return {
        decl: "vector<vector<int>>",
        expr: `{${v.map((row) => `{${row.join(", ")}}`).join(", ")}}`,
      };
    case "string[][]":
      if (!Array.isArray(v)) return null;
      return {
        decl: "vector<vector<string>>",
        expr: `{${v.map((row) => `{${row.map((s) => JSON.stringify(String(s))).join(", ")}}`).join(", ")}}`,
      };
    case "character[][]":
      if (!Array.isArray(v)) return null;
      return {
        decl: "vector<vector<char>>",
        expr: `{${v.map((row) => `{${row.map((c) => `'${String(c).replace(/'/g, "\\'")}'`).join(", ")}}`).join(", ")}}`,
      };
    case "ListNode":
      if (!Array.isArray(v)) return null;
      return { decl: "ListNode*", expr: `buildList({${v.join(", ")}})` };
    case "TreeNode":
      if (!Array.isArray(v)) return null;
      return {
        decl: "TreeNode*",
        expr: `buildTree({${v.map((x) => (x === null ? "INT_MIN" : String(x))).join(", ")}})`,
      };
    default:
      return null;
  }
}

function goLiteral(type, raw) {
  const parsed = tryJsonParse(raw);
  if (!parsed.ok) return null;
  const v = parsed.value;

  switch (type) {
    case "integer":
      return String(v);
    case "long":
      return `int64(${v})`;
    case "double":
      return `float64(${v})`;
    case "boolean":
      return v ? "true" : "false";
    case "string":
      return JSON.stringify(String(v));
    case "integer[]":
      return Array.isArray(v) ? `[]int{${v.join(", ")}}` : null;
    case "string[]":
      return Array.isArray(v) ? `[]string{${v.map((s) => JSON.stringify(String(s))).join(", ")}}` : null;
    case "integer[][]":
      return Array.isArray(v)
        ? `[][]int{${v.map((row) => `{${row.join(", ")}}`).join(", ")}}`
        : null;
    default:
      return null;
  }
}

function pyLiteral(raw) {
  const parsed = tryJsonParse(raw);
  if (!parsed.ok) return null;
  return JSON.stringify(parsed.value)
    .replace(/\btrue\b/g, "True")
    .replace(/\bfalse\b/g, "False")
    .replace(/\bnull\b/g, "None");
}

function rustLiteral(type, raw) {
  const parsed = tryJsonParse(raw);
  if (!parsed.ok) return null;
  const v = parsed.value;

  switch (type) {
    case "integer":
      return `${v}`;
    case "long":
      return `${v}_i64`;
    case "double":
      return `${Number(v).toFixed(1)}_f64`;
    case "boolean":
      return v ? "true" : "false";
    case "string":
      return `String::from(${JSON.stringify(String(v))})`;
    case "integer[]":
      return Array.isArray(v) ? `vec![${v.join(", ")}]` : null;
    case "string[]":
      return Array.isArray(v)
        ? `vec![${v.map((s) => `String::from(${JSON.stringify(String(s))})`).join(", ")}]`
        : null;
    case "integer[][]":
      return Array.isArray(v)
        ? `vec![${v.map((row) => `vec![${row.join(", ")}]`).join(", ")}]`
        : null;
    default:
      return null;
  }
}

function toSnakeCase(name) {
  return String(name || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();
}

function buildHeaderComment(question, commentPrefix) {
  const tags = (question.topicTags || []).map((t) => t.name).join(", ");
  const url = `https://leetcode.com/problems/${question.titleSlug}/`;
  const lines = [
    `${commentPrefix} Problem ${question.questionFrontendId}: ${question.title} [${question.difficulty}]`,
    `${commentPrefix} URL: ${url}`,
  ];
  if (tags) {
    lines.push(`${commentPrefix} Topics: ${tags}`);
  }
  return lines.join("\n");
}

function buildCppHarness(meta, cases, expectedOutputs) {
  if (!meta?.name || !Array.isArray(meta.params) || meta.classname) {
    return `\nint main() {\n  // TODO: add local test cases\n  return 0;\n}\n`;
  }

  const returnType = meta.return?.type || "void";
  const blocks = [];

  for (let idx = 0; idx < cases.length; idx++) {
    const rawArgs = cases[idx];
    const declLines = [];
    const argNames = [];
    let ok = true;

    for (let p = 0; p < meta.params.length; p++) {
      const param = meta.params[p];
      const lit = cppLiteral(param.type, rawArgs[p]);
      if (!lit) {
        ok = false;
        break;
      }
      declLines.push(`    ${lit.decl} ${param.name} = ${lit.expr};`);
      argNames.push(param.name);
    }

    if (!ok) continue;

    const exp = expectedOutputs[idx] ? ` (expected: ${expectedOutputs[idx]})` : "";
    const call = `sol.${meta.name}(${argNames.join(", ")})`;
    const invoke =
      returnType === "void"
        ? `    ${call};\n    cout << "Case ${idx + 1}: ";\n    print(${argNames[0]});`
        : `    cout << "Case ${idx + 1}: ";\n    print(${call});`;

    blocks.push(
      `  // Example ${idx + 1}${exp}\n  {\n${declLines.join("\n")}\n${invoke}\n  }`
    );
  }

  if (blocks.length === 0) {
    return `\nint main() {\n  Solution sol;\n  // TODO: add local test cases\n  (void)sol;\n  return 0;\n}\n`;
  }

  return `\nint main() {\n  Solution sol;\n\n${blocks.join("\n\n")}\n\n  return 0;\n}\n`;
}

function buildGoHarness(meta, cases, expectedOutputs) {
  if (!meta?.name || !Array.isArray(meta.params) || meta.classname) {
    return `\nfunc main() {\n\tfmt.Println("TODO: add test cases")\n}\n`;
  }

  const calls = [];
  for (let idx = 0; idx < cases.length; idx++) {
    const rawArgs = cases[idx];
    const args = [];
    let ok = true;
    for (let p = 0; p < meta.params.length; p++) {
      const lit = goLiteral(meta.params[p].type, rawArgs[p]);
      if (lit === null) {
        ok = false;
        break;
      }
      args.push(lit);
    }
    if (!ok) continue;
    const exp = expectedOutputs[idx] ? ` // expected: ${expectedOutputs[idx]}` : "";
    if (meta.return?.type === "void") {
      calls.push(`\t${meta.name}(${args.join(", ")})${exp}`);
    } else {
      calls.push(`\tfmt.Println("Case ${idx + 1}:", ${meta.name}(${args.join(", ")}))${exp}`);
    }
  }

  if (calls.length === 0) {
    return `\nfunc main() {\n\tfmt.Println("TODO: add test cases")\n}\n`;
  }

  return `\nfunc main() {\n${calls.join("\n")}\n}\n`;
}

function buildPythonHarness(meta, cases, expectedOutputs) {
  if (!meta?.name || !Array.isArray(meta.params) || meta.classname) {
    return `\nif __name__ == "__main__":\n    pass\n`;
  }

  const lines = [];
  for (let idx = 0; idx < cases.length; idx++) {
    const rawArgs = cases[idx];
    const args = [];
    let ok = true;
    for (let p = 0; p < meta.params.length; p++) {
      const ptype = meta.params[p].type;
      if (ptype === "ListNode" || ptype === "TreeNode") {
        ok = false;
        break;
      }
      const lit = pyLiteral(rawArgs[p]);
      if (lit === null) {
        ok = false;
        break;
      }
      args.push(lit);
    }
    if (!ok) continue;
    const exp = expectedOutputs[idx] ? `  # expected: ${expectedOutputs[idx]}` : "";
    lines.push(`    print("Case ${idx + 1}:", sol.${meta.name}(${args.join(", ")}))${exp}`);
  }

  if (lines.length === 0) {
    return `\nif __name__ == "__main__":\n    sol = Solution()\n    # TODO: add local test cases\n`;
  }

  return `\nif __name__ == "__main__":\n    sol = Solution()\n${lines.join("\n")}\n`;
}

function buildJsTsHarness(meta, cases, expectedOutputs) {
  if (!meta?.name || !Array.isArray(meta.params) || meta.classname) {
    return `\n// TODO: add local test cases\n`;
  }

  const lines = [];
  for (let idx = 0; idx < cases.length; idx++) {
    const rawArgs = cases[idx];
    const args = [];
    let ok = true;
    for (let p = 0; p < meta.params.length; p++) {
      const ptype = meta.params[p].type;
      if (ptype === "ListNode" || ptype === "TreeNode") {
        ok = false;
        break;
      }
      const parsed = tryJsonParse(rawArgs[p]);
      if (!parsed.ok) {
        ok = false;
        break;
      }
      args.push(JSON.stringify(parsed.value));
    }
    if (!ok) continue;
    const exp = expectedOutputs[idx] ? ` // expected: ${expectedOutputs[idx]}` : "";
    lines.push(`console.log("Case ${idx + 1}:", ${meta.name}(${args.join(", ")}));${exp}`);
  }

  return lines.length > 0 ? `\n${lines.join("\n")}\n` : `\n// TODO: add local test cases\n`;
}

function buildRustHarness(meta, cases, expectedOutputs) {
  if (!meta?.name || !Array.isArray(meta.params) || meta.classname) {
    return `\nfn main() {\n    // TODO: add local test cases\n}\n`;
  }

  const fnName = toSnakeCase(meta.name);
  const lines = [];
  for (let idx = 0; idx < cases.length; idx++) {
    const rawArgs = cases[idx];
    const args = [];
    let ok = true;
    for (let p = 0; p < meta.params.length; p++) {
      const lit = rustLiteral(meta.params[p].type, rawArgs[p]);
      if (lit === null) {
        ok = false;
        break;
      }
      args.push(lit);
    }
    if (!ok) continue;
    const exp = expectedOutputs[idx] ? ` // expected: ${expectedOutputs[idx]}` : "";
    lines.push(`    println!("Case ${idx + 1}: {:?}", Solution::${fnName}(${args.join(", ")}));${exp}`);
  }

  if (lines.length === 0) {
    return `\nfn main() {\n    // TODO: add local test cases\n}\n`;
  }
  return `\nfn main() {\n${lines.join("\n")}\n}\n`;
}

/**
 * Build the complete solution file content (header + starter snippet + runnable local harness).
 */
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

  if (raw) {
    return `${header}\n\n${snippet}\n`;
  }

  const meta = parseMetaData(question.metaData);
  const paramCount = Array.isArray(meta?.params) ? meta.params.length : 0;
  const cases = parseExampleTestCases(question.exampleTestcases, paramCount);
  const expectedOutputs = extractExpectedOutputs(question.content);

  switch (langInfo.langSlug) {
    case "cpp":
      return `${header}\n\n#include "lc_utils.h"\n\n${snippet}\n${buildCppHarness(meta, cases, expectedOutputs)}`;
    case "golang":
      return `${header}\n\npackage main\n\nimport "fmt"\n\n${snippet}\n${buildGoHarness(meta, cases, expectedOutputs)}`;
    case "python3":
      return `${header}\n\nfrom typing import List, Optional\n\n${snippet}\n${buildPythonHarness(meta, cases, expectedOutputs)}`;
    case "typescript":
    case "javascript":
      return `${header}\n\n${snippet}\n${buildJsTsHarness(meta, cases, expectedOutputs)}`;
    case "rust":
      return `${header}\n\nstruct Solution;\n\n${snippet}\n${buildRustHarness(meta, cases, expectedOutputs)}`;
    case "java":
      return `${header}\n\nimport java.util.*;\n\n${snippet}\n`;
    case "c":
      return `${header}\n\n#include <stdio.h>\n#include <stdlib.h>\n#include <stdbool.h>\n\n${snippet}\n\nint main(void) {\n  // TODO: add local test cases\n  return 0;\n}\n`;
    default:
      return `${header}\n\n${snippet}\n`;
  }
}
