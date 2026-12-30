/* What gets shared, for the button in the popup and for the one on the page about 2.0 */
const sharing = (() => {
  const url = "https://zoom.k1k1.dev";
  const title = "SmoothZoom";
  return { url, title, getMessage, getLinks, copy };

  function getMessage() {
    return getText(
      "shareMessage",
      "I use this to zoom into small text and pictures on websites. You can try it on the page without installing it."
    );
  }
  function getLinks(): { [way: string]: string } {
    const [encodedURL, encodedText] = [url, getMessage()].map(encodeURIComponent);
    return {
      email: `mailto:?subject=${title}&body=${encodedText}%0D%0A%0D%0A${encodedURL}`,
      whatsapp: `https://wa.me/?text=${encodedText}%20${encodedURL}`,
      telegram: `https://t.me/share/url?url=${encodedURL}&text=${encodedText}`,
      reddit: `https://www.reddit.com/submit/?type=LINK&url=${encodedURL}&title=${encodedText}`,
      x: `https://x.com/intent/post?text=${encodedText}&url=${encodedURL}`,
    };
  }
  /* Returns what to say about it. If it didn't work, that's the address. */
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      return getText("copied", "Copied");
    } catch {
      return url.replace("https://", "");
    }
  }
})();
