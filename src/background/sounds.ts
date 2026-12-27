/* Opens the hidden page that plays the sounds for all pages. They would need a click
before they can do that, and the keys for the zoom don't count as one. */
const soundPlayer = (() => {
  let opening: Promise<void> | undefined;

  /* In Firefox, the background is a page itself. Service workers can't play anything. */
  function isPage() {
    return typeof zoomSounds != "undefined";
  }
  /* Returns if it worked. Otherwise, the website plays them on its own. Only one can
  exist, and the next step can come while it opens. */
  async function open() {
    opening ||= create();
    try {
      await opening;
      return true;
    } catch {
      return false;
    } finally {
      opening = undefined;
    }
  }
  /* The browser closes it after 30 seconds without a sound, so it can be gone any time */
  async function create() {
    const { offscreen, runtime } = chrome as any;
    const contexts = await runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
    if (contexts.length) return;
    await offscreen.createDocument({
      url: "background/offscreen.html",
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Plays a sound for each step of the wheel while the user zooms.",
    });
  }
  /* Own sounds can be long, and would play on */
  function onStorageChanged({ playSounds }: { [key: string]: chrome.storage.StorageChange }) {
    if (!playSounds || playSounds.newValue) return;
    if (isPage()) zoomSounds.close();
    else (chrome as any).offscreen?.closeDocument().catch(() => {}); // It isn't open
  }
  return { isPage, open, onStorageChanged };
})();
