// Renders the app tab bar from state pushed by AppTabsManager (index.js).
// Each tab is a select button plus, for app tabs, a separate close button, so
// both are reachable with Tab and work with Enter or Space. Delete on a
// focused app tab closes it, and Ctrl+W closes the tab whose page has focus
// (handled in index.js).
const container = document.getElementById("tabs");

function iconFor(tab) {
  if (tab.id === "teams") {
    const badge = document.createElement("span");
    badge.className = "icon teams-icon";
    badge.textContent = "T";
    return badge;
  }
  if (tab.favicon) {
    const img = document.createElement("img");
    img.className = "icon";
    img.alt = "";
    img.src = tab.favicon;
    return img;
  }
  return null;
}

function render({ activeId, tabs }) {
  // Keep keyboard focus on the same tab across re-renders.
  const focusedId = document.activeElement?.closest?.("[data-tab-id]")?.dataset.tabId;
  const focusedClose = document.activeElement?.classList?.contains("close");
  container.replaceChildren();

  for (const tab of tabs) {
    const selected = tab.id === activeId;
    const wrapper = document.createElement("div");
    wrapper.className = "tab";
    wrapper.dataset.tabId = tab.id;
    wrapper.classList.toggle("selected", selected);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "tab-select";
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(selected));
    button.title = tab.title;

    const icon = iconFor(tab);
    if (icon) button.append(icon);

    const title = document.createElement("span");
    title.className = "title";
    title.textContent = tab.title;
    button.append(title);

    button.addEventListener("click", () => globalThis.appTabsApi.select(tab.id));
    wrapper.append(button);

    if (tab.closable) {
      const close = document.createElement("button");
      close.type = "button";
      close.className = "close";
      close.textContent = "×";
      close.title = "Close tab (Ctrl+W)";
      close.setAttribute("aria-label", `Close ${tab.title}`);
      close.addEventListener("click", () => globalThis.appTabsApi.close(tab.id));
      wrapper.append(close);

      button.addEventListener("keydown", (event) => {
        if (event.key === "Delete") globalThis.appTabsApi.close(tab.id);
      });
      // Middle-click closes, as in a browser.
      wrapper.addEventListener("auxclick", (event) => {
        if (event.button === 1) globalThis.appTabsApi.close(tab.id);
      });
    }
    container.append(wrapper);

    if (tab.id === focusedId) {
      (focusedClose ? wrapper.querySelector(".close") : button)?.focus();
    }
  }
}

globalThis.appTabsApi.onState(render);
