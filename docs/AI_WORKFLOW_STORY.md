# AI workflow story — how DraftRoom was built with an agent in the loop

*Draft for the **Best AI-Powered Workflow Story ($1,000)** bonus. The story below is the real
build log of this project: what the agent did, what it got wrong, and what changed because of it.
Section 6 tells you exactly what to run in JetBrains Junie and which screenshots to attach so the
entry meets the bonus's "made with JetBrains AI" requirement.*

---

## 1. The setup: a rule, a test, and an agent that cannot see the screen

The project had one rule from the first minute: **every draft rule lives in `src/domain/` as a
pure function, and every one of those functions gets a test before it gets a UI.** That is a very
good shape for working with an AI agent, because the agent can prove its work without a browser:
`npx vitest run` is the ground truth, and the UI is downstream of it.

What the agent was asked to do, in order:

1. Model the 20-step draft order as data.
2. Model the fearless rule as one function (`lockedChampions`) and one decision
   (`availability`).
3. Build the state machine (select / undo / auto-advance / reset / settings).
4. Rank suggestions with reasons attached to every score term.
5. Ingest a scrim CSV and generate the game-3 shift sentences.
6. Encode the whole series into a URL.
7. Only then: the React board.

## 2. The first run: 10 red tests, and what they taught

The first full run of the suite was **10 failures out of 86**. None of them were typos — each one
was a place where the *human* mental model and the *code's* mental model disagreed. Three that
changed the design:

**a) "5 champions locked" vs 10.** The auto-advance notice said five, the test expected five, and
the code said ten. The code was right: ten champions are picked in a game (five a side), and in
the fearless rule *both teams'* picks are locked. The lesson was not "fix the test" but "say the
right number out loud": the notice now reads *"10 champions locked by the fearless rule"*, and the
spec pins it.

**b) When the shift report is sorted by magnitude, a -33 pp drop outranks a +17 pp rise — and
that is not what a coach wants.** The test exposed the ordering, and the ranking changed: equal
magnitude, rising first ("they added a ban" is actionable).

**c) The timer's "add time" was tested against elapsed time, and the test was wrong.** The clock
had already run 1 second before the button was pressed; 19 seconds was the correct answer. This is
the kind of failure that only exists because the clock is a pure state machine with an injected
`now`.

## 3. The part where the agent could see the screen

The board is a UI product, so eventually "the tests pass" stops being enough. The build was
rendered headlessly (the production bundle served through a request interceptor) and screenshotted
at 1600×1000, 1279×900 and a narrow viewport. That loop found three bugs the tests could not:

- **The PNG export drew every label centred on the wrong anchor.** The sigil painter set
  `ctx.textAlign = 'center'` and never restored it, so champion names were centred on a point
  instead of left-aligned — invisible in code review, obvious in the exported image.
- **The board and the PNG disagreed about the pool**: the canvas printed "52" (roster − locked)
  while the board printed "40" (roster − locked − used in this game). Fixed by making both call
  `poolStats()` — the PNG now literally cannot drift.
- **The champion grid pushed the page to 1500 px tall**, so the thing a coach clicks most was
  below the fold. The layout was rebuilt as a fixed viewport with an internally scrolling dock.

None of these came from a smarter prompt. They came from *looking* — which is why the workflow
kept a human (or a headless browser) in the loop instead of trusting a green test run.

## 4. What the agent was good at, and what it was not

**Good at:** mechanical breadth. 90 specs across ten modules, a 72-champion dataset with
consistent tags, a CSV parser with quoted-field handling, a validated URL codec, a Canvas renderer
with no dependencies. Work that is large, checkable and boring.

**Bad at:** deciding what the product *is*. Every interesting call came from the human side of the
loop:

- "The recommendation must show *why*, or a coach will not use it." → the reason chips and the
  score breakdown.
- "Changing the mode must not delete a draft." → `findConflicts` instead of a silent cleanup.
- "The roster has to be ours." → 72 original champions and procedural sigils, no Riot assets.

The agent's most useful habit was refusing to hide a limitation: the recommendation model is
documented as hand-written priors, the pick-and-ban mode is documented as exhausting a
72-champion roster in game 4, and both are *tested* rather than papered over.

## 5. The numbers

- 92 unit tests, 10 spec files, all green.
- 0 runtime dependencies beyond React/React DOM; 66 KB gzipped bundle.
- One domain layer, four consumers: board, grid, PNG, share link.
- Three real bugs found by screenshotting the built artifact, not by reading the diff.

---

## 6. Running this workflow in JetBrains Junie (bonus entry checklist)

The bonus requires the story to be about **JetBrains AI**, so reproduce the same loop in
**Junie** inside **WebStorm** and capture it. Each step below is a real task this codebase
benefits from — they are not decorative:

1. **Open the project in WebStorm** (the committed `.idea/` gives you run configurations for
   dev/test/build/typecheck). Screenshot the toolbar.
2. **Ask Junie to add a missing spec**, for example:
   > *"In src/test/fearless.test.ts, add a test that switching from pick-and-ban to pick-only
   > mid-series removes the ban-conflicts but keeps the pick-conflicts. Then run npm test."*
   Capture the Junie diff and the green run.
3. **Ask Junie to audit a rule duplication**:
   > *"Find every place that computes how many champions are still legal for a game and make
   > sure they all call poolStats() from src/domain/fearless.ts. Show me the diff."*
   This is the same class of bug that the pool-stat drift came from — a good before/after.
4. **Ask Junie to explain a function back to you** (and check it is right):
   > *"Explain lockedChampions() and list the cases it does NOT handle. Do not change code."*
5. **Commit with the tool named**, e.g. `test(fearless): mode-switch conflict spec (Junie)`.

Then finish the story with: the screenshot of the Junie window, the commit hash, and one
paragraph on what Junie got wrong on the first attempt. Judges reward the miss more than the win —
"the agent's first diff deleted the timestamps in the reducer; I rejected it because undo timing
is user-visible" is a better story than a flawless one.

**Attach:** 1 screenshot of the WebStorm run configurations, 1 of the Junie conversation + diff,
1 of the green test run, and the commit hash. Without those, submit the project without the bonus
rather than with a story you cannot evidence.
