(() => {
  "use strict";

  const {
    STORAGE_KEY,
    DEFAULT_SETTINGS,
    PRESETS,
    sanitizeSettings,
    loadSettings,
    coordinatesFor,
    presetLabel,
  } = globalThis.BookmarkPathSettings;
  const { t, getLocale, setLocale, LOCALE_KEY, onChange } = globalThis.BookmarkPathI18n;

  const grid = document.getElementById("position-grid");
  const viewportEl = document.getElementById("preview-viewport");
  const previewChip = document.getElementById("preview-chip");
  const marginInput = document.getElementById("margin");
  const marginValue = document.getElementById("margin-value");
  const customNote = document.getElementById("custom-note");
  const restoreBtn = document.getElementById("restore-preset");
  const pathModeButtons = [...document.querySelectorAll("#path-mode [data-mode]")];
  const omitRootToggle = document.getElementById("omit-root");
  const autoHideToggle = document.getElementById("auto-hide");
  const autoHideDelayField = document.getElementById("auto-hide-delay-field");
  const autoHideDelayInput = document.getElementById("auto-hide-delay");
  const autoHideDelayValue = document.getElementById("auto-hide-delay-value");
  const dockedToggle = document.getElementById("docked");
  const localeSelect = document.getElementById("locale-select");
  const resetRow = document.getElementById("reset-row");
  const resetBtn = document.getElementById("reset-settings");
  const resetConfirm = document.getElementById("reset-confirm");
  const resetCancel = document.getElementById("reset-cancel");
  const resetAccept = document.getElementById("reset-accept");
  const versionBadge = document.getElementById("version-badge");

  const version = browser.runtime?.getManifest?.().version ?? "0.0.0";
  let versionStatusTimer = null;

  let settings = sanitizeSettings(DEFAULT_SETTINGS);
  const buttons = new Map();
  const presetKeys = Object.keys(PRESETS);

  const persist = async (patch) => {
    settings = sanitizeSettings({ ...settings, ...patch });
    await browser.storage.local.set({ [STORAGE_KEY]: settings });
    updateUI();
  };

  const drawPreview = () => {
    const viewport = viewportEl.getBoundingClientRect();
    const chip = previewChip.getBoundingClientRect();
    const { left, top } = coordinatesFor(settings, chip.width, chip.height, {
      width: viewport.width,
      height: viewport.height,
    });
    previewChip.style.left = `${left}px`;
    previewChip.style.top = `${top}px`;
  };

  const showVersionStatus = (text) => {
    versionBadge.textContent = text;
    clearTimeout(versionStatusTimer);
    versionStatusTimer = setTimeout(() => {
      versionBadge.textContent = `v${version}`;
      versionBadge.title = t("checkUpdates");
    }, 2200);
  };

  const checkUpdates = async () => {
    versionBadge.disabled = true;
    try {
      const requestUpdateCheck = browser.runtime?.["requestUpdateCheck"];
      if (typeof requestUpdateCheck !== "function") {
        showVersionStatus(t("updatesManaged"));
        return;
      }
      const result = await requestUpdateCheck.call(browser.runtime);
      const status = Array.isArray(result) ? result[0] : result?.status;
      if (status === "update_available") showVersionStatus(t("updateAvailable"));
      else if (status === "no_update") showVersionStatus(t("updateNone"));
      else showVersionStatus(t("updatesManaged"));
    } catch {
      showVersionStatus(t("updateCheckFailed"));
    } finally {
      versionBadge.disabled = false;
    }
  };

  const updateUI = () => {
    versionBadge.textContent = `v${version}`;
    versionBadge.title = t("checkUpdates");
    for (const [key, button] of buttons) {
      const selected = settings.position === key;
      button.setAttribute("aria-checked", String(selected));
      button.tabIndex =
        selected || (settings.position === "custom" && settings.lastPreset === key) ? 0 : -1;
    }
    marginInput.value = String(settings.margin);
    marginValue.textContent = t("pixels", settings.margin);
    customNote.hidden = settings.position !== "custom";
    restoreBtn.textContent = t("restorePreset", presetLabel(settings.lastPreset));

    for (const button of pathModeButtons) {
      button.setAttribute("aria-checked", String(button.dataset.mode === settings.pathMode));
    }
    previewChip.textContent =
      settings.pathMode === "leaf" || settings.omitRoot
        ? t("previewLeaf")
        : t("previewPath");

    omitRootToggle.checked = settings.omitRoot;
    autoHideToggle.checked = settings.autoHide;
    autoHideDelayField.hidden = !settings.autoHide;
    autoHideDelayInput.value = String(settings.autoHideDelay);
    autoHideDelayValue.textContent = t("seconds", settings.autoHideDelay);
    dockedToggle.checked = settings.docked;
    localeSelect.value = getLocale();

    drawPreview();
  };

  for (const key of Object.keys(PRESETS)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pos-btn";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", "false");
    button.setAttribute("aria-label", presetLabel(key));
    button.dataset.position = key;

    const dot = document.createElement("span");
    dot.className = "pos-dot";
    button.append(dot);
    button.addEventListener("click", () => {
      persist({ position: key, lastPreset: key }).catch(console.error);
    });

    grid.append(button);
    buttons.set(key, button);
  }

  grid.addEventListener("keydown", (event) => {
    const index = presetKeys.indexOf(event.target?.dataset?.position);
    if (index === -1) return;
    const offsets = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const nextIndex = Math.min(presetKeys.length - 1, Math.max(0, index + offset));
    const nextKey = presetKeys[nextIndex];
    persist({ position: nextKey, lastPreset: nextKey }).catch(console.error);
    buttons.get(nextKey)?.focus();
  });

  restoreBtn.addEventListener("click", () => {
    persist({ position: settings.lastPreset }).catch(console.error);
  });

  for (const button of pathModeButtons) {
    button.addEventListener("click", () => {
      persist({ pathMode: button.dataset.mode }).catch(console.error);
    });
  }

  omitRootToggle.addEventListener("change", () => {
    persist({ omitRoot: omitRootToggle.checked }).catch(console.error);
  });

  autoHideToggle.addEventListener("change", () => {
    persist({ autoHide: autoHideToggle.checked }).catch(console.error);
  });

  autoHideDelayInput.addEventListener("input", () => {
    settings = sanitizeSettings({ ...settings, autoHideDelay: Number(autoHideDelayInput.value) });
    autoHideDelayValue.textContent = t("seconds", settings.autoHideDelay);
  });

  autoHideDelayInput.addEventListener("change", () => {
    browser.storage.local.set({ [STORAGE_KEY]: settings }).catch(console.error);
  });

  dockedToggle.addEventListener("change", () => {
    persist({ docked: dockedToggle.checked }).catch(console.error);
  });

  localeSelect.addEventListener("change", () => {
    setLocale(localeSelect.value).catch(console.error);
  });

  onChange(updateUI);

  const hideResetConfirm = () => {
    resetRow.hidden = false;
    resetConfirm.hidden = true;
  };

  resetBtn.addEventListener("click", () => {
    resetRow.hidden = true;
    resetConfirm.hidden = false;
    resetAccept.focus();
  });

  versionBadge.addEventListener("click", () => {
    checkUpdates().catch(() => {});
  });

  resetCancel.addEventListener("click", hideResetConfirm);

  resetAccept.addEventListener("click", () => {
    browser.storage.local
      .set({ [STORAGE_KEY]: DEFAULT_SETTINGS })
      .then(() =>
        Promise.all([
          browser.storage.local.remove("bpSidebarView"),
          browser.storage.local.remove(LOCALE_KEY),
        ]),
      )
      .then(() => {
        settings = sanitizeSettings(DEFAULT_SETTINGS);
        hideResetConfirm();
        updateUI();
      })
      .catch(console.error);
  });

  marginInput.addEventListener("input", () => {
    settings = sanitizeSettings({ ...settings, margin: Number(marginInput.value) });
    marginValue.textContent = t("pixels", settings.margin);
    drawPreview();
  });

  marginInput.addEventListener("change", () => {
    browser.storage.local.set({ [STORAGE_KEY]: settings }).catch(console.error);
  });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[STORAGE_KEY]) return;
    settings = sanitizeSettings(changes[STORAGE_KEY].newValue);
    updateUI();
  });

  window.addEventListener("resize", drawPreview, { passive: true });
  loadSettings()
    .then((loaded) => {
      settings = loaded;
      updateUI();
    })
    .catch(console.error);
})();
