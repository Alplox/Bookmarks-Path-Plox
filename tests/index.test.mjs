import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const localesDir = new URL("../_locales/", import.meta.url);
const locales = Object.fromEntries(
  readdirSync(localesDir).map((dir) => [
    dir,
    JSON.parse(read(`_locales/${dir}/messages.json`)),
  ]),
);
const interpolate = (template, args = []) =>
  template.replace(/\$(\d+)/g, (_, n) => args[Number(n) - 1] ?? "");
const t = (key, ...args) =>
  interpolate(locales.es[key]?.message ?? key, args.map(String));
const { buildPathIndex, buildBookmarkIndex, findPaths, folderChain, normalizeUrl, searchRecords } =
  await import(new URL("../src/bookmark-index.js", import.meta.url));

const sampleTree = [
  {
    id: "root________",
    title: "",
    children: [
      {
        id: "toolbar_____",
        title: "Bookmarks Toolbar",
        children: [
          {
            id: "1",
            title: "Projects",
            children: [
              { id: "2", title: "MDN", url: "https://developer.mozilla.org/es/" },
              { id: "3", title: "MDN duplicate", url: "https://developer.mozilla.org/es#section" },
            ],
          },
        ],
      },
      {
        id: "other_______",
        title: "Other Bookmarks",
        children: [
          {
            id: "4",
            title: "Reading",
            children: [
              { id: "5", title: "Article", url: "https://example.com/post?a=1" },
              { id: "6", title: "Other", url: "https://example.com/post?a=2" },
            ],
          },
          {
            id: "7",
            title: "Loose",
            children: [
              { id: "8", title: "Loose MDN", url: "https://developer.mozilla.org/es/" },
            ],
          },
        ],
      },
      { id: "9", title: "Separator", type: "separator" },
      { id: "10", title: "Invalid", url: "not-a-url" },
    ],
  },
];

test("normalizeUrl collapses fragments and trailing slashes without touching the query", () => {
  assert.equal(normalizeUrl("https://example.com/a/#x"), "https://example.com/a");
  assert.equal(normalizeUrl("https://example.com/a"), "https://example.com/a");
  assert.equal(normalizeUrl("https://EXAMPLE.com:443/a/?q=1#top"), "https://example.com/a?q=1");
  assert.equal(normalizeUrl(undefined), "");
  assert.equal(normalizeUrl("javascript:void(0)"), "javascript:void(0)");
});

test("buildPathIndex returns all paths for a URL without duplicates", () => {
  const index = buildPathIndex(sampleTree);
  assert.deepEqual(
    findPaths(index, "https://developer.mozilla.org/es/").map((e) => e.pathText),
    ["Bookmarks Toolbar › Projects", "Other Bookmarks › Loose"],
  );
});

test("findPaths does not mix URLs with a different query", () => {
  const index = buildPathIndex(sampleTree);
  assert.deepEqual(
    findPaths(index, "https://example.com/post?a=1").map((e) => e.pathText),
    ["Other Bookmarks › Reading"],
  );
  assert.deepEqual(findPaths(index, "https://example.com/post?a=3"), []);
});

test("root usage and fallback labels", () => {
  const index = buildPathIndex(
    [{ id: "root", title: "", children: [{ id: "a", title: "Root", url: "https://a.test/" }] }],
    { fallbackLabel: "Bookmarks" },
  );
  assert.equal(findPaths(index, "https://a.test")[0].pathText, "Bookmarks");
});

test("buildBookmarkIndex builds roots, branches, and records without duplicating the virtual root", () => {
  const index = buildBookmarkIndex(sampleTree);
  assert.deepEqual(
    index.roots.map((r) => [r.title, r.totalCount]),
    [["Bookmarks Toolbar", 2], ["Other Bookmarks", 3]],
  );
  assert.equal(index.records.length, 5);
  assert.deepEqual(index.byId.get("2").path, ["Bookmarks Toolbar", "Projects"]);
  assert.deepEqual(index.byId.get("2").folderIds, ["toolbar_____", "1"]);
  assert.deepEqual(
    folderChain(index.folders, "4").map((f) => f.title),
    ["Other Bookmarks", "Reading"],
  );
  assert.deepEqual(folderChain(index.folders, "missing"), []);
  const folder = index.folders.get("4");
  assert.equal(folder.title, "Reading");
  assert.equal(folder.totalCount, 2);
  assert.deepEqual(folder.bookmarks, ["5", "6"]);
});

test("searchRecords filters by title, URL, or folder with AND terms and a limit", () => {
  const { records } = buildBookmarkIndex(sampleTree);
  assert.deepEqual(
    searchRecords(records, "mdn projects").matches.map((r) => r.id),
    ["2", "3"],
  );
  assert.deepEqual(
    searchRecords(records, "mdn projects").matches[0].folderIds,
    ["toolbar_____", "1"],
  );
  assert.deepEqual(
    searchRecords(records, "developer.mozilla.org").matches.map((r) => r.id),
    ["2", "3", "8"],
  );
  assert.deepEqual(
    searchRecords(records, "reading").matches.map((r) => r.id),
    ["5", "6"],
  );
  const capped = searchRecords(records, "mdn", 1);
  assert.equal(capped.total, 3);
  assert.equal(capped.matches.length, 1);
  assert.equal(capped.truncated, true);
});

test("searchRecords scales to 10,000 bookmarks in a few milliseconds", () => {
  const records = Array.from({ length: 10_000 }, (_, i) => ({
    id: String(i),
    haystack: `news ${i} https://example.com/article/${i} folder ${i % 50}`.toLowerCase(),
  }));
  const queries = ["news 42", "folder 17", "article/9999", "news 5"];
  const start = performance.now();
  for (const query of queries) searchRecords(records, query, 150);
  const perQuery = (performance.now() - start) / queries.length;
  assert.ok(perQuery < 20, `Each search took ${perQuery.toFixed(2)} ms`);
});

test("background does not invoke write APIs and does not request extra permissions", () => {
  const background = read("src/background.js");
  for (const method of ["bookmarks.create", "bookmarks.move", "bookmarks.update", "bookmarks.remove", "bookmarks.removeTree"]) {
    assert.equal(background.includes(method), false, `Should not call ${method}`);
  }
  const manifest = JSON.parse(read("manifest.json"));
  assert.deepEqual(manifest.permissions, ["bookmarks", "storage"]);
  assert.deepEqual(manifest.host_permissions, ["*://*/*"]);
  assert.equal(manifest.sidebar_action.default_panel, "src/sidebar/sidebar.html");
  assert.ok(manifest.commands.BP_REVEAL_PATH);

  const content = read("src/content.js");
  assert.equal(content.includes('window.addEventListener("pointermove"'), false);
  assert.ok(content.includes('type: "OPEN_BRANCH"'));
  assert.ok(content.includes('message?.type === "REVEAL_PATH"'));
  assert.ok(content.includes('.bp-revive'));
  assert.ok(content.includes('positionRevive'));
  assert.ok(content.includes('reviveCard'));
  assert.equal(content.includes('browser.tabs.create'), false);
  assert.ok(content.includes('link.target = "_blank"'));
  assert.ok(content.includes('copyText'));
  assert.ok(content.includes('settings.omitRoot'));
  assert.ok(read("src/sidebar/sidebar.js").includes("omitRoot"));
  assert.ok(read("src/options/options.html").includes('id="reset-settings"'));
  assert.ok(read("src/sidebar/sidebar.js").includes('message?.type === "SHOW_BRANCH"'));
  const sidebarJs = read("src/sidebar/sidebar.js");
  const sidebarCss = read("src/sidebar/sidebar.css");
  assert.equal(sidebarJs.includes('bm-path'), false);
  assert.ok(sidebarJs.includes("MAX_VISUAL_DEPTH"));
  assert.ok(sidebarJs.includes("abbreviatePath"));
  assert.ok(sidebarJs.includes('VIEW_KEY'));
  assert.ok(sidebarCss.includes("text-overflow: ellipsis"));
  assert.ok(sidebarCss.includes("is-flush"));
  assert.ok(read("src/sidebar/sidebar.html").includes('data-view="list"'));
  assert.ok(read("src/options/options.js").includes('bpSidebarView'));
});

test("content script declares the SVG parser before constructing the badge", () => {
  const content = read("src/content.js");
  const parserDeclaration = content.indexOf("const parseSvg =");
  const firstParserUse = content.indexOf("parseSvg(FOLDER_ICON)");
  assert.ok(parserDeclaration >= 0);
  assert.ok(firstParserUse >= 0);
  assert.ok(
    parserDeclaration < firstParserUse,
    "parseSvg must be initialized before the badge calls it",
  );
});

test("content script refreshes after SPA URL changes outside history events", () => {
  const content = read("src/content.js");
  assert.ok(content.includes("const URL_POLL_INTERVAL = 250"));
  assert.ok(content.includes("const checkUrlChange = () =>"));
  assert.ok(content.includes("url: requestUrl"));
  assert.ok(content.includes("if (location.href !== requestUrl)"));
  assert.ok(content.includes("setInterval(checkUrlChange, URL_POLL_INTERVAL)"));
});

test("i18n remains singleton and releases locale listeners", async () => {
  const code = read("src/i18n.js");
  const storageListeners = [];
  const fakeDocument = {
    documentElement: { lang: "" },
    querySelectorAll: () => [],
  };
  const fakeBrowser = {
    i18n: { getUILanguage: () => "en-US" },
    storage: {
      onChanged: {
        addListener: (listener) => storageListeners.push(listener),
        removeListener: (listener) => {
          const index = storageListeners.indexOf(listener);
          if (index >= 0) storageListeners.splice(index, 1);
        },
      },
      local: {
        async get() { return {}; },
        async set() {},
      },
    },
  };
  const sandbox = { BookmarkPathLocales: { es: {}, en: {} } };
  const load = () =>
    new Function("globalThis", "browser", "document", code)(
      sandbox,
      fakeBrowser,
      fakeDocument,
    );

  load();
  const first = sandbox.BookmarkPathI18n;
  let calls = 0;
  const unsubscribe = first.onChange(() => { calls += 1; });
  load();
  assert.strictEqual(sandbox.BookmarkPathI18n, first);
  assert.equal(storageListeners.length, 1);

  storageListeners[0]({ bpLocale: { newValue: undefined } }, "local");
  assert.equal(first.getLocale(), "auto");
  unsubscribe();
  storageListeners[0]({ bpLocale: { newValue: "en" } }, "local");
  assert.equal(calls, 1);

  first.dispose();
  assert.equal(storageListeners.length, 0);
});

test("sidebar clears folder cache when rebuilding the root tree", () => {
  const sidebar = read("src/sidebar/sidebar.js");
  const renderRootsStart = sidebar.indexOf("const renderRoots = async");
  const renderRootsEnd = sidebar.indexOf("const showBranch = async", renderRootsStart);
  const renderRoots = sidebar.slice(renderRootsStart, renderRootsEnd);
  assert.ok(renderRoots.includes("loadedFolders.clear()"));
  assert.ok(sidebar.includes("loadedFolders.delete(folderId)"));
});

test("popup renders the path as text, not [object Object]", async () => {
  const elements = new Map();
  const makeElement = () => ({
    className: "",
    textContent: "",
    children: [],
    setAttribute() {},
    addEventListener() {},
    replaceChildren(...nodes) {
      this.children = nodes;
    },
  });
  for (const id of ["paths", "open-options", "open-sidebar"]) {
    elements.set(id, makeElement());
  }
  const fakeDocument = {
    getElementById: (id) => elements.get(id),
    createElement: makeElement,
  };
  const fakeBrowser = {
    tabs: { async query() { return [{ url: "https://example.com/" }]; } },
    runtime: {
      async sendMessage() {
        return {
          type: "PATHS",
          paths: [
            { pathText: "Other Bookmarks > Projects", path: ["Other Bookmarks", "Projects"], folderIds: ["other", "1"] },
          ],
        };
      },
      async openOptionsPage() {},
    },
    sidebarAction: { async open() {} },
    i18n: { getMessage: (key, args) => t(key, ...(Array.isArray(args) ? args : [args])) },
  };
  const previousI18n = globalThis.BookmarkPathI18n;
  globalThis.BookmarkPathI18n = { t };
  try {
    new Function("document", "browser", "console", read("src/popup/popup.js"))(
      fakeDocument,
      fakeBrowser,
      console,
    );
    await new Promise((resolve) => setImmediate(resolve));
    const rendered = elements.get("paths").children.map((node) => node.textContent);
    assert.deepEqual(rendered, ["Other Bookmarks > Projects"]);
  } finally {
    globalThis.BookmarkPathI18n = previousI18n;
  }
});

test("i18n: key and placeholder parity across all locales", () => {
  const esKeys = Object.keys(locales.es);
  assert.ok(esKeys.length > 70, `Only ${esKeys.length} keys in es`);
  for (const [lang, bundle] of Object.entries(locales)) {
    assert.deepEqual(
      Object.keys(bundle).sort(),
      [...esKeys].sort(),
      `Key mismatch in ${lang}`,
    );
    for (const [key, entry] of Object.entries(bundle)) {
      assert.ok(entry.message?.trim(), `${lang}:${key} is empty`);
      const placeholders = (text) => [...text.matchAll(/\$(\d+)/g)].map((m) => m[1]).sort();
      assert.deepEqual(
        placeholders(entry.message),
        placeholders(locales.es[key].message),
        `Placeholder mismatch in ${lang}:${key}`,
      );
    }
  }
  assert.equal(JSON.parse(read("manifest.json")).default_locale, "es");
});

test("i18n: every key used in code and HTML exists in _locales/es", () => {
  const files = [
    "manifest.json", "src/i18n.js", "src/settings.js", "src/background.js", "src/content.js", "src/locales.js",
    "src/options/options.html", "src/options/options.js", "src/sidebar/sidebar.html", "src/sidebar/sidebar.js",
    "src/popup/popup.html", "src/popup/popup.js",
  ];
  const used = new Set();
  for (const file of files) {
    const source = read(file);
    for (const match of source.matchAll(/__MSG_(\w+)__/g)) used.add(match[1]);
    for (const match of source.matchAll(/data-i18n(?:-[a-z]+)?="(\w+)"/g)) used.add(match[1]);
    for (const match of source.matchAll(/getMessage\("(\w+)"/g)) used.add(match[1]);
    for (const match of source.matchAll(/\bt\("(\w+)"/g)) used.add(match[1]);
    for (const match of source.matchAll(/labelKey: "(\w+)"/g)) used.add(match[1]);
  }
  for (const key of used) {
    assert.ok(locales.es[key], `Missing key "${key}" in _locales/es/messages.json`);
  }
});

test("i18n: locales.js mirrors _locales and the language selector is present", () => {
  const sandbox = { globalThis: {} };
  new Function("globalThis", read("src/locales.js"))(sandbox.globalThis);
  assert.deepEqual(sandbox.globalThis.BookmarkPathLocales, locales);

  const manifest = JSON.parse(read("manifest.json"));
  assert.deepEqual(manifest.content_scripts[0].js.slice(0, 2), ["src/locales.js", "src/i18n.js"]);
  const optionsHtml = read("src/options/options.html");
  assert.ok(optionsHtml.includes('id="locale-select"'));
  assert.equal(optionsHtml.includes("Sin historial"), false);
  assert.equal(locales.es.permissionsTitle.message, "Permisos utilizados y por qué");
  assert.ok(locales.es.readOnlyGuarantee.message.includes("solo puede leer"));
  assert.equal((read("src/popup/popup.html").match(/<svg /g) ?? []).length, 2);
});

test("settings: sanitization, path formatting, and position coordinates", async () => {
  const code = read("src/settings.js");
  const sandbox = { globalThis: {}, browser: {} };
  new Function("globalThis", "browser", code)(sandbox.globalThis, sandbox.browser);
  const { sanitizeSettings, coordinatesFor, PRESETS, DEFAULT_SETTINGS, formatPath } =
    sandbox.globalThis.BookmarkPathSettings;

  assert.equal(sanitizeSettings({ position: "unknown", margin: 999 }).position, DEFAULT_SETTINGS.position);
  assert.equal(sanitizeSettings({ margin: 999 }).margin, 48);
  assert.equal(sanitizeSettings({ margin: -5 }).margin, 0);
  assert.equal(sanitizeSettings({ pathMode: "other" }).pathMode, "full");
  assert.equal(sanitizeSettings({ autoHideDelay: 999 }).autoHideDelay, 30);
  assert.equal(formatPath("Bar › Projects › Books", "leaf"), "Books");
  assert.equal(formatPath("Bar › Projects › Books", "full"), "Bar › Projects › Books");

  const viewport = { width: 800, height: 600 };
  const chip = { width: 200, height: 40 };
  assert.deepEqual(
    coordinatesFor(sanitizeSettings({ position: "top-right", margin: 12 }), chip.width, chip.height, viewport),
    { left: 588, top: 12 },
  );
  assert.deepEqual(
    coordinatesFor(sanitizeSettings({ position: "bottom-left", margin: 12 }), chip.width, chip.height, viewport),
    { left: 12, top: 548 },
  );
  assert.equal(Object.keys(PRESETS).length, 9);

  const stored = {
    bpSettings: {
      position: "custom",
      margin: 24,
      custom: { nx: 0.2, ny: 0.8 },
      pathMode: "leaf",
      omitRoot: true,
      autoHide: true,
      autoHideDelay: 8,
      docked: true,
    },
  };
  const fakeBrowser = {
    storage: { local: { async get(key) { return key === "bpSettings" ? stored : {}; } } },
  };
  new Function("globalThis", "browser", code)(sandbox.globalThis, fakeBrowser);
  const loaded = await sandbox.globalThis.BookmarkPathSettings.loadSettings();
  assert.deepEqual(loaded, {
    position: "custom",
    lastPreset: "top-right",
    margin: 24,
    custom: { nx: 0.2, ny: 0.8 },
    pathMode: "leaf",
    omitRoot: true,
    autoHide: true,
    autoHideDelay: 8,
    docked: true,
  });
});
