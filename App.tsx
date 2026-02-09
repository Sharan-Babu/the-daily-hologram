import React, { useEffect, useMemo, useRef, useState } from "react";
import { Newspaper } from "./components/Newspaper";
import { LiveCompanion } from "./components/LiveCompanion";
import { EditionSetup } from "./components/EditionSetup";
import { fetchNews, generateArticleImage, generateComicStrip, generateCrossword } from "./services/gemini";
import { appendComicHistory, loadComicSummaries } from "./services/comicMemory";
import {
  editionPreferencesRequestKey,
  loadEditionPreferences,
  normalizeEditionPreferences,
  saveEditionPreferences,
} from "./services/preferences";
import { Article, ComicStripData, CrosswordData, EditionPreferences } from "./types";

type InitialLoadData = {
  newsArticles: Article[];
};

const articleImagePromiseCache = new Map<string, Promise<string | null>>();
const initialLoadPromiseCache = new Map<string, Promise<InitialLoadData>>();
const crosswordPromiseCache = new Map<string, Promise<CrosswordData>>();
const comicPromiseCache = new Map<string, Promise<ComicStripData>>();
const INITIAL_NEWS_TIMEOUT_MS = 90000;
const NEWSPAPER_ZOOM_STEP = 0.1;
const NEWSPAPER_ZOOM_MIN = 0.7;
const NEWSPAPER_ZOOM_MAX = 1.4;
const LOADING_STAGES = [
  "Scanning global wires",
  "Shaping personalized pages",
  "Drafting the continuity comic",
  "Composing the daily crossword",
  "Developing editorial visuals",
];
const FALLBACK_COMIC: ComicStripData = {
  title: "The Daily Learning Strip",
  concept: "Stay curious",
  recap: "Yesterday, our hero promised to keep learning one step at a time.",
  summary: "The comic fallback encourages steady curiosity and consistent learning habits.",
  panels: [
    { panel: 1, scene: "The character opens a notebook and greets the reader.", dialogue: "Let us learn one new thing today." },
    { panel: 2, scene: "A tiny puzzle appears and gets broken into smaller steps.", dialogue: "Small steps make big ideas easier." },
    { panel: 3, scene: "The character tests the idea with a simple example.", dialogue: "Try it, observe, and adjust." },
    { panel: 4, scene: "The character closes the notebook with confidence.", dialogue: "We continue this adventure tomorrow." },
  ],
  imageUrl: null,
};

const withTimeout = async <T,>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
    });
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

const clearRequestCaches = (): void => {
  initialLoadPromiseCache.clear();
  crosswordPromiseCache.clear();
  comicPromiseCache.clear();
  articleImagePromiseCache.clear();
};

const getInitialLoadData = async (
  requestKey: string,
  preferences: EditionPreferences
): Promise<InitialLoadData> => {
  const cachedPromise = initialLoadPromiseCache.get(requestKey);
  if (cachedPromise) return cachedPromise;

  const requestPromise = withTimeout(
    fetchNews(preferences),
    INITIAL_NEWS_TIMEOUT_MS,
    "Initial news fetch"
  )
    .then((newsArticles) => ({ newsArticles }))
    .catch((error) => {
      initialLoadPromiseCache.delete(requestKey);
      throw error;
    });

  initialLoadPromiseCache.set(requestKey, requestPromise);
  return requestPromise;
};

const getCrosswordData = (requestKey: string, newsArticles: Article[]): Promise<CrosswordData> => {
  const cachedPromise = crosswordPromiseCache.get(requestKey);
  if (cachedPromise) return cachedPromise;

  const requestPromise = generateCrossword(newsArticles).catch((error) => {
    crosswordPromiseCache.delete(requestKey);
    throw error;
  });

  crosswordPromiseCache.set(requestKey, requestPromise);
  return requestPromise;
};

const getComicData = (
  requestKey: string,
  preferences: EditionPreferences
): Promise<ComicStripData> => {
  const cachedPromise = comicPromiseCache.get(requestKey);
  if (cachedPromise) return cachedPromise;

  const previousSummaries = loadComicSummaries(preferences, 5);
  const requestPromise = generateComicStrip(preferences, previousSummaries)
    .then((comicData) => {
      appendComicHistory(preferences, {
        title: comicData.title,
        concept: comicData.concept,
        summary: comicData.summary,
      });
      return comicData;
    })
    .catch((error) => {
      comicPromiseCache.delete(requestKey);
      throw error;
    });

  comicPromiseCache.set(requestKey, requestPromise);
  return requestPromise;
};

const getArticleImage = (requestKey: string, article: Article): Promise<string | null> => {
  const key = `${requestKey}::${article.title}::${article.summary}`;
  const cachedPromise = articleImagePromiseCache.get(key);
  if (cachedPromise) return cachedPromise;

  const imagePromise = generateArticleImage(article);
  articleImagePromiseCache.set(key, imagePromise);
  return imagePromise;
};

function App() {
  const [preferences, setPreferences] = useState<EditionPreferences>(() =>
    normalizeEditionPreferences(loadEditionPreferences())
  );
  const [activeEditionPreferences, setActiveEditionPreferences] = useState<EditionPreferences | null>(null);
  const [isSetupOpen, setIsSetupOpen] = useState(true);
  const [articles, setArticles] = useState<Article[]>([]);
  const [crossword, setCrossword] = useState<CrosswordData | null>(null);
  const [comic, setComic] = useState<ComicStripData | null>(null);
  const [selectedArticleText, setSelectedArticleText] = useState("");
  const [newspaperZoom, setNewspaperZoom] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingStageIndex, setLoadingStageIndex] = useState(0);
  const activeRunIdRef = useRef(0);

  const requestKey = useMemo(
    () => (activeEditionPreferences ? editionPreferencesRequestKey(activeEditionPreferences) : ""),
    [activeEditionPreferences]
  );

  useEffect(() => {
    if (!activeEditionPreferences || !requestKey) return;

    let disposed = false;
    const runId = ++activeRunIdRef.current;
    const isCurrentRun = () => !disposed && runId === activeRunIdRef.current;

    setLoadError(null);

    const init = async () => {
      setLoading(true);
      setCrossword(null);
      setComic(null);

      try {
        const { newsArticles } = await getInitialLoadData(requestKey, activeEditionPreferences);
        if (!isCurrentRun()) return;

        setArticles(newsArticles);
        setSelectedArticleText("");
        setLoadError(null);
        setLoading(false);

        getCrosswordData(requestKey, newsArticles)
          .then((crosswordData) => {
            if (!isCurrentRun()) return;
            setCrossword(crosswordData);
          })
          .catch((err) => {
            if (!isCurrentRun()) return;
            console.error("Crossword generation failed:", err);
          });

        getComicData(requestKey, activeEditionPreferences)
          .then((comicData) => {
            if (!isCurrentRun()) return;
            setComic(comicData);
          })
          .catch((err) => {
            if (!isCurrentRun()) return;
            console.error("Comic generation failed:", err);
            setComic(FALLBACK_COMIC);
          });

        for (let i = 0; i < newsArticles.length; i++) {
          if (!isCurrentRun()) return;

          const article = newsArticles[i];
          try {
            const imageUrl = await getArticleImage(requestKey, article);
            if (!isCurrentRun()) return;

            if (imageUrl) {
              setArticles((prev) => {
                const next = [...prev];
                if (next[i]) {
                  next[i] = { ...next[i], imageUrl, isLoadingImage: false };
                }
                return next;
              });
            } else {
              setArticles((prev) => {
                const next = [...prev];
                if (next[i]) {
                  next[i] = { ...next[i], isLoadingImage: false };
                }
                return next;
              });
            }
          } catch (error) {
            if (!isCurrentRun()) return;
            console.error("Failed to generate image", error);
            setArticles((prev) => {
              const next = [...prev];
              if (next[i]) next[i] = { ...next[i], isLoadingImage: false };
              return next;
            });
          }
        }
      } catch (error) {
        if (!isCurrentRun()) return;
        console.error("Initial load failed:", error);
        setArticles([]);
        setSelectedArticleText("");
        setCrossword(null);
        setComic(null);
        setLoadError("Could not load the latest news right now.");
        setLoading(false);
      }
    };

    void init();

    return () => {
      disposed = true;
    };
  }, [activeEditionPreferences, requestKey, reloadToken]);

  useEffect(() => {
    if (!loading) return;
    setLoadingStageIndex(0);
    const timerId = window.setInterval(() => {
      setLoadingStageIndex((prev) => (prev + 1) % LOADING_STAGES.length);
    }, 1300);
    return () => window.clearInterval(timerId);
  }, [loading]);

  const handleGenerateEdition = (nextPreferences: EditionPreferences) => {
    const normalized = normalizeEditionPreferences(nextPreferences);
    saveEditionPreferences(normalized);
    setLoading(true);
    setLoadError(null);
    setArticles([]);
    setCrossword(null);
    setComic(null);
    setSelectedArticleText("");
    setPreferences(normalized);
    setActiveEditionPreferences(normalized);
    clearRequestCaches();
    setReloadToken((v) => v + 1);
    setIsSetupOpen(false);
  };

  if (isSetupOpen) {
    return (
      <EditionSetup
        initialValues={preferences}
        mode={activeEditionPreferences ? "edit" : "initial"}
        onSubmit={handleGenerateEdition}
        onCancel={activeEditionPreferences ? () => setIsSetupOpen(false) : undefined}
      />
    );
  }

  if (loading) {
    return (
      <div className="w-full h-screen bg-stone-900 text-stone-200 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(120,113,108,0.25),_rgba(24,24,27,0.98)_58%)]" />
        <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.045)_1px,transparent_1px)] [background-size:22px_22px]" />

        <div className="relative z-10 w-full h-full flex items-center justify-center px-6">
          <div className="w-full max-w-3xl rounded-2xl border border-stone-600/80 bg-stone-900/80 shadow-[0_24px_80px_rgba(0,0,0,0.6)] p-7 md:p-8">
            <div className="text-[11px] uppercase tracking-[0.2em] text-stone-400 mb-3">Press Room</div>
            <h2 className="text-3xl md:text-4xl font-serif font-black tracking-tight text-stone-100">
              Printing Today&apos;s Edition
            </h2>
            <p className="mt-2 text-stone-400 text-sm md:text-base">
              Hold tight while we assemble your paper from live signals, custom preferences, and fresh visuals.
            </p>

            <div className="mt-6 flex items-end gap-3 h-44">
              <div className="flex-1 h-full rounded-lg border border-stone-700 bg-stone-800/80 p-3 animate-pulse">
                <div className="h-3 w-20 rounded bg-stone-600/70 mb-2" />
                <div className="h-2.5 w-full rounded bg-stone-700 mb-2" />
                <div className="h-2.5 w-11/12 rounded bg-stone-700 mb-2" />
                <div className="h-2.5 w-9/12 rounded bg-stone-700 mb-3" />
                <div className="h-16 rounded bg-stone-700/80" />
              </div>
              <div className="flex-1 h-[88%] rounded-lg border border-stone-700 bg-stone-800/70 p-3 animate-pulse [animation-delay:180ms]">
                <div className="h-3 w-24 rounded bg-stone-600/70 mb-2" />
                <div className="h-2.5 w-full rounded bg-stone-700 mb-2" />
                <div className="h-2.5 w-10/12 rounded bg-stone-700 mb-2" />
                <div className="h-2.5 w-8/12 rounded bg-stone-700 mb-3" />
                <div className="h-16 rounded bg-stone-700/80" />
              </div>
              <div className="flex-1 h-[76%] rounded-lg border border-stone-700 bg-stone-800/60 p-3 animate-pulse [animation-delay:320ms]">
                <div className="h-3 w-16 rounded bg-stone-600/70 mb-2" />
                <div className="h-2.5 w-full rounded bg-stone-700 mb-2" />
                <div className="h-2.5 w-9/12 rounded bg-stone-700 mb-2" />
                <div className="h-2.5 w-7/12 rounded bg-stone-700 mb-3" />
                <div className="h-16 rounded bg-stone-700/80" />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 rounded-lg border border-stone-700 bg-stone-800/60 px-4 py-3">
              <div>
                <div className="text-[11px] uppercase tracking-[0.14em] text-stone-400">Current Step</div>
                <div className="text-stone-100 font-semibold">{LOADING_STAGES[loadingStageIndex]}</div>
              </div>
              <div className="flex items-center gap-1.5">
                {LOADING_STAGES.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2.5 w-2.5 rounded-full transition-all ${
                      idx === loadingStageIndex ? "bg-stone-200 scale-110" : "bg-stone-600"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="w-full h-screen bg-stone-900 flex flex-col items-center justify-center text-stone-200 px-6">
        <h2 className="text-2xl font-serif tracking-wide mb-3 text-center">News Loading Failed</h2>
        <p className="text-stone-400 text-sm mb-5 text-center">{loadError}</p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              clearRequestCaches();
              setReloadToken((v) => v + 1);
            }}
            className="px-4 py-2 rounded border border-stone-500 text-stone-100 hover:bg-stone-800 transition-colors"
          >
            Retry
          </button>
          <button
            onClick={() => setIsSetupOpen(true)}
            className="px-4 py-2 rounded border border-stone-500 text-stone-100 hover:bg-stone-800 transition-colors"
          >
            Edit Settings
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-screen bg-stone-900 overflow-hidden relative">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-stone-800 via-stone-900 to-black opacity-80 pointer-events-none" />

      <div className="relative z-10 w-full h-full">
        <Newspaper
          articles={articles}
          crosswordData={crossword}
          comicData={comic}
          comicCharacterName={activeEditionPreferences?.comicCharacterName || preferences.comicCharacterName}
          zoomLevel={newspaperZoom}
          onArticleSelectionChange={setSelectedArticleText}
        />
      </div>

      <button
        onClick={() => setIsSetupOpen(true)}
        className="absolute left-6 top-6 z-50 px-3 py-1.5 rounded border border-stone-500 bg-stone-900/85 text-stone-100 text-xs uppercase tracking-wide hover:bg-stone-800 transition-colors"
      >
        Edition Settings
      </button>

      <div className="absolute left-6 bottom-6 z-50 flex items-center gap-2 bg-stone-900/85 border border-stone-600 rounded-lg px-2 py-1.5 shadow-lg">
        <button
          onClick={() => setNewspaperZoom((z) => Math.max(NEWSPAPER_ZOOM_MIN, Number((z - NEWSPAPER_ZOOM_STEP).toFixed(2))))}
          className="w-8 h-8 rounded border border-stone-500 text-stone-100 hover:bg-stone-700 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={newspaperZoom <= NEWSPAPER_ZOOM_MIN}
          aria-label="Zoom out newspaper"
          title="Zoom out"
        >
          -
        </button>
        <button
          onClick={() => setNewspaperZoom(1)}
          className="min-w-14 h-8 px-2 rounded border border-stone-500 text-stone-200 text-xs font-mono hover:bg-stone-700"
          aria-label="Reset newspaper zoom"
          title="Reset zoom"
        >
          {Math.round(newspaperZoom * 100)}%
        </button>
        <button
          onClick={() => setNewspaperZoom((z) => Math.min(NEWSPAPER_ZOOM_MAX, Number((z + NEWSPAPER_ZOOM_STEP).toFixed(2))))}
          className="w-8 h-8 rounded border border-stone-500 text-stone-100 hover:bg-stone-700 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={newspaperZoom >= NEWSPAPER_ZOOM_MAX}
          aria-label="Zoom in newspaper"
          title="Zoom in"
        >
          +
        </button>
      </div>

      <LiveCompanion articles={articles} selectedText={selectedArticleText} />
    </div>
  );
}

export default App;
