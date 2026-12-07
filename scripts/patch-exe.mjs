/**
 * Applies the application icon and Windows version metadata to the packaged exe.
 *
 * electron-builder's own resource editor needs the winCodeSign archive, which
 * cannot be unpacked on a Windows account without Developer Mode (it contains
 * macOS symlinks). This step uses the `rcedit` npm package instead, so building
 * works for any user without elevation.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { rcedit } = require("rcedit");

const root = path.resolve(import.meta.dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const exePath = path.join(root, "release", "win-unpacked", `${pkg.productName}.exe`);
const iconPath = path.join(root, "desktop", "assets", "icon.ico");

if (!fs.existsSync(exePath)) {
  console.error(`Packaged executable not found: ${exePath}`);
  console.error("Run `npx electron-builder --win --dir` first.");
  process.exit(1);
}
if (!fs.existsSync(iconPath)) {
  console.error(`Icon not found: ${iconPath} (run scripts/make-icon.py)`);
  process.exit(1);
}

const [major, minor, patch] = pkg.version.split(".");

await rcedit(exePath, {
  icon: iconPath,
  "file-version": `${major}.${minor}.${patch}.0`,
  "product-version": pkg.version,
  "version-string": {
    CompanyName: "SmartStudy AI",
    FileDescription: "SmartStudy AI — AI study platform",
    ProductName: pkg.productName,
    InternalName: "SmartStudyAI",
    OriginalFilename: `${pkg.productName}.exe`,
    LegalCopyright: `Copyright © ${new Date().getFullYear()} SmartStudy AI`,
  },
});

console.log(`Metadata applied to ${exePath}`);
