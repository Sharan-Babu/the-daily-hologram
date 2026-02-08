import React, { useEffect, useRef, useState } from 'react';
import { Newspaper } from './components/Newspaper';
import { LiveCompanion } from './components/LiveCompanion';
import { fetchNews, generateArticleImage, generateCrossword } from './services/gemini';
import { Article, CrosswordData } from './types';

type InitialLoadData = {
  newsArticles: Article[];
  crosswordData: CrosswordData;
};

let initialLoadPromise: Promise<InitialLoadData> | null = null;
const articleImagePromiseCache = new Map<string, Promise<string | null>>();

const getInitialLoadData = async (): Promise<InitialLoadData> => {
  if (!initialLoadPromise) {
    initialLoadPromise = (async () => {
      const newsArticles = await fetchNews();
      const crosswordData = await generateCrossword(newsArticles);
      return { newsArticles, crosswordData };
    })();
  }

  return initialLoadPromise;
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
  const [loading, setLoading] = useState(true);
  const activeRunIdRef = useRef(0);

  // Initial Load
  useEffect(() => {
    let disposed = false;
    const runId = ++activeRunIdRef.current;
    const isCurrentRun = () => !disposed && runId === activeRunIdRef.current;

    const init = async () => {
      setLoading(true);
      setCrossword(null);

      // 1. Fetch News + Crossword (shared promise to prevent StrictMode duplicate requests)
      const { newsArticles, crosswordData } = await getInitialLoadData();
      if (!isCurrentRun()) return;

      setArticles(newsArticles);
      setCrossword(crosswordData);
      setLoading(false);

      // 2. Lazy Load Images (sequential UI updates, request-level dedupe via cache)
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
    };

    init();

    return () => {
      disposed = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="w-full h-screen bg-stone-900 flex flex-col items-center justify-center text-stone-200">
        <div className="w-16 h-16 border-4 border-stone-600 border-t-stone-300 rounded-full animate-spin mb-4"></div>
        <h2 className="text-2xl font-serif tracking-widest uppercase">Printing the News...</h2>
        <p className="text-stone-500 mt-2 font-mono text-sm">Querying Gemini • Searching Globe • Sketching Images</p>
      </div>
    );
  }

  return (
    <div className="w-full h-screen bg-stone-900 overflow-hidden relative">
      {/* Background Ambience */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-stone-800 via-stone-900 to-black opacity-80 pointer-events-none" />
      
      {/* Main Content */}
      <div className="relative z-10 w-full h-full">
         <Newspaper articles={articles} crosswordData={crossword} />
      </div>

      {/* Floating Companion */}
      <LiveCompanion articles={articles} />
    </div>
  );
}

export default App;
