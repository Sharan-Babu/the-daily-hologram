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
        setCharacterGenerationError("Could not generate character art. Please try again.");
      } else {
        setComicCharacterImageDataUrl(generated);
      }
    } catch (error) {
      console.error("Character image generation failed:", error);
      setCharacterGenerationError("Could not generate character art. Please try again.");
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

  const persistHistory = () => {
    replaceComicHistory(draftPreferences, comicHistoryEntries);
    setComicHistoryEntries(loadComicHistory(draftPreferences));
    setIsHistoryDirty(false);
  };

  const handleSaveHistory = () => {
    persistHistory();
    setHistoryFeedback("Story memory saved.");
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isHistoryDirty) {
      persistHistory();
    }
    onSubmit(draftPreferences);
  };

  const historyStartIndex = Math.max(0, comicHistoryEntries.length - HISTORY_VISIBLE_LIMIT);
  const visibleHistory = comicHistoryEntries.slice(historyStartIndex);

  return (
    <div className="w-full h-screen overflow-hidden bg-stone-900 text-stone-100 relative">
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,_rgba(120,113,108,0.22),_rgba(24,24,27,0.98)_55%)]" />
      <div className="absolute inset-0 pointer-events-none opacity-30 [background-image:linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:26px_26px]" />

      <div className="relative h-full flex items-center justify-center px-4 py-4">
        <div className="w-full max-w-5xl max-h-[94vh] overflow-y-auto rounded-2xl border border-stone-500/70 bg-stone-900/90 shadow-[0_24px_80px_rgba(0,0,0,0.55)]">
          <div className="px-6 md:px-8 pt-7 pb-5 border-b border-stone-700/80 bg-gradient-to-r from-stone-900 via-stone-800/70 to-stone-900">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <p className="text-[11px] tracking-[0.2em] uppercase text-stone-400 mb-2">Edition Workshop</p>
                <h1 className="text-3xl md:text-4xl font-serif font-black text-stone-100 tracking-tight">
                  Build Today&apos;s Edition
                </h1>
                <p className="text-sm md:text-base text-stone-300/90 mt-2 max-w-3xl leading-relaxed">
                  Global discovery stories are always included. Your selections below shape localized pages and today&apos;s
                  comic learning journey.
                </p>
              </div>
              <div className="px-3 py-2 rounded-md border border-stone-600/80 bg-stone-800/80 text-[10px] uppercase tracking-wider text-stone-300">
                {mode === "initial" ? "First Setup" : "Edit Edition"}
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="px-6 md:px-8 py-6 space-y-6">
            <section className="rounded-xl border border-stone-700 bg-stone-900/70">
              <div className="px-4 md:px-5 py-3 border-b border-stone-700 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-stone-300">Personalization</h2>
                <span className="text-[11px] text-stone-400">News + Learning Focus</span>
              </div>

              <div className="p-4 md:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block md:col-span-2">
                  <span className="block text-[11px] uppercase tracking-[0.14em] text-stone-400 mb-1.5">Place of Interest</span>
                  <input
                    type="text"
                    value={placeOfInterest}
                    onChange={(e) => setPlaceOfInterest(e.target.value)}
                    placeholder="e.g., San Francisco, California"
                    className="w-full rounded-md border border-stone-600 bg-stone-800/90 px-3 py-2.5 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                  />
                </label>

                <label className="block md:col-span-2">
                  <span className="block text-[11px] uppercase tracking-[0.14em] text-stone-400 mb-1.5">Topics of Interest</span>
                  <textarea
                    value={topicsInput}
                    onChange={(e) => setTopicsInput(e.target.value)}
                    rows={3}
                    placeholder="e.g., climate policy, AI safety, space startups"
                    className="w-full rounded-md border border-stone-600 bg-stone-800/90 px-3 py-2.5 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                  />
                  <p className="text-[11px] text-stone-500 mt-1">Use commas to separate topics.</p>
                </label>

                <label className="block">
                  <span className="block text-[11px] uppercase tracking-[0.14em] text-stone-400 mb-1.5">Preferred Language</span>
                  <input
                    type="text"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    placeholder="English"
                    className="w-full rounded-md border border-stone-600 bg-stone-800/90 px-3 py-2.5 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                  />
                </label>

                <label className="block">
                  <span className="block text-[11px] uppercase tracking-[0.14em] text-stone-400 mb-1.5">Learning Goal</span>
                  <input
                    type="text"
                    value={learningGoal}
                    onChange={(e) => setLearningGoal(e.target.value)}
                    placeholder="e.g., Understand probability with simple real-life examples"
                    className="w-full rounded-md border border-stone-600 bg-stone-800/90 px-3 py-2.5 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                  />
                  <p className="text-[11px] text-stone-500 mt-1">This sets what today&apos;s comic lesson teaches.</p>
                </label>
              </div>
            </section>

            <section className="rounded-xl border border-stone-700 overflow-hidden bg-stone-900/70">
              <button
                type="button"
                onClick={() => setIsComicSectionOpen((v) => !v)}
                className="w-full px-4 md:px-5 py-3.5 flex items-center justify-between hover:bg-stone-800/70 transition-colors"
              >
                <div className="text-left">
                  <div className="text-sm font-semibold uppercase tracking-[0.16em] text-stone-300">Daily Comic Character</div>
                  <div className="text-[11px] text-stone-400 mt-0.5">Character look, memory, and progression controls</div>
                </div>
                <span className="text-[11px] tracking-wider uppercase text-stone-400">{isComicSectionOpen ? "Collapse" : "Expand"}</span>
              </button>

              {isComicSectionOpen && (
                <div className="px-4 md:px-5 pb-5 pt-1 space-y-4 border-t border-stone-700/80">
                  <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.95fr] gap-4">
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="block">
                          <span className="block text-[11px] uppercase tracking-[0.14em] text-stone-400 mb-1.5">Character Name</span>
                          <input
                            type="text"
                            value={comicCharacterName}
                            onChange={(e) => setComicCharacterName(e.target.value)}
                            placeholder={DEFAULT_EDITION_PREFERENCES.comicCharacterName}
                            className="w-full rounded-md border border-stone-600 bg-stone-800/90 px-3 py-2.5 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                          />
                        </label>

                        <label className="block">
                          <span className="block text-[11px] uppercase tracking-[0.14em] text-stone-400 mb-1.5">Animal Type</span>
                          <input
                            type="text"
                            value={comicCharacterAnimal}
                            onChange={(e) => setComicCharacterAnimal(e.target.value)}
                            placeholder={DEFAULT_EDITION_PREFERENCES.comicCharacterAnimal}
                            className="w-full rounded-md border border-stone-600 bg-stone-800/90 px-3 py-2.5 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                          />
                        </label>
                      </div>

                      <label className="block">
                        <span className="block text-[11px] uppercase tracking-[0.14em] text-stone-400 mb-1.5">Design Brief</span>
                        <textarea
                          value={comicCharacterDesignPrompt}
                          onChange={(e) => setComicCharacterDesignPrompt(e.target.value)}
                          rows={2}
                          placeholder={DEFAULT_EDITION_PREFERENCES.comicCharacterDesignPrompt}
                          className="w-full rounded-md border border-stone-600 bg-stone-800/90 px-3 py-2.5 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                        />
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={applyDefaultCharacter}
                          className="px-3 py-2 rounded-md border border-stone-500 text-stone-100 hover:bg-stone-800 transition-colors text-sm"
                        >
                          Use Defaults
                        </button>
                        <button
                          type="button"
                          onClick={handleGenerateCharacter}
                          className="px-3 py-2 rounded-md border border-stone-400 bg-stone-100 text-stone-900 hover:bg-white transition-colors text-sm disabled:opacity-65"
                          disabled={isGeneratingCharacter}
                        >
                          {isGeneratingCharacter ? "Generating..." : "Generate Character Art"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setComicCharacterImageDataUrl("")}
                          className="px-3 py-2 rounded-md border border-stone-600 text-stone-300 hover:bg-stone-800 transition-colors text-sm"
                        >
                          Clear Custom Art
                        </button>
                        {characterGenerationError && <span className="text-xs text-red-300">{characterGenerationError}</span>}
                      </div>
                    </div>

                    <div className="rounded-lg border border-stone-700 bg-stone-900/70 p-3">
                      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-400 mb-2">Character Preview</p>
                      <div className="w-full aspect-square bg-stone-800 border border-stone-600 rounded-md overflow-hidden">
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
                          <div className="w-full h-full flex items-center justify-center text-stone-500 text-xs text-center px-3">
                            No starter character art found.
                          </div>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-400 mt-2 leading-relaxed">
                        Keep your own character details, or tap <span className="text-stone-200">Use Defaults</span> for a ready-made setup.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-stone-700 bg-stone-900/75 p-3">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-[11px] uppercase tracking-[0.16em] text-stone-400">Story Memory</h3>
                      <div className="flex items-center gap-2">
                        {isHistoryDirty && (
                          <button
                            type="button"
                            onClick={handleSaveHistory}
                            className="px-2.5 py-1 rounded border border-stone-500 text-stone-200 text-[11px] hover:bg-stone-800"
                          >
                            Save
                          </button>
                        )}
                        {historyFeedback && <span className="text-[11px] text-green-300">{historyFeedback}</span>}
                      </div>
                    </div>

                    {visibleHistory.length === 0 ? (
                      <p className="text-[11px] text-stone-500">No saved story memory yet for this character.</p>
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
                                className="flex-1 rounded border border-stone-600 bg-stone-800/90 px-2 py-1.5 text-[11px] text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-400"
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
            </section>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {mode === "edit" && onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-4 py-2 rounded-md border border-stone-500 text-stone-200 hover:bg-stone-800 transition-colors"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="px-4 py-2 rounded-md border border-stone-300 bg-stone-100 text-stone-900 hover:bg-white transition-colors font-semibold"
              >
                {mode === "initial" ? "Generate Edition" : "Save & Regenerate"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
