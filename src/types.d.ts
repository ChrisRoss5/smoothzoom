type ActivationKey = "rightClick" | "altKey" | "ctrlKey" | "shiftKey";

interface ChromeStorage {
  activationKey: ActivationKey;
  holdToZoom: boolean;
  alwaysFollowCursor: boolean;
  scrollInZoom: boolean;
  noZoomOut: boolean; // below the original size
  disableInteractivity: boolean;
  useScreenshot: boolean;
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
  disabledSites: string[]; // hostnames
  strength: number;
  transition: number;
  showMoreOptions: boolean; // instead of the main ones
}

interface DefaultStorage {
  activationKey: ActivationKey; // depends on the system
  holdToZoom: true;
  alwaysFollowCursor: true;
  scrollInZoom: false;
  noZoomOut: false;
  disableInteractivity: false;
  useScreenshot: false;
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
  disabledSites: [];
  strength: 0.5;
  transition: 200;
  showMoreOptions: false;
}

interface MessageData {
  listener: "onWheel" | "onMousemove" | "onMousedown" | "onMouseup" | "onKeyup" | "onFrameReady";
  event: any;
  frameId?: number;
}