import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const DEFAULT_CONFIG = {
  defaultLang: "cpp",
  defaultDir: ".",
  naming: "id-snake",
};

export function getStorePaths() {
  const override = process.env.LC_HOME;
  if (override) {
    return {
      configFile: path.join(override, "config.json"),
      cacheFile: path.join(override, "problems.json"),
      progressFile: path.join(override, "progress.json"),
    };
  }

  const home = os.homedir();
  const configRoot = process.env.XDG_CONFIG_HOME || path.join(home, ".config");
  const cacheRoot = process.env.XDG_CACHE_HOME || path.join(home, ".cache");
  const dataRoot = process.env.XDG_DATA_HOME || path.join(home, ".local", "share");

  return {
    configFile: path.join(configRoot, "leet-code-parser", "config.json"),
    cacheFile: path.join(cacheRoot, "leet-code-parser", "problems.json"),
    progressFile: path.join(dataRoot, "leet-code-parser", "progress.json"),
  };
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export function loadConfig() {
  const { configFile } = getStorePaths();
  return { ...DEFAULT_CONFIG, ...readJson(configFile, {}) };
}

export function saveConfig(next) {
  const { configFile } = getStorePaths();
  writeJson(configFile, next);
  return next;
}

export function resetConfig() {
  return saveConfig({ ...DEFAULT_CONFIG });
}

export function expandTilde(dirPath) {
  if (!dirPath) return ".";
  if (dirPath === "~") return os.homedir();
  if (dirPath.startsWith("~/")) return path.join(os.homedir(), dirPath.slice(2));
  return dirPath;
}

export function loadProblemCache() {
  const { cacheFile } = getStorePaths();
  const data = readJson(cacheFile, null);
  if (!data || !Array.isArray(data.questions)) return null;
  return data;
}

export function saveProblemCache(questions) {
  const { cacheFile } = getStorePaths();
  const payload = {
    updatedAt: new Date().toISOString(),
    total: questions.length,
    questions,
  };
  writeJson(cacheFile, payload);
  return payload;
}

export function loadProgress() {
  const { progressFile } = getStorePaths();
  return readJson(progressFile, { items: {} });
}

export function saveProgress(progress) {
  const { progressFile } = getStorePaths();
  writeJson(progressFile, progress);
  return progress;
}

export function markProgress({ frontendId, titleSlug, title, difficulty, status, note }) {
  const valid = new Set(["solved", "revisit", "todo"]);
  if (!valid.has(status)) {
    throw new Error(`Invalid status "${status}". Use: solved, revisit, todo`);
  }

  const store = loadProgress();
  const key = String(frontendId || titleSlug);
  const prev = store.items[key] || {};
  store.items[key] = {
    frontendId: frontendId || prev.frontendId || "",
    titleSlug: titleSlug || prev.titleSlug || key,
    title: title || prev.title || titleSlug || key,
    difficulty: difficulty || prev.difficulty || "Unknown",
    status,
    note: note !== undefined ? note : prev.note || "",
    updatedAt: new Date().toISOString(),
  };
  saveProgress(store);
  return store.items[key];
}
