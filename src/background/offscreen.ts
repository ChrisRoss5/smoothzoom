/* The hidden page that plays the sounds, see sounds.ts. All pages of the extension get
these messages, and this one also gets the ones that websites send to the background. */
chrome.runtime.onMessage.addListener(({ message, request }) => {
  if (message == "PLAY_OFFSCREEN") zoomSounds.playForPage(request);
});
