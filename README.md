# leet-code-parser (`lc`)

A zero-dependency local LeetCode CLI companion for terminal & Neovim workflows. Fetch daily challenges or any problem by number/slug/URL, read problem statements right in your terminal, generate ready-to-compile solution files pre-populated with real sample test cases, compile & run them cleanly (without leaving `a.out` clutter), and track your local progress.

## Features

- **Zero Runtime Dependencies**: Pure Node.js 20+ ESM (`fetch`, `node:util` `parseArgs`, `node:test`) — instant startup, no `node_modules` needed.
- **Runnable Test Harnesses (`lc daily`, `lc get`)**: Parses LeetCode's `metaData` & `exampleTestcases` to generate compilable solution files pre-filled with real sample test cases (auto-scaffolds a clean `lc_utils.h` with `ListNode`, `TreeNode`, `buildList`, `buildTree`, and `print` helpers for C++).
- **8 Languages Supported**: `cpp`, `c`, `go`, `py`, `ts`, `js`, `rs`, `java` with customizable naming (`id-snake` like `1.two_sum.cpp`, `id-kebab`, `snake`, `camel`, `title`).
- **Terminal Problem Reader (`lc show`)**: Clean ANSI-formatted problem descriptions, examples, constraints, and opt-in `--hints`.
- **Clean Local Runner (`lc run`)**: Compiles into a temp dir and executes C++, C, Go, Python, JS/TS, Rust, or Java solutions with execution timing — leaves zero `a.out` files behind.
- **Offline Index & Discovery (`lc sync`, `lc search`, `lc random`)**: Caches all 4,000+ LeetCode problems locally for instant ID lookup, offline keyword/difficulty/tag filtering, and random unsolved picks.
- **Local Progress Tracker & User Stats (`lc mark`, `lc status`, `lc user`)**: Track `solved` / `revisit` / `todo` items with quick notes and inspect any public LeetCode profile's solve breakdown.

## Installation

Requires **Node.js 20+**.

```bash
git clone https://github.com/RakeshKumar132457/leet-code-parser.git
cd leet-code-parser

# Link `lc` (and `get-leet`) globally into your PATH
npm link
```

Configure your defaults once (persisted in `~/.config/leet-code-parser/config.json`):

```bash
lc config set defaultLang cpp
lc config set defaultDir ~/leetcode
lc config set naming id-snake
```

## Usage

```bash
# Fetch today's Daily Challenge, print statement, and scaffold a runnable C++ file
lc daily --show

# Fetch any problem by ID, slug, or full URL (supports comma-separated or repeated --lang)
lc get 1
lc get two-sum --lang go
lc get https://leetcode.com/problems/valid-sudoku/ --lang cpp,py

# Read a problem statement in your terminal (with optional --hints)
lc show 128
lc show daily --hints

# Compile & run locally with timing (no leftover a.out!)
lc run ~/leetcode/1.two_sum.cpp

# Sync local problem index once, then search or pick random problems offline
lc sync
lc search "sliding window" --difficulty medium
lc random --difficulty medium --tag dynamic-programming --unsolved --get

# Track local progress & approach notes
lc mark 1 solved --note "hashmap O(n) time"
lc mark 128 revisit --note "check O(n) hashset start-of-sequence trick"
lc status
lc status --filter revisit

# View any public LeetCode user's solve breakdown
lc user <username>
```

## Commands Reference

| Command | Description |
| :--- | :--- |
| `lc daily [flags]` | Fetch today's Daily Challenge and scaffold solution (`--lang`, `--dir`, `--show`, `--raw`, `--force`) |
| `lc get <id\|slug\|url> [flags]` | Fetch any problem by number, slug, or URL and scaffold solution |
| `lc show <daily\|id\|slug\|url>` | Render problem description, examples, and constraints (`--hints` for hints) |
| `lc run <file>` | Compile (in temp dir) and run local solution file with millisecond timing |
| `lc sync` | Cache full LeetCode problem list locally (`~/.cache/leet-code-parser/problems.json`) |
| `lc search <query>` | Search cached problems offline (`--difficulty`, `--tag`, `--limit`, `--paid`) |
| `lc random` | Pick a random free problem (`--difficulty`, `--tag`, `--unsolved`, `--get`) |
| `lc mark <id\|slug> [status]` | Mark `solved`, `revisit`, or `todo` with optional `--note` |
| `lc status` | Display local progress summary & problem list (`--filter`) |
| `lc user <username>` | Print public LeetCode profile stats & difficulty bars |
| `lc config [get\|set\|reset]` | View or update default language, directory, and file naming style |

## Architecture

- `bin/index.js` — Thin executable entrypoint forwarding `process.argv` to `runCli`.
- `src/cli.js` — Command dispatch table & handlers using Dependency Injection (`client`, `stdout`, `stderr`, `runner`).
- `src/client.js` & `src/queries.js` — Injectable `LeetCodeClient` over GraphQL with timeout and error normalization.
- `src/scaffold.js` & `src/templates/lcUtils.js` — Strategy registry (`FILE_STRATEGIES`) assembling runnable per-language test harnesses and the C++ `lc_utils.h` template.
- `src/runner.js` — Declarative `RUNNERS` strategy table for compiling in temp dirs and executing solutions.
- `src/store.js`, `src/languages.js`, `src/htmlToText.js`, `src/format.js` — XDG persistence, language/naming registry, HTML-to-terminal renderer, and ANSI formatting helpers.

## Development & Testing

```bash
npm run check
npm test
npm run test:coverage
```
