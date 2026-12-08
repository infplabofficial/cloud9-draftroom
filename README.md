# DraftRoom — a fearless-draft board for League of Legends best-of series

**Cloud9 × JetBrains: Sky's The Limit 2026 · Category ② — LoL draft management**

DraftRoom is the board a coach actually needs when a series is played under the **fearless**
rule: a champion picked in game 1 is gone for the rest of the series, so by game 4 and 5 both
teams are drafting from a shrinking pool. Spreadsheets cannot express that. DraftRoom can:

- **a 20-step pro draft order** with the clock (5 bans and 5 picks per side, ban 30 s / pick 30 s, both configurable),
- **a fearless rule engine** that removes every champion spent in earlier games and shows the real pool left, per role,
- **explainable pick/ban suggestions** — every suggestion carries the reason it was suggested (role hole, ally synergy, counter, opponent habit),
- **an opponent scouting report** built from a pasted CSV/JSON of scrims: ban/pick priority and the "from game 3 they started banning X" shift,
- **sharing and export** — the entire series is encoded into the URL (no server), and any game exports to PNG,
- **offline first** — everything is stored in the browser, so it works on venue Wi-Fi that does not.

![DraftRoom mid-draft](docs/screenshots/02-mid-draft.png)

---

## Why it exists

In a fearless best-of-5, the champion pool is a resource that gets spent. Coaches track it in a
spreadsheet plus a whiteboard, and the three questions that decide a game 5 are the ones a
spreadsheet answers worst:

1. *Which champions are still legal, per role?* (Nothing worse than planning a bot lane that was
   already spent in game 2.)
2. *What does the opponent actually ban and pick, and how did that change after game 2?*
3. *What do we take right now, and why?*

DraftRoom answers all three on one screen, with a clock running.

---

## Feature tour

| Area | What it does |
|---|---|
| **Draft board** | Blue/red panels with five role-labelled pick slots and five ban slots. The legal 20-step competitive order drives everything; the banner always names the side and phase on the clock. |
| **Clock** | Ban and pick clocks are separate settings (5–180 s). The ring changes colour at 50% and 20%, can be paused, and takes +15 s. |
| **Fearless pool** | The pool meter shows champions spent in earlier games (striped) and in this game (solid), plus how many are left per role. On game 5 the role numbers are the whole story. |
| **Suggestions** | Six ranked champions for the current step, each with up to three reasons and a score breakdown. Picks weigh role hole › answering the enemy comp › pairing with your own picks › tier › opponent ban habits; bans weigh the opponent's comfort picks › removing an answer to your comp › tier. |
| **Scouting report** | Paste the opponent's scrim CSV (or a DraftRoom JSON export) and get ban/pick priority, role mix, first bans and a generated "from game 3 the ban share of Kaelith rose 0% → 20% (+20pp)" sentence. Imported tendencies feed the suggestion ranking. |
| **Share link** | The full series is compressed to a base64url tuple and put in the URL hash. No account, no database: the link is the board. |
| **PNG export** | The current game (detailed) and the whole series (summary) are drawn with the Canvas 2D API — no `html2canvas`, no external assets. |
| **Persistence** | Every change is written to `localStorage`; a board survives a closed laptop and a dead network. |
| **Keyboard** | `/` search · `P` pause clock · `U` / `Ctrl+Z` undo · `Esc` close panel. |

| Scouting report | PNG export |
|---|---|
| ![Scouting](docs/screenshots/03-scouting.png) | ![Export](docs/screenshots/08-exported-png.png) |

---

## The fearless rule, exactly

The draft order is data, not if-statements (`src/domain/order.ts`):

```
bans   B R B R B R          (3 each)
picks  B R R B B R          (3 each, blue first pick)
bans   R B R B              (2 each)
picks  R B B R              (2 each, red first pick of phase 2)
```

20 steps, 10 bans and 10 picks, 5 of each per side.

`lockedChampions(games, beforeGame, mode)` answers one question — *which champions are already
spent before this game?* — and the whole app reads that one answer:

| Mode | Locked across games |
|---|---|
| `pick-only` (official fearless rule, default) | picks |
| `pick-and-ban` (stricter house rule) | picks **and** bans |
| `off` | nothing (classic draft) |

A champion is never selectable twice inside one game, whatever the mode. Because the rule is a
plain function over plain data, the test suite can walk a complete best-of-5 and assert that 50
picks are unique, and that the 72-champion demo roster is exactly small enough that game 5 is
still draftable.

The board also **audits itself**: changing the fearless mode mid-series does not rewrite the
draft — `findConflicts()` reports the entries that the new rule forbids, and the settings dialog
shows them.

---

## Quick start

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # 92 unit tests, no browser needed
npm run build      # typecheck + production bundle in dist/
npm run preview    # serve the built bundle on :4173
```

Node 20+ (developed and verified on Node 22.14).

### Deploy (static, no server)

| Host | Build command | Output |
|---|---|---|
| Cloudflare Pages | `npm run build` | `dist` |
| Vercel | auto-detected (Vite) | `dist` |
| GitHub Pages | `npm run build` then publish `dist` | `dist` |

`base: './'` in `vite.config.ts` means the same build works at a domain root or in a
sub-directory, with no rebuild. There is no backend, no key and no account: the demo link is the
whole product.

---

## Project layout

```
src/
  domain/            pure TypeScript, no React, no DOM — the part the tests drive
    order.ts         the 20-step draft order
    fearless.ts      cross-game locks, availability, pool statistics
    series.ts        the draft state machine (select / undo / reset / settings)
    recommend.ts     ranked, explainable suggestions
    synergy.ts       ally-synergy and counter tables over champion tags
    tendencies.ts    CSV/JSON scouting ingestion, frequency, game-to-game shift
    share.ts         URL-hash codec + validation of anything from outside
    timer.ts         the draft clock state machine
    storage.ts       localStorage persistence with a safe fallback
    board.ts         role-ordered presentation model used by the PNG and copy summary
  ui/                React components (board, grid, timer, drawer, dialogs)
  export/            Canvas 2D renderers for the game and series PNGs
  data/              roster.json (72 original champions) + demo scrim CSV
  test/              90 Vitest specs
.idea/               WebStorm project: module, code style, run configurations
docs/                submission text, methodology, JetBrains notes, video script
```

**Design rule:** rules live in `src/domain` and are pure; React only renders and dispatches.
That is why the rule engine, the recommendation ranking, the URL codec and the tendency math are
all testable without a browser, and why the UI cannot get out of sync with the rules.

---

## Tests

`npm test` → **92 tests in 10 files**. The interesting ones:

| Spec | What it pins down |
|---|---|
| `order.test.ts` | the exact 20-step sequence, 5 bans + 5 picks per side, blue first pick, red first pick of phase 2 |
| `fearless.test.ts` | picks-only vs picks-and-bans vs off, earliest game that spent a champion, same-game duplicates, per-role pool, a full 5-game series with 50 unique picks |
| `series.test.ts` | step advancement, auto-advance with a fearless-aware notice, undo across the game boundary, resets, settings clamps, and rule-conflict reporting instead of silent rewriting |
| `recommend.test.ts` | role hole is weighted first, a flex champ cannot steal a slot from a mono-role pick (full-matching assignment), enemy counters are explained, fearless-locked champions never appear, opponent comfort picks dominate ban suggestions |
| `tendencies.test.ts` | CSV parsing (comments, quoted commas, bad rows), top-N frequencies, the +33 pp / −33 pp game-3 shift, generated sentences, JSON round-trip |
| `share.test.ts` | round-trip, Korean team names, tampered/oversized payloads, schema validation and clamping |
| `timer.test.ts` | countdown, pause/resume freeze, expiry, +15 s, colour thresholds |
| `storage.test.ts` | save/load, corrupted data, quota errors and disabled storage |
| `board.test.ts` | role-ordered slots for the PNG/copy summary |
| `roster.test.ts` | data integrity: unique ids, 14+ primary champions per role, known tags only |

---

## Recommendation model (and its honesty)

DraftRoom does **not** ship a win-rate oracle. Each champion carries a handful of tags
(`engage`, `peel`, `hypercarry`, `splitpush`, …) and two small hand-written tables describe how
tags combine — one for ally synergy, one for counters. A suggestion is the weighted sum of:

```
pick:  role fit × 3.2 + best ally pair × 1.25 + best enemy answer × 1.45 + tier + opponent ban rate
ban:   tier + answer-to-our-comp × 1.5 + opponent pick rate × 6 + flex bonus
```

Every term that fires also produces a sentence ("Fills the empty JGL slot", "Answers Cyrin:
engage beats poke", "Opponent picks this in 40% of games"), so a coach can reject the reasoning,
not just the number. The model is deliberately transparent and small enough to audit in one
sitting; the roadmap item is to learn the tables from real draft data (see
[`docs/METHODOLOGY.md`](docs/METHODOLOGY.md)).

---

## Data and Riot IP policy

The submitted roster (`src/data/roster.json`) is **original content written for this project**:
72 invented champion names with roles, tags, tiers and damage type, plus procedurally generated
sigils (hue + mark + initials derived from the id). No League of Legends artwork, splash art,
icon, audio or champion asset is included, and no asset is reproduced.

The roster is data, not code: replace the JSON and the board runs on any champion set a team is
licensed to use. The fearless engine, the draft order and the scouting math are independent of
which champions exist.

The demo scrim CSV (`src/data/demo-scrim-history.csv`) is synthetic — six games of fictional
teams, generated to show the shift report.

---

## JetBrains tooling

The repository ships its WebStorm configuration (`.idea/`) so the project opens as a configured
JavaScript/TypeScript workspace: module + excluded folders, 2-space code style, and run
configurations for **dev**, **test**, **build** and **typecheck**. See
[`docs/JETBRAINS-TOOLS.md`](docs/JETBRAINS-TOOLS.md) for what was used for what, and
[`docs/AI_WORKFLOW_STORY.md`](docs/AI_WORKFLOW_STORY.md) for the AI-assisted workflow story
(bonus entry).

---

## Roadmap

- Learn the synergy/counter weights from real draft outcomes (GRID or a team's own scrim DB)
  instead of hand-written tables.
- Per-player comfort data, so a suggestion can be "best for *this* mid laner".
- A live-share mode (an optional WebSocket relay) layered on top of the serverless link.
- Import straight from the GRID starter format once a team has API access; the adapter seam is
  `parseHistoryJson` + `HistoryRecord`.

---

## License

MIT — see [LICENSE](LICENSE). The roster and sigils are original work released under the same
license.
