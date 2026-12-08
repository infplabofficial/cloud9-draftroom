# Methodology — how DraftRoom decides what is legal and what to suggest

*Submission artifact: the methodology write-up required by the Sky's The Limit 2026 rules.*

This document describes the three models behind the board — the fearless rule, the
recommendation ranking, and the opponent tendency report — with their assumptions, how each is
verified, and where each is weak. Everything here maps to a file in `src/domain/` and to a spec
in `src/test/`.

---

## 1. The fearless model

### 1.1 Draft order

A draft is a fixed sequence of 20 steps, 5 bans and 5 picks per side:

| Phase | Steps | Order |
|---|---|---|
| Ban 1 | 6 | B R B R B R |
| Pick 1 | 6 | B R R B B R |
| Ban 2 | 4 | R B R B |
| Pick 2 | 4 | R B B R |

The order is stored as data (`DRAFT_ORDER`) and the current step is always
`DRAFT_ORDER[entries.length]`. Nothing in the app hard-codes "the fourth ban" — if a league uses
a different order, one array changes.

*Verified by:* `order.test.ts` (counts, sequence string, phase boundaries, completion).

### 1.2 Cross-game locking

```
lockedChampions(games, beforeGame, mode) → Map<championId, {gameNumber, kind}>
```

- `pick-only`: every **pick** in a game numbered lower than `beforeGame`.
- `pick-and-ban`: every pick **and** ban in those games.
- `off`: nothing.

Two deliberate choices:

1. **First use wins.** If a champion was picked in game 1 and (illegally) appears again in game 2,
   the lock records game 1 — the badge a coach sees points at the earliest proof.
2. **The function is total, not incremental.** It recomputes from the series every time instead
   of mutating a "spent" set as the draft proceeds. Recomputing is cheap for 100 entries and makes
   undo, game switching, imports and mode changes trivially correct.

Availability is then a single decision (`availability()`), used by the champion grid, the
recommendation engine and the reducer:

```
unknown champion → not in roster
used in this game → "banned/picked in game N" (this is what makes a ban binding for the game)
locked by an earlier game → "fearless lock (game N)"
otherwise → available
```

*Verified by:* `fearless.test.ts` — including a full five-game series where 50 picks are unique,
and a pick-and-ban series that provably exhausts the 72-champion demo roster in game 4 (12 legal
champions for 20 steps). That last test is the reason the shipped roster is 72 and not 48.

### 1.3 The pool number

`poolStats()` reports, for the game on screen: total roster, locked by earlier games, spent in
this game, remaining, and remaining per role. The PNG export prints the same number, computed by
the same function, so the image a coach posts in the team chat cannot disagree with the board.

### 1.4 Mode changes never rewrite history

A coach can switch from `pick-only` to `pick-and-ban` mid-series. The board keeps every entry and
runs `findConflicts()`: any entry that the current rule would have forbidden is listed in the
settings dialog. A tool that silently deleted "illegal" picks would destroy the record it exists
to keep.

*Verified by:* `series.test.ts` ("reports conflicts instead of silently rewriting a draft").

---

## 2. The recommendation model

### 2.1 Inputs

- the acting side and step kind (from the draft order),
- our picks and the enemy picks in this game,
- the roster's tags, tiers and roles,
- optionally, a tendency profile of the opposing team (from the scouting report).

### 2.2 Role coverage

Picks are assigned to roles greedily in pick order: a champion takes its primary role if free,
otherwise its first available secondary role. Open roles are therefore a *deterministic* function
of the picks, not a guess. Role fit is 1.0 for a primary open role, 0.65 for a secondary one, 0.1
when the composition is already full.

### 2.3 Tag tables

Each champion has 2–3 tags from a controlled vocabulary (22 tags). Two hand-written tables
describe how tags interact:

- **Ally synergy** — symmetric, e.g. `engage + followup = 3`, `frontline + hypercarry = 3`,
  `peel + hypercarry = 3`.
- **Counter** — directional, e.g. `disengage → engage = 3`, `tankbuster → frontline = 3`,
  `earlygame → scaling = 2`, `dive → enchanter = 2.5`.

A pair's score is the **maximum** over its tag pairs, not the sum: a coach reads "this is *the*
reason", and two weak overlaps should not outrank one strong, nameable interaction. The pair that
produced the winning score is kept and printed.

### 2.4 Scoring

```
pick:  roleFit × 3.2 + bestAllySynergy × 1.25 + bestEnemyAnswer × 1.45 + (3 − tier) × 0.6 + enemyBanRate × 2.5
ban:   (3 − tier) × 0.9 + answerToOurComp × 1.5 + enemyPickRate × 6 + flexBonus(0.3)
```

The weights encode a coaching priority order, not a statistical fit: **take what you need
(role) → take what answers them → take what fits us → take the strongest champion**. The
tendency term only moves a champion that the opponent demonstrably plays: a 40% pick rate is
worth +2.4, which is real but cannot outrank a fundamental role hole (+3.2).

Only `available` champions are scored; fearless locks and same-game usage are filtered before
ranking, so a suggestion can never be illegal.

*Verified by:* `recommend.test.ts` — role hole dominates, an enemy pick produces a named answer
("Answers Cyrin: engage beats poke"), locked picks never appear, opponent comfort picks top the
ban list, output is sorted and deterministic (ties broken by name).

### 2.5 Known limits

- The tables are **expert priors**, not learned weights. They encode plausible interactions; they
  do not encode this patch's numbers.
- Tier is a coarse 1–3 editorial label, used as a tie-breaker more than as a signal.
- Flex value is approximated by "champion has more than one role", not by pick order context.
- No account of player comfort: the model does not know that your mid laner cannot play the
  suggested pick. (Roadmap.)

Being explicit about this is the point: a coach should trust the *reasoning* and override the
*number*, which is exactly what the reason chips invite.

---

## 3. Opponent tendency report

### 3.1 Ingestion

A CSV with `game, side, team, kind, champion[, role]`. The parser tolerates a BOM, `#` comments,
any column order, quoted fields with commas, and reports a row-level error instead of silently
dropping data. JSON (a DraftRoom export or a `{records: […]}` document) is accepted too, and the
same schema is produced by `historyFromSeries()` for the current board — so a team can build a
scrim database out of boards it already played.

### 3.2 Aggregation

For a chosen team:

- **Ban priority / pick priority** — counts and shares over that team's actions, top 5, ties
  broken by id for determinism.
- **Role mix** — the role column, when the sheet has it.
- **First bans** — the first ban of each game, i.e. the prepared ban, not the reactive one.
- **Shift** — split the games at game 3 (or game 2 with only two games), compute each champion's
  share of that team's bans in each bucket, and report champions whose share moved by ≥ 15
  percentage points. Rising champions sort before falling ones at equal magnitude, because "they
  added a ban" is the actionable direction.

### 3.3 Sentences

The panel prints sentences rather than only bars, e.g.

> *From game 3 the ban share of Kaelith rose 0% → 20% (+20pp).*

This is generated from the same numbers the bars use (`analyzeTeam().sentences`), so the prose and
the chart cannot diverge. The shipped demo sheet (six fictional scrims) is designed to produce a
readable shift; the spec asserts the exact ±33 pp case on a fixture.

### 3.4 Known limits

- Small samples. Six games is a hint, not a distribution; the panel says so when there are fewer
  than three games.
- No opponent-specific conditioning (e.g. "when they are on red side").
- Champion ids must match the roster ids, which is why the demo sheet uses the shipped roster.

---

## 4. State, persistence and sharing

- **One reducer.** Every UI action becomes a domain call; there is no second place where a rule
  can be applied.
- **Undo crosses the game boundary.** After an auto-advance, undo removes the last action of the
  previous game and returns to it — the behaviour a coach expects one second after a misclick.
- **Persistence** is a keyed JSON document validated on load (`sanitizeSeries`). Corrupt or
  foreign data yields a fresh board, never a half-loaded one.
- **Sharing** encodes the series into a compact tuple form (side/kind/with champion id), base64url
  in the URL hash. The decoder validates everything: version, game count, entry count (≤ 20 per
  game), side/kind enums, string lengths, and clamps settings. A 20 MB hash is rejected outright.

*Verified by:* `share.test.ts`, `storage.test.ts`.

---

## 5. What would make this better

1. **Learn the tables.** Replace the hand-written weights with estimates from real draft outcomes
   (win rate conditioned on composition tags), keeping the explanation layer.
2. **Per-player priors.** A suggestion that ignores the player is only half a suggestion.
3. **Live multi-device state.** The URL codec is a snapshot; a relay would make it a stream.
4. **GRID-native import.** The `HistoryRecord` seam is ready; only the field mapping is missing.
