type ActivationKey = "rightClick" | "altKey" | "ctrlKey" | "shiftKey";

interface ChromeStorage {
  activationKey: ActivationKey;
  holdToZoom: boolean;
  alwaysFollowCursor: boolean;
  scrollInZoom: boolean;
  noZoomOut: boolean; // below the original size
  disableInteractivity: boolean;
  useScreenshot: boolean;
  screenshotOnlyMoving: boolean; // the page replaces it when the zoom stands still
  showOutline: boolean;
  outlineColor: string;
  customBackground: boolean;
  backgroundColor: string;
  backgroundOpacity: number; // 0 - 1
  backgroundBlur: number; // px
  backgroundGrayscale: number; // 0 - 1
  backgroundCorners: number; // px
  backgroundGlow: number; // px
  animateIcon: boolean; // the one in the toolbar
  playSounds: boolean;
  /* One of the names in sounds.ts, or "own-" and the time when the file was chosen,
  so that open pages notice a new one. The file is in the local storage. */
  sound: string;
  soundVolume: number; // 0 - 1
  disabledSites: string[]; // hostnames
  strength: number;
  transition: number;
  exitTransition: number | null; // the same as transition until the user changes it
}

interface DefaultStorage {
  activationKey: ActivationKey; // depends on the system
  holdToZoom: true;
  alwaysFollowCursor: true;
  scrollInZoom: false;
  noZoomOut: false;
  disableInteractivity: false;
  useScreenshot: false;
  screenshotOnlyMoving: false;
  showOutline: true;
  outlineColor: "#ff0000";
  customBackground: false;
  backgroundColor: "#000000";
  backgroundOpacity: 1;
  backgroundBlur: 0;
  backgroundGrayscale: 0;
  backgroundCorners: 0;
  backgroundGlow: 0;
  animateIcon: true;
  playSounds: false;
  sound: "bubble";
  soundVolume: 0.5;
  disabledSites: [];
  strength: 0.5;
  transition: 200;
  exitTransition: null;
}

/* Not synced, and pages only read it if they play it */
interface LocalStorage {
  ownSoundName: string;
  ownSound: string; // see own-sound.ts
  theme: "light" | "dark"; // of all pages, and missing until the user picks one
  language: string; // of all pages, see list.ts. English if it's missing.
}

/* From a page to the one that plays the sounds, which answers with true */
interface SoundRequest {
  message: "PREPARE_SOUND" | "PLAY_SOUND";
  sound: string;
  steps?: number; // of the wheel, negative while zooming out
  volume?: number;
  depth?: number; // of the zoom, see step() in sounds.ts
  seconds?: number; // that the audio device stays awake
}

/* Of "Always follow cursor", see parseShortcut() in service-worker.ts. The names of the
modifiers are the same as in events. */
interface Shortcut {
  altKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  keyCode: number;
}

/* Missing in the types. Unlike chrome.storage.onChanged, pages don't get the changes
of the local storage too, which can be an own sound of 1 MB. */
declare namespace chrome.storage {
  interface StorageArea {
    onChanged: StorageChangedEvent;
  }
}

interface MessageData {
  listener: "onWheel" | "onMousemove" | "onMousedown" | "onMouseup" | "onKeyup" | "onPrepareSound" | "onShiftScroll" | "onFrameReady";
  event: any;
  frameId?: number;
}