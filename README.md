# Execute the Emperor

> A deckbuilder about killing the Emperor of Rome — and getting away with it.
> Recruit co-conspirators, learn his weaknesses, set the scene like a
> chessboard, and beat the clock before the plot slips out of your hands.

**Status:** 🌱 idea stage, with a paper prototype to play, and a quick
[digital build](play/) of it for testing the rules fast (open
`play/index.html`). The real game isn't being built yet — this repo is the
one place every idea for the game lives.

**Format:** board game first ([decisions](docs/decisions.md)) — a
deckbuilder where the deck is built by drafting co-conspirators, driven by
a market-deckbuilder turn (D4, D5).
**Next:** play the [paper prototype v0.4](docs/prototype/rules.md), on
paper or in the [browser build](play/README.md): solo, 41 cards, about 11
turns. It keeps the turn from v0.3 and tests
[the plan and nerve](docs/design/11-the-plan-and-nerve.md) from your notes
of 2026-12-28: three slots filled by your crew, tucked cards as their
nerve, and a night that can fail and be tried again. That doc also sets
out ten rules to play around with, and
[games to play](docs/research/2026-12-28-games-to-play.md) lists what to
try alongside. v0.4 builds a version of the murder stage, which
[D1](docs/decisions.md) parks; whether D1 still stands is your call.

---

## The game in one screen

You're an ambitious Roman plotting to assassinate the Emperor. It's a
**resource-management deckbuilder with roguelite runs**, not an action game.
*(Overview: [docs/overview.md](docs/overview.md))*

```mermaid
flowchart LR
    POL["Political phase<br/><i>events · career · intel</i>"] --> CON["Conspiracy phase<br/><i>the Shadowy Circle</i>"]
    CON --> PLAN["Plotting<br/><i>area · method · area plan</i>"]
    PLAN --> NIGHT["The night of the murder<br/><i>present, or rely on reports</i>"]
    NIGHT -->|"success: a new Emperor…"| POL
    NIGHT -->|"…or it's you"| CROWN(["👑 Crowned"])
    NIGHT -->|foiled| BOOK["The book closes<br/><i>pick 1 of 3 lessons</i>"]
    BOOK --> POL
    PRESS{{"Pressure +1 a turn<br/>100 = autopilot"}} -.-> NIGHT
```

*One possible shape. The notes also describe three phases, never fix the
order, leave the Plotting page empty, and don't settle what follows a
successful kill — see [audit CA-01](docs/audit/contradictions.md#ca-01--three-phases-in-basics-vs-four-phase-pages)
and [CA-44](docs/audit/contradictions.md#ca-44--one-assassination-then-restart-vs-many-emperors-in-one-run-vs-stick-to-one-and-how-you-get-crowned).*

| System | In one line |
|---|---|
| [**Pressure**](docs/design/02-pressure.md) | A 0–100 clock that's easy to raise, almost impossible to lower — better recruits as it climbs, blackmail and chaos as it peaks. |
| [**Co-conspirators**](docs/design/04-co-conspirators.md) | Drafted as cards; they bring stats, cards (even curses), and access — and they're sticky. |
| [**Stats and checks**](docs/design/03-stats-and-checks.md) | Everything 0–100; d100 roll-under checks; traits bend how stats affect each person. |
| [**The Emperor**](docs/design/06-the-emperor.md) | The target. Intel cards like *Creature of Habit* or *Partially Blind* decide which plans are possible. |
| [**The assassination**](docs/design/07-the-assassination.md) | Pick area, method and conspirators; lock doors, plant spies, bribe guards; be there or rely on reports. |
| [**Politics**](docs/design/08-politics-and-reputation.md) | Build your career, earn honorifics, run propaganda — rivals are climbing too. |
| [**Between runs**](docs/design/09-between-runs.md) | A failed plot was a story read to a young man; he picks a lesson → permanent upgrade. |
| [**The plan and nerve**](docs/design/11-the-plan-and-nerve.md) | *Proposed, from the 2026-12-28 notes.* Three slots filled by your crew; the cards tucked under a person are their nerve; the night can fail and be tried again. |

It's being designed [**board game first**](docs/design/10-board-game.md)
([D2](docs/decisions.md)) — in that version, pressure tokens build up, and
once they hit a value you have to plot.

## What's in here

| Path | What it is |
|---|---|
| [`docs/overview.md`](docs/overview.md) | The pitch, genre, setting, touchstones and design principles. |
| [`docs/design-philosophy.md`](docs/design-philosophy.md) | v2 of the design principles: your six, plus ten rules of thumb from the research. |
| [`docs/design/`](docs/design/) | One doc per system, written up from the notes, with gaps marked. |
| [`docs/decisions.md`](docs/decisions.md) | Decisions made so far. |
| [`docs/sprint-1.md`](docs/sprint-1.md) | Draft plan for the first sprint: the card layer, on paper. |
| [`docs/prototype/`](docs/prototype/) | The paper prototype: [rules](docs/prototype/rules.md), [cards](docs/prototype/cards.md) and a [playtest log](docs/prototype/playtest-log.md). |
| [`play/`](play/) | A quick digital build of the paper prototype: open `index.html` in a browser. It writes a playtest-log entry at the end of each game, and has a switch for each of the [ten rules to play around with](docs/design/11-the-plan-and-nerve.md#ten-options-to-play-with). |
| [`docs/design-review.md`](docs/design-review.md) | Claude's take: what's strong, what's risky. |
| [`docs/audit.md`](docs/audit.md) | Where the notes contradict each other, what's missing, empty pages — full lists in [`docs/audit/`](docs/audit/). |
| [`docs/open-questions.md`](docs/open-questions.md) | Decisions still to make — the agenda for the next session. |
| [`docs/glossary.md`](docs/glossary.md) | Working vocabulary. |
| [`docs/resources.md`](docs/resources.md) | Godot courses and links. |
| [`docs/name-and-prior-art.md`](docs/name-and-prior-art.md) | Is the name taken? Which games are closest? |
| [`docs/research/`](docs/research/) | The [research prompt](docs/research/deep-research-prompt.md) and the [dossier it returned](docs/research/2026-10-12-comparable-games.md): 25 comparable games, their design histories, Roman history and a reading list. Folded into the design docs. Also [games to play](docs/research/2026-12-28-games-to-play.md) alongside v0.4. |
| [`ideas/raw/`](ideas/raw/) | Original notes, verbatim — the OneNote notebook (PDF + transcript) and chat notes. Never edited. |
| [`ideas/inbox.md`](ideas/inbox.md) | Drop new ideas here. |
| [`sources/`](sources/) | Where ideas have been found, and what's still to import. |

## Adding ideas

1. Jot it in [`ideas/inbox.md`](ideas/inbox.md) with a date — any spelling,
   any format.
2. Longer brain-dumps (a pasted OneNote page, a voice-note transcript) go in
   `ideas/raw/` as a new dated file.
3. When sorting, fold ideas into the matching design doc and tick off
   anything they answer in [`docs/open-questions.md`](docs/open-questions.md).
