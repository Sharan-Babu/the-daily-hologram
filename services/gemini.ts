import { GoogleGenAI, Modality, Type } from "@google/genai";
import { Article, CrosswordData } from "../types";

// Initialize Gemini Client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const GRID_SIZE = 5;
const CROSSWORD_LLM_TIMEOUT_MS = 20000;
const CROSSWORD_TOTAL_TIMEOUT_MS = 26000;

const FALLBACK_CROSSWORD: CrosswordData = {
  grid: ["SPACE", "T#R#O", "AREAS", "R#A#S", "TESTS"],
  clues: [
    { number: 1, direction: "across", text: "The final frontier" },
    { number: 3, direction: "across", text: "Regions" },
    { number: 5, direction: "across", text: "Exams" },
    { number: 1, direction: "down", text: "Star" },
    { number: 2, direction: "down", text: "Times of old (Poetic)" },
    { number: 4, direction: "down", text: "Compass points" },
  ],
};

type Direction = "across" | "down";

type WordHintPair = {
  answer: string;
  clue: string;
};

type Placement = {
  answer: string;
  clue: string;
  row: number;
  col: number;
  direction: Direction;
};

const STOPWORDS = new Set([
  "THE",
  "AND",
  "FOR",
  "WITH",
  "THIS",
  "THAT",
  "FROM",
  "INTO",
  "ABOUT",
  "NEWS",
  "STORY",
  "TODAY",
  "WORLD",
  "SAID",
  "WILL",
  "AFTER",
  "BEFORE",
  "THEIR",
  "THEY",
  "HAVE",
  "HAS",
  "WERE",
  "WAS",
]);

const toWord = (value: string): string => value.replace(/[^A-Za-z]/g, "").toUpperCase();

const shuffle = <T>(arr: T[]): T[] => {
  const next = [...arr];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
};

const createEmptyGrid = (): string[][] =>
  Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => "#"));

const getCell = (grid: string[][], row: number, col: number): string => {
  if (row < 0 || col < 0 || row >= GRID_SIZE || col >= GRID_SIZE) return "#";
  return grid[row][col];
};

const canPlaceWord = (
  grid: string[][],
  answer: string,
  row: number,
  col: number,
  direction: Direction,
  mustIntersect: boolean
): { ok: boolean; intersections: number } => {
  const dr = direction === "down" ? 1 : 0;
  const dc = direction === "across" ? 1 : 0;
  const endRow = row + dr * (answer.length - 1);
  const endCol = col + dc * (answer.length - 1);

  if (row < 0 || col < 0 || endRow >= GRID_SIZE || endCol >= GRID_SIZE) {
    return { ok: false, intersections: 0 };
  }

  // Prevent touching letters before/after the word.
  if (getCell(grid, row - dr, col - dc) !== "#") return { ok: false, intersections: 0 };
  if (getCell(grid, endRow + dr, endCol + dc) !== "#") return { ok: false, intersections: 0 };

  let intersections = 0;

  for (let i = 0; i < answer.length; i++) {
    const r = row + dr * i;
    const c = col + dc * i;
    const existing = grid[r][c];
    const letter = answer[i];

    if (existing !== "#" && existing !== letter) {
      return { ok: false, intersections: 0 };
    }

    if (existing === letter) {
      intersections++;
      continue;
    }

    // New letter cell: prevent adjacent side-touching along perpendicular axis.
    if (direction === "across") {
      if (getCell(grid, r - 1, c) !== "#" || getCell(grid, r + 1, c) !== "#") {
        return { ok: false, intersections: 0 };
      }
    } else {
      if (getCell(grid, r, c - 1) !== "#" || getCell(grid, r, c + 1) !== "#") {
        return { ok: false, intersections: 0 };
      }
    }
  }

  if (mustIntersect && intersections === 0) {
    return { ok: false, intersections: 0 };
  }

  return { ok: true, intersections };
};

const placeWord = (grid: string[][], answer: string, row: number, col: number, direction: Direction): void => {
  const dr = direction === "down" ? 1 : 0;
  const dc = direction === "across" ? 1 : 0;

  for (let i = 0; i < answer.length; i++) {
    grid[row + dr * i][col + dc * i] = answer[i];
  }
};

const getCandidates = (
  grid: string[][],
  pair: WordHintPair,
  mustIntersect: boolean
): Array<{ row: number; col: number; direction: Direction; intersections: number }> => {
  const candidates: Array<{ row: number; col: number; direction: Direction; intersections: number }> = [];

  for (const direction of ["across", "down"] as const) {
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const check = canPlaceWord(grid, pair.answer, r, c, direction, mustIntersect);
        if (check.ok) {
          candidates.push({ row: r, col: c, direction, intersections: check.intersections });
        }
      }
    }
  }

  return candidates;
};

const clueStartsFromGrid = (grid: string[]) => {
  const starts: Array<{ row: number; col: number; number: number; direction: Direction }> = [];
  let number = 1;

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] === "#") continue;

      const startsAcross =
        (c === 0 || grid[r][c - 1] === "#") && c + 1 < GRID_SIZE && grid[r][c + 1] !== "#";
      const startsDown =
        (r === 0 || grid[r - 1][c] === "#") && r + 1 < GRID_SIZE && grid[r + 1][c] !== "#";

      if (startsAcross) starts.push({ row: r, col: c, number, direction: "across" });
      if (startsDown) starts.push({ row: r, col: c, number, direction: "down" });
      if (startsAcross || startsDown) number++;
    }
  }

  return starts;
};

const readAnswerFromGrid = (grid: string[], row: number, col: number, direction: Direction): string => {
  const chars: string[] = [];
  let r = row;
  let c = col;

  while (r < GRID_SIZE && c < GRID_SIZE && grid[r][c] !== "#") {
    chars.push(grid[r][c]);
    if (direction === "across") c++;
    else r++;
  }

  return chars.join("");
};

const buildCrosswordFromPairs = (pairs: WordHintPair[]): CrosswordData | null => {
  const sortedPairs = [...pairs].sort((a, b) => b.answer.length - a.answer.length);

  for (let attempt = 0; attempt < 24; attempt++) {
    const grid = createEmptyGrid();
    const placements: Placement[] = [];
    const answerToClue = new Map<string, string>();
    const workingPairs = attempt === 0 ? sortedPairs : shuffle(sortedPairs);

    for (const pair of workingPairs) {
      const mustIntersect = placements.length > 0;
      const candidates = getCandidates(grid, pair, mustIntersect);

      if (!candidates.length) continue;

      candidates.sort((a, b) => {
        if (b.intersections !== a.intersections) return b.intersections - a.intersections;
        const aCenterBias = Math.abs(2 - a.row) + Math.abs(2 - a.col);
        const bCenterBias = Math.abs(2 - b.row) + Math.abs(2 - b.col);
        return aCenterBias - bCenterBias;
      });

      const pickPool = candidates.slice(0, Math.min(3, candidates.length));
      const picked = pickPool[Math.floor(Math.random() * pickPool.length)];

      placeWord(grid, pair.answer, picked.row, picked.col, picked.direction);
      placements.push({
        answer: pair.answer,
        clue: pair.clue,
        row: picked.row,
        col: picked.col,
        direction: picked.direction,
      });

      if (!answerToClue.has(pair.answer)) {
        answerToClue.set(pair.answer, pair.clue);
      }

      if (placements.length >= 7) break;
    }

    if (placements.length < 3) continue;

    const gridRows = grid.map((row) => row.join(""));
    const starts = clueStartsFromGrid(gridRows);
    if (!starts.length) continue;

    const clues: CrosswordData["clues"] = starts.map((start) => {
      const answer = readAnswerFromGrid(gridRows, start.row, start.col, start.direction);
      const exactPlacement = placements.find(
        (p) => p.row === start.row && p.col === start.col && p.direction === start.direction
      );

      return {
        number: start.number,
        direction: start.direction,
        text:
          exactPlacement?.clue ||
          answerToClue.get(answer) ||
          `News-themed word (${answer.length} letters).`,
      };
    });

    return { grid: gridRows, clues };
  }

  return null;
};

const sanitizePairs = (pairs: WordHintPair[]): WordHintPair[] => {
  const seen = new Set<string>();
  const cleaned: WordHintPair[] = [];

  for (const pair of pairs) {
    const answer = toWord(pair.answer);
    const clue = pair.clue?.trim();

    if (answer.length < 3 || answer.length > GRID_SIZE) continue;
    if (!clue) continue;
    if (STOPWORDS.has(answer)) continue;
    if (seen.has(answer)) continue;

    seen.add(answer);
    cleaned.push({ answer, clue });
  }

  return cleaned;
};

const extractPairsFromArticles = (articles: Article[]): WordHintPair[] => {
  const pairs: WordHintPair[] = [];

  for (const article of articles) {
    const sourceText = `${article.title} ${article.summary}`;
    const words = sourceText
      .split(/\s+/)
      .map((token) => toWord(token))
      .filter((token) => token.length >= 3 && token.length <= GRID_SIZE && !STOPWORDS.has(token));

    for (const word of words.slice(0, 6)) {
      pairs.push({
        answer: word,
        clue: `From the story: ${article.title}`,
      });
    }
  }

  return sanitizePairs(pairs).slice(0, 20);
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

const generateWordHintPairs = async (articles: Article[]): Promise<WordHintPair[]> => {
  const context = articles
    .slice(0, 5)
    .map((article, index) => `Story ${index + 1}: ${article.title}\nSummary: ${article.summary}`)
    .join("\n\n");

  const prompt = `
Create crossword entry ideas from the stories below.
Return JSON only.

${context}

Requirements:
- Return object: { "entries": [{ "answer": string, "clue": string }] }
- Provide 12 entries.
- answer must be a single uppercase English word with 3 to 5 letters.
- clue must be concise and specific to news context.
- Avoid duplicate answers.
  `.trim();

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          entries: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                answer: { type: Type.STRING },
                clue: { type: Type.STRING },
              },
              required: ["answer", "clue"],
            },
          },
        },
        required: ["entries"],
      },
      temperature: 0.2,
    },
  });

  const raw = JSON.parse(response.text || "{}") as { entries?: WordHintPair[] };
  return sanitizePairs(raw.entries || []);
};

/**
 * Fetches news using Google Search grounding and returns structured JSON.
 */
export const fetchNews = async (): Promise<Article[]> => {
  try {
    const model = "gemini-3-flash-preview";
    const prompt = `
      Find the top 5 most interesting and diverse global news stories right now.
      For each story, provide a catchy headline (title), a concise news report (approx 80-100 words), and a category (e.g., Tech, World, Science).
      Ensure the response is a valid JSON object with an "articles" array.
    `;

    const response = await ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            articles: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  category: { type: Type.STRING },
                },
                required: ["title", "summary", "category"],
              },
            },
          },
        },
      },
    });

    const jsonText = response.text || "{}";
    const data = JSON.parse(jsonText);

    // Extract source URLs from grounding metadata if available
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const articles: Article[] = (data.articles || []).map((article: any, index: number) => {
      // Attempt to find a relevant link from grounding chunks (simple heuristic mapping)
      const chunk = chunks[index];
      const sourceUrl = chunk?.web?.uri || "";

      return {
        ...article,
        sourceUrl,
        imageUrl: undefined, // Will be filled later
        isLoadingImage: true,
      };
    });

    return articles;
  } catch (error) {
    console.error("Error fetching news:", error);
    // Fallback data in case of error
    return [
      {
        title: "System Offline",
        summary: "The news feed could not be retrieved at this moment. Please try again later.",
        category: "System",
        isLoadingImage: false,
      },
    ];
  }
};

/**
 * Generates an illustration for an article using Gemini Nano Banana (2.5 Flash Image).
 */
export const generateArticleImage = async (article: Article): Promise<string | null> => {
  try {
    const prompt = `Create a single editorial cover illustration for this news story.
Title: "${article.title}"
Summary: ${article.summary}

Visual direction:
- One clear central subject that represents the story.
- Stylized vintage newspaper illustration / print-like texture.
- Cinematic composition, bold shapes, high contrast.
- No over-detailed scene clutter.

Hard constraints:
- Do NOT include any text, letters, words, logos, captions, signs, or watermarks in the image.
- Focus on imagery only.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: {
        parts: [{ text: prompt }],
      },
      config: {
        responseModalities: [Modality.IMAGE],
        imageConfig: {
          aspectRatio: "16:9",
        },
      },
    });

    // Iterate parts to find the image
    const parts = response.candidates?.[0]?.content?.parts;
    if (parts) {
      for (const part of parts) {
        if (part.inlineData && part.inlineData.data) {
          return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        }
      }
    }
    return null;
  } catch (error) {
    console.error(`Error generating image for ${article.title}:`, error);
    return null;
  }
};

/**
 * Generates a mini crossword puzzle from word/clue pairs.
 * LLM generates only entry candidates; grid alignment is done in local code.
 */
export const generateCrossword = async (articles: Article[]): Promise<CrosswordData> => {
  const run = async (): Promise<CrosswordData> => {
    try {
      const llmPairs = await withTimeout(
        generateWordHintPairs(articles),
        CROSSWORD_LLM_TIMEOUT_MS,
        "Crossword word/clue generation"
      );
      const crossword = buildCrosswordFromPairs(llmPairs);
      if (crossword) return crossword;

      console.warn("Crossword alignment failed for LLM pairs. Trying article-derived pairs.");
    } catch (error) {
      console.warn("Crossword word/clue generation failed. Falling back to local extraction.", error);
    }

    const localPairs = extractPairsFromArticles(articles);
    const localCrossword = buildCrosswordFromPairs(localPairs);
    if (localCrossword) return localCrossword;

    console.error("Crossword fallback alignment failed. Using static fallback crossword.");
    return FALLBACK_CROSSWORD;
  };

  try {
    return await withTimeout(run(), CROSSWORD_TOTAL_TIMEOUT_MS, "Crossword generation");
  } catch (error) {
    console.error("Crossword generation timed out unexpectedly. Using static fallback crossword.", error);
    return FALLBACK_CROSSWORD;
  }
};
