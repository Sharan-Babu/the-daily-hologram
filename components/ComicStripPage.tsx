import React from "react";
import { ComicStripData } from "../types";

interface ComicStripPageProps {
  data: ComicStripData;
}

export const ComicStripPage: React.FC<ComicStripPageProps> = ({ data }) => {
  return (
    <div className="p-4 h-full paper-texture overflow-hidden">
      <div className="h-full flex flex-col">
        <div className="border-b-2 border-stone-800 pb-2 mb-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-serif font-black text-stone-900 break-words">{data.title}</h2>
            <span className="text-[10px] uppercase tracking-wider text-stone-600 border border-stone-500 px-1.5 py-0.5 rounded">
              Daily Comic
            </span>
          </div>
          <p className="text-[11px] text-stone-700 mt-1">
            <span className="font-semibold">Concept:</span> {data.concept}
          </p>
          <p className="text-[11px] text-stone-600 italic mt-0.5">
            <span className="font-semibold not-italic">Recap:</span> {data.recap}
          </p>
        </div>

        <div className="w-full flex-1 min-h-0 bg-stone-200 border border-stone-400 overflow-hidden">
          {data.imageUrl ? (
            <img src={data.imageUrl} alt={data.title} className="w-full h-full object-contain" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-stone-500 text-xs italic">
              Comic illustration unavailable
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
