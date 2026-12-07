/**
 * Verifies the packaged Windows app before an installer is produced.
 *
 * Fails the build when the Electron entry point, preload, setup/splash pages,
 * icon, bundled backend or bundled UI is missing — or when a secret file slipped
 * into the package. Reads app.asar directly, so no extra dependency is needed.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const appDir = path.join(root, "release", "win-unpacked");
const asarPath = path.join(appDir, "resources", "app.asar");
const failures = [];
const checks = [];

function check(label, ok, detail = "") {
  checks.push({ label, ok, detail });
  if (!ok) failures.push(label);
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

/** Minimal asar reader: returns { header, dataOffset } for the archive. */
function readAsarHeader(file) {
  const fd = fs.openSync(file, "r");
  try {
    // asar: [4 const][4 header size][4 header string size][4 JSON length][JSON][padding]
    const head = Buffer.alloc(16);
    fs.readSync(fd, head, 0, 16, 0);
    const headerSize = head.readUInt32LE(4);
    const jsonSize = head.readUInt32LE(12);
    const json = Buffer.alloc(jsonSize);
    fs.readSync(fd, json, 0, jsonSize, 16);
    return { header: JSON.parse(json.toString("utf8")), dataOffset: 8 + headerSize };
  } finally {
    fs.closeSync(fd);
  }
}

function listPaths(node, prefix = "") {
  const out = [];
  for (const [name, entry] of Object.entries(node.files || {})) {
    const full = prefix ? `${prefix}/${name}` : name;
    if (entry.files) out.push(...listPaths(entry, full));
    else out.push(full);
  }
  return out;
}

function readAsarFile(archive, entryPath) {
  let node = archive.header;
  for (const part of entryPath.split("/")) {
    node = (node.files || {})[part];
    if (!node) return null;
  }
  if (!node || node.size === undefined) return null;
  const fd = fs.openSync(asarPath, "r");
  try {
    const buffer = Buffer.alloc(node.size);
    fs.readSync(fd, buffer, 0, node.size, archive.dataOffset + Number(node.offset));
    return buffer.toString("utf8");
  } finally {
    fs.closeSync(fd);
  }
}

const projectPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

check("package.json declares the permanent main entry", projectPkg.main === "desktop/main.cjs", projectPkg.main);
check("Electron entry file exists in the project", fs.existsSync(path.join(root, "desktop", "main.cjs")));
check("unpacked app directory exists", fs.existsSync(appDir), appDir);

if (fs.existsSync(asarPath)) {
  const archive = readAsarHeader(asarPath);
  const files = listPaths(archive.header);
  const required = [
    "package.json",
    "desktop/main.cjs",
    "desktop/preload.cjs",
    "desktop/setup.html",
    "desktop/splash.html",
    "desktop/assets/icon.ico",
  ];
  for (const file of required) {
    check(`app.asar contains ${file}`, files.includes(file));
  }

  const packagedPkg = readAsarFile(archive, "package.json");
  let packagedMain = "";
  try {
    packagedMain = JSON.parse(packagedPkg || "{}").main || "";
  } catch {
    packagedMain = "";
  }
  check("packaged package.json main points at desktop/main.cjs", packagedMain === "desktop/main.cjs", packagedMain);

  const straySecrets = files.filter((file) => /(^|\/)(\.env(\..*)?|credentials\.bin|secrets\.json)$/.test(file));
  check("no .env or credential files inside app.asar", straySecrets.length === 0, straySecrets.join(", "));

  const strayScripts = files.filter((file) => /(^|\/)[\w-]*(seed|read-key|cdp)[\w-]*\.(cjs|mjs|js)$/i.test(file));
  check("no temporary test scripts inside app.asar", strayScripts.length === 0, strayScripts.join(", "));
} else {
  check("app.asar exists", false, asarPath);
}

const exePath = path.join(appDir, `${projectPkg.productName}.exe`);
check("application executable exists", fs.existsSync(exePath), exePath);
check(
  "bundled backend executable exists",
  fs.existsSync(path.join(appDir, "resources", "backend", "smartstudy-backend.exe")),
);
check("bundled frontend exists", fs.existsSync(path.join(appDir, "resources", "ui", "index.html")));
check("bundled backend contains no .env", !fs.existsSync(path.join(appDir, "resources", "backend", ".env")));

if (failures.length) {
  console.error(`\nPackage verification failed (${failures.length} check(s)).`);
  process.exit(1);
}
console.log(`\nPackage verification passed (${checks.length} checks).`);
