type ActivationKey = "rightClick" | "altKey" | "ctrlKey" | "shiftKey";

interface ChromeStorage {
  activationKey: ActivationKey;
  holdToZoom: boolean;
  alwaysFollowCursor: boolean;
  scrollInZoom: boolean;
  disableInteractivity: boolean;
  disableJavascript: boolean; // todo-feature
  useScreenshot: boolean;
  showOutline: boolean;
  outlineColor: string;
  customBackground: boolean;
  backgroundColor: string;
  disabledSites: string[]; // hostnames
  strength: number;
  transition: number;
}

interface DefaultStorage {
  activationKey: "rightClick";
  holdToZoom: true;
  alwaysFollowCursor: true;
  scrollInZoom: false;
  disableInteractivity: false;
  disableJavascript: false;
  useScreenshot: false;
  showOutline: true;
  outlineColor: "#ff0000";
  customBackground: false;
  backgroundColor: "#000000";
  disabledSites: [];
  strength: 0.5;
  transition: 200;
}

interface MessageData {
  listener: "onWheel" | "onMousemove" | "onMousedown" | "onMouseup" | "onKeyup" | "onFrameReady";
  event: any;
  frameId?: number;
}