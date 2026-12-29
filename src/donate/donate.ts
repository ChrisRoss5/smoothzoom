/* The page behind "Donate" in the popup. All values are in methods.ts. */

(() => {
  pageLanguage.start();
  const { kofi, iban, ibanName, ibanText } = donation;
  const wallets = donation.crypto.filter(({ address }) => address);
  const find = <T extends HTMLElement>(selector: string) =>
    document.querySelector(selector) as T;
  const findAll = <T extends Element = HTMLElement>(selector: string) =>
    document.querySelectorAll<T>(selector);
  const stageEl = find("#stage");
  const sceneEl = find("#scene");
  const kofiEl = find<HTMLAnchorElement>("#kofi");
  const catEl = find("#cat");
  const cardEls = findAll(".card");
  const methodEls = findAll(".method");
  const reviewURL = thisBrowser.isFirefox
    ? "https://addons.mozilla.org/firefox/addon/smoothzoom-quick-page-zoom/"
    : "https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg/reviews";
  /* Can't be used while a panel is open */
  const outsideSelector = "header, #text, #kofi, .open";
  let currentEl: HTMLElement | undefined;
  let isPaying = false;
  let shownWallet: typeof wallets[number] | undefined;

  /* Values. Placeholders and typos must never look like something real. */

  const isKofiReady = /^\w+$/.test(kofi);
  const areWalletsReady = wallets.every(({ address, format }) => format.test(address));
  const isBankReady = isIban(iban) && !!ibanName && !/^TODO/.test(ibanName);

  /* The last two digits of an IBAN are a check of the rest */
  function isIban(value: string) {
    value = value.replace(/\s/g, "");
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)) return false;
    const moved = value.slice(4) + value.slice(0, 4);
    const digits = moved.replace(/[A-Z]/g, (letter) =>
      String(letter.charCodeAt(0) - 55)
    );
    let remainder = 0;
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
    return remainder == 1;
  }
  /* Not in the types of this TypeScript version */
  function setInert(el: Element, isInert: boolean) {
    el.toggleAttribute("inert", isInert);
  }
  function showMethod(el: HTMLElement, value: string | boolean, isReady: boolean) {
    el.hidden = !value;
    el.classList.toggle("unset", !isReady);
    el.querySelector<HTMLButtonElement>(".open")!.disabled = !isReady;
    setInert(el.querySelector(".panel")!, true);
  }
  function showCopyable(selector: string, value: string, text = value) {
    const el = find(selector);
    el.textContent = text;
    (el.nextElementSibling as HTMLElement).onclick = (e) => copy(e, value);
  }
  function showValues() {
    kofiEl.hidden = !kofi;
    kofiEl.classList.toggle("unset", !isKofiReady);
    if (isKofiReady) kofiEl.href = "https://ko-fi.com/" + kofi;
    showMethod(find("#bank"), iban, isBankReady);
    if (isBankReady) {
      const compact = iban.replace(/\s/g, "");
      showCopyable("#iban-name", ibanName);
      showCopyable("#iban", compact, compact.replace(/.{4}(?=.)/g, "$& "));
      drawBankCode();
    }
    showMethod(find("#crypto"), wallets.length > 0, areWalletsReady);
    nameWallets();
    if (wallets.length && areWalletsReady) {
      const templateEl = find<HTMLTemplateElement>("#wallet");
      wallets.forEach((wallet, i) => {
        const optionEl = templateEl.content.cloneNode(true) as DocumentFragment;
        const inputEl = optionEl.querySelector("input")!;
        inputEl.checked = i == 0;
        inputEl.onchange = () => showWallet(wallet);
        optionEl.querySelector("span")!.textContent = wallet.name;
        templateEl.parentElement!.append(optionEl);
      });
      templateEl.parentElement!.hidden = wallets.length == 1;
      showWallet(wallets[0]);
    }
  }
  /* Like a hand of cards: -1, 0 and 1 are the left, the middle and the right */
  function fanOut() {
    const shownEls = [...cardEls].filter((el) => !el.hidden);
    find("#cards").classList.add("of-" + shownEls.length);
    shownEls.forEach((el, i) =>
      el.style.setProperty("--side", String(i - (shownEls.length - 1) / 2))
    );
  }
  function nameWallets() {
    const names = wallets.map(({ name }) => name);
    find("#wallets").textContent =
      names.length > 3
        ? getText("wallets", "{names} and {count} others", {
            names: names.slice(0, 2).join(", "),
            count: names.length - 2,
          })
        : names.join(", ");
  }
  function showWallet(wallet: typeof wallets[number]) {
    const { address, scheme } = (shownWallet = wallet);
    nameCoins();
    const appEl = find<HTMLAnchorElement>("#wallet-app");
    appEl.hidden = !scheme;
    appEl.href = scheme + address;
    showCopyable("#address", address);
    nameCopyButtons();
    // Only the address, because wallets don't agree on more than that
    qr.draw(find("#crypto .code"), address);
  }
  function nameCoins() {
    if (!shownWallet) return;
    find("#coins").textContent = shownWallet.coins();
    find("#networks").textContent = shownWallet.networks();
  }
  function nameCopyButtons(copiedEl?: EventTarget | null) {
    for (const el of findAll(".copy"))
      el.textContent = el == copiedEl ? getText("copied", "Copied") : getText("copy", "Copy");
  }
  /* https://www.europeanpaymentscouncil.eu/document-library/guidance-documents/quick-response-code-guidelines-enable-data-capture-initiation */
  function drawBankCode() {
    const amount = find<HTMLInputElement>("[name=amount]:checked").value;
    const lines = [
      "BCD",
      "002",
      "1", // UTF-8
      "SCT",
      "", // BIC, not needed in the EEA
      ibanName,
      iban.replace(/\s/g, ""),
      amount && `EUR${amount}`,
      "", // Purpose
      "", // Reference
      ibanText,
    ];
    qr.draw(find("#bank .code"), lines.join("\n").replace(/\n+$/, ""));
  }

  /* Zoom */

  function zoomIn(el: HTMLElement) {
    currentEl = el;
    stageEl.classList.add("zoomed");
    el.classList.add("current");
    for (const part of findAll(outsideSelector)) setInert(part, true);
    const panelEl = el.querySelector<HTMLElement>(".panel")!;
    setInert(panelEl, false);
    panelEl.focus({ preventScroll: true });
    fitPanel();
  }
  function fitPanel() {
    if (!currentEl) return;
    const panelEl = currentEl.querySelector<HTMLElement>(".panel")!;
    // Its place without the zoom, and where the card is after it moved
    const { transition, transform } = sceneEl.style;
    Object.assign(sceneEl.style, { transition: "none", transform: "none" });
    const moves = currentEl.getAnimations();
    const times = moves.map(({ currentTime }) => currentTime);
    for (const move of moves) move.currentTime = 1e6;
    const scene = sceneEl.getBoundingClientRect();
    const panel = panelEl.getBoundingClientRect();
    const tilt = parseFloat(getComputedStyle(currentEl).rotate) || 0;
    const mini = new DOMMatrix(getComputedStyle(panelEl).transform).a;
    moves.forEach((move, i) => (move.currentTime = times[i]));
    sceneEl.style.transform = transform;
    void sceneEl.offsetHeight;
    sceneEl.style.transition = transition;

    const { clientWidth, clientHeight } = document.documentElement;
    const scale = Math.min(
      (clientWidth * 0.94) / (panelEl.offsetWidth * mini),
      (clientHeight * 0.9) / (panelEl.offsetHeight * mini)
    );
    // The middle is the same with and without the tilt
    const middle = new DOMPoint(
      panel.x - scene.x + panel.width / 2,
      panel.y - scene.y + panel.height / 2
    ).matrixTransform(new DOMMatrix().rotate(-tilt).scale(scale));
    const x = clientWidth / 2 - scene.x - middle.x;
    const y = clientHeight / 2 - scene.y - middle.y;
    sceneEl.style.transform = `translate(${x}px, ${y}px) rotate(${-tilt}deg) scale(${scale})`;
  }
  function zoomOut() {
    if (!currentEl) return;
    const openEl = currentEl.querySelector<HTMLElement>(".open")!;
    setInert(currentEl.querySelector(".panel")!, true);
    currentEl.classList.remove("current");
    currentEl = undefined;
    stageEl.classList.remove("zoomed");
    sceneEl.style.transform = "";
    for (const part of findAll(outsideSelector)) setInert(part, false);
    openEl.focus({ preventScroll: true });
  }

  /* Everything else */

  function sayThanks() {
    stageEl.classList.add("thanked");
    find("#ask").hidden = true;
    find("#thanks").hidden = false;
  }
  async function copy({ currentTarget }: MouseEvent, value: string) {
    await navigator.clipboard.writeText(value);
    nameCopyButtons(currentTarget);
  }
  function lookAt({ clientX, clientY }: PointerEvent) {
    const { x, y, width, height } = catEl.getBoundingClientRect();
    const deltaX = clientX - x - width / 2;
    const deltaY = clientY - y - height * 0.6;
    const distance = Math.hypot(deltaX, deltaY) || 1;
    const reach = Math.min(distance / width, 1);
    catEl.style.setProperty("--look-x", `${(deltaX / distance) * 11 * reach}px`);
    catEl.style.setProperty("--look-y", `${(deltaY / distance) * 7 * reach}px`);
  }
  async function close() {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.id) chrome.tabs.remove(tab.id);
  }

  // Without any method, nothing links to this page
  if (!kofi && !iban && !wallets.length) location.replace("../index.html");
  showValues();
  fanOut();
  pageLanguage.onChange(() => {
    nameWallets();
    nameCoins();
    fitPanel();
  });
  for (const el of findAll<HTMLAnchorElement>(".review")) el.href = reviewURL;
  for (const el of methodEls) {
    el.querySelector<HTMLElement>(".open")!.onclick = () => zoomIn(el);
    el.querySelector<HTMLElement>(".back")!.onclick = zoomOut;
    el.querySelector<HTMLElement>(".sent")!.onclick = () => {
      zoomOut();
      sayThanks();
    };
  }
  for (const el of findAll("[name=amount]")) el.onchange = drawBankCode;
  kofiEl.onclick = () => (isPaying = isKofiReady);
  // Back from Ko-fi
  document.addEventListener("visibilitychange", () => {
    if (isPaying && !document.hidden) sayThanks();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key == "Escape") zoomOut();
  });
  // Next to the panel
  stageEl.addEventListener("click", (e) => {
    if (currentEl && !currentEl.contains(e.target as Node)) zoomOut();
  });
  window.addEventListener("resize", fitPanel);
  window.addEventListener("pointermove", lookAt, { passive: true });

  // Not at zoom.k1k1.dev
  if (window.chrome?.tabs) {
    const closeEl = find("#close");
    closeEl.hidden = false;
    closeEl.onclick = close;
  }
  // The extension works in here too, so the codes can also be reached with it
  if (window.chrome?.storage)
    for (const file of ["sounds/sounds.js", "inject/content-script.js"]) {
      const scriptEl = document.createElement("script");
      scriptEl.src = "../" + file;
      scriptEl.async = false; // Keeps the order
      document.body.append(scriptEl);
    }
})();
