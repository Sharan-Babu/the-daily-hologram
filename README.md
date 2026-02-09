# The Daily Hologram

"News from the Future, Today"

The Daily Hologram is a 3D newspaper-style React app that generates each edition with Gemini:
- 5 mandatory global discovery stories (grounded with Google Search)
- Optional personalized add-on stories based on user inputs
- AI-generated editorial images
- A daily mini crossword
- A live voice companion for discussing current stories

## What Is Implemented

### 1) Pre-generation edition setup (new)
- The app now opens with an edition setup screen before generation starts.
- User can provide:
  - Place of interest
  - Topics of interest
  - Preferred language
- Inputs are saved to browser localStorage and reused in future sessions.
- Users can edit settings later using the in-app **Edition Settings** button and regenerate.

### 2) AI news edition generation (global + personalized)
- Always fetches 5 diverse global stories first (discovery-first philosophy preserved).
- Adds up to 2 personalized stories as optional pages:
  - 1 place-based story
  - 1 topic-based story
- Uses structured JSON output for stable rendering.
- Initial loading is unblocked as soon as news is ready (crossword is non-blocking).

### 3) AI image generation
- Generates one newspaper-style image per story.
- Uses 16:9 output framing for article-page fit and visual consistency.
- Images are loaded lazily after text appears.
- Image requests are deduped to avoid duplicate dev-mode calls.

### 4) Crossword generation (latest architecture)
- Gemini is used only to generate `answer + clue` entry candidates.
- The crossword grid construction is done locally in TypeScript:
  - 5x5 grid
  - intersection-first placement
  - clue numbering from placed entries
- If AI candidates fail, the app derives candidates from article text.
- Final fallback is a static crossword.
- Timeout guards ensure crossword generation always resolves (no indefinite puzzle spinner).

### 5) 3D flipbook newspaper UI
- Pages are rendered as front/back sheet faces with 3D transforms.
- Includes pagination, flip animations, and z-index transition control.
- Bottom-left zoom controls allow users to resize the newspaper between 70% and 140%,
  with centered scaling and one-click reset to 100%.
- Personalized stories are visually labeled in article headers and Top Stories listing.

### 6) Overflow-safe page layout
- Top Stories page uses compact two-column layout + automatic fit scaling.
- Article pages use adaptive compact mode, balanced two-column text flow for long summaries,
  and dynamic scaling for very long stories.
- Content is fitted to the page instead of relying on scrolling.
- Cover metadata row spacing is adjusted for better readability.

### 7) Live voice companion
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
│   ├── EditionSetup.tsx
│   ├── Newspaper.tsx
│   ├── CrosswordPage.tsx
│   └── LiveCompanion.tsx
└── services/
    ├── gemini.ts
    ├── preferences.ts
    └── liveClient.ts
```

## Runtime Flow

1. App opens edition setup and loads saved preferences from localStorage.
2. User confirms/edits place, topics, and preferred language.
3. App fetches 5 global stories + optional personalized stories.
4. News is rendered immediately.
5. Crossword is generated in the background and rendered when ready.
6. Article images are loaded in the background with request deduping.
7. User can select text in article pages; selected text is stored as conversation focus.
8. Live companion streams mic audio and receives model audio, with selected-text focus injected per speech turn.
9. User can zoom newspaper size using bottom-left `- / % / +` controls without affecting companion positioning.

## Reliability Guards

- Initial news fetch has a timeout + retry path in the UI.
- Crossword generation has request-level timeout guards and deterministic local fallback logic.
- Shared promises and run-id checks prevent stale async responses from overwriting active state.
- News/crossword/image request caches are keyed by active edition preferences to avoid stale mixing between different personalized runs.

## Planned (Not Yet Implemented)

- **Daily comic strip continuity page**
  - A recurring character/storyline that evolves across editions.
  - Prior strip context will be persisted and fed into generation for continuity.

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
