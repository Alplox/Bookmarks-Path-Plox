import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const version = manifest.version;
if (!version) throw new Error("manifest.json is missing version");

// Only the files required for the extension to work.
const include = [
  "_locales",
  "icons",
  "src",
  "manifest.json",
];

// Sanity check: no unexpected required file missing.
for (const name of include) {
  if (!existsSync(join(root, name))) {
    throw new Error(`Missing file/folder required for the package: ${name}`);
  }
}

const distDir = join(root, "dist");
mkdirSync(distDir, { recursive: true });
const outName = `bookmarks-path-plox-${version}.xpi`;
const outFile = join(distDir, outName);
if (existsSync(outFile)) rmSync(outFile, { force: true });

const stage = mkdtempSync(join(tmpdir(), "bpp-xpi-"));
try {
  for (const name of include) {
    cpSync(join(root, name), join(stage, name), { recursive: true });
  }

  // Build zip with .NET (available on Windows PowerShell/pwsh) so we need no npm deps.
  const ps = [
    "$ErrorActionPreference = 'Stop';",
    "Add-Type -AssemblyName System.IO.Compression.FileSystem;",
    `[System.IO.Compression.ZipFile]::CreateFromDirectory('${stage.replace(/'/g, "''")}', '${outFile.replace(/'/g, "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $false);`,
  ].join(" ");

  const shells = process.platform === "win32" ? ["pwsh", "powershell"] : [];
  let built = false;
  for (const shell of shells) {
    try {
      execFileSync(shell, ["-NoProfile", "-Command", ps], { stdio: "inherit" });
      built = true;
      break;
    } catch (err) {
      if (err && err.code === "ENOENT") continue;
      throw err;
    }
  }
  if (!built) {
    // Fallback for unix-like systems with zip installed.
    try {
      execFileSync("zip", ["-qr", outFile, "."], { cwd: stage, stdio: "inherit" });
      built = true;
    } catch (err) {
      if (err && err.code === "ENOENT") {
        throw new Error("Could not find pwsh/powershell or zip to package the XPI.");
      }
      throw err;
    }
  }
  console.log(`XPI created: ${outFile}`);
  console.log(`Included: ${include.join(", ")}`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
