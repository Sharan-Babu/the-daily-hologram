# The Daily Hologram

"News from the Future, Today"

The Daily Hologram is a 3D newspaper-style React app that generates each edition with Gemini:
- 5 mandatory global discovery stories (grounded with Google Search)
- Optional personalized add-on stories based on user inputs
- A continuity comic strip page with persistent character memory
- AI-generated editorial images
- A daily mini crossword
- A live voice companion for discussing current stories

## What Is Implemented

### 1) Pre-generation edition setup
- The app opens with an edition setup screen before generation starts.
- User can provide:
  - Place of interest
  - Topics of interest
  - Preferred language
  - Learning goal (single goal used for comic lesson direction)
  - Comic character name
  - Comic character animal type
  - Comic character design brief
- Setup includes a **Generate Character Image** action:
  - Generates a reference design image for the comic character.
  - Saves that image in browser localStorage for future consistency.
- Setup UI uses a newspaper-style “edition workshop” panel that matches the app’s visual language.
- Comic character setup is in a collapsible section to reduce visual clutter.
- The comic section includes compact continuity-memory controls:
  - View recent summaries
  - Edit summary text
  - Delete summaries
- Character defaults are auto-applied when fields are left empty:
  - Name: `Milo`
  - Animal: `Otter`
  - Design brief: `Curious newspaper detective with a satchel and warm smile.`
- Optional default otter image file path:
  - `/Users/sharanbabu/Desktop/the-daily-hologram/public/commic_otter.png`
- Users can edit settings anytime using the in-app **Edition Settings** button and regenerate.

### 2) AI news edition generation (global + personalized)
- Always fetches 5 diverse global stories first (discovery-first philosophy preserved).
- Adds up to 2 personalized stories as optional pages:
  - 1 place-based story
  - 1 topic-based story
- Uses structured JSON output for stable rendering.
- Initial loading is unblocked as soon as news is ready (crossword/comic are non-blocking).

### 3) Continuity comic strip generation (new)
- Dedicated daily comic strip page is generated every edition.
- Two-step pipeline:
  1. **Text script generation** with Gemini Flash model (no web search tools)
     - Generates title, concept, recap, panel script, and continuity summary.
     - Uses the setup `learning goal` as the only content-driving target for the episode.
     - Uses past local summaries to maintain ongoing storyline.
     - Explicitly recaps the latest prior episode for continuity.
  2. **Comic image generation** with Gemini Pro Image model
     - Uses the stored character design image as reference input when available.
     - Generates a 4-panel comic-style visual with character consistency focus and embedded comic text content.
- A per-character summary history is persisted in browser storage and appended after each successful run.
- If comic generation fails, a deterministic fallback comic is rendered so the page never blocks indefinitely.

### 4) AI image generation for articles
- Generates one newspaper-style image per story.
- Uses 16:9 output framing for article-page fit and visual consistency.
- Images are loaded lazily after text appears.
- Image requests are deduped to avoid duplicate dev-mode calls.

### 5) Crossword generation (latest architecture)
- Gemini is used only to generate standalone `answer + clue` vocabulary candidates.
- The crossword grid construction is done locally in TypeScript:
  - adaptive square grid (larger when vocabulary requires it)
  - intersection-first placement
  - clue numbering from placed entries
- If AI candidates fail, the app uses a curated local vocabulary bank.
- Final fallback is a static crossword.
- Timeout guards ensure crossword generation always resolves (no indefinite puzzle spinner).

### 6) 3D flipbook newspaper UI
- Pages are rendered as front/back sheet faces with 3D transforms.
- Includes pagination, flip animations, and z-index transition control.
- Bottom-left zoom controls allow users to resize the newspaper between 70% and 140%, with centered scaling and one-click reset to 100%.
- Personalized stories are visually labeled in article headers and Top Stories listing.
- Comic strip is included as a dedicated page before the crossword page.
- The index listing labels the comic entry as `{character name}'s Thoughts`.

### 7) Overflow-safe page layout
- Top Stories page uses compact two-column layout + automatic fit scaling.
- Article pages use adaptive compact mode, balanced two-column text flow for long summaries, and dynamic scaling for very long stories.
- Content is fitted to the page instead of relying on scrolling.
- Cover metadata row spacing is adjusted for better readability.

### 8) Live voice companion
- Uses Gemini Live API for real-time audio conversation.
- Session is initialized with current edition article context.
- Google Search tool is enabled in Live config.
- Article text can be selected in-page and is injected as per-turn context during speech, so users can "point to" text and ask follow-up questions naturally.

## Tech Stack

- React 19 + TypeScript
- Vite 6
- Tailwind utility classes (via CDN in `index.html`)
- `@google/genai`

Models currently used:
- News text and crossword entry generation: `gemini-3-flash-preview`
- Comic script text: `gemini-3-flash-preview`
- Article images and character design images: `gemini-2.5-flash-image`
- Comic strip image generation: `gemini-3-pro-image-preview`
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
│   ├── ComicStripPage.tsx
│   ├── CrosswordPage.tsx
│   └── LiveCompanion.tsx
└── services/
    ├── gemini.ts
    ├── preferences.ts
    ├── comicMemory.ts
    └── liveClient.ts
```

## Runtime Flow

1. App opens edition setup and loads saved preferences from localStorage.
2. User confirms/edits place, topics, preferred language, learning goal, and comic character settings.
3. App fetches 5 global stories + optional personalized stories.
4. News is rendered immediately.
5. Crossword is generated in the background and rendered when ready.
6. Continuity comic strip (text + image) is generated in the background and rendered when ready.
7. Article images are loaded in the background with request deduping.
8. Comic continuity summary is appended to browser memory after successful generation.
9. User can select text in article pages; selected text is stored as conversation focus.
10. Live companion streams mic audio and receives model audio, with selected-text focus injected per speech turn.
11. User can zoom newspaper size using bottom-left `- / % / +` controls without affecting companion positioning.

## Reliability Guards

- Initial news fetch has a timeout + retry path in the UI.
- Crossword generation has request-level timeout guards and deterministic local fallback logic.
- Comic generation has deterministic fallback content so the comic page always resolves.
- Shared promises and run-id checks prevent stale async responses from overwriting active state.
- News/crossword/comic/image request caches are keyed by active edition preferences to avoid stale mixing between different personalized runs.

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
- Comic continuity memory is browser-local and tied to the active character profile.
