# Node.js Backend Mastery – 45 Day Roadmap

Build a static React + TypeScript application with Vite, Tailwind CSS, React Router and Lucide React. The learner already knows frontend development; the course teaches backend development, but the **platform itself has no server, accounts or executable code sandbox**. Bundle curriculum as typed data; keep personal state in the browser. The four architecture files are starter contracts, not a runnable application.

## Source layout

`types/index.ts`, `data/curriculum/index.ts` and `data/progress/schema.ts` exist now. The other paths below are implementation targets, not imports the skeleton depends on.

```text
src/
  main.tsx                          bootstrap stylesheet, theme, router and providers
  app/{router,AppShell}.tsx          route tree, shell layout and outlet
  pages/                            DashboardPage, RoadmapPage, ModulePage, LessonPage,
                                    QuizPage, InterviewPage, ProgressPage, SearchPage, NotFoundPage
  components/
    shell/                          Sidebar, MobileNav, Header, SearchTrigger, ThemeToggle
    curriculum/                     LessonRow, ModuleCard, DifficultyBadge
    lesson/                         LessonHeader, SectionRenderer, CodeBlock, ExerciseReveal,
                                    NoteEditor, BookmarkButton, CompletionButton, LessonPager
    dashboard/                      ProgressSummary, WeeklyActivity, ContinueCard, UpcomingLessons
    quiz/                           QuizForm, QuizResult
    interview/                      TopicFilter, QuestionDisclosure
    ui/                             button/link styles, progress bar, empty state, disclosures
  data/
    curriculum/
      index.ts                      module metadata, 45-lesson manifest, quiz catalogue
      <module-id>/day-NN.ts         future lesson body (one day per file)
      <module-id>/quiz.ts           future authored quiz (one per module)
    progress/schema.ts              storage key, persisted types, default-state factory
  features/
    curriculum/selectors.ts         lookup, ordering, neighbors, search and topic index
    progress/{storage,reducer,selectors}.ts
    progress/ProgressProvider.tsx   one hydration boundary, commands and subscriptions
  styles/theme.css                  Tailwind entry, semantic variables, base and focus styles
  types/index.ts                    curriculum contracts shared by authors and UI
```

Dependency direction: pages → components/features → data/types. Curriculum and progress schema have no React, router, storage or DOM imports. No page keeps its own copy of completion state.

## Routes and navigation

Use `BrowserRouter` (or `createBrowserRouter`) with one persistent `AppShell`. Configure the static host to serve `index.html` for SPA navigation so direct links and refreshes work.

- `/` → replace with `/dashboard`; `/dashboard` → `DashboardPage`.
- `/roadmap` → `RoadmapPage`; group all 45 day links under their five modules, in numeric order.
- `/modules/:moduleId` → `ModulePage`; show module description, day range, completion, lessons and quiz entry.
- `/lessons/:slug` → `LessonPage`; stable, global slug links remain valid regardless of navigation origin.
- `/modules/:moduleId/quiz` → `QuizPage`; resolve the single quiz for that module.
- `/interview?topic=<topic>` → `InterviewPage`; omitted topic means all. Categories come from `InterviewTopic`.
- `/progress?tab=overview|bookmarks|notes|quizzes` → `ProgressPage`; default `overview`.
- `/search?q=<text>` → `SearchPage`; header search submits here. Start with case-insensitive matches on lesson titles, module titles, day number and objectives; return lesson links in day order. Blank query shows instructions.
- Unknown path, module ID or lesson slug → `NotFoundPage` with link to roadmap. Invalid optional tab/topic → default view.

Sidebar order and destinations: **Dashboard**, **45-Day Roadmap**, then the five module links (**Node.js Fundamentals**, **Express/NestJS**, **PostgreSQL**, **Production Concepts**, **Final Project**) generated from `modules`, then **Interview Questions** and **My Progress**. On a lesson, highlight its owning module. Prev/next use global day order, including 7→8, 17→18, 25→26 and 35→36; omit previous on day 1 and next on day 45. Finishing the final day links to My Progress.

## Curriculum contracts and authoring

The TypeScript definitions live in [`src/types/index.ts`](./src/types/index.ts). Import them instead of creating parallel page-specific models:

```ts
import type {
  Module, Lesson, LessonMeta, LessonContent, Section, SectionBlock, CodeExample,
  Exercise, InterviewQuestion, Quiz, QuizQuestion,
} from './types'; // from src/
```

- `Module` owns its stable `id`, title, sidebar label, description and inclusive day range. Membership is on `Lesson.moduleId`, not a second list of IDs.
- `Lesson` extends `LessonMeta` (ID, day, module ID, slug, title, minutes, difficulty) and `LessonContent` (objectives, sections, exercises, common mistakes, interview questions). `contentStatus` distinguishes an outline from a published lesson.
- `Section` is a titled, anchored sequence of `SectionBlock`s: `paragraph`, `list`, `code`, or `diagram`. A code block embeds a `CodeExample` with title, language, code and expected output. A diagram block is structured data (`flow`, `layers`, `compare`, `sequence`, or `graph`) rendered by `Diagram`. Each published section gets one diagram, prepended from `src/data/curriculum/diagrams/` when the catalogue is joined. Interleave explanation and examples in teaching order.
- `Exercise` holds an ID, prompt and initially hidden solution (explanation plus optional worked example). Common mistakes pair a mistake with its correction.
- `InterviewQuestion` holds a global ID, one topic, a question and an answer. Interview prep groups these same objects by topic and links back to their owning lesson. Support Node runtime, HTTP/APIs, Express/NestJS, SQL/data, production and system design.
- `Quiz` has an ID, owning module, title, version and ordered `QuizQuestion`s. Each question has a prompt, uniquely identified choices, exactly one correct choice ID and an explanation.

The [starter catalogue](./src/data/curriculum/index.ts) exports `modules`, `lessons` and `quizzes`. There are 7 + 10 + 8 + 10 + 10 lessons. Module 5 is one cumulative HR Management System, broken into ten separate deliverables and ten distinct routes.

**Author workflow**

1. Keep day, ID, slug, estimate and difficulty in the manifest. `day-01`…`day-45` are permanent storage identities; slugs are unique lowercase kebab-case URL segments. Titles may change without resetting progress. If a released slug must change, keep a redirect from the old URL.
2. Export a body `satisfies LessonContent` from `src/data/curriculum/<module-id>/day-NN.ts`. Use plain text blocks and multiline strings for code; no Markdown parser, JSX or raw HTML is required. Render text with normal React escaping; display code and output as text, never execute either.
3. When the first body arrives, retain the current `outline(...)` rows as an internal manifest. Import authored bodies into a `Partial<Record<LessonId, LessonContent>>`; construct exported `lessons` by joining each row to its body and setting `contentStatus: 'published'` only when that body is ready. Missing body → original outline. Consumers continue importing `lessons`; they never import individual day files.
4. A published lesson includes objectives, detailed sections, a code example with expected output, an exercise with a solution, a mistake/correction and interview Q&A. Use stable IDs such as `day-04-q1`; give section anchors unique IDs within a lesson. Show “Content planned” once for outlines; do not present empty accordions as finished instruction.
5. Add a module's authored `Quiz` in its `quiz.ts`, replace its empty catalogue entry, and keep `id = quiz-${moduleId}`. Show a planned state for zero questions. Require every question to be answered before grading. Score by choice ID, not text or array index. Increment quiz version when answers/questions change; do not rescore history with the new key.

## LocalStorage and progress

[`src/data/progress/schema.ts`](./src/data/progress/schema.ts) is the authoritative JSON shape. Use one key: `node-backend-mastery:learner`. One local profile per browser origin; no network, authentication or cross-device sync. Save an entire versioned document in one write so a completion and its activity date cannot be partially committed.

- `schemaVersion: 1`; `completedLessons` maps lesson ID → completion instant. Missing means incomplete. Bookmark IDs are unique. Notes map lesson ID → `{ text, updatedAt }`; saving a blank note deletes it. Neither bookmarking nor taking notes marks a lesson complete.
- `activityDates` stores sorted, unique local calendar dates (`YYYY-MM-DD`). Record one when marking an incomplete lesson complete or submitting a nonempty quiz. Undo removes completion but not historical activity. Duplicate completions/submissions are no-ops; never extend a streak merely by loading the app.
- `quizAttempts` stores one snapshot per submission: unique attempt ID, quiz ID/version, UTC submission instant, correct count and total. Latest = newest submitted; best = highest `correct / total`, latest breaks ties. Compare scores within the same quiz version; label older versions as history. Never divide by zero.
- `lastVisitedLessonId` is nullable. Preferences default to dark and expanded desktop navigation. Mobile drawer visibility and open disclosures are transient. All persisted collections start empty; `createDefaultState()` returns fresh collections.
- `storage.ts` alone handles serialization, decoding and browser errors. Validate parsed values at runtime, including IDs, date strings, theme and `0 ≤ correct ≤ total`, `total > 0`. Missing fields in a known version get defaults. Handle malformed JSON without crashing; leave the stored value untouched on initial read. Migrate known older shapes before use; for an unsupported newer version, run in memory without overwriting it. If storage is unavailable or full, keep the current session usable and show that changes are not saved.
- `ProgressProvider` owns commands (visit, set completion, toggle bookmark, save note, submit attempt, set preferences). Set completion to a requested boolean; use stable attempt IDs to avoid double-submit. The note editor holds draft text and commits on explicit Save. Listen for `storage` changes from other tabs; last successful write wins in v1. Do not write during hydration.

**Dashboard selectors** (pure functions of catalogue, state and a supplied local “today”):

- Count only IDs in the current catalogue. Completed = matching completions; remaining = 45 − completed; percent = `Math.round(100 * completed / lessons.length)`. Current day = earliest incomplete day, even for out-of-order learning; if none, show “Roadmap complete”.
- Continue learning → last visited if still incomplete, else earliest incomplete. Upcoming → next three incomplete lessons in day order, excluding the continue target. Fully complete → show review/progress link, no phantom day 46.
- Streak = consecutive active local calendar days ending today, or yesterday if not yet active today; otherwise zero. Evaluate neighboring **calendar dates**, not 24-hour intervals, to handle DST. Format local event dates from local year/month/day, not sliced UTC timestamps.
- Weekly progress = seven activity markers (today and six prior local dates) and “N of 7 days active”. Derive from the same history so revisiting a lesson or toggling a bookmark cannot inflate the chart. Module completion uses only that module's lessons; quiz results are separate from lesson completion.

## Component ownership and interactions

- **AppShell** renders landmarks, navigation, header search, theme toggle, main outlet and skip link. Desktop sidebar collapses to labeled Lucide icons with tooltips; small screens use a dismissible drawer. Keep navigation keyboard-accessible and restore focus to the trigger on close.
- **DashboardPage** composes summary counts, current day/streak, weekly activity, continue link and upcoming lessons. **RoadmapPage/ModulePage** share lesson rows, never duplicate the curriculum.
- **LessonPage** resolves slug once and passes the lesson to header (title, estimate, difficulty, objectives), sections (narrative, code, output), exercise disclosures, mistakes and interview disclosures. It binds bookmark, note and completion controls to the provider and gets adjacent lessons from selectors. Reset transient reveals when the lesson ID changes; key note drafts by lesson ID.
- **QuizPage** owns in-flight choices, submitted/review state and retry. Submit once per attempt; retry starts a new attempt. **InterviewPage** owns URL-driven topic filtering and per-question reveal. **ProgressPage** owns progress review, saved lessons, notes and versioned quiz results.
- Shared primitives manage accessible details/summary or buttons with `aria-expanded`, named icon buttons, visible keyboard focus and textual status alongside color. Use native links for navigation. Search and all pages work solely with bundled data.

## Visual system

Use VS Code's quiet editor surfaces, Linear's compact hierarchy and Raycast's keyboard-friendly controls. Graphite neutrals, a single teal action accent and amber for cautions; no purple gradients, glass panels or decorative dashboard charts. Add `data-theme` to `<html>`. Default styles are dark even before JS runs; apply a previously saved light preference before rendering React.

```css
:root, [data-theme="dark"] {
  color-scheme: dark;
  --bg: #101417; --panel: #181e22; --raised: #20292e; --border: #37444b;
  --text: #edf2f4; --muted: #a7b3ba; --accent: #60d4c3; --on-accent: #092522;
  --success: #82ce96; --warning: #edbe75; --danger: #f39494;
  --code-bg: #0c1012; --focus: #8de5d9;
}
[data-theme="light"] {
  color-scheme: light;
  --bg: #f6f8f8; --panel: #ffffff; --raised: #edf2f2; --border: #c9d3d5;
  --text: #19262a; --muted: #4c6066; --accent: #106b61; --on-accent: #ffffff;
  --success: #25643a; --warning: #815008; --danger: #a63232;
  --code-bg: #eef3f3; --focus: #086c69;
}
:root {
  --font-ui: system-ui, sans-serif;
  --font-code: ui-monospace, Consolas, monospace;
  --space: 0.25rem; --radius: 0.5rem; --reading-width: 72ch;
  --sidebar-width: 16rem; --rail-width: 4rem;
}
```

Map Tailwind color utilities to the semantic variables once in `theme.css` (e.g. Tailwind v4 `@theme inline { --color-panel: var(--panel); }`). Components use `bg-panel` or `text-muted`, not hard-coded dark colors. Use the spacing scale in multiples of four pixels; keep lesson prose at reading width and long code horizontally scrollable. Accent indicates action/selection; status badges also include text. Respect reduced motion.

## Implementation sequence

1. **Sonnet: website shell.** Add Vite/React/TS, Tailwind, React Router and Lucide around these files. Build all route destinations, seeded module/day navigation, responsive AppShell, dark/light tokens and empty states. Wire only the minimal preference adapter needed for theme/sidebar persistence. Acceptance: a hard refresh on a lesson URL works on the configured host; module links, mobile navigation, theme persistence and day 7→8 work without authored content.
2. **Sonnet: learning experience and state.** Build storage validation, provider/selectors, dashboard and lesson renderer; then notes, bookmarks, search, interview filtering, quizzes and progress review. Use a small test fixture for a published lesson/quiz rather than overwriting skeleton rows with demo prose. Verify out-of-order completion, undo/reload, local midnight/DST, quiz retry, empty/all-complete dashboards, corrupted storage and keyboard navigation.
3. **Sonnet: author one module at a time.** Deliver the day files plus module quiz; reuse the shared renderer. Keep all 45 routes live during rollout. The project days build the HR API as course material, not as the platform's backend.
4. **Review and release.** Review lessons for Node/SQL accuracy, expected outputs and exercise solutions. Add catalogue tests for unique IDs/slugs, day sequence 1–45, exact module bounds, positive estimates, published-content completeness and valid quiz answer references. Verify small screens, both themes, accessibility and static-host deep links before release.
