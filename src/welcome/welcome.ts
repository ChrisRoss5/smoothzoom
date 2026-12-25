const box = document.querySelector("#box") as HTMLElement;
const moreInfo = box.querySelector("#more-info") as HTMLElement;
const shortcutEl = document.querySelector("#shortcut") as HTMLButtonElement;
const overlayEl = document.querySelector("#overlay") as HTMLElement;
const secretEl = document.querySelector("#secret") as HTMLElement;
const authorEl = document.querySelector("#author") as HTMLElement;
const closeAuthorEl = authorEl.querySelector("button") as HTMLElement;
const versionEl = authorEl.querySelector("#version") as HTMLSelectElement;

closeAuthorEl.onclick = hideOverlay;
versionEl.onchange = showVersion;
moreInfo.onclick = showMoreInfo;
// Not at zoom.k1k1.dev
if (window.chrome?.tabs) {
  shortcutEl.disabled = false;
  // Pages can't link to it
  shortcutEl.onclick = () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
}
secretEl.onclick = () => window.dispatchEvent(new Event("stop-zoom"));
window.addEventListener("zoom-stopped", showAuthor);

if (location.hash == "#author") showAuthor();
else if (location.hash == "#installed") showWelcome();

function showWelcome() {
  const installedEl = overlayEl.querySelector(location.hash) as HTMLElement;
  const closeWelcomeEl = installedEl.querySelector("button") as HTMLElement;
  location.hash = "";
  moreInfo.style.display = "none";
  authorEl.style.display = "none";
  installedEl.style.display = "block";
  showOverlay().then(() => {
    installedEl.style.opacity = "1";
    installedEl.style.transform = "none";
    closeWelcomeEl.onclick = () => {
      installedEl.remove();
      hideOverlay();
      setTimeout(() => {
        authorEl.style.display = "block";
        box.classList.add("opened");
      }, 500);
    };
  });
}
function showAuthor() {
  showOverlay().then(() => {
    authorEl.style.opacity = "1";
    authorEl.style.transform = "none";
  });
}
/* Shows the notes as they were on the selected date */
function showVersion() {
  authorEl.querySelectorAll<HTMLElement>(".notes").forEach((notesEl, i) => {
    notesEl.hidden = i != versionEl.selectedIndex;
  });
}
function showOverlay() {
  return new Promise((resolve) => {
    overlayEl.style.opacity = "1";
    overlayEl.style.pointerEvents = "auto";
    setTimeout(resolve, 250);
  });
}
function hideOverlay() {
  setTimeout(() => authorEl.removeAttribute("style"), 500);
  overlayEl.removeAttribute("style");
}
function showMoreInfo() {
  box.classList.add("opened");
  moreInfo.style.opacity = "0";
}
