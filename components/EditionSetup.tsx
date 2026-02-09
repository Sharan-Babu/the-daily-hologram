import React, { useEffect, useMemo, useState } from "react";
import { ComicHistoryEntry, loadComicHistory, replaceComicHistory } from "../services/comicMemory";
import { generateComicCharacterDesignImage } from "../services/gemini";
import {
  DEFAULT_EDITION_PREFERENCES,
  formatTopicsInput,
  normalizeEditionPreferences,
  parseTopicsInput,
} from "../services/preferences";
import { EditionPreferences } from "../types";

interface EditionSetupProps {
  initialValues: EditionPreferences;
  mode: "initial" | "edit";
  onSubmit: (preferences: EditionPreferences) => void;
  onCancel?: () => void;
}

const DEFAULT_PUBLIC_IMAGE_PATH = "/commic_otter.png";
const HISTORY_VISIBLE_LIMIT = 6;

export const EditionSetup: React.FC<EditionSetupProps> = ({
  initialValues,
  mode,
  onSubmit,
  onCancel,
}) => {
  const [placeOfInterest, setPlaceOfInterest] = useState(initialValues.placeOfInterest);
  const [topicsInput, setTopicsInput] = useState(formatTopicsInput(initialValues.topicsOfInterest));
  const [preferredLanguage, setPreferredLanguage] = useState(initialValues.preferredLanguage);
  const [learningGoal, setLearningGoal] = useState(initialValues.learningGoal);
  const [comicCharacterName, setComicCharacterName] = useState(initialValues.comicCharacterName);
  const [comicCharacterAnimal, setComicCharacterAnimal] = useState(initialValues.comicCharacterAnimal);
  const [comicCharacterDesignPrompt, setComicCharacterDesignPrompt] = useState(initialValues.comicCharacterDesignPrompt);
  const [comicCharacterImageDataUrl, setComicCharacterImageDataUrl] = useState(initialValues.comicCharacterImageDataUrl || "");

  const [isComicSectionOpen, setIsComicSectionOpen] = useState(false);
  const [isGeneratingCharacter, setIsGeneratingCharacter] = useState(false);
  const [characterGenerationError, setCharacterGenerationError] = useState<string | null>(null);
  const [defaultImageUnavailable, setDefaultImageUnavailable] = useState(false);

  const [comicHistoryEntries, setComicHistoryEntries] = useState<ComicHistoryEntry[]>([]);
  const [isHistoryDirty, setIsHistoryDirty] = useState(false);
  const [historyFeedback, setHistoryFeedback] = useState<string | null>(null);

  const draftPreferences = useMemo(
    () =>
      normalizeEditionPreferences({
        placeOfInterest,
        topicsOfInterest: parseTopicsInput(topicsInput),
        preferredLanguage,
        learningGoal,
        comicCharacterName,
        comicCharacterAnimal,
        comicCharacterDesignPrompt,
        comicCharacterImageDataUrl,
      }),
    [
      placeOfInterest,
      topicsInput,
      preferredLanguage,
      learningGoal,
      comicCharacterName,
      comicCharacterAnimal,
      comicCharacterDesignPrompt,
      comicCharacterImageDataUrl,
    ]
  );

  useEffect(() => {
    setPlaceOfInterest(initialValues.placeOfInterest);
    setTopicsInput(formatTopicsInput(initialValues.topicsOfInterest));
    setPreferredLanguage(initialValues.preferredLanguage);
    setLearningGoal(initialValues.learningGoal);
    setComicCharacterName(initialValues.comicCharacterName);
    setComicCharacterAnimal(initialValues.comicCharacterAnimal);
    setComicCharacterDesignPrompt(initialValues.comicCharacterDesignPrompt);
    setComicCharacterImageDataUrl(initialValues.comicCharacterImageDataUrl || "");
    setCharacterGenerationError(null);
    setHistoryFeedback(null);
  }, [initialValues]);

  useEffect(() => {
    setComicHistoryEntries(loadComicHistory(draftPreferences));
    setIsHistoryDirty(false);
    setHistoryFeedback(null);
  }, [
    draftPreferences.comicCharacterName,
    draftPreferences.comicCharacterAnimal,
    draftPreferences.comicCharacterDesignPrompt,
    draftPreferences.comicCharacterImageDataUrl,
  ]);

  const handleGenerateCharacter = async () => {
    setIsGeneratingCharacter(true);
    setCharacterGenerationError(null);

    try {
      const generated = await generateComicCharacterDesignImage(
        comicCharacterName,
        comicCharacterAnimal,
        comicCharacterDesignPrompt
      );

      if (!generated) {
        setCharacterGenerationError("Could not generate a character image. Please try again.");
      } else {
        setComicCharacterImageDataUrl(generated);
      }
    } catch (error) {
      console.error("Character image generation failed:", error);
      setCharacterGenerationError("Could not generate a character image. Please try again.");
    } finally {
      setIsGeneratingCharacter(false);
    }
  };

  const applyDefaultCharacter = () => {
    setComicCharacterName(DEFAULT_EDITION_PREFERENCES.comicCharacterName);
    setComicCharacterAnimal(DEFAULT_EDITION_PREFERENCES.comicCharacterAnimal);
    setComicCharacterDesignPrompt(DEFAULT_EDITION_PREFERENCES.comicCharacterDesignPrompt);
    setComicCharacterImageDataUrl("");
    setCharacterGenerationError(null);
  };

  const handleUpdateSummary = (index: number, nextSummary: string) => {
    setComicHistoryEntries((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      next[index] = {
        ...next[index],
        summary: nextSummary,
      };
      return next;
    });
    setIsHistoryDirty(true);
    setHistoryFeedback(null);
  };

  const handleDeleteSummary = (index: number) => {
    setComicHistoryEntries((prev) => prev.filter((_, i) => i !== index));
    setIsHistoryDirty(true);
    setHistoryFeedback(null);
  };

  const handleSaveHistory = () => {
    replaceComicHistory(draftPreferences, comicHistoryEntries);
    setComicHistoryEntries(loadComicHistory(draftPreferences));
    setIsHistoryDirty(false);
    setHistoryFeedback("Continuity memory saved.");
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(draftPreferences);
  };

  const historyStartIndex = Math.max(0, comicHistoryEntries.length - HISTORY_VISIBLE_LIMIT);
  const visibleHistory = comicHistoryEntries.slice(historyStartIndex);

  return (
    <div className="w-full h-screen bg-stone-900 text-stone-200 flex items-center justify-center px-4">
      <div className="w-full max-w-4xl border border-stone-600 bg-stone-900/95 rounded-xl shadow-2xl p-6 md:p-8 max-h-[92vh] overflow-y-auto">
        <h1 className="text-3xl md:text-4xl font-serif font-black text-stone-100 tracking-tight">
          Build Today&apos;s Edition
        </h1>
        <p className="text-sm md:text-base text-stone-400 mt-2">
          The Daily Hologram always includes 5 diverse global stories. Add your interests and comic settings to shape
          personalized pages and the daily learning strip.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <div className="border border-stone-700 rounded-lg p-4">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-stone-300">Personalization</h2>

            <label className="block mt-4">
              <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Place of Interest</span>
              <input
                type="text"
                value={placeOfInterest}
                onChange={(e) => setPlaceOfInterest(e.target.value)}
                placeholder="e.g., San Francisco, California"
                className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
              />
            </label>

            <label className="block mt-4">
              <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Topics of Interest</span>
              <textarea
                value={topicsInput}
                onChange={(e) => setTopicsInput(e.target.value)}
                rows={3}
                placeholder="e.g., climate policy, AI safety, space startups"
                className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
              />
              <p className="text-[11px] text-stone-500 mt-1">Separate multiple topics with commas.</p>
            </label>

            <label className="block mt-4">
              <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Preferred Language</span>
              <input
                type="text"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                placeholder="English"
                className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
              />
            </label>

            <label className="block mt-4">
              <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Learning Goal</span>
              <input
                type="text"
                value={learningGoal}
                onChange={(e) => setLearningGoal(e.target.value)}
                placeholder="e.g., Explain probability with simple real-life examples"
                className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
              />
              <p className="text-[11px] text-stone-500 mt-1">Comic content uses this goal only.</p>
            </label>
          </div>

          <div className="border border-stone-700 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setIsComicSectionOpen((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between bg-stone-900/60 hover:bg-stone-800 transition-colors"
            >
              <span className="text-sm font-semibold uppercase tracking-widest text-stone-300">Daily Comic Character</span>
              <span className="text-stone-400 text-xs">{isComicSectionOpen ? "Collapse" : "Expand"}</span>
            </button>

            {isComicSectionOpen && (
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Character Name</span>
                    <input
                      type="text"
                      value={comicCharacterName}
                      onChange={(e) => setComicCharacterName(e.target.value)}
                      placeholder={DEFAULT_EDITION_PREFERENCES.comicCharacterName}
                      className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Animal Type</span>
                    <input
                      type="text"
                      value={comicCharacterAnimal}
                      onChange={(e) => setComicCharacterAnimal(e.target.value)}
                      placeholder={DEFAULT_EDITION_PREFERENCES.comicCharacterAnimal}
                      className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Design Brief</span>
                  <textarea
                    value={comicCharacterDesignPrompt}
                    onChange={(e) => setComicCharacterDesignPrompt(e.target.value)}
                    rows={2}
                    placeholder={DEFAULT_EDITION_PREFERENCES.comicCharacterDesignPrompt}
                    className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={applyDefaultCharacter}
                    className="px-3 py-2 rounded border border-stone-500 text-stone-100 hover:bg-stone-800 transition-colors"
                  >
                    Use Defaults
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateCharacter}
                    className="px-3 py-2 rounded border border-stone-500 text-stone-100 hover:bg-stone-800 transition-colors disabled:opacity-60"
                    disabled={isGeneratingCharacter}
                  >
                    {isGeneratingCharacter ? "Generating Character..." : "Generate Character Image"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setComicCharacterImageDataUrl("")}
                    className="px-3 py-2 rounded border border-stone-600 text-stone-300 hover:bg-stone-800 transition-colors"
                  >
                    Clear Custom Image
                  </button>
                  {characterGenerationError && <span className="text-xs text-red-300">{characterGenerationError}</span>}
                </div>

                <div className="flex flex-wrap gap-4 items-start">
                  <div className="w-28 h-28 bg-stone-800 border border-stone-600 rounded-md overflow-hidden shrink-0">
                    {comicCharacterImageDataUrl ? (
                      <img
                        src={comicCharacterImageDataUrl}
                        alt="Comic character reference"
                        className="w-full h-full object-cover"
                      />
                    ) : !defaultImageUnavailable ? (
                      <img
                        src={DEFAULT_PUBLIC_IMAGE_PATH}
                        alt="Default comic character reference"
                        className="w-full h-full object-cover"
                        onError={() => setDefaultImageUnavailable(true)}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-stone-500 text-[10px] text-center px-2">
                        Add default image file
                      </div>
                    )}
                  </div>

                  <div className="text-[11px] text-stone-400 leading-relaxed max-w-xl">
                    If character fields are left blank, defaults are used: <span className="text-stone-200">Milo</span>, <span className="text-stone-200">Otter</span>,
                    and <span className="text-stone-200">"Curious newspaper detective with a satchel and warm smile."</span>
                    <br />
                    To use your default otter image, place file at:
                    <br />
                    <code className="text-stone-200">/Users/sharanbabu/Desktop/the-daily-hologram/public/commic_otter.png</code>
                  </div>
                </div>

                <div className="border border-stone-700 rounded-md p-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-[11px] uppercase tracking-widest text-stone-400">Continuity Memory</h3>
                    <div className="flex items-center gap-2">
                      {isHistoryDirty && (
                        <button
                          type="button"
                          onClick={handleSaveHistory}
                          className="px-2 py-1 rounded border border-stone-500 text-stone-200 text-[11px] hover:bg-stone-800"
                        >
                          Save
                        </button>
                      )}
                      {historyFeedback && <span className="text-[11px] text-green-300">{historyFeedback}</span>}
                    </div>
                  </div>

                  {visibleHistory.length === 0 ? (
                    <p className="text-[11px] text-stone-500">No summaries yet for this character profile.</p>
                  ) : (
                    <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                      {visibleHistory.map((entry, idx) => {
                        const absoluteIndex = historyStartIndex + idx;
                        return (
                          <div key={`${entry.timestamp}-${absoluteIndex}`} className="flex items-start gap-2">
                            <textarea
                              value={entry.summary}
                              onChange={(e) => handleUpdateSummary(absoluteIndex, e.target.value)}
                              rows={2}
                              className="flex-1 rounded border border-stone-600 bg-stone-800 px-2 py-1.5 text-[11px] text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-400"
                            />
                            <button
                              type="button"
                              onClick={() => handleDeleteSummary(absoluteIndex)}
                              className="px-2 py-1 rounded border border-stone-600 text-stone-300 text-[11px] hover:bg-stone-800"
                              aria-label="Delete summary"
                              title="Delete"
                            >
                              Delete
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            {mode === "edit" && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded border border-stone-500 text-stone-200 hover:bg-stone-800 transition-colors"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="px-4 py-2 rounded border border-stone-300 bg-stone-100 text-stone-900 hover:bg-white transition-colors font-semibold"
            >
              {mode === "initial" ? "Generate Edition" : "Save & Regenerate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
