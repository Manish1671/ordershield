#!/usr/bin/env node
// Runs a Python module inside services/risk/.venv so pnpm/turbo scripts work
// the same on Windows, macOS and Linux.
//   node scripts/py.mjs setup          -> create .venv and install deps
//   node scripts/py.mjs <module> [...]  -> python -m <module> [...]
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const isWin = process.platform === "win32";
const venvPython = join(root, ".venv", isWin ? "Scripts/python.exe" : "bin/python");

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit" });
  if (r.error) throw r.error;
  return r.status ?? 1;
}

function findSystemPython() {
  for (const candidate of isWin ? ["py", "python"] : ["python3.12", "python3", "python"]) {
    const r = spawnSync(candidate, ["--version"], { stdio: "ignore" });
    if (r.status === 0) return candidate;
  }
  throw new Error("No Python found. Install Python 3.12+.");
}

const [, , first, ...rest] = process.argv;

if (first === "setup") {
  if (!existsSync(venvPython)) {
    const code = run(findSystemPython(), ["-m", "venv", ".venv"]);
    if (code !== 0) process.exit(code);
  }
  process.exit(run(venvPython, ["-m", "pip", "install", "--quiet", "-e", ".[dev,train]"]));
}

if (!existsSync(venvPython)) {
  console.error("services/risk/.venv not found. Run `pnpm setup:py` first.");
  process.exit(1);
}
process.exit(run(venvPython, ["-m", first, ...rest]));
