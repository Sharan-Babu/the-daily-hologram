import { EditionPreferences } from "../types";

export type ComicHistoryEntry = {
  timestamp: string;
  title: string;
  concept: string;
  summary: string;
};

type ComicMemoryStore = {
  byCharacterKey: Record<string, ComicHistoryEntry[]>;
};

const COMIC_MEMORY_STORAGE_KEY = "daily-hologram.comic-memory.v1";
const MAX_HISTORY = 30;

const safeTrim = (value: string): string => value.replace(/\s+/g, " ").trim();

const buildCharacterKey = (preferences: EditionPreferences): string => {
  const imageFingerprint = preferences.comicCharacterImageDataUrl
    ? `${preferences.comicCharacterImageDataUrl.length}:${preferences.comicCharacterImageDataUrl.slice(0, 48)}`
    : "";

  return JSON.stringify({
    name: safeTrim(preferences.comicCharacterName).toLowerCase(),
    animal: safeTrim(preferences.comicCharacterAnimal).toLowerCase(),
    prompt: safeTrim(preferences.comicCharacterDesignPrompt).toLowerCase(),
    imageFingerprint,
  });
};

const loadStore = (): ComicMemoryStore => {
  if (typeof window === "undefined") return { byCharacterKey: {} };

  try {
    const raw = window.localStorage.getItem(COMIC_MEMORY_STORAGE_KEY);
    if (!raw) return { byCharacterKey: {} };
    const parsed = JSON.parse(raw) as ComicMemoryStore;
    if (!parsed || typeof parsed !== "object" || !parsed.byCharacterKey || typeof parsed.byCharacterKey !== "object") {
      return { byCharacterKey: {} };
    }
    return parsed;
  } catch (error) {
    console.warn("Could not load comic continuity memory.", error);
    return { byCharacterKey: {} };
  }
};

const saveStore = (store: ComicMemoryStore): void => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(COMIC_MEMORY_STORAGE_KEY, JSON.stringify(store));
  } catch (error) {
    console.warn("Could not save comic continuity memory.", error);
  }
};

export const loadComicHistory = (preferences: EditionPreferences): ComicHistoryEntry[] => {
  const store = loadStore();
  const key = buildCharacterKey(preferences);
  const entries = Array.isArray(store.byCharacterKey[key]) ? store.byCharacterKey[key] : [];

  return entries
    .filter((entry) => entry && typeof entry.summary === "string")
    .map((entry) => ({
      timestamp: typeof entry.timestamp === "string" ? entry.timestamp : new Date().toISOString(),
      title: safeTrim(entry.title || ""),
      concept: safeTrim(entry.concept || ""),
      summary: safeTrim(entry.summary || ""),
    }))
    .filter((entry) => Boolean(entry.summary))
    .slice(-MAX_HISTORY);
};

export const appendComicHistory = (
  preferences: EditionPreferences,
  entry: Omit<ComicHistoryEntry, "timestamp"> & { timestamp?: string }
): void => {
  const summary = safeTrim(entry.summary);
  if (!summary) return;

  const store = loadStore();
  const key = buildCharacterKey(preferences);
  const existing = Array.isArray(store.byCharacterKey[key]) ? store.byCharacterKey[key] : [];
  const last = existing[existing.length - 1];
  if (last && safeTrim(last.summary) === summary) {
    return;
  }

  const next: ComicHistoryEntry = {
    timestamp: entry.timestamp || new Date().toISOString(),
    title: safeTrim(entry.title || ""),
    concept: safeTrim(entry.concept || ""),
    summary,
  };

  store.byCharacterKey[key] = [...existing, next].slice(-MAX_HISTORY);
  saveStore(store);
};

export const loadComicSummaries = (preferences: EditionPreferences, limit = 5): string[] => {
  return loadComicHistory(preferences)
    .slice(-Math.max(1, limit))
    .map((entry) => entry.summary);
};

export const replaceComicHistory = (
  preferences: EditionPreferences,
  entries: ComicHistoryEntry[]
): void => {
  const store = loadStore();
  const key = buildCharacterKey(preferences);

  const normalized = entries
    .filter((entry) => entry && typeof entry.summary === "string")
    .map((entry) => ({
      timestamp: typeof entry.timestamp === "string" ? entry.timestamp : new Date().toISOString(),
      title: safeTrim(entry.title || ""),
      concept: safeTrim(entry.concept || ""),
      summary: safeTrim(entry.summary || ""),
    }))
    .filter((entry) => Boolean(entry.summary))
    .slice(-MAX_HISTORY);

  store.byCharacterKey[key] = normalized;
  saveStore(store);
};
