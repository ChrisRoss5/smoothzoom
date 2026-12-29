/* The button "Share SmoothZoom". The browser's own share window doesn't exist in
Firefox and on Linux, and on Windows it doesn't tell if it was closed without
sharing. So the other ways always appear too. */

(() => {
  const url = "https://zoom.k1k1.dev";
  const title = "SmoothZoom";
  const getMessage = () =>
    getText(
      "shareMessage",
      "I use this to zoom into small text and pictures on websites. You can try it on the page without installing it."
    );
  const shareEl = document.querySelector("#share") as HTMLElement;
  const buttonEl = shareEl.querySelector(".solid") as HTMLElement;
  const waysEl = shareEl.querySelector("#ways") as HTMLElement;
  const copyEl = shareEl.querySelector("#copy") as HTMLElement;
  const browserEls = [...shareEl.querySelectorAll("li")];
  // "Opera GX" is Opera, and Chrome stands for all that aren't in the list
  const isCurrent = (name: string) => ({ textContent }: HTMLElement) =>
    name.startsWith(textContent!);
  const currentEl =
    browserEls.find(isCurrent(thisBrowser.name)) || browserEls.find(isCurrent("Chrome"))!;

  function share() {
    if (!("share" in navigator)) return showWays(!shareEl.matches(".opened"));
    showWays(true);
    navigator.share({ title, text: getMessage(), url }).catch(() => {});
  }
  function updateLinks() {
    const [encodedURL, encodedText] = [url, getMessage()].map(encodeURIComponent);
    const links: { [way: string]: string } = {
      email: `mailto:?subject=${title}&body=${encodedText}%0D%0A%0D%0A${encodedURL}`,
      whatsapp: `https://wa.me/?text=${encodedText}%20${encodedURL}`,
      telegram: `https://t.me/share/url?url=${encodedURL}&text=${encodedText}`,
      reddit: `https://www.reddit.com/submit/?type=LINK&url=${encodedURL}&title=${encodedText}`,
      x: `https://x.com/intent/post?text=${encodedText}&url=${encodedURL}`,
    };
    for (const el of waysEl.querySelectorAll("a")) el.href = links[el.dataset.way!];
  }
  function showWays(isShown: boolean) {
    shareEl.classList.toggle("opened", isShown);
    buttonEl.setAttribute("aria-expanded", String(isShown));
    waysEl.toggleAttribute("inert", !isShown);
  }
  async function copy() {
    const statusEl = copyEl.querySelector("[role]") as HTMLElement;
    try {
      await navigator.clipboard.writeText(url);
      statusEl.textContent = getText("copied", "Copied");
    } catch {
      statusEl.textContent = url.replace("https://", "");
    }
    copyEl.classList.add("copied");
    // Also shows that it worked when it's clicked again
    copyEl.animate({ scale: [1, 1.12, 1] } as PropertyIndexedKeyframes, 250);
  }

  currentEl.classList.add("current");
  for (const el of waysEl.querySelectorAll("a")) {
    el.target = "_blank";
    el.rel = "noreferrer";
  }
  updateLinks();
  pageLanguage.onChange(updateLinks);
  buttonEl.onclick = share;
  copyEl.onclick = copy;
  // They can be below the edge of the window
  waysEl.addEventListener("transitionend", ({ target }) => {
    if (target == waysEl && shareEl.matches(".opened"))
      waysEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
})();
