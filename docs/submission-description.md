# DraftRoom — Devpost submission text

> Paste-ready copy for the Devpost form. Category: **② LoL — macro scouting / draft management**.

## Inspiration

A fearless best-of-5 turns the champion pool into a budget that gets spent. Coaches I talked to
run that budget on a spreadsheet, a whiteboard and memory — and the two questions that decide
games 4 and 5 ("what is still legal, per role?" and "what does this opponent ban after game 2?")
are the ones a spreadsheet answers worst. The hackathon brief listed "modular draft organizer
supporting fearless draft rules" as a blueprint, so we built exactly that, for the moment the
clock is actually running.

## What it does

DraftRoom is a single-screen draft board for a best-of series.

- **20-step pro draft order** with ban and pick clocks, side-aware banners and a running pool.
- **Fearless rule engine.** Champions spent in earlier games are locked for the rest of the
  series (picks only, or picks + bans — the official rule and a stricter house rule). The board
  shows how much of the roster is left, per role, before every pick.
- **Explainable suggestions.** Six champions for the current step, each with the reasons that
  produced its score: which role hole it fills, which ally it combos with, which enemy pick it
  answers, and whether the opponent habitually bans or picks it.
- **Scouting report from a spreadsheet.** Paste six scrims as CSV (or import a DraftRoom JSON)
  and get ban/pick priority, role mix, first bans, and a generated shift sentence: *"From game 3
  the ban share of Kaelith rose 0% → 20% (+20pp)."* Imported tendencies feed the suggestions.
- **Share and export.** The whole series is compressed into the URL hash — the link *is* the
  board, with no server and no account. Any game exports to PNG, drawn with Canvas 2D.
- **Offline first.** Everything persists to localStorage; the board keeps working when the venue
  Wi-Fi does not.

## How we built it

The project is deliberately split into a **pure domain layer and a thin React shell**.

`src/domain/` contains the rules as plain functions over plain data: the draft order, the
fearless lock resolution, the state machine (select / undo / reset / settings), the ranking
model, the CSV/JSON ingestion, the URL codec, the clock and persistence. None of it imports
React or touches the DOM, which is what let us write 92 unit tests that walk complete
best-of-5 series, tamper with share links, exhaust the champion pool and switch the fearless
mode mid-series.

The UI is React + TypeScript + Vite with hand-written CSS (no UI kit), and the PNG export is a
Canvas 2D renderer so the whole app stays dependency-light: React, React DOM and a build tool —
that is the entire runtime.

## Challenges we ran into

**Modelling fearless without lying to the coach.** The naive rule ("remove picks from earlier
games") breaks when a coach switches mode mid-series, imports an old board, or drafts a 5th game
where the pool is thinner than the plan. We made the rule one function — `lockedChampions(games,
beforeGame, mode)` — and made everything else read it: the grid, the recommendations, the pool
meter, the exports. Changing the mode never rewrites a draft; it *audits* it and reports the
conflicts.

**Recommending without pretending.** A win-rate oracle we do not have would be a lie in a
submission. Instead each champion carries tags and two small hand-written tables (ally synergy,
counters), and every weight that fires emits a sentence. A coach can throw out the reasoning
instead of trusting a number — which is the only honest version of this feature without data.

**Keeping the whole board on one screen.** A draft board that scrolls is a draft board that
loses a fight with the clock. We rebuilt the layout around a fixed viewport with an internally
scrolling champion dock and suggestion list, and verified it at 1600×1000, 1279×900 and on a
narrow viewport.

**A roster that is ours.** Riot's policy asks for original names, artwork and assets. We wrote a
72-champion original roster and generate every sigil from the champion id (hue + mark +
initials) — no image files, no third-party art, and the roster is a JSON file a team can swap
for its own licensed data.

## Accomplishments we are proud of

- A fearless engine you can *verify*: the tests walk five games, assert 50 unique picks, and
  prove the demo roster is exactly large enough for game 5 to stay draftable.
- Suggestions that explain themselves, down to the tag pair ("engage beats poke").
- A share link that is the database — a finished series travels in ~1.5 KB of URL, opening on
  any device with no account.
- 92 passing tests, zero runtime dependencies beyond React, and a 67 KB gzipped bundle.

## What we learned

Constraints make a better tool. Because we refused a backend, we had to design a compact,
validated URL format; because we refused a win-rate API, we had to make the reasoning legible.
Both made the product more honest and the code easier to test. And the fearless rule turned out
to be a gift for a hackathon: it is a *provable* rule, so the demo can show a number — the pool —
that visibly changes between game 1 and game 5.

## What's next

Learn the synergy/counter tables from real draft outcomes (GRID, or a team's own scrim
database) instead of hand-written weights; add per-player comfort data; and a live-share relay
on top of the serverless link for staff who want to follow the board in real time.

## Built with

TypeScript · React · Vite · Vitest · Canvas 2D · WebStorm / JetBrains tooling · CSS (hand-written)
