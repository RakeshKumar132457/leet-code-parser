import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function nodeMajorVersion() {
  return parseInt(process.versions.node.split(".")[0], 10) || 0;
}

/** Strategy table for compiling & executing local solution files. */
const RUNNERS = {
  ".cpp": ({ absPath, dir, tmpDir }) => {
    const outBin = path.join(tmpDir, "solution");
    return {
      compile: ["g++", ["-std=c++20", "-O2", "-Wall", `-I${dir}`, absPath, "-o", outBin]],
      exec: [outBin, []],
    };
  },
  ".cc": (ctx) => RUNNERS[".cpp"](ctx),
  ".cxx": (ctx) => RUNNERS[".cpp"](ctx),
  ".c": ({ absPath, dir, tmpDir }) => {
    const outBin = path.join(tmpDir, "solution");
    return {
      compile: ["gcc", ["-std=c11", "-O2", "-Wall", `-I${dir}`, absPath, "-o", outBin, "-lm"]],
      exec: [outBin, []],
    };
  },
  ".go": ({ absPath }) => ({ exec: ["go", ["run", absPath]] }),
  ".py": ({ absPath }) => ({ exec: ["python3", [absPath]] }),
  ".js": ({ absPath }) => ({ exec: [process.execPath, [absPath]] }),
  ".mjs": ({ absPath }) => ({ exec: [process.execPath, [absPath]] }),
  ".ts": ({ absPath }) => {
    if (nodeMajorVersion() < 22) {
      throw new Error("Running .ts files directly requires Node.js 22+ (native TypeScript execution).");
    }
    return { exec: [process.execPath, [absPath]] };
  },
  ".rs": ({ absPath, tmpDir }) => {
    const outBin = path.join(tmpDir, "solution");
    return {
      compile: ["rustc", ["-O", absPath, "-o", outBin]],
      exec: [outBin, []],
    };
  },
  ".java": ({ absPath, tmpDir }) => ({
    compile: ["javac", ["-d", tmpDir, absPath]],
    exec: ["java", ["-cp", tmpDir, path.basename(absPath, ".java")]],
  }),
};

/**
 * Compile (if needed) into a temp directory and run a local solution file.
 * Leaves zero `a.out` or build artifacts behind in the user's solution folder.
 */
export function runSolutionFile(filePath, { stdio = "inherit" } = {}) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const ext = path.extname(absPath).toLowerCase();
  const builder = RUNNERS[ext];
  if (!builder) {
    throw new Error(`Unsupported file extension "${ext}" for lc run.`);
  }

  const dir = path.dirname(absPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lc-run-"));

  try {
    const plan = builder({ absPath, dir, tmpDir });

    if (plan.compile) {
      const [bin, args] = plan.compile;
      const compiled = spawnSync(bin, args, { stdio });
      if (compiled.error) {
        throw new Error(`Failed to run ${bin}: ${compiled.error.message}`);
      }
      if (compiled.status !== 0) {
        return { ok: false, stage: "compile", exitCode: compiled.status ?? 1, elapsedMs: 0 };
      }
    }

    const [cmd, args] = plan.exec;
    const start = performance.now();
    const res = spawnSync(cmd, args, { stdio, cwd: dir });
    const elapsedMs = Math.round(performance.now() - start);

    if (res.error) {
      throw new Error(`Failed to execute ${cmd}: ${res.error.message}`);
    }

    return {
      ok: res.status === 0,
      stage: "run",
      exitCode: res.status ?? 1,
      elapsedMs,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
