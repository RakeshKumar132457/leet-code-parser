import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Compile (if compiled language) into a temporary directory and execute a local solution file.
 * Leaves zero `a.out` or build artifacts behind in the user's solution directory.
 */
export function runSolutionFile(filePath) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const ext = path.extname(absPath).toLowerCase();
  const dir = path.dirname(absPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lc-run-"));

  try {
    let cmd;
    let args;

    switch (ext) {
      case ".cpp":
      case ".cc":
      case ".cxx": {
        const outBin = path.join(tmpDir, "solution");
        const compile = spawnSync(
          "g++",
          ["-std=c++20", "-O2", "-Wall", `-I${dir}`, absPath, "-o", outBin],
          { stdio: "inherit" }
        );
        if (compile.error) {
          throw new Error(`Failed to run g++: ${compile.error.message}`);
        }
        if (compile.status !== 0) {
          return { ok: false, stage: "compile", exitCode: compile.status, elapsedMs: 0 };
        }
        cmd = outBin;
        args = [];
        break;
      }

      case ".c": {
        const outBin = path.join(tmpDir, "solution");
        const compile = spawnSync(
          "gcc",
          ["-std=c11", "-O2", "-Wall", "-Wextra", `-I${dir}`, absPath, "-o", outBin, "-lm"],
          { stdio: "inherit" }
        );
        if (compile.error) {
          throw new Error(`Failed to run gcc: ${compile.error.message}`);
        }
        if (compile.status !== 0) {
          return { ok: false, stage: "compile", exitCode: compile.status, elapsedMs: 0 };
        }
        cmd = outBin;
        args = [];
        break;
      }

      case ".go":
        cmd = "go";
        args = ["run", absPath];
        break;

      case ".py":
        cmd = "python3";
        args = [absPath];
        break;

      case ".js":
      case ".mjs":
      case ".ts":
        cmd = process.execPath;
        args = [absPath];
        break;

      case ".rs": {
        const outBin = path.join(tmpDir, "solution");
        const compile = spawnSync("rustc", ["-O", absPath, "-o", outBin], { stdio: "inherit" });
        if (compile.error) {
          throw new Error(`Failed to run rustc: ${compile.error.message}`);
        }
        if (compile.status !== 0) {
          return { ok: false, stage: "compile", exitCode: compile.status, elapsedMs: 0 };
        }
        cmd = outBin;
        args = [];
        break;
      }

      case ".java": {
        const compile = spawnSync("javac", ["-d", tmpDir, absPath], { stdio: "inherit" });
        if (compile.error) {
          throw new Error(`Failed to run javac: ${compile.error.message}`);
        }
        if (compile.status !== 0) {
          return { ok: false, stage: "compile", exitCode: compile.status, elapsedMs: 0 };
        }
        const className = path.basename(absPath, ".java");
        cmd = "java";
        args = ["-cp", tmpDir, className];
        break;
      }

      default:
        throw new Error(`Unsupported file extension "${ext}" for lc run.`);
    }

    const start = performance.now();
    const run = spawnSync(cmd, args, { stdio: "inherit", cwd: dir });
    const elapsedMs = Math.round(performance.now() - start);

    if (run.error) {
      throw new Error(`Failed to execute ${cmd}: ${run.error.message}`);
    }

    return {
      ok: run.status === 0,
      stage: "run",
      exitCode: run.status ?? 1,
      elapsedMs,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
