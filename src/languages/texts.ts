/* The texts of the page. English is in the HTML and in the code, so it doesn't load
anything. Other languages come from the JSON files next to this one, and a copy of them in
localStorage, so that the page never appears in English first. See README.md. */
type Texts = { [key: string]: string };

const pageLanguage = (() => {
  const html = document.documentElement;
  const isExtension = !!window.chrome?.storage; // Not at zoom.k1k1.dev
  const version = "VERSION"; // Of all texts, filled in by languages.mjs
  const files = html.dataset.texts!.split(" ");
  // The popup has a single file with all scripts, which is in another folder
  const { src } = document.currentScript as HTMLScriptElement;
  const attributes = ["title", "aria-label", "alt", "data-unset", "data-no-mouse"];
  /* These stay as they are when the text around them changes */
  const opaque = "[data-text], [translate=no], svg, select";
  /* The elements inside of each text, in the order of the HTML. Another language can
  have them in a different order. */
  const parts = new Map<Element, Element[]>();
  const listeners: (() => void)[] = [];
  let texts: Texts = {};
  let current = "en";
  let isStarted = false;
  /* Empty if it isn't known yet, because the page opens for the first time */
  let wanted = read("language") || (isExtension ? "" : findLanguage(navigator.languages));

  if (wanted != "en") html.dataset.untranslated = ""; // Hides the page until it's ready
  if (wanted) show(wanted);
  if (isExtension) {
    const { local } = chrome.storage;
    local.get("language", ({ language }) => show(language || "en"));
    local.onChanged.addListener(({ language }) => {
      if (language) show(language.newValue || "en");
    });
  } else
    window.addEventListener("storage", ({ key, newValue }) => {
      if (key == "language" && newValue) show(newValue);
    });

  return { start, pick, getText, getPercent, onChange };

  /* Has to be called once the HTML is there, and before anything measures it */
  function start() {
    if (isStarted) return;
    isStarted = true;
    if (current != "en") translate();
    if (current == wanted) reveal();
  }
  function pick(language: string) {
    save("language", language);
    if (isExtension) chrome.storage.local.set({ language });
    else show(language);
  }
  /* For texts that the scripts put into the page, e.g. getText("size", "{size} MB", { size }) */
  function getText(key: string, english: string, values: { [name: string]: string | number } = {}) {
    const text = texts[key] || english;
    return text.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
  }
  /* E.g. "100%", which is "100 %" in German and "%100" in Turkish. Browsers would write Croatian
     with a space too, as its grammar books do, but people there don't. */
  function getPercent(percent: number, hasPlus = false) {
    if (current == "en" || current == "hr") return `${hasPlus ? "+" : ""}${percent}%`;
    const options = { style: "percent", signDisplay: hasPlus ? "always" : "auto" };
    return (percent / 100).toLocaleString(current, options as Intl.NumberFormatOptions);
  }
  function onChange(listener: () => void) {
    listeners.push(listener);
  }
  /* Without a copy, it takes a moment until the texts are loaded */
  async function show(language: string) {
    wanted = language;
    if (language != current) {
      const found = readCopies(language) || (await load(language));
      if (language != wanted) return; // Another one was picked in the meantime
      if (!found) wanted = current; // The page stays as it is
      else {
        texts = found;
        current = html.lang = language;
        if (isStarted) {
          translate();
          for (const listener of listeners) listener();
        }
      }
    }
    // At zoom.k1k1.dev, only if the visitor picks one
    if (isExtension) save("language", wanted);
    if (isStarted) reveal();
  }
  function reveal() {
    html.removeAttribute("data-untranslated");
  }
  async function load(language: string): Promise<Texts | undefined> {
    try {
      const loaded = await Promise.all(
        files.map((file) =>
          fetch(new URL(`../languages/${language}/${file}.json`, src).href).then((response) => response.text())
        )
      );
      const all = Object.assign({}, ...loaded.map((text) => JSON.parse(text)));
      loaded.forEach((text, i) => save("texts-" + files[i], getPrefix(language) + text));
      return all;
    } catch {}
  }
  function readCopies(language: string): Texts | undefined {
    const prefix = getPrefix(language);
    const copies = files.map((file) => read("texts-" + file) || "");
    if (!copies.every((copy) => copy.startsWith(prefix))) return;
    return Object.assign({}, ...copies.map((copy) => JSON.parse(copy.slice(prefix.length))));
  }
  function getPrefix(language: string) {
    return `${version} ${language} `;
  }

  /* localStorage can be blocked together with cookies */
  function read(key: string): string | undefined {
    try {
      return localStorage[key];
    } catch {}
  }
  function save(key: string, value: string) {
    if (read(key) == value) return;
    try {
      localStorage[key] = value;
    } catch {}
  }

  function translate() {
    for (const el of document.querySelectorAll<HTMLElement>("[data-text]"))
      fill(el, texts[el.dataset.text!]);
    for (const name of attributes)
      for (const el of document.querySelectorAll(`[data-text-${name}]`))
        el.setAttribute(name, texts[el.getAttribute("data-text-" + name)!]);
  }
  /* The elements in "Hold <0>right click</0>." are the ones that are already there, so
  they keep their listeners. <0/> also keeps its content. */
  function fill(el: Element, text: string) {
    if (!parts.has(el))
      parts.set(
        el,
        [...el.querySelectorAll("*:not(time)")].filter((part) => part.parentElement!.closest(opaque) == el)
      );
    const open = [el];
    el.textContent = "";
    for (const piece of text.split(/(<\/?\d+\/?>)/)) {
      const [, end, number, isKept] = /^<(\/?)(\d+)(\/?)>$/.exec(piece) || [];
      const part = parts.get(el)![Number(number)];
      if (end) open.pop();
      else if (number) {
        open[open.length - 1].append(part);
        if (isKept) continue;
        part.textContent = "";
        open.push(part);
      } else open[open.length - 1].append(piece);
    }
  }
})();
const { getText } = pageLanguage;
