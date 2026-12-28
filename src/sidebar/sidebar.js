(() => {
  "use strict";

  const searchInput = document.getElementById("search");
  const clearBtn = document.getElementById("clear-search");
  const statusEl = document.getElementById("status");
  const resultsEl = document.getElementById("results");
  const optionsBtn = document.getElementById("open-options");
  const viewButtons = [...document.querySelectorAll("#view-switch [data-view]")];
  const { t } = globalThis.BookmarkPathI18n;

  const VIEW_KEY = "bpSidebarView";
  const SEARCH_LIMIT = 150;
  const DEBOUNCE_MS = 60;
  const MAX_VISUAL_DEPTH = 6;

  let debounceTimer = null;
  let requestId = 0;
  let viewMode = "tree";
  let omitRoot = false;
  let listFolderId = null;
  let pendingChain = null;
  let targetFolderId = null;
  let activeUrl = "";
  const loadedFolders = new Set();

  const normalizeUrl = (url) => {
    if (typeof url !== "string" || !url) return "";
    try {
      const parsed = new URL(url);
      parsed.hash = "";
      if (parsed.pathname.length > 1) parsed.pathname = parsed.pathname.replace(/\/+$/, "");
      return parsed.href;
    } catch {
      return "";
    }
  };

  const FOLDER_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.25A1.75 1.75 0 0 1 5.25 5.5h3.9l1.9 2h7.7A1.75 1.75 0 0 1 20.5 9.25v7.5a1.75 1.75 0 0 1-1.75 1.75h-13.5A1.75 1.75 0 0 1 3.5 16.75z"/></svg>`;
  const COPY_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>`;
  const CHECK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>`;

  const parseSvg = (markup) => {
    const svgMarkup = markup.includes("xmlns=")
      ? markup
      : markup.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
    const doc = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
    return document.importNode(doc.documentElement, true);
  };

  const createSvg = (markup) => parseSvg(markup);

  const createMessage = (text) => {
    const p = document.createElement("p");
    p.className = "empty-state";
    p.textContent = text;
    return p;
  };

  const titleText = (item) => item.title || item.url || t("untitled");
  const tooltipFor = (item) =>
    `${titleText(item)}${item.url ? `\n${item.url}` : ""}`;

  /** For deep paths: show only the last two levels, with the full path in the tooltip. */
  const abbreviatePath = (path = []) =>
    path.length <= 2 ? path.join(" › ") : `… › ${path.at(-2)} › ${path.at(-1)}`;

  const createBranch = (name, count, depth = 0, path = []) => {
    const details = document.createElement("details");
    details.className = "branch";

    const summary = document.createElement("summary");
    const label = document.createElement("span");
    label.className = "branch-name";
    label.textContent = name;
    label.title = path.join(" › ") || name;

    const number = document.createElement("span");
    number.className = "branch-count";
    number.textContent = String(count);
    summary.append(label, number);

    if (depth >= MAX_VISUAL_DEPTH) {
      const more = document.createElement("span");
      more.className = "branch-depth";
      more.textContent = "⋯";
      more.title = t("depthLimitTitle", depth + 1);
      summary.append(more);
    }

    const icon = document.createElement("span");
    icon.className = "branch-icon";
    icon.append(createSvg(FOLDER_SVG));
    summary.prepend(icon);

    const body = document.createElement("div");
    body.className = "branch-body";
    if (depth >= MAX_VISUAL_DEPTH) body.classList.add("is-flush");
    details.append(summary, body);
    return { details, body, summary };
  };

  const copyText = async (text) => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        /* fallback below */
      }
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.documentElement.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  };

  const createBookmarkLink = (item) => {
    const title = document.createElement("a");
    title.className = "bm-title";
    title.textContent = titleText(item);
    title.title = tooltipFor(item);
    if (item.url) {
      title.href = item.url;
      title.target = "_blank";
      title.rel = "noopener noreferrer";
    } else {
      title.href = "#";
      title.setAttribute("aria-disabled", "true");
    }
    return title;
  };

  const createBookmarkRow = (item) => {
    const row = document.createElement("div");
    const isActive = activeUrl !== "" && normalizeUrl(item.url) === activeUrl;
    row.className = `bm-row${isActive ? " is-active" : ""}`;

    const main = document.createElement("div");
    main.className = "bm-row-main";
    const link = createBookmarkLink(item);
    if (isActive) link.setAttribute("aria-current", "true");
    main.append(link);

    if (item.url) {
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "bm-copy";
      copy.title = t("copyLink");
      copy.setAttribute("aria-label", t("copyLink"));
      copy.append(createSvg(COPY_SVG));
      copy.addEventListener("click", async (event) => {
        event.preventDefault();
        event.stopPropagation();
        const ok = await copyText(item.url);
        copy.replaceChildren(createSvg(ok ? CHECK_SVG : COPY_SVG));
        copy.classList.toggle("is-ok", ok);
        setTimeout(() => {
          copy.replaceChildren(createSvg(COPY_SVG));
          copy.classList.remove("is-ok");
        }, 900);
      });
      main.append(copy);
    }

    row.append(main);
    return row;
  };

  const createListRow = (item) => {
    const row = createBookmarkRow(item);
    const path = item.path ?? [];
    const meta = document.createElement("div");
    meta.className = "bm-list-meta";

    const pathButton = document.createElement("button");
    pathButton.type = "button";
    pathButton.className = "bm-list-path";
    pathButton.textContent = abbreviatePath(
      omitRoot ? path.slice(1) : path,
    );
    pathButton.title = path.join(" › ");
    const folderId = item.folderIds?.at(-1);
    if (folderId) {
      pathButton.addEventListener("click", () => {
        setViewMode("tree");
        const id = ++requestId;
        showBranch(folderId, id).catch(console.error);
      });
    } else {
      pathButton.tabIndex = -1;
    }
    if (pathButton.textContent) meta.append(pathButton);

    if (path.length > 2) {
      const depth = document.createElement("span");
      depth.className = "bm-depth";
      depth.textContent = t("levelCount", path.length);
      meta.append(depth);
    }
    if (meta.childNodes.length) row.append(meta);
    return row;
  };

  /** Groups matches into folder branches to show the full hierarchy. */
  const buildTree = (matches) => {
    const root = { name: "", path: [], children: new Map(), bookmarks: [], count: 0 };
    for (const match of matches) {
      let node = root;
      for (const segment of match.path ?? []) {
        if (!node.children.has(segment)) {
          node.children.set(segment, {
            name: segment,
            path: [...node.path, segment],
            children: new Map(),
            bookmarks: [],
            count: 0,
          });
        }
        node = node.children.get(segment);
      }
      node.bookmarks.push(match);
    }
    const countTree = (node) => {
      let count = node.bookmarks.length;
      for (const child of node.children.values()) count += countTree(child);
      node.count = count;
      return count;
    };
    countTree(root);
    return root;
  };

  const renderNode = (node, depth = 0) => {
    const fragment = document.createDocumentFragment();
    for (const child of node.children.values()) {
      const { details, body } = createBranch(child.name, child.count, depth, child.path);
      details.open = true;
      body.append(renderNode(child, depth + 1));
      fragment.append(details);
    }
    for (const item of node.bookmarks) fragment.append(createBookmarkRow(item));
    return fragment;
  };

  const loadFolder = async (folderId, container, depth = 1) => {
    if (loadedFolders.has(folderId) && !pendingChain?.has(folderId)) return;
    loadedFolders.add(folderId);
    try {
      const response = await browser.runtime.sendMessage({
        type: "GET_FOLDER",
        id: folderId,
      });
      const folder = response?.folder;
      if (!folder) {
        loadedFolders.delete(folderId);
        return;
      }
      const fragment = document.createDocumentFragment();
      const toOpen = [];
      let toScroll = null;
      for (const child of folder.folders) {
        const { details, body, summary } = createBranch(
          child.title,
          child.totalCount,
          depth,
          [...folder.path, child.title],
        );
        details.dataset.folderId = child.id;
        details.addEventListener("toggle", () => {
          if (details.open) loadFolder(child.id, body, depth + 1);
        });
        if (pendingChain?.has(child.id)) {
          pendingChain.delete(child.id);
          toOpen.push(details);
        }
        if (child.id === targetFolderId) {
          summary.classList.add("is-target");
          targetFolderId = null;
          toScroll = details;
        }
        fragment.append(details);
      }
      for (const item of folder.bookmarks) fragment.append(createBookmarkRow(item));
      container.replaceChildren(
        fragment.childNodes.length ? fragment : createMessage(t("emptyFolder")),
      );
      for (const details of toOpen) details.open = true;
      const activeRow = container.querySelector(".bm-row.is-active");
      const scrollTarget = activeRow ?? toScroll;
      if (scrollTarget) {
        requestAnimationFrame(() =>
          scrollTarget.scrollIntoView({ block: "center", behavior: "smooth" }),
        );
      }
    } catch (error) {
      loadedFolders.delete(folderId);
      console.error(t("folderError"), error);
    }
  };

  const renderRoots = async (id, openRootId = null) => {
    const response = await browser.runtime.sendMessage({ type: "GET_ROOTS" });
    if (id !== requestId) return;
    loadedFolders.clear();
    const roots = response?.roots ?? [];
    const total = roots.reduce((sum, root) => sum + root.totalCount, 0);
    statusEl.textContent = t("statusRoots", total, roots.length);
    const fragment = document.createDocumentFragment();
    let rootToOpen = null;
    for (const root of roots) {
      const { details, body } = createBranch(root.title, root.totalCount, 0, [root.title]);
      details.dataset.folderId = root.id;
      details.addEventListener("toggle", () => {
        if (details.open) loadFolder(root.id, body, 1);
      });
      if (root.id === openRootId) rootToOpen = details;
      fragment.append(details);
    }
    resultsEl.replaceChildren(
      fragment.childNodes.length
        ? fragment
        : createMessage(t("emptyNoBookmarks")),
    );
    if (rootToOpen) rootToOpen.open = true;
  };

  const showBranch = async (folderId, id) => {
    const response = await browser.runtime.sendMessage({
      type: "GET_FOLDER_CHAIN",
      folderId,
    });
    if (id !== requestId) return;
    const chain = response?.chain ?? [];
    if (!chain.length) return;
    searchInput.value = "";
    clearBtn.hidden = true;
    pendingChain = new Set(chain.slice(1).map((item) => item.id));
    targetFolderId = folderId;
    await renderRoots(id, chain[0].id);
    if (id === requestId) {
      statusEl.textContent = t("statusBranch", chain.length);
    }
  };

  /** List view: flat folder navigation without nesting, or flat results when searching. */
  const renderListFolder = async (id) => {
    const fragment = document.createDocumentFragment();
    const head = document.createElement("div");
    head.className = "list-head";

    if (listFolderId) {
      const back = document.createElement("button");
      back.type = "button";
      back.className = "list-back";
      back.textContent = t("listBack");
      back.addEventListener("click", () => {
        listFolderId = null;
        run();
      });
      head.append(back);
    }

    if (listFolderId) {
      const response = await browser.runtime.sendMessage({
        type: "GET_FOLDER",
        id: listFolderId,
      });
      if (id !== requestId) return;
      const folder = response?.folder;
      if (!folder) return;
      const crumb = document.createElement("span");
      crumb.className = "list-crumb";
      crumb.textContent = folder.path.join(" › ");
      crumb.title = crumb.textContent;
      head.append(crumb);
      fragment.append(head);

      for (const child of folder.folders) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "list-folder-row";
        const label = document.createElement("span");
        label.className = "bp-drawer-item-text";
        label.textContent = child.title;
        label.title = [...folder.path, child.title].join(" › ");
        button.title = t("openFolder", child.title);
        const count = document.createElement("span");
        count.className = "branch-count";
        count.textContent = String(child.totalCount);
        button.append(createSvg(FOLDER_SVG), label, count);
        button.addEventListener("click", () => {
          listFolderId = child.id;
          run();
        });
        fragment.append(button);
      }
      for (const item of folder.bookmarks) fragment.append(createBookmarkRow(item));
      if (!folder.folders.length && !folder.bookmarks.length) {
        fragment.append(createMessage(t("emptyFolder")));
      }
      statusEl.textContent = fragment.childNodes.length
        ? t("statusFolderCounts", folder.folders.length, folder.bookmarks.length)
        : t("emptyFolder");
    } else {
      const response = await browser.runtime.sendMessage({ type: "GET_ROOTS" });
      if (id !== requestId) return;
      const roots = response?.roots ?? [];
      const total = roots.reduce((sum, root) => sum + root.totalCount, 0);
      statusEl.textContent = t("statusRoots", total, roots.length);
      for (const root of roots) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "list-folder-row";
        const label = document.createElement("span");
        label.className = "bp-drawer-item-text";
        label.textContent = root.title;
        label.title = root.title;
        button.title = t("openFolder", root.title);
        const count = document.createElement("span");
        count.className = "branch-count";
        count.textContent = String(root.totalCount);
        button.append(createSvg(FOLDER_SVG), label, count);
        button.addEventListener("click", () => {
          listFolderId = root.id;
          run();
        });
        fragment.append(button);
      }
      if (!roots.length) fragment.append(createMessage(t("emptyNoBookmarks")));
    }
    resultsEl.replaceChildren(fragment);
  };

  const syncViewButtons = () => {
    for (const button of viewButtons) {
      button.setAttribute("aria-checked", String(button.dataset.view === viewMode));
    }
  };

  const setViewMode = async (mode) => {
    viewMode = mode === "list" ? "list" : "tree";
    syncViewButtons();
    await browser.storage.local.set({ [VIEW_KEY]: viewMode });
    listFolderId = null;
    pendingChain = null;
    targetFolderId = null;
    run();
  };

  const run = async () => {
    const id = ++requestId;
    pendingChain = null;
    targetFolderId = null;
    const query = searchInput.value.trim();
    clearBtn.hidden = !searchInput.value;

    try {
      if (!query && viewMode === "list") {
        statusEl.textContent = t("statusLoading");
        await renderListFolder(id);
        return;
      }
      if (!query) {
        statusEl.textContent = t("statusLoading");
        await renderRoots(id);
        return;
      }
      statusEl.textContent = t("statusSearching");
      const response = await browser.runtime.sendMessage({
        type: "SEARCH",
        query,
        limit: SEARCH_LIMIT,
      });
      if (id !== requestId) return;
      const { total, truncated, matches } = response;
      statusEl.textContent = truncated
        ? t("statusTruncated", matches.length, total)
        : t(total === 1 ? "statusResultsOne" : "statusResultsMany", total);

      if (!matches.length) {
        resultsEl.replaceChildren(createMessage(t("emptyNoResults")));
        return;
      }
      const fragment = document.createDocumentFragment();
      if (viewMode === "list") {
        for (const item of matches) fragment.append(createListRow(item));
      } else {
        fragment.append(renderNode(buildTree(matches), 0));
      }
      resultsEl.replaceChildren(fragment);
    } catch {
      if (id === requestId) statusEl.textContent = t("indexError");
    }
  };

  globalThis.BookmarkPathI18n.onChange(() => run());

  for (const button of viewButtons) {
    button.addEventListener("click", () => {
      setViewMode(button.dataset.view).catch(console.error);
    });
  }

  searchInput.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(run, DEBOUNCE_MS);
  });

  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    run();
    searchInput.focus();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && searchInput.value) {
      searchInput.value = "";
      run();
    }
  });

  optionsBtn.addEventListener("click", () => {
    browser.runtime.openOptionsPage().catch(console.error);
  });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    let changed = false;
    if (changes[VIEW_KEY]) {
      viewMode = changes[VIEW_KEY].newValue === "list" ? "list" : "tree";
      listFolderId = null;
      syncViewButtons();
      changed = true;
    }
    if (changes.bpSettings) {
      omitRoot = changes.bpSettings.newValue?.omitRoot === true;
      changed = true;
    }
    if (changed) run();
  });

  browser.runtime.onMessage.addListener((message) => {
    if (message?.type === "PATHS_INVALIDATED") {
      loadedFolders.clear();
      run();
    }
    if (message?.type === "SHOW_BRANCH" && message.folderId) {
      activeUrl = normalizeUrl(message.url || "");
      viewMode = "tree";
      syncViewButtons();
      browser.storage.local.set({ [VIEW_KEY]: viewMode }).catch(() => {});
      listFolderId = null;
      const id = ++requestId;
      showBranch(message.folderId, id).catch(console.error);
    }
  });

  browser.storage.local
    .get([VIEW_KEY, "bpSettings"])
    .then((stored) => {
      viewMode = stored[VIEW_KEY] === "list" ? "list" : "tree";
      omitRoot = stored.bpSettings?.omitRoot === true;
      syncViewButtons();
      run();
    })
    .catch(() => {
      syncViewButtons();
      run();
    });
})();
