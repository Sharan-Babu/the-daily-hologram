import { GoogleGenAI, Modality, Type } from "@google/genai";
import { Article, ComicPanel, ComicStripData, CrosswordData, EditionPreferences } from "../types";
import { DEFAULT_EDITION_PREFERENCES } from "./preferences";

// Initialize Gemini Client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const GRID_SIZE = 5;
const CROSSWORD_LLM_TIMEOUT_MS = 20000;
const CROSSWORD_TOTAL_TIMEOUT_MS = 26000;
const COMIC_SCRIPT_MODEL = "gemini-3-flash-preview";
const COMIC_IMAGE_MODEL = "gemini-3-pro-image-preview";
const DEFAULT_COMIC_REFERENCE_IMAGE_PATH = "/commic_otter.png";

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

const extractImageDataUrl = (parts: Array<{ inlineData?: { mimeType?: string; data?: string } }> | undefined): string | null => {
  if (!parts) return null;

  for (const part of parts) {
    if (part.inlineData?.data && part.inlineData?.mimeType) {
      return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
    }
  }
  return null;
};

const toInlineData = (dataUrl: string): { mimeType: string; data: string } | null => {
  const match = /^data:(.+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
};

const isDefaultComicCharacterProfile = (preferences: EditionPreferences): boolean => {
  const norm = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();
  return (
    norm(preferences.comicCharacterName) === norm(DEFAULT_EDITION_PREFERENCES.comicCharacterName) &&
    norm(preferences.comicCharacterAnimal) === norm(DEFAULT_EDITION_PREFERENCES.comicCharacterAnimal) &&
    norm(preferences.comicCharacterDesignPrompt) === norm(DEFAULT_EDITION_PREFERENCES.comicCharacterDesignPrompt)
  );
};

let defaultComicReferenceImageDataUrlPromise: Promise<string | null> | null = null;

const blobToDataUrl = async (blob: Blob): Promise<string> => {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Could not read image blob."));
    reader.readAsDataURL(blob);
  });
};

const loadDefaultComicReferenceImageDataUrl = async (): Promise<string | null> => {
  if (typeof window === "undefined") return null;
  if (defaultComicReferenceImageDataUrlPromise) return defaultComicReferenceImageDataUrlPromise;

  defaultComicReferenceImageDataUrlPromise = (async () => {
    try {
      const response = await fetch(DEFAULT_COMIC_REFERENCE_IMAGE_PATH);
      if (!response.ok) return null;
      const blob = await response.blob();
      return await blobToDataUrl(blob);
    } catch {
      return null;
    }
  })();

  return defaultComicReferenceImageDataUrlPromise;
};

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

type NewsArticlePayload = {
  title?: string;
  summary?: string;
  category?: string;
  personalizationType?: "place" | "topic";
};

type NewsGenerationPayload = {
  articles?: NewsArticlePayload[];
  globalArticles?: NewsArticlePayload[];
  personalizedArticles?: NewsArticlePayload[];
};

const sanitizeArticlePayload = (
  article: NewsArticlePayload,
  audience: "global" | "personalized"
): Omit<Article, "sourceUrl" | "imageUrl" | "isLoadingImage"> | null => {
  const title = article.title?.replace(/\s+/g, " ").trim();
  const summary = article.summary?.replace(/\s+/g, " ").trim();
  const category = article.category?.replace(/\s+/g, " ").trim();
  const personalizationType = article.personalizationType;

  if (!title || !summary || !category) return null;

  return {
    title,
    summary,
    category,
    audience,
    personalizationType:
      audience === "personalized" && (personalizationType === "place" || personalizationType === "topic")
        ? personalizationType
        : undefined,
  };
};

const fetchGlobalOnlyArticles = async (preferredLanguage: string): Promise<Article[]> => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `
      Find the top 5 most interesting and diverse global news stories right now.
      Write title, summary, and category in ${preferredLanguage}.
      Return valid JSON only with:
      {
        "articles": [{ "title": string, "summary": string, "category": string }]
      }
      `.trim(),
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
        required: ["articles"],
      },
    },
  });

  const data = JSON.parse(response.text || "{}") as NewsGenerationPayload;
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const globalArticles = (data.articles || [])
    .map((article) => sanitizeArticlePayload(article, "global"))
    .filter((article): article is Omit<Article, "sourceUrl" | "imageUrl" | "isLoadingImage"> => Boolean(article))
    .slice(0, 5);

  return globalArticles.map((article, index) => ({
    ...article,
    sourceUrl: chunks[index]?.web?.uri || "",
    imageUrl: undefined,
    isLoadingImage: true,
  }));
};

/**
 * Fetches news using Google Search grounding and returns structured JSON.
 */
export const fetchNews = async (preferences: EditionPreferences): Promise<Article[]> => {
  try {
    const model = "gemini-3-flash-preview";
    const place = preferences.placeOfInterest.trim();
    const topics = preferences.topicsOfInterest.map((topic) => topic.trim()).filter(Boolean);
    const preferredLanguage = preferences.preferredLanguage.trim() || "English";
    const wantsPlaceStory = Boolean(place);
    const wantsTopicStory = topics.length > 0;
    const topicInstruction = wantsTopicStory
      ? `Generate exactly 1 personalized topic story focused on these topics: ${topics.join(", ")}.`
      : "Do not generate a topic-personalized story.";
    const placeInstruction = wantsPlaceStory
      ? `Generate exactly 1 personalized place story focused on this place: ${place}.`
      : "Do not generate a place-personalized story.";

    const prompt = `
      Build a newspaper edition using current real-world news.
      Return valid JSON only.

      Language:
      - Write all titles, summaries, and categories in ${preferredLanguage}.

      Global stories (mandatory):
      - Provide exactly 5 stories in "globalArticles".
      - These 5 must be diverse across world, policy, business, science, technology, culture, or sports.
      - These 5 should prioritize broad discovery and must not all revolve around one region or one topic.

      Personalized stories (optional add-ons):
      - ${placeInstruction}
      - ${topicInstruction}
      - Put personalized stories in "personalizedArticles".
      - For each personalized story, include personalizationType as either "place" or "topic".
      - Keep personalizedArticles length at most 2.

      For every story:
      - Include title, summary (~80-100 words), and category.
      - Ensure stories are factual and grounded in current coverage.
      - Avoid duplicate or near-duplicate stories.

      Output schema:
      {
        "globalArticles": [{ "title": string, "summary": string, "category": string }],
        "personalizedArticles": [{ "title": string, "summary": string, "category": string, "personalizationType": "place" | "topic" }]
      }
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
            globalArticles: {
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
            personalizedArticles: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  category: { type: Type.STRING },
                  personalizationType: { type: Type.STRING },
                },
                required: ["title", "summary", "category", "personalizationType"],
              },
            },
          },
          required: ["globalArticles", "personalizedArticles"],
        },
      },
    });

    const jsonText = response.text || "{}";
    const data = JSON.parse(jsonText) as NewsGenerationPayload;

    // Extract source URLs from grounding metadata if available
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const rawGlobalArticles = Array.isArray(data.globalArticles)
      ? data.globalArticles
      : Array.isArray(data.articles)
        ? data.articles
        : [];
    const rawPersonalizedArticles = Array.isArray(data.personalizedArticles) ? data.personalizedArticles : [];

    let globalArticles = rawGlobalArticles
      .map((article) => sanitizeArticlePayload(article, "global"))
      .filter((article): article is Omit<Article, "sourceUrl" | "imageUrl" | "isLoadingImage"> => Boolean(article))
      .slice(0, 5);
    const personalizedArticles = rawPersonalizedArticles
      .map((article) => sanitizeArticlePayload(article, "personalized"))
      .filter((article): article is Omit<Article, "sourceUrl" | "imageUrl" | "isLoadingImage"> => Boolean(article))
      .filter((article) => article.personalizationType === "place" || article.personalizationType === "topic")
      .slice(0, 2);

    if (globalArticles.length < 5) {
      console.warn("Primary news response did not include 5 global stories. Retrying with global-only prompt.");
      const fallbackGlobal = await fetchGlobalOnlyArticles(preferredLanguage);
      if (fallbackGlobal.length > 0) {
        return [...fallbackGlobal, ...personalizedArticles.map((article) => ({
          ...article,
          sourceUrl: "",
          imageUrl: undefined,
          isLoadingImage: true,
        }))];
      }
    }

    const articles: Article[] = [...globalArticles, ...personalizedArticles].map((article, index) => {
      const chunk = chunks[index];
      const sourceUrl = chunk?.web?.uri || "";

      return {
        ...article,
        sourceUrl,
        imageUrl: undefined,
        isLoadingImage: true,
      };
    });

    if (articles.length > 0) {
      return articles;
    }

    throw new Error("No articles returned from news generation.");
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

    return extractImageDataUrl(response.candidates?.[0]?.content?.parts);
  } catch (error) {
    console.error(`Error generating image for ${article.title}:`, error);
    return null;
  }
};

type ComicScriptPayload = {
  title?: string;
  concept?: string;
  recap?: string;
  summary?: string;
  panels?: Array<{
    panel?: number;
    scene?: string;
    dialogue?: string;
  }>;
};

const sanitizeComicPanels = (panels: ComicScriptPayload["panels"]): ComicPanel[] => {
  if (!Array.isArray(panels)) return [];

  const next = panels
    .map((panel, index) => {
      const scene = panel.scene?.replace(/\s+/g, " ").trim();
      const dialogue = panel.dialogue?.replace(/\s+/g, " ").trim() || "";
      return {
        panel: Number.isFinite(panel.panel) ? Number(panel.panel) : index + 1,
        scene: scene || "",
        dialogue,
      };
    })
    .filter((panel) => Boolean(panel.scene))
    .slice(0, 4);

  if (next.length === 0) return [];
  return next.map((panel, index) => ({ ...panel, panel: index + 1 }));
};

const generateComicImage = async (
  preferences: EditionPreferences,
  comic: Omit<ComicStripData, "imageUrl">
): Promise<string | null> => {
  try {
    let referenceImageDataUrl = preferences.comicCharacterImageDataUrl || "";
    if (!referenceImageDataUrl && isDefaultComicCharacterProfile(preferences)) {
      referenceImageDataUrl = (await loadDefaultComicReferenceImageDataUrl()) || "";
    }

    const referenceInlineData = referenceImageDataUrl ? toInlineData(referenceImageDataUrl) : null;

    const panelsText = comic.panels
      .map((panel) => `Panel ${panel.panel}: ${panel.scene} Dialogue mood: ${panel.dialogue || "No visible dialogue."}`)
      .join("\n");

    const prompt = `
Create one 4-panel educational comic strip illustration.

Character profile:
- Name: ${preferences.comicCharacterName}
- Animal: ${preferences.comicCharacterAnimal}
- Design brief: ${preferences.comicCharacterDesignPrompt}
- Learning goal: ${preferences.learningGoal || "General curiosity and practical understanding."}

Story direction:
- Title: ${comic.title}
- Core concept being taught: ${comic.concept}
- Continuity recap: ${comic.recap}
- Panels:
${panelsText}

Visual direction:
- Keep the character appearance highly consistent across all four panels.
- Make panel 1 visibly reference the recap beat.
- Keep the layout clearly divided into four panels.
- Use expressive poses and cinematic storytelling.
- Vintage newspaper comic ink style, warm paper texture.
- Include readable comic text inside the strip:
  - a short title header
  - brief panel captions
  - short speech-bubble dialogue lines

Hard constraints:
- No logos or watermarks.
- Do not include modern UI elements.
    `.trim();

    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [{ text: prompt }];
    if (referenceInlineData) {
      parts.push({ inlineData: referenceInlineData });
    }

    const response = await ai.models.generateContent({
      model: COMIC_IMAGE_MODEL,
      contents: {
        parts,
      },
      config: {
        responseModalities: [Modality.IMAGE],
        imageConfig: { aspectRatio: "3:4" },
      },
    });

    return extractImageDataUrl(response.candidates?.[0]?.content?.parts);
  } catch (error) {
    console.error("Error generating comic strip image:", error);
    return null;
  }
};

export const generateComicCharacterDesignImage = async (
  characterName: string,
  characterAnimal: string,
  designPrompt: string
): Promise<string | null> => {
  try {
    const safeName = characterName.replace(/\s+/g, " ").trim() || "Milo";
    const safeAnimal = characterAnimal.replace(/\s+/g, " ").trim() || "Otter";
    const safeDesign = designPrompt.replace(/\s+/g, " ").trim() || "Curious and friendly";

    const prompt = `
Create a single character design portrait for a recurring newspaper comic.

Character:
- Name: ${safeName}
- Animal: ${safeAnimal}
- Personality/style: ${safeDesign}

Visual direction:
- Full-body character visible clearly.
- Neutral studio-style background.
- Clean silhouette and readable outfit/accessories.
- Vintage newspaper illustration style with inked linework.

Hard constraints:
- No text, letters, speech bubbles, logos, or watermarks.
    `.trim();

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: { parts: [{ text: prompt }] },
      config: {
        responseModalities: [Modality.IMAGE],
        imageConfig: { aspectRatio: "1:1" },
      },
    });

    return extractImageDataUrl(response.candidates?.[0]?.content?.parts);
  } catch (error) {
    console.error("Error generating comic character design image:", error);
    return null;
  }
};

export const generateComicStrip = async (
  preferences: EditionPreferences,
  previousSummaries: string[]
): Promise<ComicStripData> => {
  const preferredLanguage = preferences.preferredLanguage.trim() || "English";
  const learningGoal = preferences.learningGoal.trim();
  const learningGoalLine = learningGoal
    ? `Today's lesson must directly satisfy this learning goal: ${learningGoal}.`
    : "Choose one practical learning objective for today.";
  const recentSummaries = previousSummaries.slice(-4);
  const hasHistory = recentSummaries.length > 0;
  const historyBlock = hasHistory
    ? recentSummaries.map((summary, index) => `${index + 1}. ${summary}`).join("\n")
    : "No prior episodes.";

  const response = await ai.models.generateContent({
    model: COMIC_SCRIPT_MODEL,
    contents: `
Write the next daily episode of a recurring educational comic strip.
Return JSON only.

Language:
- Write all fields in ${preferredLanguage}.

Character:
- Name: ${preferences.comicCharacterName}
- Animal: ${preferences.comicCharacterAnimal}
- Design cues: ${preferences.comicCharacterDesignPrompt}

Continuity memory from recent episodes:
${historyBlock}

Requirements:
- ${learningGoalLine}
- This comic is NOT about world news. Do not reference current events.
- Output a recap sentence that summarizes the previous episode.
- If continuity exists, recap must explicitly reference the latest summary.
- Keep the story beginner-friendly and educational.
- Provide exactly 4 panels.
- Keep text concise and vivid.
- The recap and panel text should make continuity obvious to a first-time reader.

Return:
{
  "title": string,
  "concept": string,
  "recap": string,
  "summary": string,
  "panels": [
    { "panel": 1, "scene": string, "dialogue": string },
    { "panel": 2, "scene": string, "dialogue": string },
    { "panel": 3, "scene": string, "dialogue": string },
    { "panel": 4, "scene": string, "dialogue": string }
  ]
}
    `.trim(),
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          concept: { type: Type.STRING },
          recap: { type: Type.STRING },
          summary: { type: Type.STRING },
          panels: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                panel: { type: Type.NUMBER },
                scene: { type: Type.STRING },
                dialogue: { type: Type.STRING },
              },
              required: ["panel", "scene", "dialogue"],
            },
          },
        },
        required: ["title", "concept", "recap", "summary", "panels"],
      },
      temperature: 0.7,
    },
  });

  const payload = JSON.parse(response.text || "{}") as ComicScriptPayload;
  const panels = sanitizeComicPanels(payload.panels);

  const baseComic: Omit<ComicStripData, "imageUrl"> = {
    title: payload.title?.replace(/\s+/g, " ").trim() || "Daily Learning Strip",
    concept: payload.concept?.replace(/\s+/g, " ").trim() || "Curiosity and learning",
    recap: payload.recap?.replace(/\s+/g, " ").trim() || (hasHistory ? recentSummaries[recentSummaries.length - 1] : "First episode."),
    summary: payload.summary?.replace(/\s+/g, " ").trim() || "A new lesson was learned together.",
    panels:
      panels.length === 4
        ? panels
        : [
            { panel: 1, scene: "The hero remembers yesterday's lesson.", dialogue: "Let's build from what we learned." },
            { panel: 2, scene: "A new idea is introduced with a simple example.", dialogue: "Here is today's concept in action." },
            { panel: 3, scene: "A challenge appears and gets solved step by step.", dialogue: "Break it down and test each piece." },
            { panel: 4, scene: "The character summarizes the lesson for tomorrow.", dialogue: "Now we can continue this tomorrow." },
          ],
  };

  const imageUrl = await generateComicImage(preferences, baseComic);
  return { ...baseComic, imageUrl };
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
