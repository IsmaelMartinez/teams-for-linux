// Renders the app tab bar from state pushed by AppTabsManager (index.js).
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
  container.replaceChildren();
  for (const tab of tabs) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tab";
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(tab.id === activeId));
    button.title = tab.title;

    const icon = iconFor(tab);
    if (icon) button.append(icon);

    const title = document.createElement("span");
    title.className = "title";
    title.textContent = tab.title;
    button.append(title);

    button.addEventListener("click", () => globalThis.appTabsApi.select(tab.id));

    if (tab.closable) {
      const close = document.createElement("span");
      close.className = "close";
      close.textContent = "×";
      close.title = "Close tab";
      close.setAttribute("aria-label", `Close ${tab.title}`);
      close.addEventListener("click", (event) => {
        event.stopPropagation();
        globalThis.appTabsApi.close(tab.id);
      });
      button.append(close);
      // Middle-click closes, as in a browser.
      button.addEventListener("auxclick", (event) => {
        if (event.button === 1) globalThis.appTabsApi.close(tab.id);
      });
    }
    container.append(button);
  }
}

globalThis.appTabsApi.onState(render);
