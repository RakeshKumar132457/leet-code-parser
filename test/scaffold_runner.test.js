import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { resolveLanguage } from "../src/languages.js";
import { runSolutionFile } from "../src/runner.js";
import {
  buildSolutionFile,
  LC_UTILS_H,
  parseExampleTestCases,
  parseMetaData,
} from "../src/scaffold.js";

const SAMPLE_TWO_SUM = {
  questionFrontendId: "1",
  title: "Two Sum",
  titleSlug: "two-sum",
  difficulty: "Easy",
  topicTags: [
    { name: "Array", slug: "array" },
    { name: "Hash Table", slug: "hash-table" },
  ],
  content: `<p><strong>Example 1:</strong></p><pre>Output: [0,1]</pre><pre>Output: [1,2]</pre>`,
  exampleTestcases: "[2,7,11,15]\n9\n[3,2,4]\n6",
  metaData: JSON.stringify({
    name: "twoSum",
    params: [
      { name: "nums", type: "integer[]" },
      { name: "target", type: "integer" },
    ],
    return: { type: "integer[]" },
  }),
  codeSnippets: [
    {
      langSlug: "cpp",
      code: "class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        return {0, 1};\n    }\n};",
    },
    {
      langSlug: "c",
      code: "int* twoSum(int* nums, int numsSize, int target, int* returnSize) { return NULL; }",
    },
    {
      langSlug: "golang",
      code: "func twoSum(nums []int, target int) []int {\n    return []int{0, 1}\n}",
    },
    {
      langSlug: "python3",
      code: "class Solution:\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        return [0, 1]",
    },
    {
      langSlug: "javascript",
      code: "var twoSum = function(nums, target) {\n    return [0, 1];\n};",
    },
    {
      langSlug: "typescript",
      code: "function twoSum(nums: number[], target: number): number[] {\n    return [0, 1];\n}",
    },
    {
      langSlug: "rust",
      code: "impl Solution {\n    pub fn two_sum(nums: Vec<i32>, target: i32) -> Vec<i32> {\n        vec![0, 1]\n    }\n}",
    },
    {
      langSlug: "java",
      code: "class Solution {\n    public int[] twoSum(int[] nums, int target) { return new int[]{0, 1}; }\n}",
    },
  ],
};

test("parseMetaData and parseExampleTestCases edge cases", () => {
  assert.equal(parseMetaData(""), null);
  assert.equal(parseMetaData("{broken"), null);
  assert.deepEqual(parseMetaData('{"name":"f"}'), { name: "f" });

  assert.deepEqual(parseExampleTestCases("", 2), []);
  assert.deepEqual(parseExampleTestCases("[1]\n2", 0), []);
  assert.deepEqual(parseExampleTestCases("[1]\r\n2\r\n[3]", 2), [["[1]", "2"]]);
});

test("buildSolutionFile generates runnable harnesses for all 8 languages and raw mode", () => {
  const cpp = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("cpp") });
  assert.match(cpp, /#include "lc_utils\.h"/);
  assert.match(cpp, /vector<int> nums = \{2, 7, 11, 15\};/);
  assert.match(cpp, /print\(sol\.twoSum\(nums, target\)\);/);
  assert.match(cpp, /\(expected: \[0,1\]\)/);

  const go = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("go") });
  assert.match(go, /package main/);
  assert.match(go, /twoSum\(\[\]int\{2, 7, 11, 15\}, 9\)/);

  const py = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("py") });
  assert.match(py, /sol\.twoSum\(\[2,7,11,15\], 9\)/);

  const js = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("js") });
  assert.match(js, /console\.log\("Case 1:", twoSum\(\[2,7,11,15\], 9\)\);/);

  const ts = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("ts") });
  assert.match(ts, /console\.log\("Case 1:", twoSum\(\[2,7,11,15\], 9\)\);/);

  const rs = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("rs") });
  assert.match(rs, /Solution::two_sum\(vec!\[2, 7, 11, 15\], 9\)/);

  const java = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("java") });
  assert.match(java, /import java\.util\.\*;/);

  const c = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("c") });
  assert.match(c, /#include <stdio\.h>/);

  const raw = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("cpp"), raw: true });
  assert.doesNotMatch(raw, /int main\(\)/);

  // Missing snippet throws
  assert.throws(
    () =>
      buildSolutionFile({
        question: { ...SAMPLE_TWO_SUM, codeSnippets: [] },
        langInfo: resolveLanguage("cpp"),
      }),
    /No "cpp" code snippet/
  );
});

test("buildSolutionFile handles rich parameter types, void returns, and design-class fallbacks", () => {
  const richQuestion = {
    questionFrontendId: "999",
    title: "Kitchen Sink",
    titleSlug: "kitchen-sink",
    difficulty: "Medium",
    topicTags: [],
    content: "",
    exampleTestcases: [
      "42",
      "10000000000",
      "3.5",
      "true",
      '"a"',
      '"hello"',
      "[1,2]",
      "[10,20]",
      '["x","y"]',
      '["a","\'"]',
      "[[1,2],[3,4]]",
      '[["a"],["b"]]',
      '[["x"],["y"]]',
      "[1,2,3]",
      "[1,null,2,3]",
    ].join("\n"),
    metaData: JSON.stringify({
      name: "solveAll",
      params: [
        { name: "i", type: "integer" },
        { name: "l", type: "long" },
        { name: "d", type: "double" },
        { name: "b", type: "boolean" },
        { name: "ch", type: "character" },
        { name: "s", type: "string" },
        { name: "vi", type: "integer[]" },
        { name: "vl", type: "long[]" },
        { name: "vs", type: "string[]" },
        { name: "vc", type: "character[]" },
        { name: "gi", type: "integer[][]" },
        { name: "gs", type: "string[][]" },
        { name: "gc", type: "character[][]" },
        { name: "head", type: "ListNode" },
        { name: "root", type: "TreeNode" },
      ],
      return: { type: "integer" },
    }),
    codeSnippets: [{ langSlug: "cpp", code: "class Solution {};" }],
  };

  const cpp = buildSolutionFile({ question: richQuestion, langInfo: resolveLanguage("cpp") });
  assert.match(cpp, /long long l = 10000000000LL;/);
  assert.match(cpp, /double d = 3\.5;/);
  assert.match(cpp, /bool b = true;/);
  assert.match(cpp, /char ch = 'a';/);
  assert.match(cpp, /vector<char> vc = \{'a', '\\''\};/);
  assert.match(cpp, /ListNode\* head = buildList\(\{1, 2, 3\}\);/);
  assert.match(cpp, /TreeNode\* root = buildTree\(\{1, INT_MIN, 2, 3\}\);/);

  // Void return in C++ and Go (in-place mutation)
  const voidQuestion = {
    questionFrontendId: "344",
    title: "Reverse String",
    titleSlug: "reverse-string",
    difficulty: "Easy",
    topicTags: [],
    content: "",
    exampleTestcases: '[1,2]\ntrue\n"hi"\n[[1]]\n["a"]\n5\n2.5',
    metaData: JSON.stringify({
      name: "mutateAll",
      params: [
        { name: "nums", type: "integer[]" },
        { name: "flag", type: "boolean" },
        { name: "s", type: "string" },
        { name: "grid", type: "integer[][]" },
        { name: "words", type: "string[]" },
        { name: "big", type: "long" },
        { name: "ratio", type: "double" },
      ],
      return: { type: "void" },
    }),
    codeSnippets: [
      { langSlug: "cpp", code: "class Solution {};" },
      { langSlug: "golang", code: "func mutateAll() {}" },
      { langSlug: "python3", code: "class Solution:\n    pass" },
      { langSlug: "rust", code: "impl Solution {}" },
    ],
  };

  const cppVoid = buildSolutionFile({ question: voidQuestion, langInfo: resolveLanguage("cpp") });
  assert.match(cppVoid, /sol\.mutateAll\(nums, flag, s, grid, words, big, ratio\);\n    cout << "Case 1: ";\n    print\(nums\);/);

  const goVoid = buildSolutionFile({ question: voidQuestion, langInfo: resolveLanguage("go") });
  assert.match(goVoid, /\tmutateAll\(\[\]int\{1, 2\}, true, "hi", \[\]\[\]int\{\{1\}\}, \[\]string\{"a"\}, int64\(5\), float64\(2\.5\)\)/);

  const pyBool = buildSolutionFile({ question: voidQuestion, langInfo: resolveLanguage("py") });
  assert.match(pyBool, /True/);

  const rustRich = buildSolutionFile({ question: voidQuestion, langInfo: resolveLanguage("rs") });
  assert.match(rustRich, /5_i64/);
  assert.match(rustRich, /2\.5_f64/);
  assert.match(rustRich, /String::from\("hi"\)/);

  // Design class fallback (classname present -> TODO stub)
  const designQuestion = {
    questionFrontendId: "146",
    title: "LRU Cache",
    titleSlug: "lru-cache",
    difficulty: "Medium",
    topicTags: [],
    content: "",
    exampleTestcases: '["LRUCache"]\n[[2]]',
    metaData: JSON.stringify({ classname: "LRUCache", constructor: { params: [] } }),
    codeSnippets: [
      { langSlug: "cpp", code: "class LRUCache {};" },
      { langSlug: "golang", code: "type LRUCache struct{}" },
      { langSlug: "python3", code: "class LRUCache:\n    pass" },
      { langSlug: "javascript", code: "var LRUCache = function() {};" },
      { langSlug: "rust", code: "struct LRUCache {}" },
    ],
  };
  for (const lang of ["cpp", "go", "py", "js", "rs"]) {
    const out = buildSolutionFile({ question: designQuestion, langInfo: resolveLanguage(lang) });
    assert.match(out, /TODO/);
  }

  // Malformed JSON testcase input gracefully skips case and falls back to TODO
  const malformedQuestion = {
    ...SAMPLE_TWO_SUM,
    exampleTestcases: "not-valid-json\n9",
  };
  assert.match(
    buildSolutionFile({ question: malformedQuestion, langInfo: resolveLanguage("cpp") }),
    /TODO/
  );
});

test("runSolutionFile compiles & runs C++ (with LC_UTILS_H tree/list verification), C, JS, TS, Python, Go and handles errors", () => {
  assert.throws(() => runSolutionFile("/nonexistent/solution.cpp"), /File not found/);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lc-runner-test-"));
  try {
    const badExt = path.join(tmpDir, "notes.txt");
    fs.writeFileSync(badExt, "hello");
    assert.throws(() => runSolutionFile(badExt, { stdio: "pipe" }), /Unsupported file extension/);

    // C++ test exercising LC_UTILS_H buildList, buildTree (including right child!), and print overloads
    fs.writeFileSync(path.join(tmpDir, "lc_utils.h"), LC_UTILS_H);
    const cppOk = path.join(tmpDir, "verify_utils.cpp");
    fs.writeFileSync(
      cppOk,
      `#include "lc_utils.h"
#include <cassert>
int main() {
  TreeNode* root = buildTree({1, 2, 3, INT_MIN, 4, 5, 6});
  assert(root != nullptr && root->val == 1);
  assert(root->left != nullptr && root->left->val == 2);
  assert(root->right != nullptr && root->right->val == 3);
  assert(root->left->right != nullptr && root->left->right->val == 4);
  assert(root->right->left != nullptr && root->right->left->val == 5);
  assert(root->right->right != nullptr && root->right->right->val == 6);
  ListNode* list = buildList({10, 20, 30});
  assert(list->val == 10 && list->next->val == 20 && list->next->next->val == 30);
  print(true);
  print(42);
  print(100LL);
  print(3.14);
  print('z');
  print(string("ok"));
  print(vector<int>{1, 2});
  print(vector<string>{"a", "b"});
  print(vector<vector<int>>{{1}, {2}});
  print(list);
  print(root);
  print((TreeNode*)nullptr);
  return 0;
}
`
    );
    const cppRes = runSolutionFile(cppOk, { stdio: "pipe" });
    assert.equal(cppRes.ok, true);
    assert.equal(cppRes.stage, "run");
    assert.equal(fs.existsSync(path.join(tmpDir, "a.out")), false);

    // C++ compile error path
    const cppBad = path.join(tmpDir, "broken.cpp");
    fs.writeFileSync(cppBad, "int main() { syntax_error_here }\n");
    const cppBadRes = runSolutionFile(cppBad, { stdio: "pipe" });
    assert.equal(cppBadRes.ok, false);
    assert.equal(cppBadRes.stage, "compile");

    // C compile & run
    const cFile = path.join(tmpDir, "ok.c");
    fs.writeFileSync(cFile, '#include <stdio.h>\nint main(void) { puts("c ok"); return 0; }\n');
    assert.equal(runSolutionFile(cFile, { stdio: "pipe" }).ok, true);

    // JS & MJS run
    const jsFile = path.join(tmpDir, "ok.js");
    fs.writeFileSync(jsFile, 'console.log("js ok");\n');
    assert.equal(runSolutionFile(jsFile, { stdio: "pipe" }).ok, true);

    const mjsFile = path.join(tmpDir, "ok.mjs");
    fs.writeFileSync(mjsFile, 'console.log("mjs ok");\n');
    assert.equal(runSolutionFile(mjsFile, { stdio: "pipe" }).ok, true);

    // TS run (Node 22+)
    const nodeMajor = parseInt(process.versions.node.split(".")[0], 10);
    if (nodeMajor >= 22) {
      const tsFile = path.join(tmpDir, "ok.ts");
      fs.writeFileSync(tsFile, 'const x: number = 42; console.log(x);\n');
      assert.equal(runSolutionFile(tsFile, { stdio: "pipe" }).ok, true);
    }

    // Python pass & non-zero exit
    const pyOk = path.join(tmpDir, "ok.py");
    fs.writeFileSync(pyOk, 'print("py ok")\n');
    assert.equal(runSolutionFile(pyOk, { stdio: "pipe" }).ok, true);

    const pyFail = path.join(tmpDir, "fail.py");
    fs.writeFileSync(pyFail, "import sys\nsys.exit(3)\n");
    const pyFailRes = runSolutionFile(pyFail, { stdio: "pipe" });
    assert.equal(pyFailRes.ok, false);
    assert.equal(pyFailRes.stage, "run");
    assert.equal(pyFailRes.exitCode, 3);

    // Go run
    const goFile = path.join(tmpDir, "ok.go");
    fs.writeFileSync(goFile, 'package main\nimport "fmt"\nfunc main() { fmt.Println("go ok") }\n');
    assert.equal(runSolutionFile(goFile, { stdio: "pipe" }).ok, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
