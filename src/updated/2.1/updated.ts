/* What's new in 2.1. It doesn't open by itself, only from the test page. */

(() => {
  pageLanguage.start();
  if (/^Mac/.test(navigator.platform)) document.querySelector(".alt-key")!.textContent = "Option";
  document.querySelector<HTMLElement>(".theme")!.onclick = pageTheme.toggle;
  if (!window.chrome?.tabs) return; // At zoom.k1k1.dev
  const closeEl = document.querySelector("#close") as HTMLElement;
  closeEl.hidden = false;
  closeEl.onclick = async () => {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.id) chrome.tabs.remove(tab.id);
  };
})();
