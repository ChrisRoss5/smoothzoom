/* All versions with a page about what's new, the newest one first, and when they came to
the Chrome Web Store. Without a date, the pages show none. */
(() => {
  const versions: { [version: string]: string } = {
    "2.1": "",
    "2.0": "2026-12-28",
  };
  const { getText } = pageLanguage;
  const buttonEl = document.querySelector<HTMLElement>("button.version");
  let menuEl: HTMLElement | undefined;

  pageLanguage.start(); // The texts have to be there first
  if (buttonEl) createMenu(buttonEl);
  update();
  pageLanguage.onChange(update);

  function update() {
    showDates();
    if (buttonEl) showVersions(buttonEl);
  }
  /* "What's new in 2.0 (December 28, 2026)", in the elements with data-dated */
  function showDates() {
    for (const el of document.querySelectorAll("[data-dated]")) {
      for (const dateEl of el.querySelectorAll("time")) dateEl.remove();
      el.normalize(); // The text was split there
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const textNode = walker.currentNode as Text;
        // Turkish has endings, e.g. "2.0’daki"
        const [text, version] = /(\d+\.\d+)(?:’[^\s.]+)?/.exec(textNode.data) || [];
        if (!versions[version]) continue;
        const end = textNode.data.indexOf(text) + text.length;
        textNode.splitText(end).before(createDate(versions[version]));
        break;
      }
    }
  }
  function createDate(date: string) {
    const dateEl = document.createElement("time");
    dateEl.dateTime = date;
    dateEl.textContent = ` (${format(date)})`;
    return dateEl;
  }
  function format(date: string) {
    const { lang } = document.documentElement;
    const options = { day: "numeric", month: "long", year: "numeric" } as const;
    const text = new Date(date + "T00:00").toLocaleDateString(lang, options);
    return text.replace(/(\d\.?) /, "$1\u00a0"); // No new line after the day, e.g. in "28. Dezember"
  }

  /* The button next to the logo, and the links to the other pages that it opens */

  function createMenu(buttonEl: HTMLElement) {
    const el = (menuEl = document.createElement("div"));
    el.id = "version-menu";
    // The browser opens it, and closes it with Escape or a click outside
    el.setAttribute("popover", "auto");
    (buttonEl as any).popoverTargetElement = el;
    el.addEventListener("beforetoggle", () => {
      const { left, bottom } = buttonEl.getBoundingClientRect();
      el.style.setProperty("--left", left - 9 + "px"); // The texts are below each other
      el.style.top = bottom + 4 + "px";
    });
    // It would stay where it is, and the button would move away
    const hide = () => el.matches(":popover-open") && (el as any).hidePopover();
    window.addEventListener("scroll", hide, { passive: true });
    window.addEventListener("resize", hide);
    for (const version of Object.keys(versions)) {
      const linkEl = document.createElement("a");
      linkEl.href = `../${version}/updated.html`;
      linkEl.dataset.version = version;
      if (version == buttonEl.dataset.version) linkEl.setAttribute("aria-current", "page");
      el.append(linkEl);
    }
    buttonEl.after(el); // The next one with Tab
  }
  function showVersions(buttonEl: HTMLElement) {
    for (const el of [buttonEl, ...menuEl!.children] as HTMLElement[]) {
      const version = el.dataset.version!;
      el.replaceChildren(version);
      if (versions[version]) el.append(createDate(versions[version]));
      if (version != Object.keys(versions)[0]) continue;
      const tagEl = document.createElement("span");
      tagEl.className = "latest";
      tagEl.textContent = getText("latest", "Latest");
      el.append(tagEl);
    }
    buttonEl.title = getText("version", "Version");
  }
})();
