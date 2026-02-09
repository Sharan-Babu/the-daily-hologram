import React, { useEffect, useState } from "react";
import { EditionPreferences } from "../types";
import { formatTopicsInput, normalizeEditionPreferences, parseTopicsInput } from "../services/preferences";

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

  useEffect(() => {
    setPlaceOfInterest(initialValues.placeOfInterest);
    setTopicsInput(formatTopicsInput(initialValues.topicsOfInterest));
    setPreferredLanguage(initialValues.preferredLanguage);
  }, [initialValues]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(
      normalizeEditionPreferences({
        placeOfInterest,
        topicsOfInterest: parseTopicsInput(topicsInput),
        preferredLanguage,
      })
    );
  };

  return (
    <div className="w-full h-screen bg-stone-900 text-stone-200 flex items-center justify-center px-4">
      <div className="w-full max-w-2xl border border-stone-600 bg-stone-900/95 rounded-xl shadow-2xl p-6 md:p-8">
        <h1 className="text-3xl md:text-4xl font-serif font-black text-stone-100 tracking-tight">
          Build Today&apos;s Edition
        </h1>
        <p className="text-sm md:text-base text-stone-400 mt-2">
          The Daily Hologram always includes 5 diverse global stories. Add your interests below to include
          extra personalized pages.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <label className="block">
            <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Place of Interest</span>
            <input
              type="text"
              value={placeOfInterest}
              onChange={(e) => setPlaceOfInterest(e.target.value)}
              placeholder="e.g., San Francisco, California"
              className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
            />
          </label>

          <label className="block">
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

          <label className="block">
            <span className="block text-xs uppercase tracking-widest text-stone-400 mb-1.5">Preferred Language</span>
            <input
              type="text"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              placeholder="English"
              className="w-full rounded-md border border-stone-600 bg-stone-800 px-3 py-2 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-400"
            />
          </label>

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
