import { EditionPreferences } from "../types";

const EDITION_PREFERENCES_STORAGE_KEY = "daily-hologram.edition-preferences.v1";
const MAX_TOPICS = 5;

export const DEFAULT_EDITION_PREFERENCES: EditionPreferences = {
  placeOfInterest: "",
  topicsOfInterest: [],
  preferredLanguage: "English",
  learningGoal: "",
  comicCharacterName: "Milo",
  comicCharacterAnimal: "Otter",
  comicCharacterDesignPrompt: "Curious newspaper detective with a satchel and warm smile.",
  comicCharacterImageDataUrl: undefined,
};

const sanitizeTopic = (value: string): string => value.replace(/\s+/g, " ").trim();

export const normalizeEditionPreferences = (value: Partial<EditionPreferences> | null | undefined): EditionPreferences => {
  const placeOfInterest = (value?.placeOfInterest || "").replace(/\s+/g, " ").trim();
  const preferredLanguage = (value?.preferredLanguage || "").replace(/\s+/g, " ").trim() || DEFAULT_EDITION_PREFERENCES.preferredLanguage;
  const learningGoal = (value?.learningGoal || "").replace(/\s+/g, " ").trim();
  const topicsOfInterest = Array.isArray(value?.topicsOfInterest)
    ? value!.topicsOfInterest.map(sanitizeTopic).filter(Boolean).slice(0, MAX_TOPICS)
    : [];
  const comicCharacterName = (value?.comicCharacterName || "").replace(/\s+/g, " ").trim() || DEFAULT_EDITION_PREFERENCES.comicCharacterName;
  const comicCharacterAnimal = (value?.comicCharacterAnimal || "").replace(/\s+/g, " ").trim() || DEFAULT_EDITION_PREFERENCES.comicCharacterAnimal;
  const comicCharacterDesignPrompt = (value?.comicCharacterDesignPrompt || "").replace(/\s+/g, " ").trim() || DEFAULT_EDITION_PREFERENCES.comicCharacterDesignPrompt;
  const comicCharacterImageDataUrl = typeof value?.comicCharacterImageDataUrl === "string" && value.comicCharacterImageDataUrl.startsWith("data:image/")
    ? value.comicCharacterImageDataUrl
    : undefined;

  return {
    placeOfInterest,
    topicsOfInterest: Array.from(new Set(topicsOfInterest)),
    preferredLanguage,
    learningGoal,
    comicCharacterName,
    comicCharacterAnimal,
    comicCharacterDesignPrompt,
    comicCharacterImageDataUrl,
  };
};

export const parseTopicsInput = (input: string): string[] => {
  return Array.from(
    new Set(
      input
        .split(/[,;\n]/)
        .map(sanitizeTopic)
        .filter(Boolean)
        .slice(0, MAX_TOPICS)
    )
  );
};

export const formatTopicsInput = (topics: string[]): string => topics.join(", ");

export const loadEditionPreferences = (): EditionPreferences => {
  if (typeof window === "undefined") return DEFAULT_EDITION_PREFERENCES;

  try {
    const raw = window.localStorage.getItem(EDITION_PREFERENCES_STORAGE_KEY);
    if (!raw) return DEFAULT_EDITION_PREFERENCES;

    const parsed = JSON.parse(raw) as Partial<EditionPreferences>;
    return normalizeEditionPreferences(parsed);
  } catch (error) {
    console.warn("Could not load edition preferences from localStorage.", error);
    return DEFAULT_EDITION_PREFERENCES;
  }
};

export const saveEditionPreferences = (preferences: EditionPreferences): void => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      EDITION_PREFERENCES_STORAGE_KEY,
      JSON.stringify(normalizeEditionPreferences(preferences))
    );
  } catch (error) {
    console.warn("Could not save edition preferences to localStorage.", error);
  }
};

export const editionPreferencesRequestKey = (preferences: EditionPreferences): string => {
  const normalized = normalizeEditionPreferences(preferences);
  const imageFingerprint = normalized.comicCharacterImageDataUrl
    ? `${normalized.comicCharacterImageDataUrl.length}:${normalized.comicCharacterImageDataUrl.slice(0, 40)}`
    : "";

  return JSON.stringify({
    placeOfInterest: normalized.placeOfInterest,
    topicsOfInterest: normalized.topicsOfInterest,
    preferredLanguage: normalized.preferredLanguage,
    learningGoal: normalized.learningGoal,
    comicCharacterName: normalized.comicCharacterName,
    comicCharacterAnimal: normalized.comicCharacterAnimal,
    comicCharacterDesignPrompt: normalized.comicCharacterDesignPrompt,
    comicCharacterImageFingerprint: imageFingerprint,
  });
};
