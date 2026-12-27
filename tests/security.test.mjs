import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const listJsFiles = (dirUrl, prefix = "") => {
  const entries = readdirSync(dirUrl, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...listJsFiles(new URL(`${entry.name}/`, dirUrl), rel));
    else if (entry.name.endsWith(".js")) files.push(rel);
  }
  return files.sort();
};

const srcJsFiles = listJsFiles(new URL("../src/", import.meta.url)).map((f) => `src/${f}`);
const manifest = JSON.parse(read("manifest.json"));
const pkg = JSON.parse(read("package.json"));

test("manifest keeps a strict permission and surface allowlist", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["bookmarks", "storage"]);
  assert.deepEqual(manifest.host_permissions, ["*://*/*"]);

  for (const key of [
    "optional_permissions",
    "optional_host_permissions",
    "externally_connectable",
    "web_accessible_resources",
    "content_security_policy",
    "declarative_net_request",
  ]) {
    assert.equal(manifest[key], undefined, `${key} must not be present`);
  }

  assert.deepEqual(manifest.background.scripts, ["src/background.js"]);
  assert.equal(manifest.background.type, "module");
  assert.deepEqual(manifest.content_scripts, [
    {
      matches: ["*://*/*"],
      js: ["src/locales.js", "src/i18n.js", "src/settings.js", "src/content.js"],
      run_at: "document_start",
    },
  ]);
  assert.deepEqual(Object.keys(manifest.action).sort(), ["default_popup", "default_title"]);
  assert.deepEqual(Object.keys(manifest.sidebar_action).sort(), [
    "default_icon",
    "default_panel",
    "default_title",
    "open_at_install",
  ]);
});

test("update channel is pinned to this repository", () => {
  const gecko = manifest.browser_specific_settings?.gecko;
  assert.equal(gecko?.id, "bookmarks-path-plox@alplox.local");
  assert.equal(
    gecko?.update_url,
    "https://raw.githubusercontent.com/Alplox/Bookmarks-Path-Plox/main/updates.json",
  );

  const updates = JSON.parse(read("updates.json"));
  const entry = updates?.addons?.[gecko.id];
  assert.ok(entry, "updates.json must contain this add-on id");
  assert.ok(Array.isArray(entry.updates) && entry.updates.length > 0);
  const latest = entry.updates.at(-1);
  assert.equal(latest.version, manifest.version);
  assert.equal(
    latest.update_link,
    `https://github.com/Alplox/Bookmarks-Path-Plox/releases/download/v${manifest.version}/bookmarks-path-plox-${manifest.version}.xpi`,
  );
  assert.equal(latest.applications?.gecko?.strict_min_version, gecko.strict_min_version);
});

test("runtime source contains no network egress or remote-code patterns", () => {
  const banned = [
    { name: "XMLHttpRequest", re: /\bXMLHttpRequest\b/ },
    { name: "WebSocket", re: /\bWebSocket\b/ },
    { name: "EventSource", re: /\bEventSource\b/ },
    { name: "sendBeacon", re: /\bnavigator\.sendBeacon\b/ },
    { name: "dynamic remote import", re: /\bimport\s*\(\s*["'`]https?:/ },
    { name: "eval", re: /\beval\s*\(/ },
    { name: "new Function", re: /\bnew Function\s*\(/ },
    { name: "remote URL literal", re: /["'`]https?:\/\// },
    { name: "chrome namespace", re: /\bchrome\./ },
    { name: "sensitive browser API", re: /\bbrowser\.(scripting|permissions|downloads|webRequest|history|cookies|management|identity)\b/ },
  ];

  for (const file of srcJsFiles) {
    const code = read(file);
    for (const { name, re } of banned) {
      assert.equal(re.test(code), false, `${file} must not contain ${name}`);
    }

    for (const match of code.matchAll(/\bfetch\s*\(/g)) {
      const context = code.slice(match.index, match.index + 160);
      assert.match(
        context,
        /fetch\(\s*browser\.runtime\.getURL\(/,
        `${file}: fetch() is only allowed for local extension resources via browser.runtime.getURL(...)`,
      );
    }
  }

  // browser.tabs is only allowed for read-only/local messaging in background and popup.
  for (const file of srcJsFiles) {
    const code = read(file);
    for (const match of code.matchAll(/\bbrowser\.tabs\.([a-zA-Z]+)/g)) {
      const method = match[1];
      const allowedByFile = {
        "src/background.js": new Set(["query", "sendMessage"]),
        "src/popup/popup.js": new Set(["query"]),
      };
      const allowed = allowedByFile[file]?.has(method) === true;
      assert.equal(allowed, true, `${file} must not call browser.tabs.${method}()`);
    }
  }
});

test("bookmark APIs remain read-only", () => {
  const background = read("src/background.js");
  for (const method of ["create", "move", "update", "remove", "removeTree", "changeTitle", "changeUrl"]) {
    assert.equal(background.includes(`bookmarks.${method}`), false, `background must not call bookmarks.${method}`);
  }
  for (const file of srcJsFiles) {
    const code = read(file);
    assert.equal(/\bbrowser\.bookmarks\.(create|move|update|remove|removeTree|changeTitle|changeUrl)\b/.test(code), false, `${file} must not write bookmarks`);
  }
});

test("HTML rendering uses only static SVG constants", () => {
  const allowed = new Set([
    "FOLDER_ICON",
    "GRIP_ICON",
    "LINK_ICON",
    "CLOSE_ICON",
    "COPY_ICON",
    "CHECK_ICON",
    "FOLDER_SVG",
    "COPY_SVG",
    "CHECK_SVG",
    "markup",
  ]);
  for (const file of srcJsFiles) {
    const code = read(file);
    for (const match of code.matchAll(/\.innerHTML\s*=\s*([^;\n]+);?/g)) {
      const rhs = match[1].trim();
      assert.equal(allowed.has(rhs), true, `${file}: unexpected innerHTML assignment (${rhs})`);
    }
  }
});

test("package manifest has no runtime deps or install scripts", () => {
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.optionalDependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);
  for (const hook of ["preinstall", "install", "postinstall", "prepare", "prepublish", "prepack"]) {
    assert.equal(pkg.scripts?.[hook], undefined, `script ${hook} is not allowed`);
  }
  assert.deepEqual(Object.keys(pkg.scripts).sort(), ["build:locales", "build:xpi", "test"]);
});

test("packaged XPI contains only the expected public files", () => {
  const script = read("tools/build-xpi.mjs");
  for (const required of ['"_locales"', '"icons"', '"src"', '"manifest.json"']) {
    assert.equal(script.includes(required), true, `build-xpi must include ${required}`);
  }
  assert.equal(script.includes('"tests"'), false);
  assert.equal(script.includes('"tools"'), false);
  assert.equal(script.includes('".github"'), false);
});

test("locale bundle is generated from _locales (no manual drift)", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const buildScript = fileURLToPath(new URL("../tools/build-locales.mjs", import.meta.url));
  execFileSync(process.execPath, [buildScript], { cwd: root, stdio: "pipe" });
  execFileSync("git", ["diff", "--exit-code", "--", "src/locales.js"], { cwd: root, stdio: "pipe" });
});
