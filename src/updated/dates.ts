/* When each version came to the Chrome Web Store. The pages show no date for the ones that
aren't in here. */
(() => {
  const dates: { [version: string]: string } = {
    "2.0": "2026-12-28",
  };
  pageLanguage.start(); // The texts have to be there first
  showDates();
  pageLanguage.onChange(showDates);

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
        if (!dates[version]) continue;
        const dateEl = document.createElement("time");
        dateEl.dateTime = dates[version];
        dateEl.textContent = ` (${format(dates[version])})`;
        textNode.splitText(textNode.data.indexOf(text) + text.length).before(dateEl);
        break;
      }
    }
  }
  function format(date: string) {
    const { lang } = document.documentElement;
    const options = { day: "numeric", month: "long", year: "numeric" } as const;
    const text = new Date(date + "T00:00").toLocaleDateString(lang, options);
    return text.replace(/(\d\.?) /, "$1\u00a0"); // No new line after the day, e.g. in "28. Dezember"
  }
})();
