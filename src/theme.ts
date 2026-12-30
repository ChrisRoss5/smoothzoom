/* The theme of all pages. The CSS follows the system, until the user picks a theme with
the button in the popup, or on the pages about new versions. */
const pageTheme = (() => {
  const { dataset } = document.documentElement;
  const isExtension = !!window.chrome?.storage; // Not at zoom.k1k1.dev
  if (isExtension) {
    // The page can appear before the storage answers, so there's a copy of the theme
    try {
      dataset.theme = localStorage.theme || "system";
    } catch {} // It can be blocked together with cookies
    follow();
  }
  return { follow, isDark, toggle };

  /* At zoom.k1k1.dev, popup.ts calls it with its own storage */
  function follow() {
    const { local } = chrome.storage;
    local.get("theme", ({ theme }) => show(theme));
    local.onChanged.addListener(({ theme }) => {
      if (theme) show(theme.newValue);
    });
  }
  function show(theme: LocalStorage["theme"] | "system" = "system") {
    dataset.theme = theme;
    if (!isExtension) return;
    try {
      localStorage.theme = theme;
    } catch {}
  }
  function toggle() {
    const theme = isDark() ? "light" : "dark";
    if (isExtension) chrome.storage.local.set({ theme });
    else show(theme);
  }
  function isDark() {
    return getComputedStyle(document.documentElement).colorScheme == "dark";
  }
})();
