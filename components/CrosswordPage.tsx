import React, { useEffect, useMemo, useState } from 'react';
import { CrosswordData } from '../types';

interface CrosswordPageProps {
  data: CrosswordData;
}

export const CrosswordPage: React.FC<CrosswordPageProps> = ({ data }) => {
  const gridSize = Math.max(1, data.grid.length);
  const normalizedGrid = useMemo(
    () =>
      data.grid.map((row) => {
        const chars = row.split('');
        if (chars.length >= gridSize) return chars.slice(0, gridSize).join('');
        return [...chars, ...Array.from({ length: gridSize - chars.length }, () => '#')].join('');
      }),
    [data.grid, gridSize]
  );

  const createEmptyUserGrid = (size: number): string[][] =>
    Array.from({ length: size }, () => Array.from({ length: size }, () => ''));

  const [userGrid, setUserGrid] = useState<string[][]>(createEmptyUserGrid(gridSize));
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setUserGrid(createEmptyUserGrid(gridSize));
    setChecked(false);
    setRevealed(false);
  }, [gridSize, normalizedGrid]);

  const findNextEditableCell = (row: number, col: number): [number, number] | null => {
    const start = row * gridSize + col + 1;
    for (let idx = start; idx < gridSize * gridSize; idx++) {
      const r = Math.floor(idx / gridSize);
      const c = idx % gridSize;
      if (normalizedGrid[r][c] !== '#') return [r, c];
    }
    return null;
  };

  const findPrevEditableCell = (row: number, col: number): [number, number] | null => {
    const start = row * gridSize + col - 1;
    for (let idx = start; idx >= 0; idx--) {
      const r = Math.floor(idx / gridSize);
      const c = idx % gridSize;
      if (normalizedGrid[r][c] !== '#') return [r, c];
    }
    return null;
  };

  const handleInputChange = (row: number, col: number, char: string) => {
    if (revealed) return; // Disable editing if revealed
    if (char.length > 1) return; // Only allow 1 char
    const val = char.toUpperCase();
    
    // Update grid
    setUserGrid(prev => {
        const newGrid = prev.map(r => [...r]);
        newGrid[row][col] = val;
        return newGrid;
    });
    setChecked(false); // Reset check status on edit

    if (val) {
      const next = findNextEditableCell(row, col);
      if (next) {
        const nextInput = document.getElementById(`cell-${next[0]}-${next[1]}`);
        nextInput?.focus();
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, row: number, col: number) => {
      // Backspace navigation
      if (e.key === 'Backspace' && !userGrid[row][col]) {
          const prev = findPrevEditableCell(row, col);
          if (!prev) return;
          const prevInput = document.getElementById(`cell-${prev[0]}-${prev[1]}`);
          prevInput?.focus();
      }
  };
  
  const handleReveal = () => {
      // Fill user grid with solution
      const solution = normalizedGrid.map(row => row.split(''));
      setUserGrid(solution);
      setRevealed(true);
      setChecked(false);
  };

  const handleCheck = () => {
      setChecked(true);
  };
  
  const cellNumbers = useMemo(() => {
      // Pre-calculate numbers based on standard crossword numbering rules for the grid
      const numbers = Array.from({ length: gridSize }, () => Array.from({ length: gridSize }, () => 0));
      let counter = 1;
      for (let r = 0; r < gridSize; r++) {
          for (let c = 0; c < gridSize; c++) {
              if (normalizedGrid[r][c] === '#') continue;
              const startsAcross =
                  (c === 0 || normalizedGrid[r][c - 1] === '#') &&
                  c + 1 < gridSize &&
                  normalizedGrid[r][c + 1] !== '#';
              const startsDown =
                  (r === 0 || normalizedGrid[r - 1][c] === '#') &&
                  r + 1 < gridSize &&
                  normalizedGrid[r + 1][c] !== '#';
              if (startsAcross || startsDown) {
                  numbers[r][c] = counter++;
              }
          }
      }
      return numbers;
  }, [gridSize, normalizedGrid]);

  const isCorrect = (r: number, c: number) => {
      if (normalizedGrid[r][c] === '#') return true;
      return userGrid[r][c] === normalizedGrid[r][c];
  };

  // Safe filter for clues
  const acrossClues = data.clues?.filter(c => c.direction && c.direction.toLowerCase() === 'across') || [];
  const downClues = data.clues?.filter(c => c.direction && c.direction.toLowerCase() === 'down') || [];
  const cellPixelSize = Math.max(26, Math.min(44, Math.floor(280 / gridSize)));
  const cellFontSize = Math.max(16, Math.floor(cellPixelSize * 0.58));
  const clueNumberFontSize = Math.max(7, Math.floor(cellPixelSize * 0.18));

  return (
    <div className="p-6 h-full flex flex-col items-center select-text">
        <div className="flex items-center justify-between w-full border-b-2 border-stone-800 pb-2 mb-4">
             <h2 className="text-2xl font-serif font-black text-stone-900">Today's Puzzle</h2>
        </div>

        {/* Grid */}
        <div
            className="grid gap-0.5 bg-stone-900 p-1 mb-4 shadow-lg border border-stone-800"
            style={{
                gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`,
                width: `${gridSize * cellPixelSize + 6}px`,
            }}
        >
            {normalizedGrid.map((rowStr, r) => (
                rowStr.split('').map((char, c) => (
                    <div
                        key={`${r}-${c}`}
                        className="relative bg-stone-100"
                        style={{ width: `${cellPixelSize}px`, height: `${cellPixelSize}px` }}
                    >
                        {char === '#' ? (
                            <div className="w-full h-full bg-stone-800 pattern-diagonal-lines" />
                        ) : (
                            <>
                                {cellNumbers[r][c] > 0 && (
                                    <span
                                        className="absolute top-0.5 left-0.5 font-sans font-bold text-stone-600 leading-none pointer-events-none"
                                        style={{ fontSize: `${clueNumberFontSize}px` }}
                                    >
                                        {cellNumbers[r][c]}
                                    </span>
                                )}
                                <input 
                                    id={`cell-${r}-${c}`}
                                    type="text" 
                                    maxLength={1}
                                    value={userGrid[r][c]}
                                    onChange={(e) => handleInputChange(r, c, e.target.value)}
                                    onKeyDown={(e) => handleKeyDown(e, r, c)}
                                    autoComplete="off"
                                    readOnly={revealed}
                                    className={`w-full h-full text-center font-serif font-bold uppercase bg-transparent outline-none focus:bg-blue-50/50 cursor-text z-20 relative
                                        ${checked && !isCorrect(r, c) ? 'text-red-600 bg-red-100' : 'text-stone-900'}
                                        ${revealed ? 'text-stone-600' : ''}
                                    `}
                                    style={{ fontSize: `${cellFontSize}px` }}
                                />
                            </>
                        )}
                    </div>
                ))
            ))}
        </div>

        {/* Clues */}
        <div className="flex w-full gap-4 text-xs font-serif overflow-y-auto flex-grow scrollbar-thin scrollbar-thumb-stone-400 border-t border-stone-300 pt-2">
             <div className="w-1/2">
                 <h3 className="font-bold border-b border-stone-400 mb-1 uppercase text-[10px] tracking-widest text-stone-800">Across</h3>
                 <ul className="space-y-1 text-stone-700">
                     {acrossClues.length > 0 ? acrossClues.map((clue, i) => (
                         <li key={i} className="leading-tight">
                             <span className="font-bold mr-1">{clue.number}.</span>
                             {clue.text}
                         </li>
                     )) : <li className="italic text-stone-400">No clues available</li>}
                 </ul>
             </div>
             <div className="w-1/2">
                 <h3 className="font-bold border-b border-stone-400 mb-1 uppercase text-[10px] tracking-widest text-stone-800">Down</h3>
                 <ul className="space-y-1 text-stone-700">
                     {downClues.length > 0 ? downClues.map((clue, i) => (
                         <li key={i} className="leading-tight">
                             <span className="font-bold mr-1">{clue.number}.</span>
                             {clue.text}
                         </li>
                     )) : <li className="italic text-stone-400">No clues available</li>}
                 </ul>
             </div>
        </div>

        {/* Controls */}
        <div className="mt-4 w-full flex justify-center gap-3">
            <button 
                onClick={handleCheck}
                disabled={revealed}
                className={`px-4 py-1 bg-stone-800 text-stone-100 font-serif text-sm border border-stone-600 shadow-md transition-colors z-20 
                    ${revealed ? 'opacity-50 cursor-not-allowed' : 'hover:bg-stone-700 cursor-pointer'}`}
            >
                Check Answers
            </button>
            <button 
                onClick={handleReveal}
                disabled={revealed}
                className={`px-4 py-1 bg-stone-200 text-stone-800 font-serif text-sm border border-stone-400 shadow-md transition-colors z-20
                    ${revealed ? 'opacity-50 cursor-not-allowed' : 'hover:bg-stone-300 cursor-pointer'}`}
            >
                Reveal
            </button>
        </div>
    </div>
  );
};
