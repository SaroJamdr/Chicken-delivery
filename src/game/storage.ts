import { SaveData } from './types';

const STORAGE_KEY = 'chicken_delivery_nepal_save_v1';

export const DEFAULT_SAVE: SaveData = {
  money: 60,
  level: 1,
  totalDelivered: 0,
  totalHatched: 0,
  totalCatches: 0,
  bestEarnings: 0,
  upgrades: {
    suspension: 0,
    basket: 0,
    helmet: 0,
    horn: 0,
  },
  muted: false,
  musicMuted: false,
  lang: 'ne',
  tiltEnabled: false,
};

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_SAVE.upgrades } };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      money: typeof parsed.money === 'number' && Number.isFinite(parsed.money) ? Math.max(0, Math.floor(parsed.money)) : DEFAULT_SAVE.money,
      level: typeof parsed.level === 'number' && Number.isFinite(parsed.level) ? Math.max(1, Math.floor(parsed.level)) : 1,
      totalDelivered: typeof parsed.totalDelivered === 'number' ? Math.max(0, Math.floor(parsed.totalDelivered)) : 0,
      totalHatched: typeof parsed.totalHatched === 'number' ? Math.max(0, Math.floor(parsed.totalHatched)) : 0,
      totalCatches: typeof parsed.totalCatches === 'number' ? Math.max(0, Math.floor(parsed.totalCatches)) : 0,
      bestEarnings: typeof parsed.bestEarnings === 'number' ? Math.max(0, Math.floor(parsed.bestEarnings)) : 0,
      upgrades: {
        suspension: clampUpgrade(parsed.upgrades?.suspension),
        basket: clampUpgrade(parsed.upgrades?.basket),
        helmet: clampUpgrade(parsed.upgrades?.helmet),
        horn: clampUpgrade(parsed.upgrades?.horn),
      },
      muted: Boolean(parsed.muted),
      musicMuted: Boolean(parsed.musicMuted),
      lang: parsed.lang === 'en' ? 'en' : 'ne',
      tiltEnabled: Boolean(parsed.tiltEnabled),
    };
  } catch {
    return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_SAVE.upgrades } };
  }
}

export function saveSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

function clampUpgrade(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(3, Math.floor(value)));
}
