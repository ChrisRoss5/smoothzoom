interface Brand {
  brand: string;
  version: string;
}

/* The browser that runs this script. The only place that finds out which one it is:
for our own pages, the service worker, websites and zoom.k1k1.dev. */
const thisBrowser = (() => {
  const { userAgent, userAgentData } = navigator as any;
  // Firefox doesn't have them, and neither do pages without https
  const brands: Brand[] = userAgentData?.brands || [];
  const chromium = brands.find(({ brand }) => brand == "Chromium");
  // One of them is made up, e.g. "Not_A Brand", and Yandex has two of its own
  const own = brands.find(
    ({ brand }) => !/^Chromium$|Not.*Brand|Yowser/.test(brand)
  );
  const { brand, version } = own || chromium || readUserAgent();
  const name = brand
    .replace(/^(Google|Microsoft) /, "")
    .replace("YaBrowser", "Yandex");
  /* Its user agent can be changed in about:config. Chrome's service worker has no CSS. */
  const isFirefox = typeof CSS != "undefined" && CSS.supports("-moz-appearance", "none");
  /* Edge also installs from the Chrome Web Store, and its own store gives us another ID */
  const id: string | undefined = (globalThis as any).chrome?.runtime?.id;
  const chromeID = "nlloamlgdioincflcopfgkbikjgaiihg";
  const isFromEdge = name == "Edge" && !!id && id != chromeID;
  return {
    /* E.g. "Edge" or "Opera GX", and empty if it isn't known */
    name,
    version,
    chromiumVersion: chromium?.version,
    isOpera: name.startsWith("Opera"),
    isFirefox,
    isFromEdge,
    /* Our page in the store. Only Chrome's has a separate one for reviews. */
    storeURL: isFirefox
      ? "https://addons.mozilla.org/firefox/addon/smoothzoom-quick-page-zoom/"
      : isFromEdge
      ? "https://microsoftedge.microsoft.com/addons/detail/" + id
      : "https://chromewebstore.google.com/detail/" + chromeID,
    reviewPath: isFirefox || isFromEdge ? "" : "/reviews",
  };

  /* Others can't be told apart from Chrome, e.g. Brave */
  function readUserAgent(): Brand {
    const names = { Firefox: "Firefox", Edg: "Edge", OPR: "Opera" };
    const [, key, version] = /(Firefox|Edg|OPR)\/(\d+)/.exec(userAgent) || [];
    return { brand: names[key as keyof typeof names] || "", version: version || "" };
  }
})();
