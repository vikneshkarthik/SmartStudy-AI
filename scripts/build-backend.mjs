/**
 * Builds the FastAPI backend into backend/dist/smartstudy-backend/ with PyInstaller.
 * Reproducible: pinned entrypoint, explicit hidden imports, clean work directory.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const backend = path.join(root, "backend");
const isWindows = process.platform === "win32";
const python = isWindows
  ? path.join(backend, ".venv", "Scripts", "python.exe")
  : path.join(backend, ".venv", "bin", "python");
const distDir = path.join(backend, "dist");
const outDir = path.join(distDir, "smartstudy-backend");
const exePath = path.join(outDir, isWindows ? "smartstudy-backend.exe" : "smartstudy-backend");

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
  if (result.error) {
    console.error(`Failed to run ${command}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`${path.basename(command)} exited with code ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

if (!fs.existsSync(python)) {
  console.error(`Python virtual environment not found at ${python}`);
  console.error("Create it first:\n  python -m venv backend/.venv\n  backend/.venv/Scripts/python -m pip install -r backend/requirements.txt");
  process.exit(1);
}

const probe = spawnSync(python, ["-c", "import PyInstaller; print(PyInstaller.__version__)"], { encoding: "utf8" });
if (probe.status !== 0) {
  console.error("PyInstaller is not installed in backend/.venv.");
  console.error(`Install it with:\n  "${python}" -m pip install pyinstaller`);
  process.exit(1);
}
console.log(`Using PyInstaller ${probe.stdout.trim()} and ${python}`);

console.log("\nGenerating application icon…");
run(python, [path.join(root, "scripts", "make-icon.py")], root);

fs.rmSync(path.join(backend, "build"), { recursive: true, force: true });
fs.rmSync(outDir, { recursive: true, force: true });

const args = [
  "-m",
  "PyInstaller",
  "--noconfirm",
  "--clean",
  "--onedir",
  "--console",
  "--name",
  "smartstudy-backend",
  "--distpath",
  distDir,
  "--workpath",
  path.join(backend, "build", "work"),
  "--specpath",
  path.join(backend, "build"),
  "--paths",
  backend,
  "--collect-submodules",
  "uvicorn",
  "--collect-data",
  "pptx",
  "--hidden-import",
  "sqlalchemy.dialects.sqlite.pysqlite",
  "--hidden-import",
  "uvicorn.logging",
  "--hidden-import",
  "uvicorn.loops.auto",
  "--hidden-import",
  "uvicorn.protocols.http.auto",
  "--hidden-import",
  "uvicorn.protocols.websockets.auto",
  "--hidden-import",
  "uvicorn.lifespan.on",
  "--hidden-import",
  "multipart",
  "--hidden-import",
  "multipart.multipart",
  "--exclude-module",
  "tkinter",
  "--exclude-module",
  "matplotlib",
  path.join(backend, "run_backend.py"),
];

console.log("\nRunning PyInstaller…");
run(python, args, backend);

if (!fs.existsSync(exePath)) {
  console.error(`Expected executable not found: ${exePath}`);
  process.exit(1);
}

const totalBytes = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sum + totalBytes(full);
    try {
      return sum + fs.statSync(full).size;
    } catch {
      return sum;
    }
  }, 0);

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
console.log(`\nBackend executable: ${exePath}`);
console.log(`Bundle size: ${mb(totalBytes(outDir))}`);
