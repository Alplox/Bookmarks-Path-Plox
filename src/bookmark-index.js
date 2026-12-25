/**
 * Read-only bookmark index: paths, flat search, and folder branches.
 * Exposes no write operations (create/move/update/remove).
 */

export const ROOT_FALLBACK_LABELS = Object.freeze({
  menu________: "Bookmarks Menu",
  toolbar_____: "Bookmarks Toolbar",
  other_______: "Other Bookmarks",
  mobile______: "Mobile Bookmarks",
});

export const SEPARATOR = " › ";
const SEARCH_LIMIT = 150;

/**
 * Normalizes a URL so bookmarks can be compared with the active page.
 * Strips the fragment (#) and collapses a trailing slash in the path without touching the query.
 * @param {string | undefined} url
 * @returns {string}
 */
export const normalizeUrl = (url) => {
  if (typeof url !== "string" || !url) return "";
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    }
    return parsed.href;
  } catch {
    return "";
  }
};

/**
 * Walks the bookmark tree and returns a Map<normalizedUrl, Array<{id, title, path, pathText, folderIds}>>.
 * @param {Array<object>} tree
 * @param {{ rootLabels?: Record<string, string>, fallbackLabel?: string }} [options]
 * @returns {Map<string, Array<{ id: string, title: string, path: string[], pathText: string, folderIds: string[] }>>}
 */
export const buildPathIndex = (
  tree,
  { rootLabels = ROOT_FALLBACK_LABELS, fallbackLabel = "Bookmarks" } = {},
) => {
  const index = new Map();

  const visit = (node, trail, idTrail) => {
    if (!node || node.type === "separator") return;

    const isFolder = Array.isArray(node.children);
    const title = node.title || rootLabels[node.id] || "";

    if (isFolder) {
      const nextTrail = title ? [...trail, title] : trail;
      const nextIds = [...idTrail, node.id];
      for (const child of node.children) visit(child, nextTrail, nextIds);
      return;
    }

    const key = normalizeUrl(node.url);
    if (!key) return;

    const path = trail.length ? trail : [fallbackLabel];
    const pathText = path.join(SEPARATOR);
    const entries = index.get(key) ?? [];
    if (!entries.some((entry) => entry.pathText === pathText)) {
      entries.push({
        id: node.id,
        title: node.title || "",
        path,
        pathText,
        folderIds: idTrail,
      });
    }
    if (entries.length) index.set(key, entries);
  };

  for (const root of tree ?? []) {
    const isVirtualRoot =
      Array.isArray(root?.children) && !root.title && !rootLabels[root.id];
    if (isVirtualRoot) {
      for (const child of root.children) visit(child, [], []);
    } else {
      visit(root, [], []);
    }
  }
  return index;
};

/**
 * Builds in a single pass all indexes needed by the badge and the side panel.
 * @param {Array<object>} tree
 * @param {{ rootLabels?: Record<string, string>, fallbackLabel?: string }} [options]
 */
export const buildBookmarkIndex = (
  tree,
  { rootLabels = ROOT_FALLBACK_LABELS, fallbackLabel = "Bookmarks" } = {},
) => {
  const byUrl = new Map();
  const byId = new Map();
  /** @type {Array<{id: string, title: string, url: string, haystack: string, path: string[], folderIds: string[]}>} */
  const records = [];
  /** @type {Map<string, {id: string, title: string, path: string[], parentId: string | null, totalCount: number, folders: Array<string>, bookmarks: Array<string>}>} */
  const folders = new Map();
  const roots = [];

  const visit = (node, trail, idTrail, parentId) => {
    if (!node || node.type === "separator") return null;

    const isFolder = Array.isArray(node.children);
    const title = node.title || rootLabels[node.id] || "";

    if (isFolder) {
      const path = title ? [...trail, title] : trail;
      const ids = [...idTrail, node.id];
      const folder = {
        id: node.id,
        title: title || fallbackLabel,
        path: path.length ? path : [fallbackLabel],
        parentId,
        totalCount: 0,
        folders: [],
        bookmarks: [],
      };
      folders.set(node.id, folder);
      if (!parentId) roots.push({ id: node.id, title: folder.title, totalCount: 0 });

      for (const child of node.children) {
        const kind = Array.isArray(child?.children) ? "folder" : child?.url ? "bookmark" : null;
        if (!kind) continue;
        const childId = visit(child, path, ids, node.id);
        if (!childId) continue;
        if (kind === "folder") folder.folders.push(childId);
        else folder.bookmarks.push(childId);
        folder.totalCount += kind === "folder" ? folders.get(childId)?.totalCount ?? 0 : 1;
      }
      return node.id;
    }

    const key = normalizeUrl(node.url);
    if (!key) return null;

    const path = trail.length ? trail : [fallbackLabel];
    const pathText = path.join(SEPARATOR);
    const bookmarkTitle = node.title || "";
    const record = {
      id: node.id,
      title: bookmarkTitle,
      url: node.url,
      haystack: `${bookmarkTitle} ${node.url} ${pathText}`.toLowerCase(),
      path,
      folderIds: idTrail,
    };
    records.push(record);
    byId.set(node.id, record);

    const entries = byUrl.get(key) ?? [];
    if (!entries.some((entry) => entry.pathText === pathText)) {
      entries.push({
        id: node.id,
        title: bookmarkTitle,
        path,
        pathText,
        folderIds: idTrail,
      });
    }
    if (entries.length) byUrl.set(key, entries);
    return node.id;
  };

  for (const root of tree ?? []) {
    const isVirtualRoot =
      Array.isArray(root?.children) && !root.title && !rootLabels[root.id];
    if (isVirtualRoot) {
      for (const child of root.children) visit(child, [], [], null);
    } else {
      visit(root, [], [], null);
    }
  }
  for (const root of roots) root.totalCount = folders.get(root.id)?.totalCount ?? 0;

  return { byUrl, byId, records, folders, roots };
};

/** Folder chain from the root down to folderId, inclusive. */
export const folderChain = (folders, folderId) => {
  const chain = [];
  let current = folders.get(folderId);
  while (current) {
    chain.unshift({
      id: current.id,
      title: current.title,
      totalCount: current.totalCount,
    });
    current = current.parentId ? folders.get(current.parentId) : null;
  }
  return chain;
};

/**
 * Flat search over the precomputed index: O(N) over strings, without touching the DOM or the tree.
 * @param {Array<{haystack: string}>} records
 * @param {string} query
 * @param {number} [limit]
 */
export const searchRecords = (records, query, limit = SEARCH_LIMIT) => {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return { total: 0, truncated: false, matches: [] };

  const matches = [];
  let total = 0;
  for (const record of records) {
    if (!terms.every((term) => record.haystack.includes(term))) continue;
    total += 1;
    if (matches.length < limit) matches.push(record);
  }
  return { total, truncated: total > matches.length, matches };
};

/**
 * @param {Map<string, Array<{ pathText: string }>>} index
 * @param {string} url
 * @returns {Array<{ pathText: string }>}
 */
export const findPaths = (index, url) => index.get(normalizeUrl(url)) ?? [];
