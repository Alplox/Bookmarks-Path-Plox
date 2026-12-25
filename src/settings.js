/* Shared position and settings utilities (classic script, no modules). */
(() => {
  "use strict";

  const STORAGE_KEY = "bpSettings";
  const PATH_SEPARATOR = " › ";

  const DEFAULT_SETTINGS = Object.freeze({
    position: "top-right",
    lastPreset: "top-right",
    margin: 12,
    custom: Object.freeze({ nx: 1, ny: 0 }),
    pathMode: "full", // "full" | "leaf"
    omitRoot: false,
    autoHide: false,
    autoHideDelay: 5, // seconds of inactivity
    docked: false,
  });

  const PRESETS = Object.freeze({
    "top-left": Object.freeze({ nx: 0, ny: 0, labelKey: "presetTopLeft" }),
    "top-center": Object.freeze({ nx: 0.5, ny: 0, labelKey: "presetTopCenter" }),
    "top-right": Object.freeze({ nx: 1, ny: 0, labelKey: "presetTopRight" }),
    "middle-left": Object.freeze({ nx: 0, ny: 0.5, labelKey: "presetMiddleLeft" }),
    "middle-center": Object.freeze({ nx: 0.5, ny: 0.5, labelKey: "presetMiddleCenter" }),
    "middle-right": Object.freeze({ nx: 1, ny: 0.5, labelKey: "presetMiddleRight" }),
    "bottom-left": Object.freeze({ nx: 0, ny: 1, labelKey: "presetBottomLeft" }),
    "bottom-center": Object.freeze({ nx: 0.5, ny: 1, labelKey: "presetBottomCenter" }),
    "bottom-right": Object.freeze({ nx: 1, ny: 1, labelKey: "presetBottomRight" }),
  });

  const presetLabel = (key) => {
    const labelKey = PRESETS[key]?.labelKey;
    return labelKey && globalThis.browser?.i18n
      ? browser.i18n.getMessage(labelKey) || labelKey
      : labelKey ?? key;
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const sanitizeSettings = (raw = {}) => {
    const position =
      raw.position === "custom" || Object.hasOwn(PRESETS, raw.position)
        ? raw.position
        : DEFAULT_SETTINGS.position;
    const lastPreset = Object.hasOwn(PRESETS, raw.lastPreset)
      ? raw.lastPreset
      : DEFAULT_SETTINGS.lastPreset;
    const margin = Number.isFinite(raw.margin)
      ? clamp(Math.round(raw.margin), 0, 48)
      : DEFAULT_SETTINGS.margin;
    const nx = Number.isFinite(raw.custom?.nx)
      ? clamp(raw.custom.nx, 0, 1)
      : DEFAULT_SETTINGS.custom.nx;
    const ny = Number.isFinite(raw.custom?.ny)
      ? clamp(raw.custom.ny, 0, 1)
      : DEFAULT_SETTINGS.custom.ny;

    return {
      position,
      lastPreset,
      margin,
      custom: { nx, ny },
      pathMode: raw.pathMode === "leaf" ? "leaf" : "full",
      omitRoot: raw.omitRoot === true,
      autoHide: raw.autoHide === true,
      autoHideDelay: Number.isFinite(raw.autoHideDelay)
        ? clamp(Math.round(raw.autoHideDelay), 2, 30)
        : DEFAULT_SETTINGS.autoHideDelay,
      docked: raw.docked === true,
    };
  };

  const loadSettings = async () => {
    const stored = await browser.storage.local.get(STORAGE_KEY);
    return sanitizeSettings(stored[STORAGE_KEY]);
  };

  /** Top-left coordinates of the badge within the viewport. */
  const coordinatesFor = (settings, width, height, viewport) => {
    const margin = clamp(settings.margin, 0, 48);
    const maxLeft = Math.max(margin, viewport.width - margin - width);
    const maxTop = Math.max(margin, viewport.height - margin - height);
    const availableWidth = Math.max(0, maxLeft - margin);
    const availableHeight = Math.max(0, maxTop - margin);

    const coords =
      settings.position === "custom"
        ? settings.custom
        : PRESETS[settings.position] ?? PRESETS[DEFAULT_SETTINGS.position];

    return {
      left: Math.round(clamp(margin + coords.nx * availableWidth, margin, maxLeft)),
      top: Math.round(clamp(margin + coords.ny * availableHeight, margin, maxTop)),
    };
  };

  const formatPath = (pathText, mode) =>
    mode === "leaf" ? pathText.split(PATH_SEPARATOR).at(-1) ?? pathText : pathText;

  globalThis.BookmarkPathSettings = Object.freeze({
    STORAGE_KEY,
    PATH_SEPARATOR,
    DEFAULT_SETTINGS,
    PRESETS,
    clamp,
    sanitizeSettings,
    loadSettings,
    coordinatesFor,
    formatPath,
    presetLabel,
  });
})();
