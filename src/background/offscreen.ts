/* The hidden page that plays the sounds, see sounds.ts. All pages of the extension get
these messages directly from the websites, which is faster than through the background. */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (!/^(PREPARE|PLAY)_SOUND$/.test(request.message)) return;
  zoomSounds.playForPage(request, sender.tab);
  sendResponse(true);
});
