import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { LeetCodeClient, parseProblemRef } from "../src/client.js";
import { decodeHtmlEntities, extractExpectedOutputs, htmlToTerminalText } from "../src/htmlToText.js";
import { formatFileName, resolveLanguage } from "../src/languages.js";
import { runSolutionFile } from "../src/runner.js";
import { buildSolutionFile, LC_UTILS_H, parseExampleTestCases } from "../src/scaffold.js";
import { loadConfig, loadProblemCache, loadProgress, markProgress, resetConfig, saveConfig, saveProblemCache } from "../src/store.js";

const SAMPLE_TWO_SUM = {
  questionFrontendId: "1",
  title: "Two Sum",
  titleSlug: "two-sum",
  difficulty: "Easy",
  topicTags: [
    { name: "Array", slug: "array" },
    { name: "Hash Table", slug: "hash-table" },
  ],
  content: `<p>Given an array of integers <code>nums</code>&nbsp;and an integer <code>target</code>, return indices of the two numbers such that they add up to <code>target</code>.</p>
<p><strong>Example 1:</strong></p>
<pre><strong>Input:</strong> nums = [2,7,11,15], target = 9
<strong>Output:</strong> [0,1]
</pre>
<p><strong>Constraints:</strong></p>
<ul><li><code>2 &lt;= nums.length &lt;= 10<sup>4</sup></code></li></ul>`,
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
      langSlug: "rust",
      code: "impl Solution {\n    pub fn two_sum(nums: Vec<i32>, target: i32) -> Vec<i32> {\n        vec![0, 1]\n    }\n}",
    },
  ],
};

test("parseProblemRef handles numbers, slugs, and URLs", () => {
  assert.deepEqual(parseProblemRef("1"), { kind: "id", value: "1" });
  assert.deepEqual(parseProblemRef("0042"), { kind: "id", value: "42" });
  assert.deepEqual(parseProblemRef("two-sum"), { kind: "slug", value: "two-sum" });
  assert.deepEqual(parseProblemRef("https://leetcode.com/problems/Valid-Sudoku/description/"), {
    kind: "slug",
    value: "valid-sudoku",
  });
  assert.throws(() => parseProblemRef("   "));
});

test("resolveLanguage and formatFileName", () => {
  assert.equal(resolveLanguage("c++").langSlug, "cpp");
  assert.equal(resolveLanguage("go").langSlug, "golang");
  assert.equal(resolveLanguage("py").langSlug, "python3");
  assert.equal(resolveLanguage("rs").extension, "rs");
  assert.throws(() => resolveLanguage("brainfuck"));

  assert.equal(
    formatFileName({ frontendId: "1", title: "Two Sum", titleSlug: "two-sum", extension: "cpp", naming: "id-snake" }),
    "1.two_sum.cpp"
  );
  assert.equal(
    formatFileName({ frontendId: "238", title: "Product of Array Except Self", titleSlug: "product-of-array-except-self", extension: "go", naming: "id-kebab" }),
    "238.product-of-array-except-self.go"
  );
  assert.equal(
    formatFileName({ frontendId: "1", title: "Two Sum", extension: "java", naming: "title" }),
    "TwoSum.java"
  );
  assert.equal(
    formatFileName({ frontendId: "1", title: "Two Sum", extension: "ts", naming: "camel" }),
    "twoSum.ts"
  );
});

test("htmlToTerminalText and extractExpectedOutputs", () => {
  assert.equal(decodeHtmlEntities("2 &lt;= n &le; 10 &amp; &quot;ok&quot;"), '2 <= n <= 10 & "ok"');
  const rendered = htmlToTerminalText(SAMPLE_TWO_SUM.content, { color: false });
  assert.match(rendered, /10\^4/);
  assert.match(rendered, /• `2 <= nums\.length <= 10\^4`/);
  assert.deepEqual(extractExpectedOutputs(SAMPLE_TWO_SUM.content), ["[0,1]"]);
});

test("parseExampleTestCases groups lines by param count", () => {
  const cases = parseExampleTestCases("[2,7,11,15]\n9\n[3,2,4]\n6", 2);
  assert.deepEqual(cases, [
    ["[2,7,11,15]", "9"],
    ["[3,2,4]", "6"],
  ]);
});

test("buildSolutionFile generates runnable harnesses across languages", () => {
  const cpp = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("cpp") });
  assert.match(cpp, /#include "lc_utils\.h"/);
  assert.match(cpp, /vector<int> nums = \{2, 7, 11, 15\};/);
  assert.match(cpp, /print\(sol\.twoSum\(nums, target\)\);/);

  const go = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("go") });
  assert.match(go, /package main/);
  assert.match(go, /twoSum\(\[\]int\{2, 7, 11, 15\}, 9\)/);

  const py = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("py") });
  assert.match(py, /sol\.twoSum\(\[2,7,11,15\], 9\)/);

  const rs = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("rs") });
  assert.match(rs, /Solution::two_sum\(vec!\[2, 7, 11, 15\], 9\)/);

  const raw = buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("cpp"), raw: true });
  assert.doesNotMatch(raw, /int main\(\)/);
});

test("runSolutionFile compiles and executes generated C++ & JS solutions without leaving a.out", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lc-test-run-"));
  try {
    // JS execution test
    const jsPath = path.join(tmpDir, "1.two_sum.js");
    fs.writeFileSync(
      jsPath,
      buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("js") })
    );
    const jsRes = runSolutionFile(jsPath);
    assert.equal(jsRes.ok, true);

    // C++ compilation + execution test (uses generated lc_utils.h)
    fs.writeFileSync(path.join(tmpDir, "lc_utils.h"), LC_UTILS_H);
    const cppPath = path.join(tmpDir, "1.two_sum.cpp");
    fs.writeFileSync(
      cppPath,
      buildSolutionFile({ question: SAMPLE_TWO_SUM, langInfo: resolveLanguage("cpp") })
    );
    const cppRes = runSolutionFile(cppPath);
    assert.equal(cppRes.ok, true);
    assert.equal(fs.existsSync(path.join(tmpDir, "a.out")), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("store config, cache, and progress isolated via LC_HOME", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "lc-home-"));
  const prev = process.env.LC_HOME;
  process.env.LC_HOME = tmpHome;

  try {
    const def = loadConfig();
    assert.equal(def.defaultLang, "cpp");

    saveConfig({ ...def, defaultLang: "go" });
    assert.equal(loadConfig().defaultLang, "go");

    resetConfig();
    assert.equal(loadConfig().defaultLang, "cpp");

    saveProblemCache([{ frontendQuestionId: "1", title: "Two Sum", titleSlug: "two-sum", difficulty: "Easy" }]);
    assert.equal(loadProblemCache().total, 1);

    markProgress({ frontendId: "1", titleSlug: "two-sum", title: "Two Sum", difficulty: "Easy", status: "solved", note: "hashmap O(n)" });
    const progress = loadProgress();
    assert.equal(progress.items["1"].status, "solved");
    assert.equal(progress.items["1"].note, "hashmap O(n)");
  } finally {
    if (prev === undefined) delete process.env.LC_HOME;
    else process.env.LC_HOME = prev;
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("LeetCodeClient handles mocked API responses and errors", async () => {
  const okClient = new LeetCodeClient({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        data: {
          activeDailyCodingChallengeQuestion: {
            date: "2026-12-25",
            question: { questionFrontendId: "1", title: "Two Sum", titleSlug: "two-sum", difficulty: "Easy" },
          },
        },
      }),
    }),
  });

  const daily = await okClient.fetchDaily();
  assert.equal(daily.question.titleSlug, "two-sum");

  const errClient = new LeetCodeClient({
    fetchImpl: async () => ({ ok: false, status: 503, statusText: "Service Unavailable" }),
  });
  await assert.rejects(() => errClient.fetchDaily(), /HTTP 503/);
});
