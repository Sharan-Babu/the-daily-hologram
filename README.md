# The Daily Hologram

"News from the Future, Today"

The Daily Hologram is a 3D newspaper-style React app that generates each edition with Gemini:
- Top global stories (grounded with Google Search)
- AI-generated editorial images
- A daily mini crossword
- A live voice companion for discussing current stories

## What Is Implemented

### 1) AI news edition generation
- Fetches 5 current stories with category, title, summary, and source link.
- Uses structured JSON output for stable rendering.
- Initial loading is unblocked as soon as news is ready (crossword is non-blocking).

### 2) AI image generation
- Generates one newspaper-style image per story.
- Uses 16:9 output framing for article-page fit and visual consistency.
- Images are loaded lazily after text appears.
- Image requests are deduped to avoid duplicate dev-mode calls.

### 3) Crossword generation (latest architecture)
- Gemini is used only to generate `answer + clue` entry candidates.
- The crossword grid construction is done locally in TypeScript:
  - 5x5 grid
  - intersection-first placement
  - clue numbering from placed entries
- If AI candidates fail, the app derives candidates from article text.
- Final fallback is a static crossword.
- Timeout guards ensure crossword generation always resolves (no indefinite puzzle spinner).

### 4) 3D flipbook newspaper UI
- Pages are rendered as front/back sheet faces with 3D transforms.
- Includes pagination, flip animations, and z-index transition control.
- Bottom-left zoom controls allow users to resize the newspaper between 70% and 140%,
  with centered scaling and one-click reset to 100%.

### 5) Overflow-safe page layout
- Top Stories page uses compact two-column layout + automatic fit scaling.
- Article pages use adaptive compact mode, balanced two-column text flow for long summaries,
  and dynamic scaling for very long stories.
- Content is fitted to the page instead of relying on scrolling.
- Cover metadata row spacing is adjusted for better readability.

### 6) Live voice companion
- Uses Gemini Live API for real-time audio conversation.
- Session is initialized with current edition article context.
- Google Search tool is enabled in Live config.
- Article text can be selected in-page and is injected as per-turn context during speech,
  so users can "point to" text and ask follow-up questions naturally.

## Tech Stack

- React 19 + TypeScript
- Vite 6
- Tailwind utility classes (via CDN in `index.html`)
- `@google/genai`

Models currently used:
- News text and crossword entry generation: `gemini-3-flash-preview`
- Article images: `gemini-2.5-flash-image`
- Live audio: `gemini-2.5-flash-native-audio-preview-12-2025`

## Project Structure

```text
/
├── App.tsx
├── index.tsx
├── index.html
├── types.ts
├── README.md
├── components/
│   ├── Newspaper.tsx
│   ├── CrosswordPage.tsx
│   └── LiveCompanion.tsx
└── services/
    ├── gemini.ts
    └── liveClient.ts
```

## Runtime Flow

1. App bootstrap loads a shared news request (deduped for Strict Mode).
2. News is rendered immediately.
3. Crossword is generated in the background and rendered when ready.
4. Article images are loaded in the background with request deduping.
5. User can select text in article pages; selected text is stored as conversation focus.
6. Live companion streams mic audio and receives model audio, with selected-text focus injected per speech turn.
7. User can zoom newspaper size using bottom-left `- / % / +` controls without affecting companion positioning.

## Reliability Guards

- Initial news fetch has a timeout + retry path in the UI.
- Crossword generation has request-level timeout guards and deterministic local fallback logic.
- Shared promises and run-id checks prevent stale async responses from overwriting active state.

## Setup

### Prerequisites
- Node.js 18+
- npm
- Google GenAI API key

### Environment
Create or edit `.env.local`:

```bash
GEMINI_API_KEY=your_real_key_here
```

`vite.config.ts` maps `GEMINI_API_KEY` to `process.env.API_KEY` used by app services.

### Install and run

```bash
npm install
npm run dev
```

Dev server default:
- `http://localhost:3000`

### Production build

```bash
npm run build
npm run preview
```

## Notes

- In React Strict Mode, effects can run twice in development. The app includes request lifecycle guards and shared promises to prevent stale-overwrite bugs.
- Initial news fetch includes a timeout guard to prevent indefinite loading.
- Crossword relevance depends on current story vocabulary quality; local grid construction is deterministic over provided entry candidates.
