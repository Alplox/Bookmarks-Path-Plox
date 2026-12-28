(() => {
  "use strict";

  const HOST_ID = "bookmarks-path-plox-host";
  if (globalThis.__bookmarksPathPloxLoaded) return;
  globalThis.__bookmarksPathPloxLoaded = true;
  document.getElementById(HOST_ID)?.remove();

  const {
    STORAGE_KEY,
    PATH_SEPARATOR,
    DEFAULT_SETTINGS,
    PRESETS,
    clamp,
    sanitizeSettings,
    loadSettings,
    coordinatesFor,
  } = globalThis.BookmarkPathSettings;
  const { t, onChange } = globalThis.BookmarkPathI18n;

  const DOCK_TAB_WIDTH = 28;
  const DOCK_TAB_HEIGHT = 68;
  const DRAG_THRESHOLD = 4;
  const URL_POLL_INTERVAL = 250;

  const FOLDER_ICON = `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M3.5 7.25A1.75 1.75 0 0 1 5.25 5.5h3.9l1.9 2h7.7A1.75 1.75 0 0 1 20.5 9.25v7.5a1.75 1.75 0 0 1-1.75 1.75h-13.5A1.75 1.75 0 0 1 3.5 16.75z" />
    </svg>`;
  const GRIP_ICON = `
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="5.5" cy="4" r="1.15" /><circle cx="10.5" cy="4" r="1.15" />
      <circle cx="5.5" cy="8" r="1.15" /><circle cx="10.5" cy="8" r="1.15" />
      <circle cx="5.5" cy="12" r="1.15" /><circle cx="10.5" cy="12" r="1.15" />
    </svg>`;
  const LINK_ICON = `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>`;
  const CLOSE_ICON = `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>`;
  const COPY_ICON = `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h8" />
    </svg>`;
  const CHECK_ICON = `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="m5 12 4.5 4.5L19 7" />
    </svg>`;

  const STYLES = `
    :host {
      all: initial;
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      pointer-events: none;
      color-scheme: light dark;
    }
    * { box-sizing: border-box; }
    .bp-card {
      position: fixed;
      left: 0;
      top: 0;
      display: flex;
      align-items: center;
      gap: 6px;
      max-width: min(420px, calc(100vw - 24px));
      min-height: 40px;
      padding: 8px 10px 8px 12px;
      border-radius: 12px;
      border: 1px solid oklch(0 0 0 / 0.08);
      background: oklch(0.985 0.008 85 / 0.94);
      color: oklch(0.24 0.015 70);
      box-shadow: 0 1px 2px oklch(0 0 0 / 0.06), 0 6px 18px oklch(0 0 0 / 0.1);
      backdrop-filter: blur(8px);
      font: 400 12.5px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
      -webkit-font-smoothing: antialiased;
      text-wrap: pretty;
      cursor: grab;
      user-select: none;
      touch-action: none;
      pointer-events: auto;
      transition: scale 150ms cubic-bezier(0.2, 0, 0, 1),
                  opacity 200ms cubic-bezier(0.2, 0, 0, 1),
                  box-shadow 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .bp-card:hover {
      box-shadow: 0 2px 4px oklch(0 0 0 / 0.08), 0 10px 24px oklch(0 0 0 / 0.13);
    }
    .bp-card:active:not(.is-dragging) { scale: 0.96; }
    .bp-card:focus-visible {
      outline: 2px solid oklch(0.55 0.14 55);
      outline-offset: 2px;
    }
    .bp-card.is-dragging {
      cursor: grabbing;
      box-shadow: 0 4px 8px oklch(0 0 0 / 0.1), 0 16px 32px oklch(0 0 0 / 0.16);
    }
    .bp-card.is-empty { display: none; }
    .bp-card.is-faded { opacity: 0; pointer-events: none; }
    .bp-revive {
      position: fixed;
      left: 0;
      top: 0;
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: transparent;
      pointer-events: auto;
      cursor: pointer;
      touch-action: manipulation;
      transition: scale 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .bp-revive[hidden] { display: none; }
    .bp-revive::before {
      content: "";
      position: absolute;
      background: oklch(0.52 0.13 55 / 0.55);
      border-radius: 999px;
      transition: background-color 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .bp-revive.edge-top::before { left: 8px; right: 8px; top: 6px; height: 3px; }
    .bp-revive.edge-bottom::before { left: 8px; right: 8px; bottom: 6px; height: 3px; }
    .bp-revive.edge-left::before { top: 8px; bottom: 8px; left: 6px; width: 3px; }
    .bp-revive.edge-right::before { top: 8px; bottom: 8px; right: 6px; width: 3px; }
    .bp-revive:hover::before,
    .bp-revive:focus-visible::before { background: oklch(0.52 0.13 55 / 1); }
    .bp-revive:focus-visible { outline: 2px solid oklch(0.55 0.14 55); outline-offset: -2px; }
    .bp-revive:active { scale: 0.96; }
    .bp-rows {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
      flex: 1;
    }
    .bp-row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .bp-row + .bp-row {
      border-top: 1px solid oklch(0 0 0 / 0.07);
      padding-top: 6px;
    }
    .bp-icon {
      flex: none;
      display: inline-flex;
      color: oklch(0.52 0.13 55);
    }
    .bp-icon svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .bp-icon[role="button"] { cursor: pointer; border-radius: 4px; }
    .bp-icon[role="button"]:focus-visible {
      outline: 2px solid oklch(0.55 0.14 55);
      outline-offset: 2px;
    }
    .bp-path {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bp-sep {
      padding-inline: 3px;
      color: oklch(0.5 0.02 70 / 0.6);
    }
    .bp-seg {
      appearance: none;
      border: 0;
      padding: 0 1px;
      border-radius: 4px;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
      text-decoration: underline;
      text-decoration-color: transparent;
      text-underline-offset: 2px;
      transition: color 150ms cubic-bezier(0.2, 0, 0, 1),
                  text-decoration-color 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .bp-seg:hover, .bp-seg:focus-visible {
      color: oklch(0.52 0.13 55);
      text-decoration-color: currentColor;
    }
    .bp-seg:focus-visible {
      outline: 2px solid oklch(0.55 0.14 55);
      outline-offset: 1px;
    }
    .bp-grip {
      flex: none;
      display: inline-flex;
      align-items: center;
      opacity: 0;
      color: currentColor;
      transition: opacity 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .bp-grip svg { width: 14px; height: 14px; fill: currentColor; }
    .bp-card:hover .bp-grip,
    .bp-card:focus-visible .bp-grip,
    .bp-card.is-dragging .bp-grip { opacity: 0.5; }
    .bp-card > .bp-icon { display: none; }
    .bp-card.is-collapsed,
    .bp-card.is-docked:not(.is-dock-open) {
      width: 44px;
      height: 44px;
      min-height: 44px;
      padding: 0;
      border-radius: 14px;
      justify-content: center;
      cursor: pointer;
    }
    .bp-card.is-collapsed .bp-rows,
    .bp-card.is-collapsed .bp-grip,
    .bp-card.is-docked:not(.is-dock-open) .bp-rows,
    .bp-card.is-docked:not(.is-dock-open) .bp-grip { display: none; }
    .bp-card.is-collapsed > .bp-icon,
    .bp-card.is-docked:not(.is-dock-open) > .bp-icon { display: inline-flex; }
    .bp-card.is-collapsed .bp-icon svg,
    .bp-card.is-docked:not(.is-dock-open) .bp-icon svg { width: 18px; height: 18px; }
    .bp-card.is-docked:not(.is-dock-open) {
      width: ${DOCK_TAB_WIDTH}px;
      height: ${DOCK_TAB_HEIGHT}px;
      border-radius: 0 12px 12px 0;
      cursor: grab;
    }
    .bp-card.is-docked.dock-right:not(.is-dock-open) {
      border-radius: 12px 0 0 12px;
    }
    .bp-card.is-dock-open {
      border-radius: 0 12px 12px 0;
    }
    .bp-card.is-dock-open.dock-right {
      border-radius: 12px 0 0 12px;
    }
    .bp-drawer {
      position: fixed;
      left: 0;
      top: 0;
      width: min(340px, calc(100vw - 24px));
      max-height: min(420px, calc(100vh - 24px));
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      border: 1px solid oklch(0 0 0 / 0.08);
      background: oklch(0.985 0.008 85 / 0.97);
      color: oklch(0.24 0.015 70);
      box-shadow: 0 2px 6px oklch(0 0 0 / 0.08), 0 16px 40px oklch(0 0 0 / 0.16);
      backdrop-filter: blur(10px);
      font: 400 12.5px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
      -webkit-font-smoothing: antialiased;
      text-wrap: pretty;
      pointer-events: auto;
      overflow: hidden;
      animation: bp-drawer-in 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    @keyframes bp-drawer-in {
      from { opacity: 0; translate: 0 6px; }
      to { opacity: 1; translate: 0 0; }
    }
    .bp-drawer[hidden] { display: none; }
    .bp-drawer-head {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 10px 10px 14px;
      border-bottom: 1px solid oklch(0 0 0 / 0.07);
    }
    .bp-drawer-head .bp-icon svg { width: 16px; height: 16px; }
    .bp-drawer-title {
      flex: 1;
      min-width: 0;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bp-drawer-close {
      position: relative;
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: oklch(0.5 0.015 70);
      cursor: pointer;
      transition: scale 150ms cubic-bezier(0.2, 0, 0, 1),
                  opacity 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .bp-drawer-close::after { content: ""; position: absolute; inset: -4px; }
    .bp-drawer-close svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
    }
    .bp-drawer-close:hover { opacity: 0.7; }
    .bp-drawer-close:active { scale: 0.96; }
    .bp-drawer-close:focus-visible { outline: 2px solid oklch(0.55 0.14 55); outline-offset: 2px; }
    .bp-drawer-crumb {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px;
      padding: 8px 14px;
      border-bottom: 1px solid oklch(0 0 0 / 0.07);
      color: oklch(0.5 0.015 70);
      font-size: 11.5px;
    }
    .bp-drawer-crumb button {
      border: 0;
      padding: 2px 3px;
      border-radius: 4px;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .bp-drawer-crumb button:hover,
    .bp-drawer-crumb button:focus-visible {
      color: oklch(0.52 0.13 55);
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    .bp-drawer-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px;
      overflow-y: auto;
    }
    .bp-drawer-row {
      display: flex;
      align-items: center;
      gap: 2px;
      border-radius: 8px;
      transition: background-color 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .bp-drawer-row:hover { background: oklch(0.5 0.02 70 / 0.09); }
    .bp-drawer-row.is-active { background: oklch(0.55 0.14 55 / 0.1); }
    .bp-drawer-row.is-active .bp-drawer-item { color: oklch(0.45 0.1 55); font-weight: 600; }
    .bp-drawer-item.is-path-active { color: oklch(0.45 0.1 55); font-weight: 600; background: oklch(0.55 0.14 55 / 0.1); }
    .bp-drawer-item {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
      min-height: 36px;
      padding: 6px 8px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      text-decoration: none;
      cursor: pointer;
      transition: scale 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .bp-drawer-item:active { scale: 0.96; }
    .bp-drawer-item:focus-visible { outline: 2px solid oklch(0.55 0.14 55); outline-offset: -2px; }
    .bp-drawer-item .bp-icon svg { width: 14px; height: 14px; }
    .bp-drawer-copy {
      position: relative;
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: oklch(0.5 0.015 70);
      opacity: 0;
      cursor: pointer;
      transition: opacity 150ms cubic-bezier(0.2, 0, 0, 1),
                  scale 150ms cubic-bezier(0.2, 0, 0, 1),
                  color 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .bp-drawer-copy::after { content: ""; position: absolute; inset: -4px; }
    .bp-drawer-copy svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .bp-drawer-row:hover .bp-drawer-copy,
    .bp-drawer-row:focus-within .bp-drawer-copy,
    .bp-drawer-copy.is-copied { opacity: 1; }
    .bp-drawer-copy:focus-visible { outline: 2px solid oklch(0.55 0.14 55); outline-offset: 2px; }
    .bp-drawer-copy:active { scale: 0.96; }
    .bp-drawer-copy.is-copied { color: oklch(0.52 0.13 55); }
    .bp-drawer-item-text {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bp-drawer-count {
      flex: none;
      color: oklch(0.5 0.015 70);
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    .bp-drawer-empty {
      margin: 0;
      padding: 16px;
      text-align: center;
      color: oklch(0.5 0.015 70);
      font-size: 12px;
    }
    @media (pointer: coarse) {
      .bp-card { min-height: 44px; }
      .bp-drawer-item { min-height: 44px; }
      .bp-drawer-copy { opacity: 1; min-width: 40px; min-height: 40px; }
    }
    @media (prefers-color-scheme: dark) {
      .bp-card {
        border-color: oklch(1 0 0 / 0.12);
        background: oklch(0.21 0.008 70 / 0.92);
        color: oklch(0.93 0.01 85);
        box-shadow: 0 1px 2px oklch(0 0 0 / 0.4), 0 8px 24px oklch(0 0 0 / 0.45);
      }
      .bp-row + .bp-row { border-top-color: oklch(1 0 0 / 0.1); }
      .bp-sep { color: oklch(0.93 0.01 85 / 0.55); }
      .bp-icon { color: oklch(0.74 0.12 60); }
      .bp-seg:hover, .bp-seg:focus-visible { color: oklch(0.74 0.12 60); }
      .bp-drawer {
        border-color: oklch(1 0 0 / 0.12);
        background: oklch(0.2 0.008 70 / 0.97);
        color: oklch(0.93 0.01 85);
        box-shadow: 0 2px 8px oklch(0 0 0 / 0.4), 0 18px 44px oklch(0 0 0 / 0.5);
      }
      .bp-drawer-head, .bp-drawer-crumb { border-bottom-color: oklch(1 0 0 / 0.1); }
      .bp-drawer-close, .bp-drawer-count, .bp-drawer-empty, .bp-drawer-crumb { color: oklch(0.7 0.012 80); }
      .bp-drawer-row:hover { background: oklch(1 0 0 / 0.07); }
      .bp-drawer-row.is-active { background: oklch(0.74 0.12 60 / 0.14); }
      .bp-drawer-row.is-active .bp-drawer-item,
      .bp-drawer-item.is-path-active { color: oklch(0.82 0.1 70); }
      .bp-drawer-item.is-path-active { background: oklch(0.74 0.12 60 / 0.14); }
      .bp-drawer-copy { color: oklch(0.7 0.012 80); }
      .bp-drawer-copy.is-copied { color: oklch(0.74 0.12 60); }
      .bp-revive::before { background: oklch(0.74 0.12 60 / 0.65); }
      .bp-revive:hover::before, .bp-revive:focus-visible::before { background: oklch(0.74 0.12 60); }
    }
    @media (prefers-reduced-motion: reduce) {
      .bp-card, .bp-grip, .bp-seg, .bp-drawer-close, .bp-drawer-item,
      .bp-drawer-row, .bp-drawer-copy, .bp-revive, .bp-revive::before { transition: none; }
      .bp-drawer { animation: none; }
    }
  `;

  const host = document.createElement("div");
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = STYLES;

  const parseSvg = (markup) => {
    const svgMarkup = markup.includes("xmlns=")
      ? markup
      : markup.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
    const doc = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
    return document.importNode(doc.documentElement, true);
  };

  const card = document.createElement("div");
  card.className = "bp-card is-empty";
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");
  card.setAttribute("aria-pressed", "false");
  card.setAttribute("aria-label", t("badgeAria"));

  const rows = document.createElement("div");
  rows.className = "bp-rows";

  const folderIcon = document.createElement("span");
  folderIcon.className = "bp-icon";
  folderIcon.replaceChildren(parseSvg(FOLDER_ICON));

  const grip = document.createElement("span");
  grip.className = "bp-grip";
  grip.replaceChildren(parseSvg(GRIP_ICON));

  card.append(rows, folderIcon, grip);

  const drawer = document.createElement("div");
  drawer.className = "bp-drawer";
  drawer.hidden = true;
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-label", t("drawerAria"));

  const drawerHead = document.createElement("div");
  drawerHead.className = "bp-drawer-head";
  const drawerHeadIcon = document.createElement("span");
  drawerHeadIcon.className = "bp-icon";
  drawerHeadIcon.replaceChildren(parseSvg(FOLDER_ICON));
  const drawerTitle = document.createElement("span");
  drawerTitle.className = "bp-drawer-title";
  const drawerClose = document.createElement("button");
  drawerClose.type = "button";
  drawerClose.className = "bp-drawer-close";
  drawerClose.setAttribute("aria-label", t("drawerClose"));
  drawerClose.replaceChildren(parseSvg(CLOSE_ICON));
  drawerHead.append(drawerHeadIcon, drawerTitle, drawerClose);

  const drawerCrumb = document.createElement("div");
  drawerCrumb.className = "bp-drawer-crumb";
  const drawerBody = document.createElement("div");
  drawerBody.className = "bp-drawer-body";
  drawer.append(drawerHead, drawerCrumb, drawerBody);

  const revive = document.createElement("div");
  revive.className = "bp-revive";
  revive.hidden = true;
  revive.setAttribute("role", "button");
  revive.setAttribute("tabindex", "0");
  revive.setAttribute("aria-label", t("badgeShow"));

  shadow.append(style, card, drawer, revive);

  const mount = () => {
    if (!document.documentElement) return false;
    document.documentElement.append(host);
    return true;
  };
  if (!mount()) {
    const observer = new MutationObserver(() => {
      if (mount()) observer.disconnect();
    });
    observer.observe(document, { childList: true });
  }

  let settings = sanitizeSettings(DEFAULT_SETTINGS);
  let settingsTouched = false;
  let currentPaths = [];
  let collapsed = false;
  let dockPinned = false;
  let dockCloseTimer = null;
  let hideTimer = null;
  let hoveredOrFocused = false;
  let drawerOpen = false;
  let currentDrawerFolderId = null;
  let revivedAt = 0;
  let pathRequestId = 0;
  let lastUrl = location.href;
  let urlPollTimer = null;
  let frameId = null;
  let pointer = null;

  const dockAnchor = () => {
    const coords =
      settings.position === "custom"
        ? settings.custom
        : PRESETS[settings.position] ?? PRESETS[DEFAULT_SETTINGS.position];
    return { side: coords.nx < 0.5 ? "left" : "right", ny: coords.ny };
  };

  const applyPosition = () => {
    if (!card.isConnected || card.classList.contains("is-empty")) return;

    if (settings.docked) {
      const { side, ny } = dockAnchor();
      card.classList.toggle("dock-right", side === "right");
      const expanded = card.classList.contains("is-dock-open");
      if (expanded) {
        const { width, height } = card.getBoundingClientRect();
        const tabTop = clamp(
          ny * Math.max(0, window.innerHeight - DOCK_TAB_HEIGHT),
          0,
          Math.max(0, window.innerHeight - DOCK_TAB_HEIGHT),
        );
        const top = clamp(
          tabTop - (height - DOCK_TAB_HEIGHT) / 2,
          8,
          Math.max(8, window.innerHeight - height - 8),
        );
        card.style.left = `${Math.max(0, side === "left" ? 0 : window.innerWidth - width)}px`;
        card.style.top = `${Math.round(top)}px`;
      } else {
        const maxTop = Math.max(0, window.innerHeight - DOCK_TAB_HEIGHT);
        card.style.left = `${Math.max(0, side === "left" ? 0 : window.innerWidth - DOCK_TAB_WIDTH)}px`;
        card.style.top = `${Math.round(clamp(ny * maxTop, 0, maxTop))}px`;
      }
      return;
    }

    const { width, height } = card.getBoundingClientRect();
    const { left, top } = coordinatesFor(settings, width, height, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    if (drawerOpen) positionDrawer();
    if (!revive.hidden) positionRevive();
  };

  const schedulePosition = () => {
    if (frameId !== null) return;
    frameId = requestAnimationFrame(() => {
      frameId = null;
      applyPosition();
    });
  };

  const normalizeEntry = (entry) =>
    typeof entry === "string"
      ? { pathText: entry, path: entry.split(PATH_SEPARATOR), folderIds: [] }
      : {
          pathText: entry.pathText ?? (entry.path ?? []).join(PATH_SEPARATOR),
          path: entry.path ?? (entry.pathText ?? "").split(PATH_SEPARATOR),
          folderIds: entry.folderIds ?? [],
        };

  const positionRevive = () => {
    if (revive.hidden) return;
    const cardRect = card.getBoundingClientRect();
    const cx = cardRect.left + cardRect.width / 2;
    const cy = cardRect.top + cardRect.height / 2;
    const dx = Math.min(cx, window.innerWidth - cx);
    const dy = Math.min(cy, window.innerHeight - cy);
    const edge =
      dy <= dx
        ? cy < window.innerHeight / 2
          ? "edge-top"
          : "edge-bottom"
        : cx < window.innerWidth / 2
          ? "edge-left"
          : "edge-right";

    revive.classList.remove("edge-top", "edge-bottom", "edge-left", "edge-right");
    revive.classList.add(edge);
    const left =
      edge === "edge-left" ? 0
        : edge === "edge-right" ? Math.max(0, window.innerWidth - 44)
          : clamp(cx - 22, 0, Math.max(0, window.innerWidth - 44));
    const top =
      edge === "edge-top" ? 0
        : edge === "edge-bottom" ? Math.max(0, window.innerHeight - 44)
          : clamp(cy - 22, 0, Math.max(0, window.innerHeight - 44));
    revive.style.left = `${Math.round(left)}px`;
    revive.style.top = `${Math.round(top)}px`;
  };

  const positionDrawer = () => {
    if (drawer.hidden) return;
    const { width, height } = drawer.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const gap = 8;
    let left = cardRect.right + gap;
    if (left + width > window.innerWidth - 8) left = cardRect.left - width - gap;
    if (left < 8) left = clamp(cardRect.left, 8, Math.max(8, window.innerWidth - width - 8));
    const top = clamp(cardRect.top, 8, Math.max(8, window.innerHeight - height - 8));
    drawer.style.left = `${Math.round(left)}px`;
    drawer.style.top = `${Math.round(top)}px`;
  };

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

  const createDrawerGlyph = (markup) => {
    const span = document.createElement("span");
    span.className = "bp-icon";
    span.replaceChildren(parseSvg(markup));
    return span;
  };

  const copyText = async (text) => {
    if (!text) return false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall back for non-secure contexts.
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;opacity:0;pointer-events:none;left:-9999px;";
    document.documentElement.append(area);
    area.focus();
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    return copied;
  };

  const createDrawerBookmarkRow = (item, isActive = false) => {
    const row = document.createElement("div");
    row.className = `bp-drawer-row${isActive ? " is-active" : ""}`;

    const link = document.createElement("a");
    link.className = "bp-drawer-item";
    link.href = item.url || "#";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = item.url || "";
    if (isActive) link.setAttribute("aria-current", "true");
    const label = document.createElement("span");
    label.className = "bp-drawer-item-text";
    label.textContent = item.title || item.url || t("untitled");
    link.append(createDrawerGlyph(LINK_ICON), label);

    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "bp-drawer-copy";
    copy.setAttribute("aria-label", t("copyLinkOf", label.textContent));
    copy.title = t("copyLink");
    copy.replaceChildren(parseSvg(COPY_ICON));
    copy.addEventListener("click", async (event) => {
      event.stopPropagation();
      if (!(await copyText(item.url || ""))) return;
      copy.classList.add("is-copied");
      copy.title = t("copied");
      copy.setAttribute("aria-label", t("copied"));
      copy.replaceChildren(parseSvg(CHECK_ICON));
      setTimeout(() => {
        copy.classList.remove("is-copied");
        copy.title = t("copyLink");
        copy.setAttribute("aria-label", t("copyLinkOf", label.textContent));
        copy.replaceChildren(parseSvg(COPY_ICON));
      }, 1200);
    });

    row.append(link, copy);
    return row;
  };

  const loadDrawerFolder = async (folderId) => {
    const [chainResponse, folderResponse] = await Promise.all([
      browser.runtime.sendMessage({ type: "GET_FOLDER_CHAIN", folderId }),
      browser.runtime.sendMessage({ type: "GET_FOLDER", id: folderId }),
    ]);
    const chain = chainResponse?.chain ?? [];
    const folder = folderResponse?.folder;
    if (!folder) return;
    currentDrawerFolderId = folderId;

    const activeUrl = normalizeUrl(location.href);
    const activeFolderIds = new Set(currentPaths.flatMap((entry) => entry.folderIds ?? []));

    drawerTitle.textContent = folder.title;
    const crumbFragment = document.createDocumentFragment();
    chain.forEach((item, index) => {
      if (index > 0) {
        const sep = document.createElement("span");
        sep.className = "bp-sep";
        sep.textContent = "›";
        crumbFragment.append(sep);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.title;
      button.title = t("openFolder", item.title);
      button.addEventListener("click", () => loadDrawerFolder(item.id));
      crumbFragment.append(button);
    });
    drawerCrumb.replaceChildren(crumbFragment);

    const fragment = document.createDocumentFragment();
    let activeRow = null;
    for (const child of folder.folders) {
      const isPathActive = activeFolderIds.has(child.id);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `bp-drawer-item${isPathActive ? " is-path-active" : ""}`;
      if (isPathActive) button.setAttribute("aria-current", "location");
      const label = document.createElement("span");
      label.className = "bp-drawer-item-text";
      label.textContent = child.title;
      const count = document.createElement("span");
      count.className = "bp-drawer-count";
      count.textContent = String(child.totalCount);
      button.append(createDrawerGlyph(FOLDER_ICON), label, count);
      button.addEventListener("click", () => loadDrawerFolder(child.id));
      fragment.append(button);
    }
    for (const item of folder.bookmarks) {
      const isActive = activeUrl !== "" && normalizeUrl(item.url) === activeUrl;
      const row = createDrawerBookmarkRow(item, isActive);
      if (isActive) activeRow = row;
      fragment.append(row);
    }
    if (!fragment.childNodes.length) {
      const empty = document.createElement("p");
      empty.className = "bp-drawer-empty";
      empty.textContent = t("emptyFolder");
      fragment.append(empty);
    }
    drawerBody.replaceChildren(fragment);
    if (activeRow) {
      requestAnimationFrame(() => {
        activeRow.scrollIntoView({ block: "nearest" });
      });
    }
    positionDrawer();
  };

  const closeDrawer = () => {
    drawerOpen = false;
    currentDrawerFolderId = null;
    drawer.hidden = true;
    armHideTimer();
  };

  const openFolder = async (folderId) => {
    if (!folderId) return;
    drawerOpen = true;
    drawer.hidden = false;
    armHideTimer();
    try {
      await loadDrawerFolder(folderId);
      // If the sidebar is already open, sync the same branch there too.
      browser.runtime
        .sendMessage({ type: "OPEN_BRANCH", folderId, url: location.href })
        .catch(() => {});
    } catch (error) {
      closeDrawer();
      console.error("Bookmarks Path Plox: could not open branch", error);
    }
  };

  const createSegment = (label, folderId) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bp-seg";
    button.textContent = label;
    button.title = t("segmentTitle", label);
    button.addEventListener("pointerdown", (event) => event.stopPropagation());
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      openFolder(folderId);
    });
    return button;
  };

  const createPathSpan = (entry) => {
    const span = document.createElement("span");
    span.className = "bp-path";
    span.dir = "auto";
    const segments = settings.omitRoot ? entry.path.slice(1) : entry.path;
    const ids = settings.omitRoot ? entry.folderIds.slice(1) : entry.folderIds;

    if (segments.length === 0) return span;

    if (settings.pathMode === "leaf") {
      span.append(createSegment(segments.at(-1), ids.at(-1)));
      return span;
    }

    segments.forEach((segment, index) => {
      if (index > 0) {
        const sep = document.createElement("span");
        sep.className = "bp-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "›";
        span.append(sep);
      }
      span.append(createSegment(segment, ids[index]));
    });
    return span;
  };

  const renderPaths = (paths) => {
    currentPaths = (Array.isArray(paths) ? paths : []).map(normalizeEntry);
    if (currentPaths.length === 0) {
      card.classList.add("is-empty");
      card.removeAttribute("title");
      rows.replaceChildren();
      armHideTimer();
      return;
    }

    card.classList.remove("is-empty");
    const fragment = document.createDocumentFragment();
    for (const entry of currentPaths) {
      const row = document.createElement("div");
      row.className = "bp-row";
      const icon = folderIcon.cloneNode(true);
      if (settings.omitRoot && entry.path.length === 1) {
        const rootId = entry.folderIds.at(-1);
        icon.setAttribute("role", "button");
        icon.setAttribute("tabindex", "0");
        icon.setAttribute("aria-label", t("segmentTitle", entry.pathText));
        icon.title = t("openFolder", entry.pathText);
        icon.addEventListener("pointerdown", (event) => event.stopPropagation());
        icon.addEventListener("click", (event) => {
          event.stopPropagation();
          openFolder(rootId);
        });
        icon.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openFolder(rootId);
          }
        });
      }
      row.append(icon, createPathSpan(entry));
      fragment.append(row);
    }
    rows.replaceChildren(fragment);
    const fullPaths = currentPaths.map((entry) => entry.pathText);
    card.title = fullPaths.join("\n");
    card.setAttribute("aria-label", t("badgeAriaPaths", fullPaths.join("; ")));
    schedulePosition();
    wake();
  };

  const requestPaths = async (attempt = 0) => {
    const id = ++pathRequestId;
    const requestUrl = location.href;
    lastUrl = requestUrl;
    try {
      const response = await browser.runtime.sendMessage({
        type: "GET_PATHS",
        url: requestUrl,
      });
      if (id !== pathRequestId) return;
      if (location.href !== requestUrl) {
        requestPaths();
        return;
      }
      if (response?.type === "PATHS") renderPaths(response.paths);
    } catch {
      if (attempt < 1 && id === pathRequestId) {
        setTimeout(() => requestPaths(attempt + 1), 350);
      }
    }
  };

  // SPA routers can change the page URL in the page world without dispatching
  // an event visible to this isolated content-script world.
  const checkUrlChange = () => {
    const currentUrl = location.href;
    if (currentUrl === lastUrl) return;
    lastUrl = currentUrl;
    requestPaths();
  };
  const startUrlPolling = () => {
    if (urlPollTimer !== null) return;
    urlPollTimer = setInterval(checkUrlChange, URL_POLL_INTERVAL);
  };
  const stopUrlPolling = () => {
    if (urlPollTimer === null) return;
    clearInterval(urlPollTimer);
    urlPollTimer = null;
  };

  const setFaded = (faded) => {
    card.classList.toggle("is-faded", faded);
    card.setAttribute("aria-hidden", String(faded));
    card.tabIndex = faded ? -1 : 0;
    revive.hidden = !faded;
    if (faded) positionRevive();
  };

  const reviveCard = () => {
    revivedAt = Date.now();
    wake();
  };

  const armHideTimer = () => {
    clearTimeout(hideTimer);
    hideTimer = null;
    if (
      !settings.autoHide ||
      settings.docked ||
      hoveredOrFocused ||
      drawerOpen ||
      card.classList.contains("is-empty")
    ) return;
    hideTimer = setTimeout(() => {
      hideTimer = null;
      if (hoveredOrFocused) return;
      setFaded(true);
    }, settings.autoHideDelay * 1000);
  };

  const wake = () => {
    if (!settings.autoHide || settings.docked) {
      clearTimeout(hideTimer);
      hideTimer = null;
      setFaded(false);
      return;
    }
    setFaded(false);
    armHideTimer();
  };

  const syncHoverFocus = (show = false) => {
    hoveredOrFocused = card.matches(":hover") || card.contains(document.activeElement);
    if (show) setFaded(false);
    armHideTimer();
  };

  const setDockOpen = (open) => {
    if (!settings.docked) return;
    clearTimeout(dockCloseTimer);
    card.classList.toggle("is-dock-open", open);
    schedulePosition();
  };

  const scheduleDockClose = () => {
    clearTimeout(dockCloseTimer);
    dockCloseTimer = setTimeout(() => {
      if (card.matches(":hover") || card.contains(document.activeElement) || dockPinned) return;
      setDockOpen(false);
    }, 220);
  };

  const saveSettings = async (patch) => {
    settingsTouched = true;
    settings = sanitizeSettings({ ...settings, ...patch });
    await browser.storage.local.set({ [STORAGE_KEY]: settings });
  };

  const currentPosition = (width, height) => {
    const parsedLeft = parseFloat(card.style.left);
    const parsedTop = parseFloat(card.style.top);
    if (Number.isFinite(parsedLeft) && Number.isFinite(parsedTop)) {
      return { left: parsedLeft, top: parsedTop };
    }
    return coordinatesFor(settings, width, height, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
  };

  const saveCustomPosition = async () => {
    const { width, height } = card.getBoundingClientRect();
    const margin = settings.margin;
    const availableWidth = Math.max(1, window.innerWidth - margin * 2 - width);
    const availableHeight = Math.max(1, window.innerHeight - margin * 2 - height);
    const { left, top } = currentPosition(width, height);

    await saveSettings({
      position: "custom",
      custom: {
        nx: clamp((left - margin) / availableWidth, 0, 1),
        ny: clamp((top - margin) / availableHeight, 0, 1),
      },
    });
  };

  const saveDockPosition = async () => {
    const maxTop = Math.max(1, window.innerHeight - DOCK_TAB_HEIGHT);
    const top = parseFloat(card.style.top) || 0;
    const { side } = dockAnchor();
    await saveSettings({
      position: "custom",
      custom: { nx: side === "left" ? 0 : 1, ny: clamp(top / maxTop, 0, 1) },
    });
  };

  const toggleCollapsed = () => {
    collapsed = !collapsed;
    card.classList.toggle("is-collapsed", collapsed);
    card.setAttribute("aria-pressed", String(collapsed));
    card.setAttribute(
      "aria-label",
      collapsed ? t("badgeShow") : t("badgeHide"),
    );
    schedulePosition();
  };

  card.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const { width, height } = card.getBoundingClientRect();
    const { left, top } = currentPosition(width, height);
    pointer = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originLeft: left,
      originTop: top,
      dockDrag: settings.docked && !card.classList.contains("is-dock-open"),
      moved: false,
    };
    try {
      card.setPointerCapture(event.pointerId);
    } catch {
      // Some synthetic events have no active pointer to capture.
    }
  });

  card.addEventListener("pointermove", (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const dx = event.clientX - pointer.startX;
    const dy = event.clientY - pointer.startY;
    if (!pointer.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;

    pointer.moved = true;
    card.classList.add("is-dragging");

    if (pointer.dockDrag) {
      const maxTop = Math.max(0, window.innerHeight - DOCK_TAB_HEIGHT);
      card.style.top = `${Math.round(clamp(pointer.originTop + dy, 0, maxTop))}px`;
      return;
    }

    const { width, height } = card.getBoundingClientRect();
    const margin = settings.margin;
    const left = clamp(
      pointer.originLeft + dx,
      margin,
      Math.max(margin, window.innerWidth - margin - width),
    );
    const top = clamp(
      pointer.originTop + dy,
      margin,
      Math.max(margin, window.innerHeight - margin - height),
    );
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
  });

  const finishDrag = (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (Date.now() - revivedAt < 300) {
      pointer = null;
      card.classList.remove("is-dragging");
      return;
    }
    const { moved, dockDrag } = pointer;
    pointer = null;
    card.classList.remove("is-dragging");
    if (moved) {
      if (dockDrag) saveDockPosition().catch(console.error);
      else saveCustomPosition().catch(console.error);
    } else if (settings.docked) {
      dockPinned = !dockPinned;
      setDockOpen(dockPinned || card.matches(":hover"));
    } else {
      toggleCollapsed();
    }
  };
  card.addEventListener("pointerup", finishDrag);
  card.addEventListener("pointercancel", (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    pointer = null;
    card.classList.remove("is-dragging");
  });

  card.addEventListener("pointerenter", () => {
    if (settings.docked) setDockOpen(true);
    else syncHoverFocus(true);
  });
  card.addEventListener("pointerleave", () => {
    if (settings.docked) scheduleDockClose();
    else syncHoverFocus();
  });
  card.addEventListener("focusin", () => {
    if (settings.docked) setDockOpen(true);
    else syncHoverFocus(true);
  });
  card.addEventListener("focusout", () => {
    if (settings.docked) scheduleDockClose();
    else syncHoverFocus();
  });

  card.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && settings.docked) {
      dockPinned = false;
      setDockOpen(false);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (settings.docked) {
        dockPinned = !dockPinned;
        setDockOpen(dockPinned);
      } else {
        toggleCollapsed();
      }
      return;
    }
    if (settings.docked) return;
    const directions = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 24 : 8;
    const { width, height } = card.getBoundingClientRect();
    const margin = settings.margin;
    const { left, top } = currentPosition(width, height);
    card.style.left = `${clamp(
      left + direction[0] * step,
      margin,
      Math.max(margin, window.innerWidth - margin - width),
    )}px`;
    card.style.top = `${clamp(
      top + direction[1] * step,
      margin,
      Math.max(margin, window.innerHeight - margin - height),
    )}px`;
    saveCustomPosition().catch(console.error);
  });

  const applySettingsUI = () => {
    card.classList.toggle("is-docked", settings.docked);
    if (settings.docked) {
      card.classList.remove("is-collapsed");
      collapsed = false;
      setDockOpen(dockPinned);
    } else {
      dockPinned = false;
      card.classList.remove("is-dock-open", "dock-right");
    }
    card.setAttribute("aria-pressed", String(settings.docked ? dockPinned : collapsed));
    renderPaths(currentPaths);
    schedulePosition();
    wake();
  };

  revive.addEventListener("pointerenter", () => {
    if (settings.autoHide && !settings.docked) reviveCard();
  });
  revive.addEventListener("click", (event) => {
    event.stopPropagation();
    reviveCard();
  });
  revive.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      reviveCard();
    }
  });

  onChange(() => {
    card.setAttribute("aria-label", t("badgeAria"));
    drawer.setAttribute("aria-label", t("drawerAria"));
    drawerClose.setAttribute("aria-label", t("drawerClose"));
    revive.setAttribute("aria-label", t("badgeShow"));
    renderPaths(currentPaths);
    if (drawerOpen && currentDrawerFolderId) {
      loadDrawerFolder(currentDrawerFolderId).catch(console.error);
    }
  });

  drawerClose.addEventListener("click", closeDrawer);
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!drawerOpen) return;
      const path = event.composedPath();
      if (!path.includes(drawer) && !path.includes(card)) closeDrawer();
    },
    { passive: true },
  );
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drawerOpen) closeDrawer();
  });
  window.addEventListener("resize", positionDrawer, { passive: true });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[STORAGE_KEY]) return;
    settingsTouched = true;
    settings = sanitizeSettings(changes[STORAGE_KEY].newValue);
    applySettingsUI();
  });

  browser.runtime.onMessage.addListener((message) => {
    if (message?.type === "PATHS_INVALIDATED") requestPaths();
    if (message?.type === "REVEAL_PATH") wake();
  });

  window.addEventListener("resize", schedulePosition, { passive: true });
  window.addEventListener("pageshow", () => {
    startUrlPolling();
    requestPaths();
  });
  window.addEventListener("popstate", () => requestPaths());
  window.addEventListener("hashchange", () => requestPaths());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      startUrlPolling();
      requestPaths();
      wake();
    } else {
      stopUrlPolling();
    }
  });
  window.addEventListener("pagehide", stopUrlPolling);

  for (const method of ["pushState", "replaceState"]) {
    const original = history[method];
    history[method] = function patched(...args) {
      const result = original.apply(this, args);
      requestPaths();
      return result;
    };
  }

  loadSettings()
    .then((loaded) => {
      if (settingsTouched) return;
      settings = loaded;
      applySettingsUI();
    })
    .catch(console.error);
  startUrlPolling();
  requestPaths();
})();
