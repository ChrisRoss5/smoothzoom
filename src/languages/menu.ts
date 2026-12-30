/* The buttons that show the language of the page, and the menu that they open. A select
can't show the flags. */
(() => {
  // The popup has a single file with all scripts, which is in another folder
  const { src } = document.currentScript as HTMLScriptElement;
  const buttonEls = document.querySelectorAll<HTMLElement>("button.language");
  const html = document.documentElement;
  let menuEl: HTMLElement | undefined;
  let openedEl: HTMLElement | undefined; // The button that opened it
  let wasOpen = false;

  for (const buttonEl of buttonEls) {
    buttonEl.setAttribute("aria-haspopup", "menu");
    buttonEl.setAttribute("aria-expanded", "false");
    // A click outside of the menu closes it, also on its own button
    buttonEl.onpointerdown = () => (wasOpen = openedEl == buttonEl);
    buttonEl.onclick = () => {
      if (!wasOpen) open(buttonEl);
      wasOpen = false;
    };
  }
  updateButtons();
  pageLanguage.onChange(updateButtons);

  function updateButtons() {
    const code = html.lang.slice(0, 2).toUpperCase();
    for (const el of buttonEls) el.replaceChildren(createFlag(html.lang), code);
  }
  function createFlag(language: string) {
    const flagEl = new Image(20, 15);
    flagEl.className = "flag";
    flagEl.alt = "";
    // From https://github.com/lipis/flag-icons
    flagEl.src = new URL(`../img/flags/${language}.webp`, src).href;
    return flagEl;
  }

  /* Menu */

  function open(buttonEl: HTMLElement) {
    menuEl ||= createMenu();
    for (const el of menuEl.children)
      el.setAttribute("aria-checked", String((el as HTMLElement).lang == html.lang));
    openedEl = buttonEl;
    buttonEl.setAttribute("aria-expanded", "true");
    (menuEl as any).showPopover();
    place(menuEl, buttonEl);
    menuEl.querySelector<HTMLElement>("[aria-checked=true]")!.focus();
  }
  /* Below the button, or above it if there's no space, e.g. in the popup */
  function place(menuEl: HTMLElement, buttonEl: HTMLElement) {
    const { offsetWidth, offsetHeight } = menuEl;
    const { top, bottom, right } = buttonEl.getBoundingClientRect();
    const isBelow = bottom + offsetHeight + 8 < innerHeight;
    menuEl.style.top = Math.max(4, isBelow ? bottom + 4 : top - offsetHeight - 4) + "px";
    const left = Math.min(right - offsetWidth, html.clientWidth - offsetWidth - 4);
    menuEl.style.left = Math.max(4, left) + "px";
  }
  function createMenu() {
    const el = document.createElement("div");
    el.id = "languages";
    el.setAttribute("role", "menu");
    // The browser shows it above everything else, and closes it after a click outside
    el.setAttribute("popover", "auto");
    for (const [language, name] of Object.entries(languages)) {
      const itemEl = document.createElement("button");
      itemEl.lang = language;
      itemEl.tabIndex = -1;
      itemEl.setAttribute("role", "menuitemradio");
      itemEl.append(createFlag(language), name);
      itemEl.onclick = () => {
        pageLanguage.pick(language);
        close();
      };
      el.append(itemEl);
    }
    el.addEventListener("keydown", onKeydown);
    el.addEventListener("beforetoggle", (e) => {
      if ((e as any).newState != "closed") return;
      openedEl?.setAttribute("aria-expanded", "false");
      openedEl = undefined;
    });
    // It would stay where it is, and the button would move away
    const hide = ({ target }: Event) => target != el && openedEl && (el as any).hidePopover();
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    // Firefox also sends this when the menu opens in the popup, without another size
    window.addEventListener("resize", () => openedEl && place(el, openedEl));
    document.body.append(el);
    return el;
  }
  function close() {
    const buttonEl = openedEl;
    (menuEl as any).hidePopover();
    buttonEl?.focus({ preventScroll: true });
  }
  function onKeydown(e: KeyboardEvent) {
    const itemEls = [...menuEl!.children] as HTMLElement[];
    const index = itemEls.indexOf(document.activeElement as HTMLElement);
    const steps: { [key: string]: number } = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: itemEls.length - 1,
    };
    e.stopPropagation(); // The popup would scroll
    if (e.key == "Enter" || e.key == " " || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault(); // Escape would close the whole popup
    if (e.key == "Escape" || e.key == "Tab") return close();
    let next: HTMLElement | undefined = itemEls[(steps[e.key] + itemEls.length) % itemEls.length];
    if (!(e.key in steps)) {
      const isFound = (el: HTMLElement) => el.textContent!.toLowerCase().startsWith(e.key.toLowerCase());
      next = itemEls.slice(index + 1).find(isFound) || itemEls.find(isFound);
    }
    next?.focus();
  }
})();
