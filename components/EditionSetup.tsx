import React, { useEffect, useState } from "react";
import { generateComicCharacterDesignImage } from "../services/gemini";
import { formatTopicsInput, normalizeEditionPreferences, parseTopicsInput } from "../services/preferences";
import { EditionPreferences } from "../types";

interface EditionSetupProps {
  initialValues: EditionPreferences;
  mode: "initial" | "edit";
  onSubmit: (preferences: EditionPreferences) => void;
  onCancel?: () => void;
}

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
  const [isGeneratingCharacter, setIsGeneratingCharacter] = useState(false);
  const [characterGenerationError, setCharacterGenerationError] = useState<string | null>(null);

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
  }, [initialValues]);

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

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(
      normalizeEditionPreferences({
        placeOfInterest,
        topicsOfInterest: parseTopicsInput(topicsInput),
        preferredLanguage,
        learningGoal,
        comicCharacterName,
        comicCharacterAnimal,
        comicCharacterDesignPrompt,
        comicCharacterImageDataUrl,
      })
    );
  };

  return (
    <div className="w-full h-screen bg-stone-900 text-stone-200 flex items-center justify-center px-4">
      <div className="w-full max-w-4xl border border-stone-600 bg-stone-900/95 rounded-xl shadow-2xl p-6 md:p-8 max-h-[92vh] overflow-y-auto">
        <h1 className="text-3xl md:text-4xl font-serif font-black text-stone-100 tracking-tight">
          Build Today&apos;s Edition
        </h1>
        <p className="text-sm md:text-base text-stone-400 mt-2">
          The Daily Hologram always includes 5 diverse global stories. Add your interests and comic character to include
          personalized pages and a continuity comic strip.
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
              <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">
                Topics of Interest
              </span>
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
              <p className="text-[11px] text-stone-500 mt-1">One clear goal used to drive the daily comic lesson.</p>
            </label>
          </div>

          <div className="border border-stone-700 rounded-lg p-4">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-stone-300">Daily Comic Character</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <label className="block">
                <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Character Name</span>
                <input
                  type="text"
                  value={comicCharacterName}
                  onChange={(e) => setComicCharacterName(e.target.value)}
                  placeholder="e.g., Milo"
                  className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                />
              </label>

              <label className="block">
                <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Animal Type</span>
                <input
                  type="text"
                  value={comicCharacterAnimal}
                  onChange={(e) => setComicCharacterAnimal(e.target.value)}
                  placeholder="e.g., Red Panda"
                  className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
                />
              </label>
            </div>

            <label className="block mt-4">
              <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Design Brief</span>
              <textarea
                value={comicCharacterDesignPrompt}
                onChange={(e) => setComicCharacterDesignPrompt(e.target.value)}
                rows={3}
                placeholder="Describe style, outfit, personality, and visual traits"
                className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
              />
            </label>

            <div className="mt-4 flex flex-wrap items-center gap-2">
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
                Clear Image
              </button>
              {characterGenerationError && (
                <span className="text-xs text-red-300">{characterGenerationError}</span>
              )}
            </div>

            <div className="mt-4 w-full max-w-xs aspect-square bg-stone-800 border border-stone-600 rounded-md overflow-hidden">
              {comicCharacterImageDataUrl ? (
                <img
                  src={comicCharacterImageDataUrl}
                  alt="Comic character reference"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-stone-500 text-xs text-center px-3">
                  Generate a character image to keep comic visuals consistent.
                </div>
              )}
            </div>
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
