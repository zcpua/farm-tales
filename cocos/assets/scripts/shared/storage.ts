/* Synced from shared/ by scripts/sync-cocos.mjs. Edit the shared source, then run: node scripts/sync-cocos.mjs */
/** Save adapter. WeChat mini games use wx storage; the browser uses localStorage. */

type WxStorage = {
  getStorageSync?: (key: string) => unknown;
  setStorageSync?: (key: string, value: string) => void;
  removeStorageSync?: (key: string) => void;
};

type WebStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

function wxApi(): WxStorage | null {
  const wx = (globalThis as { wx?: WxStorage }).wx;
  if (wx?.getStorageSync && wx.setStorageSync) return wx;
  return null;
}

function webStorage(): WebStorage | null {
  const store = (globalThis as { localStorage?: WebStorage }).localStorage;
  if (!store) return null;
  return store;
}

function asText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function readStore(key: string): string | null {
  const wx = wxApi();
  if (wx?.getStorageSync) {
    try {
      return asText(wx.getStorageSync(key));
    } catch {
      return null;
    }
  }
  try {
    return asText(webStorage()?.getItem(key) ?? null);
  } catch {
    return null;
  }
}

export function writeStore(key: string, value: string): void {
  const wx = wxApi();
  if (wx?.setStorageSync) {
    try {
      wx.setStorageSync(key, value);
    } catch {
      /* the mini game may reject an oversized write */
    }
    return;
  }
  try {
    webStorage()?.setItem(key, value);
  } catch {
    /* private mode or a full disk */
  }
}

export function removeStore(key: string): void {
  const wx = wxApi();
  if (wx?.removeStorageSync || wx?.setStorageSync) {
    try {
      if (wx.removeStorageSync) wx.removeStorageSync(key);
      else wx.setStorageSync?.(key, '');
    } catch {
      /* ignore a storage failure while clearing */
    }
    return;
  }
  try {
    webStorage()?.removeItem(key);
  } catch {
    /* private mode */
  }
}
