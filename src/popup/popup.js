(() => {
  "use strict";

  const pathsEl = document.getElementById("paths");
  const optionsBtn = document.getElementById("open-options");
  const sidebarBtn = document.getElementById("open-sidebar");
  const { t } = globalThis.BookmarkPathI18n;

  const showMessage = (text) => {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = text;
    pathsEl.replaceChildren(p);
  };

  const load = async () => {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    const url = tab?.url;
    if (!url || !/^https?:\/\//.test(url)) {
      showMessage(t("popupUnsupported"));
      return;
    }

    const response = await browser.runtime.sendMessage({ type: "GET_PATHS", url });
    const paths = (response?.paths ?? [])
      .map((entry) =>
        typeof entry === "string" ? entry : entry?.pathText ?? "",
      )
      .filter(Boolean);
    if (paths.length === 0) {
      showMessage(t("popupNotBookmarked"));
      return;
    }

    pathsEl.replaceChildren(
      ...paths.map((pathText) => {
        const item = document.createElement("div");
        item.className = "path-item";
        item.textContent = pathText;
        return item;
      }),
    );
  };

  sidebarBtn.addEventListener("click", () => {
    browser.sidebarAction.open().catch(console.error);
  });

  optionsBtn.addEventListener("click", () => {
    browser.runtime.openOptionsPage().catch(console.error);
  });

  load().catch(() => showMessage(t("popupError")));
})();
