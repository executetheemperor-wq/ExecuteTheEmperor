# The plan and nerve

> Claude's draft of a design space you opened on 2026-12-28. What you said
> is in the first section, with its source. Everything after it is my
> working-out, built into [paper prototype v0.4](../prototype/rules.md) and
> its [digital build](../../play/README.md). Nothing here is decided, and
> every number is a guess.

**The idea in one line:** the plan is a row of three slots, each filled by
one of your crew; the cards tucked under a person are their **nerve**; and
the night is a roll against each of them that can fail and be tried again.

## What you said

| In short | Source |
|---|---|
| The main worry is that it's two games: managing people, and a plan of the palace. | *(Chat › Note 11)* |
| Put conspirators into slots. The more of their cards you've played before slotting them, the more nerves they have. The longer they sit in the slot, the more they lose, until perhaps they **bolt**. Bolting is Pressure. | *(Chat › Note 12)* |
| Cards tucked behind a slotted person give bonuses, as when you commit cards to a skill test in Arkham Horror: The Card Game. Someone slotted early has fewer nerves, but what's tucked under them can make up for it. A bit of Daybreak too. | *(Chat › Note 13)* |
| Maybe nerves aren't lost every round. An event triggers it, or Pressure is absorbed by losing a tucked card instead of going onto the track. | *(Chat › Note 14)* |
| Keep a check on the bolting chain reaction. | *(Chat › Note 15)* |
| Whatever is held against the people in the slots should be a roll that can fail. Failing raises Pressure, but the game goes on. The first chance should nearly always fail (about 1 in 36); each later one is more likely, until it's close to certain before it gets annoying. The end should feel like a desperate struggle. | *(Chat › Note 17)* |

The three slots come from your notebook: an area, a way in and a method,
each of which a person can supply. *(OneNote › 3.3 Co-Conspirator Areas)*
So does the choice between being there on the night and relying on
reports. *(OneNote › The night of the murder)*

## How v0.4 plays it

*My reading, in one screen.* The full text is in the
[rules](../prototype/rules.md).

- The plan has three slots: **Area**, **Access** and **Method**. Each has a
  hidden **Intel** card that says what the Emperor needs there.
- Acting with a person's own card tucks it under them. That's the only way
  to give someone nerve before they're in the plan.
- Nobody holds more than two cards. That keeps the first night close to
  hopeless: three people at full nerve finish it 1 time in 27.
- You can slot anyone who has at least one card. Once they're in, you can
  tuck one card from your hand under them each turn. A tucked card gives you
  nothing else that turn.
- A person in the plan who causes Pressure can **take the heat**: they lose
  a card and the track doesn't move.
- The Pressure bands strip a card from everyone in the plan at 10 and again
  at 15. Someone with no cards bolts, which is more Pressure.
- Once all three slots are full you can try **the night**. Each person
  rolls a die against their nerve. A slot that holds stays **secured**.
- At the first crack you choose: **call it off** (Pressure, a lost card,
  and a **rehearsal** that makes every later roll easier) or **step in**
  yourself and roll again, knowing that one more crack gets you caught.
- You lose if you're caught, or if Pressure reaches 20 and the crew's
  **last night** without you fails.

## Ten options to play with

Each is a switch in the build, under *New game › House rules*, so you can
change one and play again with the same shuffle. The headings and the bold
names are what the build calls them; the word in code type is what it writes
in the log entry. The first setting is the v0.4 default. The "watch for"
lines are what I'd look at in a game; the guesses are mine.

### 1. How nerve wears away — `drain`

Does time alone wear people down, or only things that happen? This is
Note 12 against Note 14.

| Setting | What happens |
|---|---|
| **Events only** `events` | People lose cards only to events: a band's effect, a cracked night, taking the heat. |
| **Every turn** `rounds` | As well as that, at the end of each turn everyone in the plan who wasn't given a card that turn loses one. |

**Watch for:** with `rounds`, whether you stop slotting anyone until the
last moment, and whether your whole hand goes on upkeep.
**My guess:** `events`. `rounds` punishes slotting early, which is the
opposite of what Note 13 wants. Play it once to feel that.

### 2. Taking the heat — `heat`

| Setting | What happens |
|---|---|
| **Their own** `own` | A person can soak only the Pressure they cause themselves (their bad card, being Jumpy). |
| **Anyone** `any` | Anyone in the plan with two or more cards can soak any Pressure a person causes, bolts and cracked nights included. |
| **Nobody** `off` | Nobody can. Tucked cards are nerve for the night and nothing else. |

**Watch for:** with `any`, whether Pressure ever reaches 10. If it doesn't,
the clock has stopped. With `off`, whether bad cards go back to being a
plain tax.
**My guess:** `own` keeps the clock honest. `any` is the one to try if
bolts feel unfair.

### 3. What may be tucked — `tuck`

| Setting | What happens |
|---|---|
| **Anything** `any` | Any card can go under anyone (a bad card only under its owner). |
| **Not under a rival** `norival` | A card can't go under its owner's rival. |
| **No starters** `nostarters` | Starter cards can't be tucked at all. Only people's cards are nerve. |

**Watch for:** with `any`, whether you only ever tuck Family Coffers,
because it's the card you'll miss least. With `nostarters`, whether you can keep
anyone at two cards.
**My guess:** `nostarters` may be the better game. It makes every tuck cost
something, but it needs people to bring three cards each, not two.

### 4. Nerve before the slot — `early`

| Setting | What happens |
|---|---|
| **Act with their card** `act` | Act with a person's own card and it's tucked under them. One card a turn, and it uses your action. |
| **Play their card** `play` | Whenever you act with or reveal a person's card, you may tuck one other card from your hand under them. |

**Watch for:** with `act`, how many turns pass before the plan is full.
With `play`, whether people arrive in their slots so steady that the plan
never wobbles.
**My guess:** `play` is closer to "how many cards of theirs you've played"
in Note 12. `act` is simpler to do with paper cards.

### 5. Marks on tucked cards — `marks`

Every person's card shows one of its owner's tags. The Intel in a slot asks
for a tag.

| Setting | What happens |
|---|---|
| **Marks count** `on` | A person fits a slot if they, or any card tucked under them, shows the tag. The wrong person can be made to fit. |
| **Nerve only** `off` | Only the person's own tags count. |

**Watch for:** with `on`, whether Intel stops mattering because any misfit
can be patched. With `off`, whether a misfit means throwing someone out of
the plan.
**My guess:** `on` is my answer to the "bonuses" in Note 13, and it's the
part you haven't seen. If it reads as fiddly, turn it off first.

### 6. What a bolt costs — `bolt`

| Setting | What happens |
|---|---|
| **By band** `band` | Cheap early, dangerous late: +1 Pressure in the first two bands, +2 in the third, +3 in the fourth. |
| **Flat** `flat` | Always +2. |
| **Gone for good** `gone` | The band's cost, and that person can never go back into the plan. |

**Watch for:** the chain reaction of Note 15. Does one bolt late in the
game set off the others, and is that a good ending or a cheap one?
**My guess:** `band`. `gone` makes a bolt a loss you feel, but eight people
may not be enough to refill the plan.

### 7. What the night asks — `night`

| Setting | What happens |
|---|---|
| **Slot by slot** `secure` | A slot that holds stays held on later nights, for as long as that person stays in it. |
| **All at once** `all` | Nothing carries over. All three must hold on the same night. |
| **The weakest link** `weakest` | One roll, against the shakiest person in the plan. |

**Watch for:** with `secure`, whether the ending is a formality once two
slots have held. With `all`, whether it's a struggle or just slow.
**My guess:** this is the biggest switch for Note 17. `all` is the harsher
reading of your note; `secure` gives each failed night something to show
for it.

### 8. What a rehearsal adds — `rehearsal`

Each called-off night adds this much to every later roll.

| Setting | What happens |
|---|---|
| **A little** `1` | Slow and steady. |
| **A lot** `2` | The third night is close to certain. |
| **Nothing** `0` | Failing teaches the crew nothing. Only tucking cards raises the odds. |

**Watch for:** how many nights a game takes, and the point where one more
would be annoying.
**My guess:** `1` with `secure`; `2` if you switch to `all`.

### 9. What calling it off costs — `crack`

| Setting | What happens |
|---|---|
| **The usual** `2` | Calling it off is +2 Pressure, wherever it failed. |
| **Deeper is dearer** `deeper` | +1 if it failed at Area, +2 at Access, +3 at Method. The closer you got, the worse it is. |
| **Dear** `3` | Always +3. |

**Watch for:** where Pressure stands when you win. If it's under 14, the
nights are too cheap to feel desperate.
**My guess:** `deeper` tells the better story. `2` is easier to remember.

### 10. When someone cracks — `there`

| Setting | What happens |
|---|---|
| **Step in** `stepin` | At a crack you can take their place and roll again. If that roll or any later roll tonight cracks, you're caught and you lose. |
| **Try again** `reroll` | Once a night you can roll a crack again at no risk. |
| **Nothing** `never` | Every crack calls the night off. |

**Watch for:** whether you ever step in before the last night you can
afford. Whether being caught feels like your own doing.
**My guess:** `stepin` is mine, not yours: it's a second way to lose, and
one you choose. `never` is Note 17 with nothing added. Try both.

## Two smaller ones

| Switch | Settings | What it changes |
|---|---|---|
| **What you know at the start** `intel` | `one` · `hidden` · `open` · `cased` | How much you know at the start: one of the three Intel cards, none, or all. With `cased`, slotting someone turns that slot's Intel face up. |
| **What time costs** `clock` | `time` · `mouths` | With `mouths` there's no flat +1 a turn. Pressure rises by half your crew, rounded up. A big crew is a loud one, which is closer to "the pressure on you by your co-conspirators". *(Chat › Note 6)* |

## An order to try them in

1. Two games on the defaults, to learn the turn.
2. `there: never` with `night: all`. This is Note 17 at its barest: no
   stepping in, nothing carried over.
3. `drain: rounds`. Note 12 as you first wrote it.
4. `heat: any`, then `heat: off`, to see how much of the game the heat
   rule is.
5. `tuck: nostarters`.
6. `clock: mouths`.

Change one switch at a time, and write the switch in the
[playtest log](../prototype/playtest-log.md). The build adds it to the log
entry for you.

## The numbers behind the night

*From bots, not from play, so treat them as a starting point.*

- **Two cards is the most anyone can hold.** That one number is what makes
  the first night nearly always fail. With five, a careless bot won 4 games
  in 5 and the first night worked 1 time in 8.
- With two, a careful bot's chance of finishing the job goes about 2%, 10%,
  28%, 50%, 72% from the first night to the fifth. It wins about 5 games in
  6, in 11 turns and three or four nights, at Pressure 16. A careless bot
  wins 1 in 4 or fewer.
- **If you win too easily:** draw 4 cards a turn and make the Feast worth
  −2. That takes the careful bot down to 2 wins in 3.
- **If you never win:** let people hold 3 cards.

The numbers are in the `RULES` table at the top of
[`play/engine.js`](../../play/engine.js).

## What v0.4 adds that you didn't ask for

These are mine. Cut any of them.

- **A limit of two cards under a person.** See the numbers above.
- **Step in.** See option 10.
- **Marks.** Tucked cards count for fit. See option 5.
- **Steady someone:** pay 3 to tuck a card you revealed this turn.
- **Ask around:** pay 3 Influence to turn an Intel card face up.
- **The last night.** At Pressure 20 the crew goes without you, and one
  crack loses the game.
- **Money and Influence** in place of the three stats. With the stat target
  gone there was nothing left for Charm, Military and Political to add up to.
- **Cut from v0.3:** the strike roles, Preparations, Push and the uninvited
  guest.

## Two decisions this leans on

I haven't changed [decisions](../decisions.md). Both of these are yours to
call.

- **[D1](../decisions.md) parks the murder stage.** v0.4 builds a night,
  because Notes 12 and 17 are about it. Is the murder stage open again?
- **[D7](../decisions.md) says per-person state is too much for now.**
  Nerve is per-person state, kept as a stack of cards and not as a number.
  Is that inside D7 or past it?

## Open questions

- Are two cards a person enough, once cards are also nerve?
- Should a person's nerve show in what their cards do, not just in the
  night's roll?
- Does the night need anything to look at besides three rolls? The palace
  map was cut to answer Note 11; something of it could come back as the
  order the slots are rolled in.
- Games that do parts of this are in
  [games to play](../research/2026-12-28-games-to-play.md). None of them
  does all of it.
