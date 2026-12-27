import {
  buildBookmarkIndex,
  findPaths,
  folderChain,
  searchRecords,
} from "./bookmark-index.js";

let index = { byUrl: new Map(), byId: new Map(), records: [], folders: new Map(), roots: [] };
let pendingRebuild = null;
let debounceTimer = null;
let localeBundles = null;
let localeSetting = "auto";

const loadLocaleBundles = async () => {
  if (localeBundles) return localeBundles;
  const [es, en] = await Promise.all([
    fetch(browser.runtime.getURL("_locales/es/messages.json")).then((r) => r.json()),
    fetch(browser.runtime.getURL("_locales/en/messages.json")).then((r) => r.json()),
  ]);
  localeBundles = { es, en };
  return localeBundles;
};

const effectiveLocale = () => {
  if (localeSetting === "es" || localeSetting === "en") return localeSetting;
  const ui = browser.i18n?.getUILanguage?.().toLowerCase() ?? "es";
  return ui.startsWith("en") ? "en" : "es";
};

const t = (key, ...args) => {
  const list = args.length ? args.map(String) : [];
  const bundles = localeBundles;
  const template =
    bundles?.[effectiveLocale()]?.[key]?.message ??
    bundles?.es?.[key]?.message ??
    browser.i18n?.getMessage?.(key, list.length ? list : undefined) ??
    key;
  return template.replace(/\$(\d+)/g, (_, n) => list[Number(n) - 1] ?? "");
};

const rebuild = () => {
  pendingRebuild ??= (async () => {
    await loadLocaleBundles();
    const stored = await browser.storage.local.get("bpLocale");
    localeSetting = stored.bpLocale ?? "auto";
    const tree = await browser.bookmarks.getTree();
    index = buildBookmarkIndex(tree, { fallbackLabel: t("fallbackRoot") });
  })().finally(() => {
    pendingRebuild = null;
  });
  return pendingRebuild;
};

const broadcast = async (message) => {
  const tabs = await browser.tabs.query({});
  await Promise.allSettled(
    tabs
      .filter((tab) => tab.id !== undefined)
      .map((tab) => browser.tabs.sendMessage(tab.id, message)),
  );
  await browser.runtime.sendMessage(message).catch(() => {});
};

const broadcastInvalidation = () => broadcast({ type: "PATHS_INVALIDATED" });

const scheduleRebuild = () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    rebuild()
      .then(broadcastInvalidation)
      .catch((error) => console.error(t("bgReindexError"), error));
  }, 120);
};

const getFolderPayload = (id) => {
  const folder = index.folders.get(id);
  if (!folder) return null;
  return {
    id: folder.id,
    title: folder.title,
    path: folder.path,
    folders: folder.folders
      .map((childId) => index.folders.get(childId))
      .filter(Boolean)
      .map((child) => ({
        id: child.id,
        title: child.title,
        totalCount: child.totalCount,
      })),
    bookmarks: folder.bookmarks
      .map((bookmarkId) => index.byId.get(bookmarkId))
      .filter(Boolean)
      .map(({ id: bookmarkId, title, url, path }) => ({
        id: bookmarkId,
        title,
        url,
        path,
      })),
  };
};

// Listeners must be registered synchronously when the background script starts.
browser.runtime.onMessage.addListener(async (message) => {
  if (pendingRebuild) await pendingRebuild;

  switch (message?.type) {
    case "GET_PATHS": {
      const paths = findPaths(index.byUrl, message.url).map(
        ({ path, pathText, folderIds }) => ({ path, pathText, folderIds }),
      );
      return { type: "PATHS", paths };
    }
    case "SEARCH": {
      const { total, truncated, matches } = searchRecords(
        index.records,
        String(message.query ?? ""),
        Math.min(200, Math.max(1, Number(message.limit) || 150)),
      );
      return {
        type: "SEARCH_RESULTS",
        total,
        truncated,
        matches: matches.map(({ id, title, url, path, folderIds }) => ({
          id,
          title,
          url,
          path,
          folderIds,
        })),
      };
    }
    case "GET_ROOTS": {
      return {
        type: "ROOTS",
        roots: index.roots.map(({ id, title, totalCount }) => ({ id, title, totalCount })),
      };
    }
    case "GET_FOLDER": {
      return { type: "FOLDER", folder: getFolderPayload(message.id) };
    }
    case "GET_FOLDER_CHAIN": {
      return { type: "FOLDER_CHAIN", chain: folderChain(index.folders, message.folderId) };
    }
    case "OPEN_BRANCH": {
      await browser.runtime
        .sendMessage({
          type: "SHOW_BRANCH",
          folderId: message.folderId,
          url: message.url || "",
        })
        .catch(() => {});
      return { type: "OPENED" };
    }
    default:
      return undefined;
  }
});

browser.commands.onCommand.addListener((command) => {
  if (command === "BP_REVEAL_PATH") broadcast({ type: "REVEAL_PATH" });
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.bpLocale) return;
  localeSetting = changes.bpLocale.newValue ?? "auto";
  scheduleRebuild();
});

browser.bookmarks.onCreated.addListener(scheduleRebuild);
browser.bookmarks.onRemoved.addListener(scheduleRebuild);
browser.bookmarks.onChanged.addListener(scheduleRebuild);
browser.bookmarks.onMoved.addListener(scheduleRebuild);
browser.bookmarks["onChildrenReordered"]?.addListener(scheduleRebuild);
browser.runtime.onInstalled.addListener(rebuild);
browser.runtime.onStartup.addListener(rebuild);

rebuild().catch((error) => console.error(t("bgIndexInitError"), error));
