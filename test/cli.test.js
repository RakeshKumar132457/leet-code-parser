import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { runCli, VERSION } from "../src/cli.js";

const SAMPLE_QUESTIONS = {
  "two-sum": {
    questionFrontendId: "1",
    title: "Two Sum",
    titleSlug: "two-sum",
    difficulty: "Easy",
    isPaidOnly: false,
    topicTags: [
      { name: "Array", slug: "array" },
      { name: "Hash Table", slug: "hash-table" },
    ],
    content: "<p>Find two numbers.</p><pre>Output: [0,1]</pre>",
    hints: ["Try a <code>hash map</code>."],
    exampleTestcases: "[2,7,11,15]\n9",
    metaData: JSON.stringify({
      name: "twoSum",
      params: [
        { name: "nums", type: "integer[]" },
        { name: "target", type: "integer" },
      ],
      return: { type: "integer[]" },
    }),
    codeSnippets: [
      { langSlug: "cpp", code: "class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) { return {0,1}; }\n};" },
      { langSlug: "golang", code: "func twoSum(nums []int, target int) []int { return []int{0,1} }" },
    ],
  },
  "premium-only": {
    questionFrontendId: "156",
    title: "Binary Tree Upside Down",
    titleSlug: "premium-only",
    difficulty: "Medium",
    isPaidOnly: true,
    topicTags: [{ name: "Tree", slug: "tree" }],
    content: null,
    hints: [],
    exampleTestcases: "",
    metaData: null,
    codeSnippets: [],
  },
};

const SAMPLE_INDEX = [
  {
    frontendQuestionId: "1",
    title: "Two Sum",
    titleSlug: "two-sum",
    difficulty: "Easy",
    paidOnly: false,
    acRate: 53.2,
    topicTags: [{ name: "Array", slug: "array" }, { name: "Hash Table", slug: "hash-table" }],
  },
  {
    frontendQuestionId: "42",
    title: "Trapping Rain Water",
    titleSlug: "trapping-rain-water",
    difficulty: "Hard",
    paidOnly: false,
    acRate: 62.5,
    topicTags: [{ name: "Two Pointers", slug: "two-pointers" }],
  },
  {
    frontendQuestionId: "156",
    title: "Binary Tree Upside Down",
    titleSlug: "premium-only",
    difficulty: "Medium",
    paidOnly: true,
    acRate: 60.0,
    topicTags: [{ name: "Tree", slug: "tree" }],
  },
];

function createMockClient({ failQuestion = false } = {}) {
  return {
    async fetchDaily() {
      return { date: "2026-12-25", question: { titleSlug: "two-sum" } };
    },
    async fetchQuestion(slug) {
      if (failQuestion || !SAMPLE_QUESTIONS[slug]) {
        throw new Error(`Problem "${slug}" not found on LeetCode.`);
      }
      return SAMPLE_QUESTIONS[slug];
    },
    async lookupSlugByNumber(num) {
      const hit = SAMPLE_INDEX.find((q) => q.frontendQuestionId === String(num));
      return hit ? hit.titleSlug : null;
    },
    async syncAllProblems(onProgress) {
      if (onProgress) onProgress(SAMPLE_INDEX.length, SAMPLE_INDEX.length);
      return SAMPLE_INDEX;
    },
    async fetchUserStats(username) {
      return {
        user: {
          username,
          profile: { ranking: 9999 },
          submitStats: {
            acSubmissionNum: [
              { difficulty: "All", count: 150 },
              { difficulty: "Easy", count: 80 },
              { difficulty: "Medium", count: 55 },
              { difficulty: "Hard", count: 15 },
            ],
          },
        },
        totals: [
          { difficulty: "All", count: 3000 },
          { difficulty: "Easy", count: 800 },
          { difficulty: "Medium", count: 1600 },
          { difficulty: "Hard", count: 600 },
        ],
      };
    },
  };
}

async function execCli(args, { client = createMockClient(), runner, isTTY = false } = {}) {
  let out = "";
  let err = "";
  const stdout = { isTTY, write: (chunk) => { out += chunk; } };
  const stderr = { isTTY: false, write: (chunk) => { err += chunk; } };
  const code = await runCli(args, { client, stdout, stderr, useColor: false, runner });
  return { code, out, err };
}

test("CLI help, version, and unknown command handling", async () => {
  for (const args of [[], ["help"], ["-h"], ["--help"]]) {
    const res = await execCli(args);
    assert.equal(res.code, 0);
    assert.match(res.out, /leet-code-parser \(lc\)/);
  }

  for (const flag of ["version", "-v", "--version"]) {
    const res = await execCli([flag]);
    assert.equal(res.code, 0);
    assert.equal(res.out.trim(), `leet-code-parser v${VERSION}`);
  }

  const bad = await execCli(["does-not-exist"]);
  assert.equal(bad.code, 1);
  assert.match(bad.err, /Unknown command "does-not-exist"/);
});

test("CLI end-to-end workflow: config, daily, get, show, sync, search, random, mark, status, user, run", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lc-cli-test-"));
  const homeDir = path.join(tmpRoot, "home");
  const workDir = path.join(tmpRoot, "solutions");
  const prevHome = process.env.LC_HOME;
  process.env.LC_HOME = homeDir;

  try {
    // 1. config get / set / error / reset
    let res = await execCli(["config"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /"defaultLang": "cpp"/);

    res = await execCli(["config", "set", "defaultLang", "go"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /Saved: defaultLang = go/);

    res = await execCli(["config", "set", "naming", "id-kebab"]);
    assert.equal(res.code, 0);

    res = await execCli(["config", "set", "badKey", "1"]);
    assert.equal(res.code, 1);
    assert.match(res.err, /Unknown config key/);

    res = await execCli(["config", "set"]);
    assert.equal(res.code, 1);
    assert.match(res.err, /Usage: lc config set/);

    res = await execCli(["config", "reset"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /"defaultLang": "cpp"/);

    // 2. daily (multi-lang comma list + --show) & skip existing & --force & legacy --daily
    res = await execCli(["daily", "--lang", "cpp,go", "--dir", workDir, "--show"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /#1\. Two Sum/);
    assert.match(res.out, /Find two numbers/);
    assert.ok(fs.existsSync(path.join(workDir, "lc_utils.h")));
    assert.ok(fs.existsSync(path.join(workDir, "1.two_sum.cpp")));
    assert.ok(fs.existsSync(path.join(workDir, "1.two_sum.go")));

    // Second run skips without --force
    res = await execCli(["--daily", "--dir", workDir]);
    assert.equal(res.code, 0);
    assert.match(res.out, /Skipped/);

    // --force overwrites
    res = await execCli(["get", "1", "--dir", workDir, "--force", "--raw"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /Created:/);

    // get missing arg, unknown ID, premium problem
    assert.equal((await execCli(["get"])).code, 1);
    res = await execCli(["get", "99999", "--dir", workDir]);
    assert.equal(res.code, 1);
    assert.match(res.err, /Could not find LeetCode problem #99999/);

    res = await execCli(["get", "premium-only", "--dir", workDir]);
    assert.equal(res.code, 1);
    assert.match(res.err, /Premium problem/);

    // 3. show (daily + hints, premium fallback, missing arg)
    res = await execCli(["show", "daily", "--hints"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /Hints:/);
    assert.match(res.out, /hash map/);

    res = await execCli(["show", "premium-only"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /unavailable/);

    assert.equal((await execCli(["show"])).code, 1);

    // 4. search auto-syncs when no cache exists, then sync explicitly (TTY path)
    res = await execCli(["search", "two", "--difficulty", "easy", "--tag", "array"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /No local cache found/);
    assert.match(res.out, /Two Sum/);

    res = await execCli(["sync"], { isTTY: true });
    assert.equal(res.code, 0);
    assert.match(res.out, /Cached 3 problems/);

    // search filters: paid hidden by default, shown with --paid, no matches
    res = await execCli(["search", "upside"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /No matching problems/);

    res = await execCli(["search", "upside", "--paid"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /Binary Tree Upside Down/);

    // 5. status empty -> mark (API lookup before cache, cache hit, offline fallback, missing arg) -> status populated & filtered
    res = await execCli(["status"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /No tracked problems yet/);

    assert.equal((await execCli(["mark"])).code, 1);

    // Remove cache briefly to exercise API fallback in mark
    fs.rmSync(path.join(homeDir, "problems.json"), { force: true });
    res = await execCli(["mark", "1", "solved", "--note", "hashmap O(n)"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /Two Sum -> solved \(hashmap O\(n\)\)/);

    // Re-sync cache for remaining mark/search/random tests
    assert.equal((await execCli(["sync"])).code, 0);

    res = await execCli(["mark", "42", "revisit"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /Trapping Rain Water -> revisit/);

    // Cache miss -> API lookup succeeds for mark
    res = await execCli(["mark", "two-sum", "solved"], {
      client: createMockClient(),
    });
    assert.equal(res.code, 0);

    // Offline fallback when problem is not in cache and API fails
    res = await execCli(["mark", "999", "todo"], {
      client: createMockClient({ failQuestion: true }),
    });
    assert.equal(res.code, 0);
    assert.match(res.out, /#999 999 -> todo/);

    res = await execCli(["list"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /1 solved · 1 revisit · 1 todo/);
    assert.match(res.out, /Easy: 1/);

    res = await execCli(["status", "--filter", "revisit"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /Trapping Rain Water/);
    assert.doesNotMatch(res.out, /Two Sum/);

    // search now displays solved/revisit badges
    res = await execCli(["search"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /✓/);
    assert.match(res.out, /↻/);

    // 6. random (unsolved filter, --get scaffold, empty pool error)
    res = await execCli(["random", "--unsolved", "--difficulty", "hard", "--tag", "two-pointers"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /Trapping Rain Water/);

    res = await execCli(["random", "--difficulty", "easy", "--get", "--dir", path.join(workDir, "rand")]);
    assert.equal(res.code, 0);
    assert.ok(fs.existsSync(path.join(workDir, "rand", "1.two_sum.cpp")));

    res = await execCli(["random", "--difficulty", "easy", "--unsolved"]);
    assert.equal(res.code, 1);
    assert.match(res.err, /No problems matched/);

    // 7. user stats
    assert.equal((await execCli(["user"])).code, 1);
    res = await execCli(["user", "rakesh"]);
    assert.equal(res.code, 0);
    assert.match(res.out, /rakesh/);
    assert.match(res.out, /Rank #9999/);
    assert.match(res.out, /150 \/ 3000/);

    // 8. run (mocked success + failure + missing arg)
    assert.equal((await execCli(["run"])).code, 1);
    res = await execCli(["run", "demo.cpp"], {
      runner: () => ({ ok: true, stage: "run", exitCode: 0, elapsedMs: 12 }),
    });
    assert.equal(res.code, 0);
    assert.match(res.out, /Finished in 12ms/);

    res = await execCli(["run", "broken.cpp"], {
      runner: () => ({ ok: false, stage: "compile", exitCode: 2, elapsedMs: 0 }),
    });
    assert.equal(res.code, 2);
    assert.match(res.err, /Failed at compile stage/);
  } finally {
    if (prevHome === undefined) delete process.env.LC_HOME;
    else process.env.LC_HOME = prevHome;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("bin/index.js executable runs cleanly via node and propagates non-zero exit codes", () => {
  const binPath = path.resolve("bin/index.js");
  const out = execFileSync(process.execPath, [binPath, "version"], { encoding: "utf8" });
  assert.equal(out.trim(), `leet-code-parser v${VERSION}`);

  assert.throws(
    () => execFileSync(process.execPath, [binPath, "nonexistent-cmd"], { stdio: "pipe" }),
    (err) => err.status === 1
  );
});
