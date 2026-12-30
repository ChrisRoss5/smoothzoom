/* The button "Share" at the bottom, and the small window that it opens. The browser's own
share window would close the popup, and doesn't exist everywhere, see updated/2.0/share.ts.
Nothing except the button is there until the first click, so the popup opens as fast as
without it. */
(() => {
  // The popup has a single file with all scripts, which is in the same folder
  const { src } = document.currentScript as HTMLScriptElement;
  const buttonEl = document.querySelector("#share") as HTMLElement;
  const margin = 9; // To the edge of the popup
  buttonEl.addEventListener("click", create, { once: true });

  /* The browser does the rest: right after this, the first click already opens it, and the
  next one closes it. It also closes after a click outside, and Tab goes from the button
  into it and back. */
  function create() {
    const waysEl = document.createElement("div");
    waysEl.id = "ways";
    waysEl.tabIndex = -1; // Keeps the keys after a click between the links
    waysEl.setAttribute("role", "group");
    waysEl.setAttribute("popover", "auto");
    waysEl.addEventListener("beforetoggle", (e) => {
      const isOpening = (e as any).newState == "open";
      buttonEl.classList.toggle("opened", isOpening);
      if (!isOpening) return;
      place(waysEl);
      fill(waysEl); // The language can change
    });
    for (const el of [waysEl, buttonEl])
      el.addEventListener("keydown", (e) => {
        if (e.key != "Tab") e.stopPropagation(); // The popup would scroll
        if (e.key != "Escape" || !buttonEl.matches(".opened")) return;
        e.preventDefault(); // It would close the whole popup
        (waysEl as any).hidePopover();
        buttonEl.focus({ preventScroll: true });
      });
    // It would stay where it is, and the button would move away
    const hide = () => buttonEl.matches(".opened") && (waysEl as any).hidePopover();
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    // Firefox also sends this when it opens, without another size
    window.addEventListener("resize", () => place(waysEl));
    // Chrome closes the popup when a link opens. Firefox leaves it over the new page.
    if (isFirefox && document.querySelector("#blocked"))
      waysEl.addEventListener("click", ({ target }) => {
        if (!(target as Element).closest("a")) return;
        chrome.tabs.onCreated.addListener(() => window.close());
      });
    document.body.append(waysEl);
    (buttonEl as any).popoverTargetElement = waysEl;
  }
  function place(waysEl: HTMLElement) {
    const { left, top } = buttonEl.getBoundingClientRect();
    const icon = buttonEl.firstElementChild!.getBoundingClientRect();
    waysEl.style.left = left + margin + "px";
    waysEl.style.setProperty("--button", icon.left + icon.width / 2 - left - margin + "px");
    waysEl.style.bottom = document.documentElement.clientHeight - top + "px";
  }
  function fill(waysEl: HTMLElement) {
    waysEl.setAttribute("aria-label", buttonEl.title);
    const names: { [way: string]: string } = {
      email: getText("email", "Email"),
      whatsapp: "WhatsApp",
      telegram: "Telegram",
      reddit: "Reddit",
      x: "X",
    };
    const links = Object.entries(sharing.getLinks()).map(([way, href]) => {
      const linkEl = document.createElement("a");
      Object.assign(linkEl, { href, target: "_blank", rel: "noreferrer", title: names[way] });
      linkEl.className = "bright";
      linkEl.dataset.way = way;
      linkEl.setAttribute("aria-label", names[way]);
      linkEl.append(way == "email" ? createIcon("M2.5 5H21.5V19H2.5ZM3 6L12 13L21 6") : createLogo(way));
      return linkEl;
    });
    waysEl.replaceChildren(createCopyButton(), ...links);
  }
  function createCopyButton() {
    const copyEl = document.createElement("button");
    const nameEl = document.createElement("span");
    const statusEl = document.createElement("span");
    const urlEl = document.createElement("small");
    copyEl.id = "copy";
    copyEl.setAttribute("autofocus", "");
    nameEl.textContent = getText("copyShareLink", "Copy link");
    statusEl.setAttribute("role", "status");
    urlEl.textContent = sharing.url.replace("https://", "");
    urlEl.translate = false;
    copyEl.append(
      createIcon(
        "M10 14a5 5 0 0 0 7.1 0l3-3A5 5 0 0 0 13 3.9l-1.2 1.2M14 10a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 20.1l1.2-1.2"
      ),
      createIcon("M4 12.5L9.5 18L20 6.5"),
      nameEl,
      statusEl,
      urlEl
    );
    copyEl.onclick = async () => {
      statusEl.textContent = await sharing.copy();
      copyEl.classList.add("copied");
    };
    return copyEl;
  }
  function createIcon(d: string) {
    const [svgEl, pathEl] = ["svg", "path"].map((name) =>
      document.createElementNS("http://www.w3.org/2000/svg", name)
    );
    svgEl.setAttribute("viewBox", "0 0 24 24");
    svgEl.setAttribute("aria-hidden", "true");
    pathEl.setAttribute("d", d);
    svgEl.append(pathEl);
    return svgEl;
  }
  function createLogo(way: string) {
    const logoEl = new Image();
    logoEl.alt = "";
    logoEl.src = new URL(`../img/share/${way}.${way == "reddit" ? "png" : "svg"}`, src).href;
    return logoEl;
  }
})();
