/* At zoom.k1k1.dev, there is no extension that saves the options. The pages with options
get this storage instead, before their own scripts. */
window.chrome ||= {} as typeof chrome; // Firefox and Safari don't have it
if (!chrome.storage) {
  // Until the page is closed
  const allListeners: any[] = [];
  const createStorage = () => {
    const values: any = {};
    const listeners: any[] = [];
    const change = (keys: string[], pairs: any, callback?: () => void) => {
      const changes: any = {};
      for (const key of keys) changes[key] = { newValue: (values[key] = pairs[key]) };
      for (const listener of [...listeners, ...allListeners]) listener(changes);
      callback?.();
    };
    return {
      get: (_keys: any, callback: any) => callback({ ...values }),
      set: (pairs: any, callback?: any) => change(Object.keys(pairs), pairs, callback),
      remove: (keys: string | string[], callback?: any) =>
        change(([] as string[]).concat(keys), {}, callback),
      onChanged: { addListener: (listener: any) => listeners.push(listener) },
    };
  };
  (chrome.storage as any) = {
    sync: createStorage(),
    local: createStorage(),
    onChanged: { addListener: (listener: any) => allListeners.push(listener) },
  };
}
