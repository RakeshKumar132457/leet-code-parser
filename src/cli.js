import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { LeetCodeClient, parseProblemRef } from "./client.js";
import { colorDifficulty, createPalette, renderBar } from "./format.js";
import { htmlToTerminalText } from "./htmlToText.js";
import { formatFileName, resolveLanguage, supportedLanguagesList } from "./languages.js";
import { runSolutionFile } from "./runner.js";
import { buildSolutionFile, LC_UTILS_H } from "./scaffold.js";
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
} from "./store.js";

export const VERSION = "2.0.0";

function normalizeLangList(rawLangs, fallback) {
  if (!rawLangs || rawLangs.length === 0) return [fallback];
  return rawLangs
    .flatMap((entry) => String(entry).split(","))
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function runCli(
  args,
  {
    client = new LeetCodeClient(),
    stdout = process.stdout,
    stderr = process.stderr,
    useColor = Boolean(stdout?.isTTY) && !process.env.NO_COLOR,
    runner = runSolutionFile,
  } = {}
) {
  const c = createPalette(useColor);
  const print = (line = "") => stdout.write(`${line}\n`);
  const printErr = (line = "") => stderr.write(`${line}\n`);

  const printHelp = () => {
    print(`${c.bold(`leet-code-parser (lc) v${VERSION}`)} — Local LeetCode CLI companion

${c.bold("Usage:")}
  lc <command> [arguments] [flags]

${c.bold("Problem Commands:")}
  daily  [--lang cpp] [--dir .] [--show] [--raw] [--force]
         Fetch today's Daily Challenge & generate a runnable local solution file.
  get    <id|slug|url> [--lang cpp,go] [--dir .] [--show] [--raw] [--force]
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
  ${supportedLanguagesList().join(", ")}`);
  };

  async function resolveSlug(input) {
    if (String(input).trim().toLowerCase() === "daily") {
      const daily = await client.fetchDaily();
      return daily.question.titleSlug;
    }

    const ref = parseProblemRef(input);
    if (ref.kind === "slug") return ref.value;

    const cache = loadProblemCache();
    if (cache) {
      const hit = cache.questions.find((q) => String(q.frontendQuestionId) === ref.value);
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
    print(`${c.bold(`#${q.questionFrontendId}. ${q.title}`)}  [${colorDifficulty(q.difficulty, c)}]${datePart}`);
    print(c.cyan(`https://leetcode.com/problems/${q.titleSlug}/`));
    if (tags) print(c.dim(`Topics: ${tags}`));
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
        print(`${c.yellow("Skipped (already exists; pass --force to overwrite):")} ${dest}`);
        continue;
      }

      if (langInfo.langSlug === "cpp" && !raw) {
        const utilsPath = path.join(absDir, "lc_utils.h");
        if (!fs.existsSync(utilsPath)) {
          fs.writeFileSync(utilsPath, LC_UTILS_H, "utf8");
          wroteCppUtils = true;
        }
      }

      fs.writeFileSync(dest, buildSolutionFile({ question, langInfo, raw }), "utf8");
      created.push(dest);
    }

    if (wroteCppUtils) print(`${c.dim("Scaffolded helper header:")} ${path.join(absDir, "lc_utils.h")}`);
    for (const file of created) print(`${c.green("Created:")} ${file}`);
    if (created.length > 0) print(c.dim(`Run locally with: lc run ${created[0]}`));
  }

  async function ensureCache() {
    let cache = loadProblemCache();
    if (!cache) {
      print(c.dim("No local cache found — syncing problem index once..."));
      const questions = await client.syncAllProblems();
      cache = saveProblemCache(questions);
    }
    return cache.questions;
  }

  async function handleDailyOrGet(mode, rawArgs) {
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
      slug = await resolveSlug(positionals[0]);
    }

    const question = await client.fetchQuestion(slug);
    if (question.isPaidOnly && (!question.codeSnippets || question.codeSnippets.length === 0)) {
      throw new Error(`#${question.questionFrontendId} "${question.title}" is a LeetCode Premium problem.`);
    }

    printQuestionSummary(question, dateStr);
    if (values.show) {
      print("\n" + htmlToTerminalText(question.content, { color: useColor }) + "\n");
    }

    writeScaffold({
      question,
      langInputs: normalizeLangList(values.lang, cfg.defaultLang),
      outDir: values.dir || cfg.defaultDir,
      naming: values.naming || cfg.naming,
      raw: values.raw,
      force: values.force,
    });
  }

  async function handleShow(rawArgs) {
    const { values, positionals } = parseArgs({
      args: rawArgs,
      allowPositionals: true,
      options: { hints: { type: "boolean", default: false } },
    });
    if (positionals.length < 1) throw new Error("Usage: lc show <daily|id|slug|url> [--hints]");

    const question = await client.fetchQuestion(await resolveSlug(positionals[0]));
    printQuestionSummary(question);
    print("");
    print(
      question.content
        ? htmlToTerminalText(question.content, { color: useColor })
        : c.yellow("Problem statement unavailable (likely a Premium problem).")
    );

    if (values.hints && question.hints?.length) {
      print(`\n${c.bold("Hints:")}`);
      question.hints.forEach((h, i) => {
        print(`  ${i + 1}. ${htmlToTerminalText(h, { color: useColor })}`);
      });
    }
  }

  function handleRun(rawArgs) {
    if (rawArgs.length < 1) throw new Error("Usage: lc run <solution-file>");
    const result = runner(rawArgs[0]);
    if (!result.ok) {
      printErr(c.red(`\n✗ Failed at ${result.stage} stage (exit code ${result.exitCode})`));
      return result.exitCode || 1;
    }
    print(c.green(`\n✓ Finished in ${result.elapsedMs}ms`));
    return 0;
  }

  async function handleSync() {
    const questions = await client.syncAllProblems((done, total) => {
      if (stdout.isTTY) stdout.write(`\rSyncing LeetCode problem index... ${done}/${total}`);
    });
    if (stdout.isTTY) stdout.write("\n");
    const saved = saveProblemCache(questions);
    const { cacheFile } = getStorePaths();
    print(`${c.green(`Cached ${saved.total} problems`)} -> ${cacheFile}`);
  }

  async function handleSearch(rawArgs) {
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

    const all = await ensureCache();
    const progress = loadProgress().items;

    const matches = all.filter((q) => {
      if (!values.paid && q.paidOnly) return false;
      if (diffFilter && q.difficulty.toLowerCase() !== diffFilter) return false;
      if (tagFilter) {
        const hit = (q.topicTags || []).some(
          (t) => t.slug.toLowerCase() === tagFilter || t.name.toLowerCase().includes(tagFilter)
        );
        if (!hit) return false;
      }
      if (query) {
        const hay = `${q.frontendQuestionId} ${q.title} ${q.titleSlug}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (matches.length === 0) {
      print("No matching problems found.");
      return;
    }

    print(c.dim(`Showing ${Math.min(limit, matches.length)} of ${matches.length} matches:\n`));
    for (const q of matches.slice(0, limit)) {
      const p = progress[String(q.frontendQuestionId)];
      const badge = p?.status === "solved" ? c.green("✓") : p?.status === "revisit" ? c.yellow("↻") : " ";
      const idCol = String(q.frontendQuestionId).padStart(4);
      const rate = q.acRate ? `${q.acRate.toFixed(1)}%` : "—";
      print(
        ` ${badge} ${c.bold(idCol)}  ${q.title.padEnd(42).slice(0, 42)}  ${colorDifficulty(q.difficulty.padEnd(6), c)}  ${c.dim(rate.padStart(6))}  ${c.dim(q.titleSlug)}`
      );
    }
  }

  async function handleRandom(rawArgs) {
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

    const all = await ensureCache();
    const progress = loadProgress().items;
    const diffFilter = values.difficulty?.toLowerCase();
    const tagFilter = values.tag?.toLowerCase();

    const pool = all.filter((q) => {
      if (q.paidOnly) return false;
      if (diffFilter && q.difficulty.toLowerCase() !== diffFilter) return false;
      if (tagFilter) {
        const hit = (q.topicTags || []).some(
          (t) => t.slug.toLowerCase() === tagFilter || t.name.toLowerCase().includes(tagFilter)
        );
        if (!hit) return false;
      }
      if (values.unsolved && progress[String(q.frontendQuestionId)]?.status === "solved") return false;
      return true;
    });

    if (pool.length === 0) throw new Error("No problems matched your random filters.");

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
        langInputs: normalizeLangList(values.lang, cfg.defaultLang),
        outDir: values.dir || cfg.defaultDir,
        naming: cfg.naming,
        raw: false,
        force: false,
      });
    } else {
      print(c.dim(`Scaffold it with: lc get ${pick.frontendQuestionId}`));
    }
  }

  async function handleMark(rawArgs) {
    const { values, positionals } = parseArgs({
      args: rawArgs,
      allowPositionals: true,
      options: { note: { type: "string", short: "m" } },
    });
    if (positionals.length < 1) {
      throw new Error('Usage: lc mark <id|slug> [solved|revisit|todo] [--note "..."]');
    }

    const target = positionals[0];
    const status = (positionals[1] || "solved").toLowerCase();
    const ref = parseProblemRef(target);

    let meta = null;
    const cache = loadProblemCache();
    if (cache) {
      meta = cache.questions.find((q) =>
        ref.kind === "id" ? String(q.frontendQuestionId) === ref.value : q.titleSlug === ref.value
      );
    }

    if (!meta) {
      try {
        const q = await client.fetchQuestion(await resolveSlug(target));
        meta = {
          frontendQuestionId: q.questionFrontendId,
          titleSlug: q.titleSlug,
          title: q.title,
          difficulty: q.difficulty,
        };
      } catch {
        meta = {
          frontendQuestionId: ref.kind === "id" ? ref.value : "",
          titleSlug: ref.value,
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

    print(
      `${c.green("Updated:")} #${entry.frontendId || "?"} ${entry.title} -> ${c.bold(entry.status)}${entry.note ? ` (${entry.note})` : ""}`
    );
  }

  function handleStatus(rawArgs) {
    const { values } = parseArgs({
      args: rawArgs,
      allowPositionals: true,
      options: { filter: { type: "string", short: "f" } },
    });

    const entries = Object.values(loadProgress().items);
    if (entries.length === 0) {
      print('No tracked problems yet. Mark one with: lc mark 1 solved --note "hashmap O(n)"');
      return;
    }

    const counts = { solved: 0, revisit: 0, todo: 0 };
    const byDiff = { Easy: 0, Medium: 0, Hard: 0 };
    for (const e of entries) {
      if (counts[e.status] !== undefined) counts[e.status]++;
      if (e.status === "solved" && byDiff[e.difficulty] !== undefined) byDiff[e.difficulty]++;
    }

    print(
      `${c.bold("Local Progress:")} ${c.green(`${counts.solved} solved`)} · ${c.yellow(`${counts.revisit} revisit`)} · ${c.dim(`${counts.todo} todo`)}`
    );
    print(`  ${c.green(`Easy: ${byDiff.Easy}`)}   ${c.yellow(`Medium: ${byDiff.Medium}`)}   ${c.red(`Hard: ${byDiff.Hard}`)}\n`);

    const filter = values.filter?.toLowerCase();
    const filtered = entries
      .filter((e) => !filter || e.status === filter)
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));

    for (const e of filtered) {
      const icon = e.status === "solved" ? c.green("✓") : e.status === "revisit" ? c.yellow("↻") : c.dim("·");
      const idStr = String(e.frontendId || "—").padStart(4);
      const noteStr = e.note ? `  ${c.dim(`— ${e.note}`)}` : "";
      print(` ${icon} ${c.bold(idStr)}  ${e.title}  [${colorDifficulty(e.difficulty, c)}]${noteStr}`);
    }
  }

  async function handleUser(rawArgs) {
    if (rawArgs.length < 1) throw new Error("Usage: lc user <leetcode-username>");
    const { user, totals } = await client.fetchUserStats(rawArgs[0]);
    const totalMap = Object.fromEntries(totals.map((t) => [t.difficulty, t.count]));
    const acList = user.submitStats?.acSubmissionNum || [];

    print(`${c.bold(user.username)}  ${c.dim(`Rank #${user.profile?.ranking ?? "—"}`)}\n`);
    for (const row of acList) {
      const tot = totalMap[row.difficulty] || 0;
      const { bar, pct } = renderBar(row.count, tot);
      print(
        `  ${colorDifficulty(row.difficulty.padEnd(7), c)} ${String(row.count).padStart(4)} / ${String(tot).padEnd(4)}  ${bar}  ${pct}%`
      );
    }
  }

  function handleConfig(rawArgs) {
    const action = rawArgs[0] || "get";
    if (action === "reset") {
      print(`Reset config to defaults: ${JSON.stringify(resetConfig(), null, 2)}`);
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
      if (key === "naming") formatFileName({ frontendId: "1", title: "Two Sum", extension: "cpp", naming: value });
      const cfg = loadConfig();
      cfg[key] = value;
      saveConfig(cfg);
      print(`${c.green("Saved:")} ${key} = ${value}`);
      return;
    }
    const paths = getStorePaths();
    print(JSON.stringify(loadConfig(), null, 2));
    print(c.dim(`\nConfig file:   ${paths.configFile}`));
    print(c.dim(`Problem cache: ${paths.cacheFile}`));
    print(c.dim(`Progress file: ${paths.progressFile}`));
  }

  try {
    if (args.length === 0 || args[0] === "help" || args[0] === "-h" || args[0] === "--help") {
      printHelp();
      return 0;
    }

    if (args[0] === "--daily") {
      await handleDailyOrGet("daily", args.slice(1));
      return 0;
    }

    const [sub, ...rest] = args;
    const handlers = {
      daily: () => handleDailyOrGet("daily", rest),
      get: () => handleDailyOrGet("get", rest),
      show: () => handleShow(rest),
      run: () => handleRun(rest),
      sync: () => handleSync(),
      search: () => handleSearch(rest),
      random: () => handleRandom(rest),
      mark: () => handleMark(rest),
      status: () => handleStatus(rest),
      list: () => handleStatus(rest),
      user: () => handleUser(rest),
      config: () => handleConfig(rest),
      version: () => print(`leet-code-parser v${VERSION}`),
      "-v": () => print(`leet-code-parser v${VERSION}`),
      "--version": () => print(`leet-code-parser v${VERSION}`),
    };

    const fn = handlers[sub];
    if (!fn) throw new Error(`Unknown command "${sub}". Run "lc help" for usage.`);

    const code = await fn();
    return typeof code === "number" ? code : 0;
  } catch (err) {
    printErr(c.red(`Error: ${err.message}`));
    return 1;
  }
}
