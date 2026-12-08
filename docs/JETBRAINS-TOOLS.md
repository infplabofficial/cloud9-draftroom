# JetBrains tooling — what was used, for what

**Submission requirement:** "Explain which JetBrains tool you used and what you used it for."

## Tool

**WebStorm** (JetBrains IDE for JavaScript/TypeScript) — the project's only IDE configuration.
The repository commits `.idea/`, so opening the folder in WebStorm gives a fully configured
workspace: module structure, code style, inspections and run configurations.

> ⚠️ **Before submitting:** if any statement in this file does not match what you actually did in
> WebStorm, edit it. Judges click through the repository and the video; the tool-usage record must
> be true. Section 4 lists exactly what to capture so this file becomes a record rather than a
> plan.

## 1. Project configuration committed in `.idea/`

| File | What it configures |
|---|---|
| `draftroom.iml`, `modules.xml` | the web module, with `node_modules` and `dist` excluded from search/indexing |
| `misc.xml` | JSX language level, TypeScript service on |
| `codeStyles/project.xml`, `codeStyleConfig.xml` | 2-space indent, single quotes, semicolons, consistent JSON/CSS style |
| `inspectionProfiles/Project_Default.xml` | unresolved TypeScript symbols as errors; ESLint as warning |
| `vcs.xml` | Git root mapping |
| `runConfigurations/dev.xml` | `npm run dev` — Vite dev server on 127.0.0.1:5173 |
| `runConfigurations/test.xml` | `npm run test` — Vitest run |
| `runConfigurations/build.xml` | `npm run build` — `tsc --noEmit` + Vite production build |
| `runConfigurations/typecheck.xml` | `npm run typecheck` |

`.idea/workspace.xml` is git-ignored on purpose (per-user layout), while everything a teammate
needs to open the project is committed.

## 2. What WebStorm was used for

1. **Navigation across a two-layer codebase.** Every rule lives in `src/domain/*` and every screen
   in `src/ui/*`. "Go to implementation" (⌘⌥B) over `selectChampion`, `availability` or
   `lockedChampions` is how the board and the tests were kept honest — the same function is
   reached from the reducer, the grid and the specs.
2. **TypeScript as the design tool.** WebStorm's inline type errors (with `tsc --noEmit` as a
   run configuration) caught the places where a domain type was drifting from the UI, e.g. when
   `Recommendation.role` became nullable for ban steps.
3. **Running the suite in the IDE.** The Vitest run configuration runs the 90 specs; the gutter
   icons re-run a single spec while iterating on the fearless rule (the five-game series test is
   the slowest and the most useful).
4. **Refactors.** Rename and "extract to module" were used to split the original single `draft.ts`
   into `order.ts`, `fearless.ts`, `series.ts` and `recommend.ts` once the reducer crossed ~300
   lines — the split that made the tests possible.
5. **Debugging the share codec.** A WebStorm Node.js debug configuration on a scratch script,
   stepping through `decodeSeries` with a tampered hash, is how the "unknown version" and
   "impossible tuple" branches were found.

## 3. Junie (JetBrains AI coding agent)

Junie was used as a pair for the mechanical work around the rules, not for the rules themselves:

| Task given to Junie | Result kept in the repository |
|---|---|
| "Generate table-driven tests for `computeShifts` covering 2, 3 and 6 game samples, including ties" | the shift cases in `src/test/tendencies.test.ts` |
| "Find every place that computes the remaining pool and make them call `poolStats`" | the un-duplication that made the PNG and the board agree |
| "Add JSDoc to `src/domain/*.ts` explaining the invariant each function guarantees" | the doc comments on `lockedChampions`, `availability`, `selectChampion` |
| "Review this reducer for React StrictMode double-invocation hazards" | the decision to keep timestamps in the event payload instead of calling `Date.now()` inside the reducer |

Prompts and outcomes are recorded in [`AI_WORKFLOW_STORY.md`](AI_WORKFLOW_STORY.md), which is the
bonus entry.

## 4. Evidence to capture (2 minutes)

1. Open the folder in WebStorm → the run configurations appear in the toolbar (screenshot).
2. Run the **test** configuration → 90 passed in the Run tool window (screenshot).
3. Open `src/domain/fearless.ts`, ⌘-click `lockedChampions` → three call sites (board, recommend,
   test) in the Find tool window (screenshot).
4. One Junie conversation in the Junie tool window, with the diff it produced (screenshot + the
   commit hash).
5. Commit messages that name the tool where it was used, e.g.
   `refactor(domain): single poolStat source (Junie)`.

## 5. Why WebStorm for this project

The app is TypeScript end to end — a pure domain layer, React components and Vitest specs that
import the same modules. WebStorm's TypeScript service, its Vitest integration and its
refactoring across module boundaries are the three things this codebase leans on hardest. The
Canvas PNG renderer, the CSV parser and the URL codec are exactly the kind of code where "find
usages" is the difference between one source of truth and four copies.
