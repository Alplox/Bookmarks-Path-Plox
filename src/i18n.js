/* Locale loading and language selection (classic script, available in pages and content scripts). */
(() => {
  "use strict";

  // Content scripts can be reinjected into an existing document after a temporary reload.
  if (globalThis.BookmarkPathI18n) return;

  const LOCALE_KEY = "bpLocale";
  const bundles = globalThis.BookmarkPathLocales ?? {};
  const listeners = [];
  let currentLocale = "auto";
  let disposed = false;

  const autoLocale = () => {
    const ui = globalThis.browser?.i18n?.getUILanguage?.()?.toLowerCase() ?? "es";
    return ui.startsWith("en") ? "en" : "es";
  };

  const effectiveLocale = () =>
    currentLocale === "auto" ? autoLocale() : currentLocale;

  const t = (key, ...args) => {
    const list = args.length ? args.map(String) : [];
    const template =
      bundles[effectiveLocale()]?.[key]?.message ??
      bundles.es?.[key]?.message ??
      browser.i18n?.getMessage?.(key, list.length ? list : undefined) ??
      key;
    return template.replace(/\$(\d+)/g, (_, n) => list[Number(n) - 1] ?? "");
  };

  const apply = (root = document) => {
    for (const element of root.querySelectorAll("[data-i18n]")) {
      element.textContent = t(element.dataset.i18n);
    }
    for (const element of root.querySelectorAll("[data-i18n-placeholder]")) {
      element.placeholder = t(element.dataset.i18nPlaceholder);
    }
    for (const element of root.querySelectorAll("[data-i18n-title]")) {
      element.title = t(element.dataset.i18nTitle);
    }
    for (const element of root.querySelectorAll("[data-i18n-aria]")) {
      element.setAttribute("aria-label", t(element.dataset.i18nAria));
    }
  };

  const sync = () => {
    if (disposed) return;
    document.documentElement.lang = effectiveLocale();
    apply();
    for (const listener of listeners) listener();
  };

  const setLocale = async (value) => {
    currentLocale = value === "es" || value === "en" ? value : "auto";
    await browser.storage.local.set({ [LOCALE_KEY]: currentLocale });
    sync();
  };

  const getLocale = () => currentLocale;

  const onChange = (listener) => {
    if (disposed) return () => {};
    listeners.push(listener);
    return () => {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    };
  };

  const handleStorageChanged = (changes, area) => {
    if (area !== "local" || !changes[LOCALE_KEY]) return;
    currentLocale = changes[LOCALE_KEY].newValue ?? "auto";
    sync();
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    browser.storage.onChanged?.removeListener?.(handleStorageChanged);
    listeners.length = 0;
  };

  globalThis.BookmarkPathI18n = Object.freeze({
    LOCALE_KEY,
    t,
    apply,
    sync,
    setLocale,
    getLocale,
    onChange,
    dispose,
  });

  browser.storage.onChanged?.addListener(handleStorageChanged);

  browser.storage.local
    .get(LOCALE_KEY)
    .then((stored) => {
      currentLocale = stored[LOCALE_KEY] ?? "auto";
      sync();
    })
    .catch(() => sync());
})();
