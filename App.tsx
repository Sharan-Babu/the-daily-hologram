import React, { useEffect, useRef, useState } from 'react';
import { Newspaper } from './components/Newspaper';
import { LiveCompanion } from './components/LiveCompanion';
import { fetchNews, generateArticleImage, generateCrossword } from './services/gemini';
import { Article, CrosswordData } from './types';

type InitialLoadData = {
  newsArticles: Article[];
};

let initialLoadPromise: Promise<InitialLoadData> | null = null;
let crosswordPromise: Promise<CrosswordData> | null = null;
const articleImagePromiseCache = new Map<string, Promise<string | null>>();
const INITIAL_NEWS_TIMEOUT_MS = 90000;
const NEWSPAPER_ZOOM_STEP = 0.1;
const NEWSPAPER_ZOOM_MIN = 0.7;
const NEWSPAPER_ZOOM_MAX = 1.4;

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

const getInitialLoadData = async (): Promise<InitialLoadData> => {
  if (!initialLoadPromise) {
    initialLoadPromise = withTimeout(
      fetchNews(),
      INITIAL_NEWS_TIMEOUT_MS,
      'Initial news fetch'
    )
      .then((newsArticles) => ({ newsArticles }))
      .catch((error) => {
        // Do not poison the shared promise forever after one transient failure.
        initialLoadPromise = null;
        throw error;
      });
  }

  return initialLoadPromise;
};

const getCrosswordData = (newsArticles: Article[]): Promise<CrosswordData> => {
  if (!crosswordPromise) {
    crosswordPromise = generateCrossword(newsArticles).catch((error) => {
      crosswordPromise = null;
      throw error;
    });
  }
  return crosswordPromise;
};

const getArticleImage = (article: Article): Promise<string | null> => {
  const key = `${article.title}::${article.summary}`;
  const cachedPromise = articleImagePromiseCache.get(key);
  if (cachedPromise) return cachedPromise;

  const imagePromise = generateArticleImage(article);
  articleImagePromiseCache.set(key, imagePromise);
  return imagePromise;
};

function App() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [crossword, setCrossword] = useState<CrosswordData | null>(null);
  const [selectedArticleText, setSelectedArticleText] = useState('');
  const [newspaperZoom, setNewspaperZoom] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [loading, setLoading] = useState(true);
  const activeRunIdRef = useRef(0);

  // Initial Load
  useEffect(() => {
    let disposed = false;
    const runId = ++activeRunIdRef.current;
    const isCurrentRun = () => !disposed && runId === activeRunIdRef.current;

    setLoadError(null);

    const init = async () => {
      setLoading(true);
      setCrossword(null);

      try {
        // 1. Fetch News (shared promise to prevent StrictMode duplicate requests)
        const { newsArticles } = await getInitialLoadData();
        if (!isCurrentRun()) return;

        setArticles(newsArticles);
        setSelectedArticleText('');
        setLoadError(null);
        setLoading(false);

        // 2. Generate crossword after initial render (non-blocking)
        getCrosswordData(newsArticles).then((crosswordData) => {
          if (!isCurrentRun()) return;
          setCrossword(crosswordData);
        }).catch((err) => {
          if (!isCurrentRun()) return;
          console.error('Crossword generation failed:', err);
        });

        // 3. Lazy Load Images (sequential UI updates, request-level dedupe via cache)
        // We process them one by one in the background
        for (let i = 0; i < newsArticles.length; i++) {
            if (!isCurrentRun()) return;

            const article = newsArticles[i];
            try {
              const imageUrl = await getArticleImage(article);
              if (!isCurrentRun()) return;

              if (imageUrl) {
                  setArticles(prev => {
                      const next = [...prev];
                      if (next[i]) {
                          next[i] = { ...next[i], imageUrl, isLoadingImage: false };
                      }
                      return next;
                  });
              } else {
                  setArticles(prev => {
                      const next = [...prev];
                      if (next[i]) {
                          next[i] = { ...next[i], isLoadingImage: false };
                      }
                      return next;
                  });
              }
            } catch (e) {
              if (!isCurrentRun()) return;
              console.error("Failed to gen image", e);
              setArticles(prev => {
                  const next = [...prev];
                  if (next[i]) next[i] = { ...next[i], isLoadingImage: false };
                  return next;
              });
            }
        }
      } catch (error) {
        if (!isCurrentRun()) return;
        console.error('Initial load failed:', error);
        setArticles([]);
        setSelectedArticleText('');
        setCrossword(null);
        setLoadError('Could not load the latest news right now.');
        setLoading(false);
      }
    };

    void init();

    return () => {
      disposed = true;
    };
  }, [reloadToken]);

  if (loading) {
    return (
      <div className="w-full h-screen bg-stone-900 flex flex-col items-center justify-center text-stone-200">
        <div className="w-16 h-16 border-4 border-stone-600 border-t-stone-300 rounded-full animate-spin mb-4"></div>
        <h2 className="text-2xl font-serif tracking-widest uppercase">Printing the News...</h2>
        <p className="text-stone-500 mt-2 font-mono text-sm">Querying Gemini • Searching Globe • Sketching Images</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="w-full h-screen bg-stone-900 flex flex-col items-center justify-center text-stone-200 px-6">
        <h2 className="text-2xl font-serif tracking-wide mb-3 text-center">News Loading Failed</h2>
        <p className="text-stone-400 text-sm mb-5 text-center">{loadError}</p>
        <button
          onClick={() => {
            initialLoadPromise = null;
            crosswordPromise = null;
            articleImagePromiseCache.clear();
            setReloadToken((v) => v + 1);
          }}
          className="px-4 py-2 rounded border border-stone-500 text-stone-100 hover:bg-stone-800 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="w-full h-screen bg-stone-900 overflow-hidden relative">
      {/* Background Ambience */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-stone-800 via-stone-900 to-black opacity-80 pointer-events-none" />
      
      {/* Main Content */}
      <div className="relative z-10 w-full h-full">
         <Newspaper
           articles={articles}
           crosswordData={crossword}
           zoomLevel={newspaperZoom}
           onArticleSelectionChange={setSelectedArticleText}
         />
      </div>

      {/* Newspaper Zoom Controls */}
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

      {/* Floating Companion */}
      <LiveCompanion articles={articles} selectedText={selectedArticleText} />
    </div>
  );
}

export default App;
