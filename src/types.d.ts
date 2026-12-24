type ActivationKey = "rightClick" | "altKey" | "ctrlKey" | "shiftKey";

interface ChromeStorage {
  activationKey: ActivationKey;
  holdToZoom: boolean;
  alwaysFollowCursor: boolean;
  scrollInZoom: boolean;
  disableInteractivity: boolean;
  disableJavascript: boolean; // todo-feature
  useScreenshot: boolean;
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
  strength: 0.5;
  transition: 200;
}

interface MessageData {
  listener: "onWheel" | "onMousemove" | "onMousedown" | "onMouseup" | "onKeyup";
  event: any;
  frameId?: number;
}