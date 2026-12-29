/* The buttons that show the language of the page, and the menu that they open. A select
can't show the flags. */
(() => {
  /* Simplified, because they are only 18px wide. Each part is a color and its path in a
  box of 24 x 16. */
  const flags: { [language: string]: string[] } = {
    de: ["#111 M0 0H24V5.33H0Z", "#d00 M0 5.33H24V10.67H0Z", "#ffce00 M0 10.67H24V16H0Z"],
    en: [
      "#012169 M0 0H24V16H0Z",
      "#fff M0 0H3L24 14V16H21L0 2ZM24 0V2L3 16H0V14L21 0ZM9 0H15V5H24V11H15V16H9V11H0V5H9Z",
      "#c8102e M10.4 0H13.6V6.4H24V9.6H13.6V16H10.4V9.6H0V6.4H10.4Z",
    ],
    es: ["#c60b1e M0 0H24V16H0Z", "#ffc400 M0 4H24V12H0Z", "#ad1519 M5 6H8.5V9.5L6.75 10.5 5 9.5Z"],
    fr: ["#fff M8 0H16V16H8Z", "#002395 M0 0H8V16H0Z", "#ed2939 M16 0H24V16H16Z"],
    hr: [
      "#e8112d M0 0H24V5.33H0Z",
      "#fff M0 5.33H24V10.67H0Z",
      "#171796 M0 10.67H24V16H0Z",
      "#fff M8 3H16V10L12 13.5 8 10Z",
      "#e8112d M8 3H10.67V5.67H8ZM13.33 3H16V5.67H13.33ZM10.67 5.67H13.33V8.33H10.67ZM8 8.33H10.67V11L8 10ZM13.33 8.33H16V10L13.33 11Z",
    ],
    it: ["#fff M8 0H16V16H8Z", "#009246 M0 0H8V16H0Z", "#ce2b37 M16 0H24V16H16Z"],
    pl: ["#fff M0 0H24V8H0Z", "#dc143c M0 8H24V16H0Z"],
    "pt-BR": [
      "#009b3a M0 0H24V16H0Z",
      "#fedf00 M12 1.5 22 8 12 14.5 2 8Z",
      "#002776 M8.4 8A3.6 3.6 0 0 0 15.6 8 3.6 3.6 0 0 0 8.4 8Z",
    ],
    tr: [
      "#e30a17 M0 0H24V16H0Z",
      "#fff M12.6 5.2A4.6 4.6 0 1 0 12.6 10.8 3.7 3.7 0 1 1 12.6 5.2Z",
      "#fff M12.7 8 14.3 7.4 14.4 5.7 15.5 7 17.1 6.6 16.1 8 17.1 9.4 15.5 9 14.4 10.3 14.3 8.6Z",
    ],
    ru: ["#fff M0 0H24V5.33H0Z", "#0039a6 M0 5.33H24V10.67H0Z", "#d52b1e M0 10.67H24V16H0Z"],
    ja: ["#fff M0 0H24V16H0Z", "#bc002d M7.2 8A4.8 4.8 0 0 0 16.8 8 4.8 4.8 0 0 0 7.2 8Z"],
    ko: [
      "#fff M0 0H24V16H0Z",
      "#cd2e3a M8 8A4 4 0 0 1 16 8 2 2 0 0 1 12 8 2 2 0 0 0 8 8Z",
      "#0047a0 M16 8A4 4 0 0 1 8 8 2 2 0 0 1 12 8 2 2 0 0 0 16 8Z",
      "#111 M3 5 5.4 1.6 7.4 3 5 6.4ZM21 5 18.6 1.6 16.6 3 19 6.4ZM3 11 5.4 14.4 7.4 13 5 9.6ZM21 11 18.6 14.4 16.6 13 19 9.6Z",
    ],
    "zh-CN": [
      "#de2910 M0 0H24V16H0Z",
      "#ffde00 M5 1.8 5.8 4 8 4 6.2 5.4 6.9 7.6 5 6.3 3.1 7.6 3.8 5.4 2 4 4.2 4Z",
      "#ffde00 M9.7 1.2H11.1V2.6H9.7ZM11.7 3.4H13.1V4.8H11.7ZM11.7 6.2H13.1V7.6H11.7ZM9.7 8.4H11.1V9.8H9.7Z",
    ],
  };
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
    const create = (name: string) => document.createElementNS("http://www.w3.org/2000/svg", name);
    const flagEl = create("svg");
    flagEl.setAttribute("class", "flag");
    flagEl.setAttribute("viewBox", "0 0 24 16");
    flagEl.setAttribute("aria-hidden", "true");
    for (const part of flags[language]) {
      const pathEl = create("path");
      const [color] = part.split(" ", 1);
      pathEl.setAttribute("fill", color);
      pathEl.setAttribute("d", part.slice(color.length + 1));
      flagEl.append(pathEl);
    }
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
    // Below the button, or above it if there's no space, e.g. in the popup
    const { offsetWidth, offsetHeight } = menuEl;
    const { top, bottom, right } = buttonEl.getBoundingClientRect();
    const isBelow = bottom + offsetHeight + 8 < innerHeight;
    menuEl.style.top = Math.max(4, isBelow ? bottom + 4 : top - offsetHeight - 4) + "px";
    const left = Math.min(right - offsetWidth, html.clientWidth - offsetWidth - 4);
    menuEl.style.left = Math.max(4, left) + "px";
    menuEl.querySelector<HTMLElement>("[aria-checked=true]")!.focus();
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
    window.addEventListener("resize", hide);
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
