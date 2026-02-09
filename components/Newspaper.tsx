import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Article, ComicStripData, CrosswordData } from '../types';
import { ComicStripPage } from './ComicStripPage';
import { CrosswordPage } from './CrosswordPage';

interface NewspaperProps {
  articles: Article[];
  crosswordData: CrosswordData | null;
  comicData: ComicStripData | null;
  comicCharacterName: string;
  zoomLevel?: number;
  onArticleSelectionChange?: (text: string) => void;
}

const DEFAULT_MIN_PAGE_SCALE = 0.62;

const usePageFit = (fitKey: string, minScale: number = DEFAULT_MIN_PAGE_SCALE) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    let rafId = 0;
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const recompute = () => {
      const containerEl = containerRef.current;
      const contentEl = contentRef.current;
      if (!containerEl || !contentEl) return;

      // Measure natural content height before applying any shrink transform.
      contentEl.style.transform = 'none';
      contentEl.style.width = '100%';

      const availableHeight = containerEl.clientHeight;
      const contentHeight = contentEl.scrollHeight;
      const nextScale = contentHeight > availableHeight
        ? Math.max(minScale, availableHeight / contentHeight)
        : 1;

      setScale((prev) => (Math.abs(prev - nextScale) > 0.01 ? nextScale : prev));
    };

    rafId = window.requestAnimationFrame(recompute);
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(recompute);
    });

    observer.observe(container);
    observer.observe(content);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [fitKey, minScale]);

  const fitStyle = scale < 0.999
    ? ({
        transform: `scale(${scale})`,
        transformOrigin: 'top left',
        width: `${100 / scale}%`,
      } as React.CSSProperties)
    : undefined;

  return { containerRef, contentRef, fitStyle };
};

export const Newspaper: React.FC<NewspaperProps> = ({ articles, crosswordData, comicData, comicCharacterName, zoomLevel = 1, onArticleSelectionChange }) => {
  const [currentPage, setCurrentPage] = useState(0);
  const clampedZoom = Math.min(1.4, Math.max(0.7, zoomLevel));

  // Pagination Logic
  // Page 0: Cover
  // Page 1: Intro
  // Page 2..N+1: Articles (N = articles.length)
  // Page N+2: Comic Strip
  // Page N+3: Crossword
  // Page N+4: Back Cover
  const totalPages = 2 + articles.length + 3; 
  // Total sheets = ceil(Total Pages / 2)
  // Example: 5 articles -> 9 content pages -> 5 sheets.
  const totalSheets = Math.ceil(totalPages / 2);

  const handleNext = () => {
    if (currentPage < totalSheets) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handlePrev = () => {
    if (currentPage > 0) {
      setCurrentPage(currentPage - 1);
    }
  };

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-stone-800">
      <div className="absolute top-4 text-stone-500 text-xs font-mono z-0 tracking-widest uppercase">
        Click page corners to flip
      </div>

      <div
        className="relative w-[800px] h-[600px] perspective-1500 group"
        style={{
          transform: `scale(${clampedZoom})`,
          transformOrigin: 'center center',
        }}
      >
        
        {/* Helper Navigation Zones - Restricted to edges to allow content interaction */}
        {/* Left Click Zone (Previous) */}
        <div 
          className="absolute left-0 top-0 w-16 h-full z-50 cursor-pointer hover:bg-gradient-to-r from-black/10 to-transparent transition-all" 
          onClick={handlePrev} 
          title="Flip Back"
        />
        
        {/* Right Click Zone (Next) */}
        <div 
          className="absolute right-0 top-0 w-16 h-full z-50 cursor-pointer hover:bg-gradient-to-l from-black/10 to-transparent transition-all" 
          onClick={handleNext} 
          title="Flip Forward"
        />

        {/* Render Sheets in Reverse Order so lower indices are on top when closed, but z-index logic handles the rest */}
        {Array.from({ length: totalSheets }).map((_, index) => (
            <Sheet 
                key={index} 
                index={index} 
                currentPage={currentPage} 
                articles={articles}
                comicData={comicData}
                comicCharacterName={comicCharacterName}
                crosswordData={crosswordData}
                totalSheets={totalSheets}
                onArticleSelectionChange={onArticleSelectionChange}
            />
        ))}

      </div>
    </div>
  );
};

interface SheetProps {
    index: number;
    currentPage: number;
    articles: Article[];
    comicData: ComicStripData | null;
    comicCharacterName: string;
    crosswordData: CrosswordData | null;
    totalSheets: number;
    onArticleSelectionChange?: (text: string) => void;
}

const Sheet: React.FC<SheetProps> = ({ index, currentPage, articles, comicData, comicCharacterName, crosswordData, totalSheets, onArticleSelectionChange }) => {
    const isFlipped = index < currentPage;
    
    // Z-Index calculations
    const zIndexRight = totalSheets - index;
    const zIndexLeft = index;
    const zIndex = isFlipped ? zIndexLeft : zIndexRight;

    let transitionDelay = '0s, 0s'; 
    if (isFlipped) {
        if (zIndexRight > zIndexLeft) transitionDelay = '0s, 350ms';
    } else {
        if (zIndexLeft > zIndexRight) transitionDelay = '0s, 350ms';
    }

    // Determine Content
    // Front Page Index = index * 2
    // Back Page Index = index * 2 + 1
    const frontPageIndex = index * 2;
    const backPageIndex = index * 2 + 1;

    const renderPageContent = (pageIndex: number) => {
        if (pageIndex === 0) return <CoverPage />;
        if (pageIndex === 1) return <IntroPage articles={articles} comicCharacterName={comicCharacterName} />;
        
        // Articles start at index 2
        const artIndex = pageIndex - 2;
        if (artIndex >= 0 && artIndex < articles.length) {
            return (
                <ArticlePage
                    article={articles[artIndex]}
                    pageNum={pageIndex + 1}
                    onTextSelection={onArticleSelectionChange}
                />
            );
        }
        
        // Comic strip is after last article
        if (artIndex === articles.length) {
            return comicData ? (
                <ComicStripPage data={comicData} />
            ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-stone-100">
                    <div className="w-8 h-8 border-4 border-stone-400 border-t-stone-800 rounded-full animate-spin mb-4"></div>
                    <span className="font-serif italic text-stone-500">Inking Daily Comic...</span>
                </div>
            );
        }

        // Crossword follows comic strip
        if (artIndex === articles.length + 1) {
            return crosswordData ? (
                <CrosswordPage data={crosswordData} /> 
            ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-stone-100">
                    <div className="w-8 h-8 border-4 border-stone-400 border-t-stone-800 rounded-full animate-spin mb-4"></div>
                    <span className="font-serif italic text-stone-500">Composing Puzzle...</span>
                </div>
            );
        }

        // Back Cover
        if (artIndex === articles.length + 2) {
            return <BackCoverPage />;
        }

        return <EmptyPage />;
    };

    return (
        <div 
            className="absolute top-0 left-1/2 w-1/2 h-full transform-style-3d origin-left border-l border-stone-300"
            style={{ 
                transform: isFlipped ? 'rotateY(-180deg)' : 'rotateY(0deg)',
                zIndex: zIndex,
                transitionProperty: 'transform, z-index',
                transitionDuration: '700ms, 0s', 
                transitionDelay: transitionDelay,
                transitionTimingFunction: 'ease-in-out'
            }}
        >
            {/* Front of the sheet */}
            <div className="absolute inset-0 w-full h-full backface-hidden paper-texture shadow-xl border-r border-stone-400 overflow-hidden">
                {renderPageContent(frontPageIndex)}
            </div>
            
            {/* Back of the sheet */}
            <div className="absolute inset-0 w-full h-full backface-hidden rotate-y-180 paper-texture shadow-xl border-l border-stone-400 overflow-hidden">
                {renderPageContent(backPageIndex)}
            </div>
        </div>
    );
};

const CoverPage = () => (
    <div className="p-8 h-full flex flex-col justify-between items-center text-center border-4 border-double border-stone-800 m-2">
        <div className="w-full border-b-2 border-stone-800 pb-4">
            <h4 className="text-xl font-serif text-stone-600 italic">Est. 2026</h4>
        </div>
        <div className="flex flex-col items-center">
            <h1 className="text-6xl font-black font-serif uppercase tracking-tighter mb-4 text-stone-900 leading-none">
                The Daily<br/>Hologram
            </h1>
            <div className="w-32 h-1 bg-stone-900 mb-2"></div>
            <p className="text-xl font-serif text-stone-700">"News from the Future, Today"</p>
        </div>
        <div className="w-full border-t-2 border-stone-800 pt-3 text-stone-800">
            <div className="uppercase font-sans text-[11px] tracking-widest mb-2">
                {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm font-bold font-sans">
                <span className="text-left">VOL. CCIX</span>
                <span className="text-right">$1.50</span>
            </div>
        </div>
    </div>
);

const IntroPage: React.FC<{articles: Article[]; comicCharacterName: string}> = ({ articles, comicCharacterName }) => {
    const fitKey = useMemo(
        () => articles.map((article, index) => `${index}:${article.category}:${article.title}`).join('|'),
        [articles]
    );
    const { containerRef, contentRef, fitStyle } = usePageFit(fitKey);

    return (
        <div ref={containerRef} className="p-5 h-full paper-texture overflow-hidden">
            <div ref={contentRef} style={fitStyle}>
                <h2 className="text-2xl font-serif font-bold mb-4 text-stone-900 border-b-2 border-stone-800 pb-2">Top Stories</h2>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-3">
                    {articles.map((article, i) => (
                        <li key={i} className="border-b border-stone-300 pb-2">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-[10px] text-stone-500 uppercase tracking-wide">{article.category}</span>
                                    {article.audience === 'personalized' && (
                                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-[1px] rounded border border-stone-500 text-stone-700">
                                            For You
                                        </span>
                                    )}
                                </div>
                                <span className="text-[10px] text-stone-500 italic">Pg {i + 2}</span>
                            </div>
                            <p className="font-serif text-[13px] leading-tight font-semibold text-stone-900 break-words">
                                {article.title}
                            </p>
                        </li>
                    ))}
                    <li className="border-b border-stone-300 pb-2">
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[10px] text-stone-500 uppercase tracking-wide">Comics</span>
                            <span className="text-[10px] text-stone-500 italic">Pg {articles.length + 2}</span>
                        </div>
                        <p className="font-serif text-[13px] leading-tight font-semibold text-stone-900">
                            {`${comicCharacterName || "Character"}'s Thoughts`}
                        </p>
                    </li>
                    <li className="border-b border-stone-300 pb-2">
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[10px] text-stone-500 uppercase tracking-wide">Fun & Games</span>
                            <span className="text-[10px] text-stone-500 italic">Pg {articles.length + 3}</span>
                        </div>
                        <p className="font-serif text-[13px] leading-tight font-semibold text-stone-900">Sunday Mini Crossword</p>
                    </li>
                </ul>
            </div>
        </div>
    );
};

const ArticlePage: React.FC<{ article: Article, pageNum: number, onTextSelection?: (text: string) => void }> = ({ article, pageNum, onTextSelection }) => {
    const paragraphs = useMemo(
        () => article.summary.split('\n').map((paragraph) => paragraph.trim()).filter(Boolean),
        [article.summary]
    );
    const wordCount = useMemo(
        () => paragraphs.join(' ').split(/\s+/).filter(Boolean).length,
        [paragraphs]
    );
    const useTwoColumns = wordCount > 70;
    const compact = wordCount > 95 || article.title.length > 85;
    const veryLong = wordCount > 140 || article.title.length > 110;
    const imageFrameWidthClass = veryLong ? 'w-[88%]' : compact ? 'w-[90%]' : 'w-[92%]';
    const articleMinScale = veryLong ? 0.24 : useTwoColumns ? 0.28 : 0.34;
    const selectionScopeRef = useRef<HTMLDivElement>(null);
    const fitKey = useMemo(
        () => `${article.title}|${article.summary}|${article.imageUrl || ''}|${article.isLoadingImage ? '1' : '0'}`,
        [article]
    );
    const { containerRef, contentRef, fitStyle } = usePageFit(fitKey, articleMinScale);

    const emitSelection = () => {
        if (!onTextSelection) return;
        const selection = window.getSelection();
        const scope = selectionScopeRef.current;
        if (!selection || !scope || selection.rangeCount === 0) {
            onTextSelection('');
            return;
        }

        const anchorNode = selection.anchorNode;
        const focusNode = selection.focusNode;
        const isInsideScope =
            !!anchorNode &&
            !!focusNode &&
            scope.contains(anchorNode) &&
            scope.contains(focusNode);

        if (!isInsideScope) {
            onTextSelection('');
            return;
        }

        const text = selection.toString().replace(/\s+/g, ' ').trim().slice(0, 220);
        onTextSelection(text);
    };

    return (
        <div
            ref={containerRef}
            className="p-5 h-full overflow-hidden select-text"
            onMouseUp={emitSelection}
            onKeyUp={emitSelection}
            onTouchEnd={emitSelection}
        >
            <div
                ref={(node) => {
                    contentRef.current = node;
                    selectionScopeRef.current = node;
                }}
                style={fitStyle}
                className={veryLong ? 'space-y-1' : undefined}
            >
                {/* Header */}
                <div className="flex items-center justify-between mb-2 border-b border-stone-300 pb-1">
                    <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold bg-stone-800 text-white px-2 py-0.5 uppercase">{article.category}</span>
                        {article.personalizationType === 'place' && (
                            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border border-stone-500 text-stone-700">
                                Local
                            </span>
                        )}
                        {article.personalizationType === 'topic' && (
                            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border border-stone-500 text-stone-700">
                                Topic
                            </span>
                        )}
                    </div>
                    <span className="text-[10px] font-serif text-stone-500">Page {pageNum}</span>
                </div>

                {/* Headline */}
                <h2 className={`font-serif font-black leading-tight mb-2 text-stone-900 break-words ${veryLong ? 'text-lg' : compact ? 'text-xl' : 'text-[22px]'}`}>
                    {article.title}
                </h2>

                {/* Image */}
                <div className={`mx-auto ${imageFrameWidthClass} aspect-[16/9] mb-3 bg-stone-200 overflow-hidden relative border border-stone-300 shadow-inner grayscale contrast-125 sepia-[.3]`}>
                    {article.imageUrl ? (
                        <img src={article.imageUrl} alt={article.title} className="w-full h-full object-contain object-center block" />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center text-stone-400 flex-col gap-2">
                            {article.isLoadingImage ? (
                                <>
                                <div className="w-8 h-8 border-4 border-stone-400 border-t-stone-600 rounded-full animate-spin"></div>
                                <span className="text-xs font-serif italic">Developing photo...</span>
                                </>
                            ) : (
                                <span className="text-xs font-serif italic">Image unavailable</span>
                            )}
                        </div>
                    )}
                </div>

                {/* Body Text */}
                {useTwoColumns ? (
                    <div
                        className={`font-serif text-stone-800 text-justify break-words ${
                            veryLong ? 'text-[10px] leading-[1.24]' : compact ? 'text-[11px] leading-[1.3]' : 'text-[12px] leading-[1.36]'
                        }`}
                        style={{
                            columnCount: 2,
                            columnGap: '0.95rem',
                            columnFill: 'balance',
                        }}
                    >
                        {paragraphs.map((paragraph, idx) => (
                            <p
                                key={idx}
                                className="mb-2"
                            >
                                {paragraph}
                            </p>
                        ))}
                    </div>
                ) : (
                    <div
                        className={`font-serif text-stone-800 text-justify break-words ${
                            veryLong ? 'text-[10px] leading-[1.28]' : compact ? 'text-[11px] leading-[1.35]' : 'text-[12px] leading-[1.45]'
                        }`}
                    >
                        {paragraphs.map((paragraph, idx) => (
                            <p
                                key={idx}
                                className={idx === 0
                                    ? 'first-letter:text-3xl first-letter:font-black first-letter:float-left first-letter:mr-1 first-letter:mt-[-2px] mb-3'
                                    : 'mb-3 indent-4'}
                            >
                                {paragraph}
                            </p>
                        ))}
                    </div>
                )}

                {article.sourceUrl && (
                    <p className="mt-2 text-[10px]">
                        <a href={article.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-blue-800 underline hover:text-blue-600 break-all">
                            Read full story online
                        </a>
                    </p>
                )}
            </div>
        </div>
    );
};

const BackCoverPage = () => (
    <div className="p-8 h-full flex flex-col justify-between items-center text-center paper-texture border-l border-stone-300">
        <div className="w-full flex flex-col items-center">
            <h3 className="text-2xl font-serif font-bold text-stone-800">Until Tomorrow</h3>
            <p className="font-serif italic text-stone-600 mt-2">Another edition is already being typeset.</p>
        </div>
        
        <div className="w-full border-t border-b border-stone-800 py-4 my-8">
            <h4 className="font-sans font-black uppercase text-xl text-stone-900 tracking-widest">Subscribe Today</h4>
            <p className="text-xs font-serif mt-2">Get the Daily Hologram beamed directly to your neural link.</p>
        </div>

        <div className="text-xs font-mono text-stone-400">
            &copy; 2026 The Daily Hologram. All rights reserved.<br/>
            Printed on 100% Recycled Pixels.
        </div>
    </div>
);

const EmptyPage = () => (
    <div className="w-full h-full flex items-center justify-center bg-stone-100 opacity-50">
        <span className="font-serif italic text-stone-300">Intentionally Blank</span>
    </div>
);
