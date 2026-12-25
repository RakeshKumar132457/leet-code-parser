import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { DEFAULT_ENDPOINT, LeetCodeClient, parseProblemRef } from "../src/client.js";
import { colorDifficulty, createPalette, renderBar } from "../src/format.js";
import { decodeHtmlEntities, extractExpectedOutputs, htmlToTerminalText } from "../src/htmlToText.js";
import { formatFileName, resolveLanguage, supportedLanguagesList } from "../src/languages.js";
import {
  getDailyCodingChallenge,
  getProblemsPage,
  getQuestionDetails,
  getUserStats,
} from "../src/queries.js";
import {
  DEFAULT_CONFIG,
  expandTilde,
  getStorePaths,
  loadConfig,
  loadProblemCache,
  loadProgress,
  markProgress,
  resetConfig,
  saveConfig,
  saveProblemCache,
  saveProgress,
} from "../src/store.js";

test("queries builders produce valid GraphQL payloads and variables", () => {
  const daily = getDailyCodingChallenge();
  assert.match(daily.query, /activeDailyCodingChallengeQuestion/);

  const detail = getQuestionDetails("two-sum");
  assert.match(detail.query, /question\(titleSlug: \$titleSlug\)/);
  assert.deepEqual(detail.variables, { titleSlug: "two-sum" });

  const defaultPage = getProblemsPage();
  assert.deepEqual(defaultPage.variables, { categorySlug: "", limit: 100, skip: 0, filters: {} });

  const customPage = getProblemsPage(50, 200, { difficulty: "HARD" });
  assert.deepEqual(customPage.variables, {
    categorySlug: "",
    limit: 50,
    skip: 200,
    filters: { difficulty: "HARD" },
  });

  const stats = getUserStats("rakesh");
  assert.match(stats.query, /matchedUser/);
  assert.deepEqual(stats.variables, { username: "rakesh" });
});

test("parseProblemRef handles numbers, slugs, URLs, and invalid input", () => {
  assert.deepEqual(parseProblemRef("1"), { kind: "id", value: "1" });
  assert.deepEqual(parseProblemRef("0042"), { kind: "id", value: "42" });
  assert.deepEqual(parseProblemRef("two-sum"), { kind: "slug", value: "two-sum" });
  assert.deepEqual(parseProblemRef("  /Two Sum/  "), { kind: "slug", value: "two-sum" });
  assert.deepEqual(parseProblemRef("https://leetcode.com/problems/Valid-Sudoku/description/"), {
    kind: "slug",
    value: "valid-sudoku",
  });
  assert.throws(() => parseProblemRef(""), /required/);
  assert.throws(() => parseProblemRef("   "), /required/);
});

test("LeetCodeClient handles GraphQL success, pagination, lookups, user stats, and errors", async () => {
  assert.equal(new LeetCodeClient().endpoint, DEFAULT_ENDPOINT);

  // HTTP error
  const httpErrClient = new LeetCodeClient({
    fetchImpl: async () => ({ ok: false, status: 503, statusText: "Service Unavailable" }),
  });
  await assert.rejects(() => httpErrClient.fetchDaily(), /HTTP 503/);

  // GraphQL errors array
  const gqlErrClient = new LeetCodeClient({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ errors: [{ message: "rate limited" }, { message: "retry later" }] }),
    }),
  });
  await assert.rejects(() => gqlErrClient.fetchQuestion("two-sum"), /rate limited; retry later/);

  // Missing fields in responses
  const emptyClient = new LeetCodeClient({
    fetchImpl: async () => ({ ok: true, json: async () => ({ data: {} }) }),
  });
  await assert.rejects(() => emptyClient.fetchDaily(), /daily challenge/);
  await assert.rejects(() => emptyClient.fetchQuestion("ghost"), /not found/);
  await assert.rejects(() => emptyClient.fetchProblemsPage(), /Unexpected response/);
  await assert.rejects(() => emptyClient.fetchUserStats("nobody"), /not found/);

  // Multi-page syncAllProblems + progress callback + early break
  const pages = [
    {
      total: 2500,
      questions: Array.from({ length: 1000 }, (_, i) => ({
        frontendQuestionId: String(i + 1),
        titleSlug: `p-${i + 1}`,
      })),
    },
    {
      total: 2500,
      questions: [{ frontendQuestionId: "1001", titleSlug: "p-1001" }],
    },
    {
      total: 2500,
      questions: [],
    },
  ];
  let callIndex = 0;
  const syncClient = new LeetCodeClient({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ data: { problemsetQuestionList: pages[callIndex++] } }),
    }),
  });
  const progressCalls = [];
  const all = await syncClient.syncAllProblems((done, total) => progressCalls.push([done, total]));
  assert.equal(all.length, 1001);
  assert.deepEqual(progressCalls, [
    [1000, 2500],
    [1001, 2500],
  ]);

  // fetchDaily, fetchQuestion, lookupSlugByNumber (hit + miss), fetchUserStats
  const richClient = new LeetCodeClient({
    fetchImpl: async (_url, opts) => {
      const payload = JSON.parse(opts.body);
      if (payload.query.includes("questionOfToday")) {
        return {
          ok: true,
          json: async () => ({
            data: {
              activeDailyCodingChallengeQuestion: {
                date: "2026-12-25",
                question: { frontendQuestionId: "1", titleSlug: "two-sum" },
              },
            },
          }),
        };
      }
      if (payload.query.includes("questionData")) {
        return {
          ok: true,
          json: async () => ({
            data: { question: { questionFrontendId: "1", title: "Two Sum", titleSlug: "two-sum" } },
          }),
        };
      }
      if (payload.query.includes("problemsetQuestionList")) {
        return {
          ok: true,
          json: async () => ({
            data: {
              problemsetQuestionList: {
                total: 1,
                questions: [{ frontendQuestionId: "42", titleSlug: "trapping-rain-water" }],
              },
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          data: {
            matchedUser: { username: "rakesh", profile: { ranking: 1234 } },
            allQuestionsCount: [{ difficulty: "All", count: 3500 }],
          },
        }),
      };
    },
  });

  assert.equal((await richClient.fetchDaily()).date, "2026-12-25");
  assert.equal((await richClient.fetchQuestion("two-sum")).title, "Two Sum");
  assert.equal(await richClient.lookupSlugByNumber("42"), "trapping-rain-water");
  assert.equal(await richClient.lookupSlugByNumber("9999"), null);
  const userStats = await richClient.fetchUserStats("rakesh");
  assert.equal(userStats.user.username, "rakesh");
  assert.equal(userStats.totals[0].count, 3500);
});

test("format helpers: createPalette, colorDifficulty, renderBar", () => {
  const plain = createPalette(false);
  assert.equal(plain.bold("hi"), "hi");
  assert.equal(colorDifficulty("Easy", plain), "Easy");
  assert.equal(colorDifficulty("Medium", plain), "Medium");
  assert.equal(colorDifficulty("Hard", plain), "Hard");
  assert.equal(colorDifficulty("", plain), "Unknown");

  const ansi = createPalette(true);
  assert.equal(ansi.bold("hi"), "\x1b[1mhi\x1b[0m");
  assert.match(colorDifficulty("Easy", ansi), /\x1b\[32mEasy\x1b\[0m/);
  assert.match(colorDifficulty("Medium", ansi), /\x1b\[33mMedium\x1b\[0m/);
  assert.match(colorDifficulty("Hard", ansi), /\x1b\[31mHard\x1b\[0m/);

  assert.deepEqual(renderBar(0, 0, 10), { bar: "░░░░░░░░░░", pct: 0 });
  assert.deepEqual(renderBar(5, 10, 10), { bar: "█████░░░░░", pct: 50 });
  assert.deepEqual(renderBar(15, 10, 10), { bar: "██████████", pct: 150 });
});

test("htmlToText decodes entities, renders ANSI and plain output, and extracts expected outputs", () => {
  assert.equal(decodeHtmlEntities(""), "");
  assert.equal(
    decodeHtmlEntities("2 &lt;= n &le; 10 &amp; &quot;ok&quot; &#65; &#x3C; &unknown;"),
    '2 <= n <= 10 & "ok" A < &unknown;'
  );

  const sampleHtml = `<p>Given <code>nums<sub>i</sub></code> and <strong>target</strong>:</p>
<pre><strong>Input:</strong> nums = [2,7], target = 9
<strong>Output:</strong> [0,1]
</pre>
<p><strong>Example 2:</strong><br/>Input: [1]<br/>Output: 42</p>
<ul><li><code>2 &lt;= nums.length &lt;= 10<sup>4</sup></code></li></ul>`;

  assert.equal(htmlToTerminalText(""), "");

  const plain = htmlToTerminalText(sampleHtml, { color: false });
  assert.match(plain, /`nums_i`/);
  assert.match(plain, /10\^4/);
  assert.match(plain, /• `2 <= nums\.length <= 10\^4`/);
  assert.match(plain, /  Input: nums = \[2,7\], target = 9/);

  const colored = htmlToTerminalText(sampleHtml, { color: true });
  assert.match(colored, /\x1b\[1mtarget\x1b\[0m/);
  assert.match(colored, /\x1b\[36mnums_i\x1b\[0m/);

  assert.deepEqual(extractExpectedOutputs(""), []);
  assert.deepEqual(extractExpectedOutputs(sampleHtml), ["[0,1]", "42"]);
});

test("languages resolution and all filename naming styles", () => {
  assert.equal(resolveLanguage("c++").langSlug, "cpp");
  assert.equal(resolveLanguage("cc").langSlug, "cpp");
  assert.equal(resolveLanguage("c").langSlug, "c");
  assert.equal(resolveLanguage("go").langSlug, "golang");
  assert.equal(resolveLanguage("py").langSlug, "python3");
  assert.equal(resolveLanguage("ts").langSlug, "typescript");
  assert.equal(resolveLanguage("node").langSlug, "javascript");
  assert.equal(resolveLanguage("rs").extension, "rs");
  assert.equal(resolveLanguage("java").langSlug, "java");
  assert.throws(() => resolveLanguage("brainfuck"), /Unsupported language/);

  const list = supportedLanguagesList();
  assert.ok(list.includes("cpp (C++)"));
  assert.ok(list.includes("go (Go)"));

  assert.equal(
    formatFileName({ frontendId: "1", title: "Two Sum", titleSlug: "two-sum", extension: "cpp", naming: "id-snake" }),
    "1.two_sum.cpp"
  );
  assert.equal(
    formatFileName({ frontendId: "238", title: "Product of Array", titleSlug: "product-of-array", extension: "go", naming: "id-kebab" }),
    "238.product-of-array.go"
  );
  assert.equal(
    formatFileName({ frontendId: "1", title: "Two Sum", extension: "go", naming: "id-kebab" }),
    "1.two-sum.go"
  );
  assert.equal(
    formatFileName({ frontendId: "1", title: "Two Sum", extension: "py", naming: "snake" }),
    "two_sum.py"
  );
  assert.equal(
    formatFileName({ frontendId: "1", title: "Two Sum", titleSlug: "two-sum", extension: "rs", naming: "kebab" }),
    "two-sum.rs"
  );
  assert.equal(
    formatFileName({ title: "Two Sum", extension: "rs", naming: "kebab" }),
    "two-sum.rs"
  );
  assert.equal(
    formatFileName({ frontendId: "1", title: "Two Sum", extension: "java", naming: "title" }),
    "TwoSum.java"
  );
  assert.equal(
    formatFileName({ frontendId: "1", title: "Two Sum", extension: "ts", naming: "camel" }),
    "twoSum.ts"
  );
  assert.equal(formatFileName({ extension: "cpp" }), "solution.cpp");
  assert.throws(() => formatFileName({ title: "Two Sum", extension: "cpp", naming: "screaming" }), /Unknown naming/);
});

test("store config, cache, progress, XDG paths, and expandTilde", () => {
  assert.equal(expandTilde(""), ".");
  assert.equal(expandTilde("~"), os.homedir());
  assert.equal(expandTilde("~/leetcode"), path.join(os.homedir(), "leetcode"));
  assert.equal(expandTilde("/tmp/abc"), "/tmp/abc");

  const prevHome = process.env.LC_HOME;
  const prevXdgConfig = process.env.XDG_CONFIG_HOME;
  const prevXdgCache = process.env.XDG_CACHE_HOME;
  const prevXdgData = process.env.XDG_DATA_HOME;
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "lc-store-test-"));

  try {
    // Test XDG paths when LC_HOME is unset
    delete process.env.LC_HOME;
    process.env.XDG_CONFIG_HOME = "/tmp/xdg-cfg";
    process.env.XDG_CACHE_HOME = "/tmp/xdg-cache";
    process.env.XDG_DATA_HOME = "/tmp/xdg-data";
    const xdgPaths = getStorePaths();
    assert.equal(xdgPaths.configFile, "/tmp/xdg-cfg/leet-code-parser/config.json");
    assert.equal(xdgPaths.cacheFile, "/tmp/xdg-cache/leet-code-parser/problems.json");
    assert.equal(xdgPaths.progressFile, "/tmp/xdg-data/leet-code-parser/progress.json");

    // Isolate remaining store operations under LC_HOME
    process.env.LC_HOME = tmpHome;

    assert.deepEqual(loadConfig(), DEFAULT_CONFIG);
    saveConfig({ ...DEFAULT_CONFIG, defaultLang: "go" });
    assert.equal(loadConfig().defaultLang, "go");
    resetConfig();
    assert.equal(loadConfig().defaultLang, "cpp");

    // Cache missing & corrupt
    assert.equal(loadProblemCache(), null);
    fs.writeFileSync(getStorePaths().cacheFile, "{not json", "utf8");
    assert.equal(loadProblemCache(), null);

    const savedCache = saveProblemCache([
      { frontendQuestionId: "1", title: "Two Sum", titleSlug: "two-sum", difficulty: "Easy" },
    ]);
    assert.equal(savedCache.total, 1);
    assert.equal(loadProblemCache().total, 1);

    // Progress CRUD + note preservation + invalid status
    assert.deepEqual(loadProgress(), { items: {} });
    saveProgress({ items: {} });
    const first = markProgress({
      frontendId: "1",
      titleSlug: "two-sum",
      title: "Two Sum",
      difficulty: "Easy",
      status: "revisit",
      note: "hashmap O(n)",
    });
    assert.equal(first.status, "revisit");
    assert.equal(first.note, "hashmap O(n)");

    // Update status without passing note -> preserves existing note
    const second = markProgress({ frontendId: "1", titleSlug: "two-sum", status: "solved" });
    assert.equal(second.status, "solved");
    assert.equal(second.note, "hashmap O(n)");

    // Slug-only fallback when frontendId missing
    const third = markProgress({ titleSlug: "custom-slug", status: "todo" });
    assert.equal(third.title, "custom-slug");
    assert.equal(third.difficulty, "Unknown");

    assert.throws(
      () => markProgress({ frontendId: "1", status: "abandoned" }),
      /Invalid status/
    );
  } finally {
    if (prevHome === undefined) delete process.env.LC_HOME;
    else process.env.LC_HOME = prevHome;
    if (prevXdgConfig === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = prevXdgConfig;
    if (prevXdgCache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = prevXdgCache;
    if (prevXdgData === undefined) delete process.env.XDG_DATA_HOME;
    else process.env.XDG_DATA_HOME = prevXdgData;
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});
