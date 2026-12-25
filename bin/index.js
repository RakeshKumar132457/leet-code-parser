#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { LeetCodeClient, parseProblemRef } from "../src/client.js";
import { htmlToTerminalText } from "../src/htmlToText.js";
import { formatFileName, resolveLanguage, supportedLanguagesList } from "../src/languages.js";
import { runSolutionFile } from "../src/runner.js";
import { buildSolutionFile, LC_UTILS_H } from "../src/scaffold.js";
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
} from "../src/store.js";

const VERSION = "2.0.0";
const USE_COLOR = process.stdout.isTTY && !process.env.NO_COLOR;

const c = {
  bold: (s) => (USE_COLOR ? `\x1b[1m${s}\x1b[0m` : s),
  dim: (s) => (USE_COLOR ? `\x1b[2m${s}\x1b[0m` : s),
  green: (s) => (USE_COLOR ? `\x1b[32m${s}\x1b[0m` : s),
  yellow: (s) => (USE_COLOR ? `\x1b[33m${s}\x1b[0m` : s),
  red: (s) => (USE_COLOR ? `\x1b[31m${s}\x1b[0m` : s),
  cyan: (s) => (USE_COLOR ? `\x1b[36m${s}\x1b[0m` : s),
};

function colorDifficulty(diff) {
  switch (String(diff || "").toLowerCase()) {
    case "easy":
      return c.green(diff);
    case "medium":
      return c.yellow(diff);
    case "hard":
      return c.red(diff);
    default:
      return diff || "Unknown";
  }
}

function printHelp() {
  console.log(`${c.bold(`leet-code-parser (lc) v${VERSION}`)} — Local LeetCode CLI companion

${c.bold("Usage:")}
  lc <command> [arguments] [flags]

${c.bold("Problem Commands:")}
  daily  [--lang cpp] [--dir .] [--show] [--raw] [--force]
         Fetch today's Daily Challenge & generate a runnable local solution file.
  get    <id|slug|url> [--lang cpp] [--dir .] [--show] [--raw] [--force]
         Fetch any problem by number (e.g. 1), slug (two-sum), or full URL.
  show   <daily|id|slug|url> [--hints]
         Read the formatted problem statement, examples & constraints in terminal.
  run    <file>
         Compile & run a local solution in a temp dir (no leftover a.out) with timing.

${c.bold("Discovery & Cache:")}
  sync   Download & cache the full LeetCode problem index locally for instant lookup.
  search <query> [--difficulty easy|medium|hard] [--tag <slug>] [--limit 15]
         Search cached problems offline by keyword, difficulty, or topic tag.
  random [--difficulty easy|medium|hard] [--tag <slug>] [--unsolved] [--get] [--lang cpp]
         Pick a random free problem (and optionally scaffold it with --get).

${c.bold("Progress & Profile:")}
  mark   <id|slug> [solved|revisit|todo] [--note "..."]
         Track solved/revisit status and quick approach notes locally.
  status [--filter solved|revisit|todo]
         Display local solve stats, difficulty breakdown, and tracked problems.
  user   <username>
         Fetch any public LeetCode user's solve statistics.

${c.bold("Settings:")}
  config [get|set <key> <value>|reset]
         Configure defaultLang, defaultDir, or naming (id-snake, id-kebab, snake, camel, title).

${c.bold("Supported Languages:")}
  ${supportedLanguagesList().join(", ")}

${c.bold("Examples:")}
  lc config set defaultLang cpp
  lc config set defaultDir ~/leetcode
  lc daily --show
  lc get 1 --lang go
  lc run ~/leetcode/1.two_sum.cpp
  lc mark 1 solved --note "hashmap O(n)"
`);
}

async function resolveSlug(client, input) {
  if (String(input).trim().toLowerCase() === "daily") {
    const daily = await client.fetchDaily();
    return daily.question.titleSlug;
  }

  const ref = parseProblemRef(input);
  if (ref.kind === "slug") return ref.value;

  // Check local cache first for instant ID -> slug resolution
  const cache = loadProblemCache();
  if (cache) {
    const hit = cache.questions.find(
      (q) => String(q.frontendQuestionId) === ref.value
    );
    if (hit) return hit.titleSlug;
  }

  const slug = await client.lookupSlugByNumber(ref.value);
  if (!slug) {
    throw new Error(`Could not find LeetCode problem #${ref.value}. Try running "lc sync".`);
  }
  return slug;
}

function printQuestionSummary(q, dateStr) {
  const tags = (q.topicTags || []).map((t) => t.name).join(", ");
  const datePart = dateStr ? ` ${c.dim(`(${dateStr})`)}` : "";
  console.log(
    `${c.bold(`#${q.questionFrontendId}. ${q.title}`)}  [${colorDifficulty(q.difficulty)}]${datePart}`
  );
  console.log(c.cyan(`https://leetcode.com/problems/${q.titleSlug}/`));
  if (tags) console.log(c.dim(`Topics: ${tags}`));
}

function writeScaffold({ question, langInputs, outDir, naming, raw, force }) {
  const absDir = path.resolve(expandTilde(outDir));
  fs.mkdirSync(absDir, { recursive: true });

  const created = [];
  let wroteCppUtils = false;

  for (const langStr of langInputs) {
    const langInfo = resolveLanguage(langStr);
    const fileName = formatFileName({
      frontendId: question.questionFrontendId,
      title: question.title,
      titleSlug: question.titleSlug,
      extension: langInfo.extension,
      naming,
    });
    const dest = path.join(absDir, fileName);

    if (fs.existsSync(dest) && !force) {
      console.log(`${c.yellow("Skipped (already exists; pass --force to overwrite):")} ${dest}`);
      continue;
    }

    if (langInfo.langSlug === "cpp" && !raw) {
      const utilsPath = path.join(absDir, "lc_utils.h");
      if (!fs.existsSync(utilsPath)) {
        fs.writeFileSync(utilsPath, LC_UTILS_H, "utf8");
        wroteCppUtils = true;
      }
    }

    const content = buildSolutionFile({ question, langInfo, raw });
    fs.writeFileSync(dest, content, "utf8");
    created.push(dest);
  }

  if (wroteCppUtils) {
    console.log(`${c.dim("Scaffolded helper header:")} ${path.join(absDir, "lc_utils.h")}`);
  }
  for (const file of created) {
    console.log(`${c.green("Created:")} ${file}`);
  }
  if (created.length > 0) {
    console.log(c.dim(`Run locally with: lc run ${created[0]}`));
  }
}

async function cmdDailyOrGet(client, mode, rawArgs) {
  const cfg = loadConfig();
  const { values, positionals } = parseArgs({
    args: rawArgs,
    allowPositionals: true,
    options: {
      lang: { type: "string", short: "l", multiple: true },
      dir: { type: "string", short: "d" },
      naming: { type: "string", short: "n" },
      show: { type: "boolean", short: "s", default: false },
      raw: { type: "boolean", default: false },
      force: { type: "boolean", short: "f", default: false },
    },
  });

  let slug;
  let dateStr = "";
  if (mode === "daily") {
    const daily = await client.fetchDaily();
    slug = daily.question.titleSlug;
    dateStr = daily.date;
  } else {
    if (positionals.length < 1) {
      throw new Error("Usage: lc get <id|slug|url> [--lang cpp] [--dir .] [--show] [--force]");
    }
    slug = await resolveSlug(client, positionals[0]);
  }

  const question = await client.fetchQuestion(slug);
  if (question.isPaidOnly && (!question.codeSnippets || question.codeSnippets.length === 0)) {
    throw new Error(`#${question.questionFrontendId} "${question.title}" is a LeetCode Premium problem.`);
  }

  printQuestionSummary(question, dateStr);
  if (values.show) {
    console.log("\n" + htmlToTerminalText(question.content, { color: USE_COLOR }) + "\n");
  }

  const langs = values.lang?.length ? values.lang : [cfg.defaultLang];
  writeScaffold({
    question,
    langInputs: langs,
    outDir: values.dir || cfg.defaultDir,
    naming: values.naming || cfg.naming,
    raw: values.raw,
    force: values.force,
  });
}

async function cmdShow(client, rawArgs) {
  const { values, positionals } = parseArgs({
    args: rawArgs,
    allowPositionals: true,
    options: {
      hints: { type: "boolean", default: false },
    },
  });

  if (positionals.length < 1) {
    throw new Error("Usage: lc show <daily|id|slug|url> [--hints]");
  }

  const slug = await resolveSlug(client, positionals[0]);
  const question = await client.fetchQuestion(slug);

  printQuestionSummary(question);
  console.log("");
  if (question.content) {
    console.log(htmlToTerminalText(question.content, { color: USE_COLOR }));
  } else {
    console.log(c.yellow("Problem statement unavailable (likely a Premium problem)."));
  }

  if (values.hints && question.hints?.length) {
    console.log(`\n${c.bold("Hints:")}`);
    question.hints.forEach((h, i) => {
      console.log(`  ${i + 1}. ${htmlToTerminalText(h, { color: USE_COLOR })}`);
    });
  }
}

function cmdRun(rawArgs) {
  if (rawArgs.length < 1) {
    throw new Error("Usage: lc run <solution-file>");
  }
  const result = runSolutionFile(rawArgs[0]);
  if (!result.ok) {
    console.error(
      c.red(`\n✗ Failed at ${result.stage} stage (exit code ${result.exitCode})`)
    );
    process.exitCode = result.exitCode || 1;
    return;
  }
  console.log(c.green(`\n✓ Finished in ${result.elapsedMs}ms`));
}

async function cmdSync(client) {
  process.stdout.write("Syncing LeetCode problem index");
  const questions = await client.syncAllProblems((done, total) => {
    process.stdout.write(`\rSyncing LeetCode problem index... ${done}/${total}`);
  });
  const saved = saveProblemCache(questions);
  const { cacheFile } = getStorePaths();
  console.log(`\n${c.green(`Cached ${saved.total} problems`)} -> ${cacheFile}`);
}

async function ensureCache(client) {
  let cache = loadProblemCache();
  if (!cache) {
    console.log(c.dim("No local cache found — syncing problem index once..."));
    const questions = await client.syncAllProblems();
    cache = saveProblemCache(questions);
  }
  return cache.questions;
}

async function cmdSearch(client, rawArgs) {
  const { values, positionals } = parseArgs({
    args: rawArgs,
    allowPositionals: true,
    options: {
      difficulty: { type: "string", short: "d" },
      tag: { type: "string", short: "t" },
      limit: { type: "string", short: "n", default: "15" },
      paid: { type: "boolean", default: false },
    },
  });

  const query = positionals.join(" ").trim().toLowerCase();
  const limit = Math.max(1, parseInt(values.limit, 10) || 15);
  const diffFilter = values.difficulty?.toLowerCase();
  const tagFilter = values.tag?.toLowerCase();

  const all = await ensureCache(client);
  const progress = loadProgress().items;

  const matches = all.filter((q) => {
    if (!values.paid && q.paidOnly) return false;
    if (diffFilter && q.difficulty.toLowerCase() !== diffFilter) return false;
    if (tagFilter) {
      const hasTag = (q.topicTags || []).some(
        (t) => t.slug.toLowerCase() === tagFilter || t.name.toLowerCase().includes(tagFilter)
      );
      if (!hasTag) return false;
    }
    if (query) {
      const hay = `${q.frontendQuestionId} ${q.title} ${q.titleSlug}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  if (matches.length === 0) {
    console.log("No matching problems found.");
    return;
  }

  console.log(c.dim(`Showing ${Math.min(limit, matches.length)} of ${matches.length} matches:\n`));
  for (const q of matches.slice(0, limit)) {
    const p = progress[String(q.frontendQuestionId)];
    const badge = p?.status === "solved" ? c.green("✓") : p?.status === "revisit" ? c.yellow("↻") : " ";
    const idCol = String(q.frontendQuestionId).padStart(4);
    const rate = q.acRate ? `${q.acRate.toFixed(1)}%` : "—";
    console.log(
      ` ${badge} ${c.bold(idCol)}  ${q.title.padEnd(42).slice(0, 42)}  ${colorDifficulty(q.difficulty.padEnd(6))}  ${c.dim(rate.padStart(6))}  ${c.dim(q.titleSlug)}`
    );
  }
}

async function cmdRandom(client, rawArgs) {
  const { values } = parseArgs({
    args: rawArgs,
    allowPositionals: true,
    options: {
      difficulty: { type: "string", short: "d" },
      tag: { type: "string", short: "t" },
      unsolved: { type: "boolean", short: "u", default: false },
      get: { type: "boolean", short: "g", default: false },
      lang: { type: "string", short: "l", multiple: true },
      dir: { type: "string", short: "o" },
    },
  });

  const all = await ensureCache(client);
  const progress = loadProgress().items;
  const diffFilter = values.difficulty?.toLowerCase();
  const tagFilter = values.tag?.toLowerCase();

  const pool = all.filter((q) => {
    if (q.paidOnly) return false;
    if (diffFilter && q.difficulty.toLowerCase() !== diffFilter) return false;
    if (tagFilter) {
      const hasTag = (q.topicTags || []).some(
        (t) => t.slug.toLowerCase() === tagFilter || t.name.toLowerCase().includes(tagFilter)
      );
      if (!hasTag) return false;
    }
    if (values.unsolved && progress[String(q.frontendQuestionId)]?.status === "solved") {
      return false;
    }
    return true;
  });

  if (pool.length === 0) {
    throw new Error("No problems matched your random filters.");
  }

  const pick = pool[Math.floor(Math.random() * pool.length)];
  printQuestionSummary({
    questionFrontendId: pick.frontendQuestionId,
    title: pick.title,
    titleSlug: pick.titleSlug,
    difficulty: pick.difficulty,
    topicTags: pick.topicTags,
  });

  if (values.get) {
    const cfg = loadConfig();
    const full = await client.fetchQuestion(pick.titleSlug);
    writeScaffold({
      question: full,
      langInputs: values.lang?.length ? values.lang : [cfg.defaultLang],
      outDir: values.dir || cfg.defaultDir,
      naming: cfg.naming,
      raw: false,
      force: false,
    });
  } else {
    console.log(c.dim(`Scaffold it with: lc get ${pick.frontendQuestionId}`));
  }
}

async function cmdMark(client, rawArgs) {
  const { values, positionals } = parseArgs({
    args: rawArgs,
    allowPositionals: true,
    options: {
      note: { type: "string", short: "m" },
    },
  });

  if (positionals.length < 1) {
    throw new Error('Usage: lc mark <id|slug> [solved|revisit|todo] [--note "..."]');
  }

  const target = positionals[0];
  const status = (positionals[1] || "solved").toLowerCase();

  // Resolve metadata from local cache first, fallback to API if reachable
  let meta = null;
  const ref = parseProblemRef(target);
  const cache = loadProblemCache();
  if (cache) {
    meta = cache.questions.find((q) =>
      ref.kind === "id"
        ? String(q.frontendQuestionId) === ref.value
        : q.titleSlug === ref.value
    );
  }

  if (!meta) {
    try {
      const slug = await resolveSlug(client, target);
      const q = await client.fetchQuestion(slug);
      meta = {
        frontendQuestionId: q.questionFrontendId,
        titleSlug: q.titleSlug,
        title: q.title,
        difficulty: q.difficulty,
      };
    } catch {
      meta = {
        frontendQuestionId: ref.kind === "id" ? ref.value : "",
        titleSlug: ref.kind === "slug" ? ref.value : ref.value,
        title: ref.value,
        difficulty: "Unknown",
      };
    }
  }

  const entry = markProgress({
    frontendId: meta.frontendQuestionId,
    titleSlug: meta.titleSlug,
    title: meta.title,
    difficulty: meta.difficulty,
    status,
    note: values.note,
  });

  console.log(
    `${c.green("Updated:")} #${entry.frontendId || "?"} ${entry.title} -> ${c.bold(entry.status)}${entry.note ? ` (${entry.note})` : ""}`
  );
}

function cmdStatus(rawArgs) {
  const { values } = parseArgs({
    args: rawArgs,
    allowPositionals: true,
    options: {
      filter: { type: "string", short: "f" },
    },
  });

  const store = loadProgress();
  const entries = Object.values(store.items);

  if (entries.length === 0) {
    console.log('No tracked problems yet. Mark one with: lc mark 1 solved --note "hashmap O(n)"');
    return;
  }

  const counts = { solved: 0, revisit: 0, todo: 0 };
  const byDiff = { Easy: 0, Medium: 0, Hard: 0 };
  for (const e of entries) {
    if (counts[e.status] !== undefined) counts[e.status]++;
    if (e.status === "solved" && byDiff[e.difficulty] !== undefined) {
      byDiff[e.difficulty]++;
    }
  }

  console.log(
    `${c.bold("Local Progress:")} ${c.green(`${counts.solved} solved`)} · ${c.yellow(`${counts.revisit} revisit`)} · ${c.dim(`${counts.todo} todo`)}`
  );
  console.log(
    `  ${c.green(`Easy: ${byDiff.Easy}`)}   ${c.yellow(`Medium: ${byDiff.Medium}`)}   ${c.red(`Hard: ${byDiff.Hard}`)}\n`
  );

  const filter = values.filter?.toLowerCase();
  const filtered = entries
    .filter((e) => !filter || e.status === filter)
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));

  for (const e of filtered) {
    const icon = e.status === "solved" ? c.green("✓") : e.status === "revisit" ? c.yellow("↻") : c.dim("·");
    const idStr = String(e.frontendId || "—").padStart(4);
    const noteStr = e.note ? `  ${c.dim(`— ${e.note}`)}` : "";
    console.log(` ${icon} ${c.bold(idStr)}  ${e.title}  [${colorDifficulty(e.difficulty)}]${noteStr}`);
  }
}

async function cmdUser(client, rawArgs) {
  if (rawArgs.length < 1) {
    throw new Error("Usage: lc user <leetcode-username>");
  }

  const { user, totals } = await client.fetchUserStats(rawArgs[0]);
  const totalMap = Object.fromEntries(totals.map((t) => [t.difficulty, t.count]));
  const acList = user.submitStats?.acSubmissionNum || [];

  console.log(`${c.bold(user.username)}  ${c.dim(`Rank #${user.profile?.ranking ?? "—"}`)}\n`);
  for (const row of acList) {
    const tot = totalMap[row.difficulty] || 0;
    const pct = tot > 0 ? Math.round((row.count / tot) * 100) : 0;
    const barLen = 20;
    const filled = Math.round((pct / 100) * barLen);
    const bar = "█".repeat(filled) + "░".repeat(barLen - filled);
    const label = row.difficulty.padEnd(7);
    console.log(
      `  ${colorDifficulty(label)} ${String(row.count).padStart(4)} / ${String(tot).padEnd(4)}  ${bar}  ${pct}%`
    );
  }
}

function cmdConfig(rawArgs) {
  const action = rawArgs[0] || "get";
  if (action === "reset") {
    const cfg = resetConfig();
    console.log("Reset config to defaults:", JSON.stringify(cfg, null, 2));
    return;
  }

  if (action === "set") {
    const [, key, value] = rawArgs;
    if (!key || value === undefined) {
      throw new Error("Usage: lc config set <defaultLang|defaultDir|naming> <value>");
    }
    if (!(key in DEFAULT_CONFIG)) {
      throw new Error(`Unknown config key "${key}". Valid keys: ${Object.keys(DEFAULT_CONFIG).join(", ")}`);
    }
    if (key === "defaultLang") resolveLanguage(value);
    if (key === "naming") {
      formatFileName({ frontendId: "1", title: "Two Sum", extension: "cpp", naming: value });
    }
    const cfg = loadConfig();
    cfg[key] = value;
    saveConfig(cfg);
    console.log(`${c.green("Saved:")} ${key} = ${value}`);
    return;
  }

  const cfg = loadConfig();
  const paths = getStorePaths();
  console.log(JSON.stringify(cfg, null, 2));
  console.log(c.dim(`\nConfig file:   ${paths.configFile}`));
  console.log(c.dim(`Problem cache: ${paths.cacheFile}`));
  console.log(c.dim(`Progress file: ${paths.progressFile}`));
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args[0] === "help" || args[0] === "-h" || args[0] === "--help") {
    printHelp();
    return;
  }

  // Preserve backward compatibility with old `get-leet --daily --lang cpp` flags
  if (args[0] === "--daily") {
    const client = new LeetCodeClient();
    await cmdDailyOrGet(client, "daily", args.slice(1));
    return;
  }

  const [sub, ...rest] = args;
  const client = new LeetCodeClient();

  switch (sub) {
    case "daily":
      await cmdDailyOrGet(client, "daily", rest);
      break;
    case "get":
      await cmdDailyOrGet(client, "get", rest);
      break;
    case "show":
      await cmdShow(client, rest);
      break;
    case "run":
      cmdRun(rest);
      break;
    case "sync":
      await cmdSync(client);
      break;
    case "search":
      await cmdSearch(client, rest);
      break;
    case "random":
      await cmdRandom(client, rest);
      break;
    case "mark":
      await cmdMark(client, rest);
      break;
    case "status":
    case "list":
      cmdStatus(rest);
      break;
    case "user":
      await cmdUser(client, rest);
      break;
    case "config":
      cmdConfig(rest);
      break;
    case "version":
    case "-v":
    case "--version":
      console.log(`leet-code-parser v${VERSION}`);
      break;
    default:
      throw new Error(`Unknown command "${sub}". Run "lc help" for usage.`);
  }
}

main().catch((err) => {
  console.error(c.red(`Error: ${err.message}`));
  process.exit(1);
});
