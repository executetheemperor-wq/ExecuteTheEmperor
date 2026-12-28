# Digital build of paper prototype v0.4

A quick and dirty way to play the [v0.4 paper prototype](../docs/prototype/rules.md)
in a browser, so you can try a lot of games fast. It's for testing the
rules, not the start of the real game: no art, no sound, solo only.

**To play:** open `index.html` in a browser (double-click it). It needs
`engine.js` beside it. It works offline, but the fonts need a connection.

## What it does

- Plays the [rules](../docs/prototype/rules.md) and [cards](../docs/prototype/cards.md)
  as written: 41 cards, the plan, nerve, the five Pressure bands, the night
  with *call it off* and *step in*, and the last night.
- Shows the maths before you choose: each person's nerve tonight and what
  it's made of, each roll's chance, the chance that tonight finishes it,
  and everything that calling a night off would set off.
- Says whose doing each point of Pressure was.
- **House rules:** under *New game*, twelve switches each change one rule.
  They're the ten options in
  [the plan and nerve](../docs/design/11-the-plan-and-nerve.md#ten-options-to-play-with),
  plus two smaller ones.
- Saves the game in your browser, so a reload picks up where you left off.
- At the end, writes a [playtest-log](../docs/prototype/playtest-log.md)
  entry for you to copy, with the house rules you used and your turn times.
- **Seeds:** under *New game*, type any word as a seed to replay the same
  shuffle. Changing a house rule doesn't change the deal.

## Readings the build makes

The rules leave a few things open. The build picks one reading for each:

- You act first, then tuck, then reveal. Once you've tucked a card you
  can't act that turn.
- A card you act with goes under its owner only if they're in your crew,
  not yet in the plan, and have room. Otherwise it stays in play.
- Nobody is asked to take the heat at Pressure 20, because nothing would
  move.
- A crack always stops for your choice, even when calling it off is the
  only one left.
- A slot's Intel is turned face up when its turn to roll comes, before the
  roll.
- The last night comes after the end-of-turn draw. If calling a night off
  takes Pressure to 20, it follows at once.
- A bolt at Pressure 20 costs nothing.
- You can silence only someone in your crew. Its +3 can't be soaked. If
  their cards were tucked under someone else and that leaves the other
  person with none, that person bolts.
- You can hold the Feast at any Pressure, and try the night at 20.

## For changing the rules

The rules live in `engine.js`. Every number is in the `RULES` table at the
top, and the house rules are in `OPTIONS`.

| Run | What it does |
|---|---|
| `node play/test.js` | About a hundred small scenarios, one for each ruling and each house rule. They check the rulings, not the balance. |
| `node play/sim.js` | Plays 21,000 random games to check nothing breaks, replays 400 to check a seed always gives the same game, then runs four simple bots. |
| `node play/tune.js 2000` | Runs a more careful bot (`bots.js`) and prints its win rate, the number of nights and the chance on each night. Add numbers to try as a second argument: `node play/tune.js 2000 '{"handSize":4,"feastDrop":2}'`. |
| `node play/story.js ides` | Prints one game the careful bot plays, line by line. Any word works as the seed. |

Run the first two after changing a rule, and the third after changing a
number.

## Where the numbers stand

*From bots, not from play.* With the numbers as shipped, the careful bot
wins about 5 games in 6, in about 11 turns and three or four nights. Its
chance of finishing the job goes about 2%, 10%, 28%, 50%, 72% from the
first night to the fifth. The simple bots in `sim.js` win 1 game in 4 or
fewer, because they don't keep the plan topped up. What to change if it's
too easy or too hard is in
[the plan and nerve](../docs/design/11-the-plan-and-nerve.md#the-numbers-behind-the-night).
