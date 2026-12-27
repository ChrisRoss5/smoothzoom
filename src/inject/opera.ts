/* Opera doesn't run extensions on search pages unless the user allows it. So if this
runs on one, the warning isn't true anymore, see warnings.ts. */
if (thisBrowser.isOpera) {
  const search = /^https:..(www\.google\.(com?\.)?[a-z]{2,3}|www\.bing\.com|duckduckgo\.com)\//;
  if (search.test(location.href))
    chrome.storage.local.set({ isSearchBlocked: false });
}
