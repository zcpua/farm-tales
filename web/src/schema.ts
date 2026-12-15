export * from '../../shared/schema';

import { CONFIG_KEY, SAVE_KEY, parseConfig, type GameConfig } from '../../shared/schema';
import { readStore, removeStore, writeStore } from '../../shared/storage';

export function loadActiveConfig(fallback: GameConfig): GameConfig {
  try {
    const raw = readStore(CONFIG_KEY);
    if (!raw) return fallback;
    return parseConfig(JSON.parse(raw) as unknown) ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveActiveConfig(config: GameConfig): void {
  writeStore(CONFIG_KEY, JSON.stringify(config));
}

export function clearSave(): void {
  removeStore(SAVE_KEY);
}
