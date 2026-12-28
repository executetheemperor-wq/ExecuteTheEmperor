# Glossary

Working vocabulary from the notes. *(proposed)* marks names picked for this
repo rather than words from the notes — rename freely.

## The game

| Term | Meaning | Doc |
|---|---|---|
| **Run** | One plot against one Emperor, from first recruit to the night of the murder (or failure). | [Run structure](design/01-run-structure.md) |
| **Phase** | A stage of a run: Political, Conspiracy, Plotting/Planning, Night of the murder. | [Run structure](design/01-run-structure.md) |
| **Turn** | The unit of time; each one adds 1 Pressure. *(Not yet defined.)* | [Pressure](design/02-pressure.md) |
| **Path / pathing** | Slay the Spire-style choice of upcoming events, with limited foresight. | [Cards, events and pathing](design/05-cards-events-and-pathing.md) |

## Numbers

| Term | Meaning | Doc |
|---|---|---|
| **Pressure** | The 0–100 master clock: your co-conspirators pushing you to strike ([D6](decisions.md)). Easy to gain, very hard to lose — only about two ways down; ~80 = point of no return; 100 = autopilot. | [Pressure](design/02-pressure.md) |
| **Variable / stat** | Any 0–100 number on you, an NPC or the Emperor; average ~50. | [Stats](design/03-stats-and-checks.md) |
| **Global / local variable** | Global: applies to the player, changed by anything. Local: applies to the player or an NPC, changed only by them. | [Stats](design/03-stats-and-checks.md) |
| **Check** | d100 roll-under: roll ≤ stat to pass (Call of Cthulhu). | [Stats](design/03-stats-and-checks.md) |
| **Happiness** | How content a co-conspirator is with you. Up when you play their cards. | [Co-conspirators](design/04-co-conspirators.md) |
| **Suspicion** | How much someone (or Rome, or the Senate) suspects you. | [Stats](design/03-stats-and-checks.md) |
| **Gullibility** | How much someone thinks they can get away with lying to you. | [Stats](design/03-stats-and-checks.md) |
| **Notice** | How much the Emperor is paying attention to you. | [The Emperor](design/06-the-emperor.md) |
| **Influence** | A core player stat; gates area-plan options and influence rolls. | [Stats](design/03-stats-and-checks.md) |
| **Public / Senate relations** | Your Likeability, Trust, Suspicion and Virtue with Rome and with the Senate. | [Politics](design/08-politics-and-reputation.md) |

## People

| Term | Meaning | Doc |
|---|---|---|
| **Co-conspirator** | A recruit to the plot, represented as a card. | [Co-conspirators](design/04-co-conspirators.md) |
| **Draft pool** | The changing selection of co-conspirators you can recruit; persists between rounds. | [Co-conspirators](design/04-co-conspirators.md) |
| **Trait** | A co-conspirator's quirk that bends how stats affect them — e.g. socialite, military man. (The Emperor also has "Traits & Ailments", but the notes don't say what they do.) | [Stats](design/03-stats-and-checks.md) |
| **Sticky** | Co-conspirators are very hard to remove once they know the plan. | [Co-conspirators](design/04-co-conspirators.md) |
| **Grasp** | From the first note: how tightly you hold someone. The tighter your grasp, "the more they either need to be part of it or not" (which way it cuts is open). | [Co-conspirators](design/04-co-conspirators.md) |
| **Rat you out** | A co-conspirator betrays you — a chance you're ended. | [Co-conspirators](design/04-co-conspirators.md) |
| **The Shadowy Circle** | The forum where the conspiracy meets and discusses the plot. | [Co-conspirators](design/04-co-conspirators.md) |
| **Key figures** | Rivals vying for power alongside you. | [Politics](design/08-politics-and-reputation.md) |

## Cards

| Term | Meaning | Doc |
|---|---|---|
| **Card pool** | Your cards plus your co-conspirators', grouped by type (e.g. military); events draw from the matching pool. | [Cards](design/05-cards-events-and-pathing.md) |
| **Curse** | A negative card a co-conspirator brings with them. | [Cards](design/05-cards-events-and-pathing.md) |
| **One-time card** | A single-use card playable outside events, e.g. a propaganda campaign. | [Cards](design/05-cards-events-and-pathing.md) |
| **Intel card** | A known weakness of the Emperor, e.g. *Creature of Habit*. | [The Emperor](design/06-the-emperor.md) |
| **Emperor Sheet** | Where everything you've learned about the Emperor is recorded. | [The Emperor](design/06-the-emperor.md) |

## The murder

| Term | Meaning | Doc |
|---|---|---|
| **Area** | Where the Emperor is killed — banquet, Colosseum, gardens… | [Assassination](design/07-the-assassination.md) |
| **Method** | How he's killed. Certain ways beget certain bonuses. | [Assassination](design/07-the-assassination.md) |
| **Area plan** | The chessboard set-up: doors, spies, bribes, guards, conspirators. | [Assassination](design/07-the-assassination.md) |
| **Kill zone** | Where you want the Emperor's route to take him. | [Assassination](design/07-the-assassination.md) |
| **Reports** | Second-hand accounts of the night, which are all you have if you weren't there. | [Assassination](design/07-the-assassination.md) |
| **Foiled** | The plot fails; a chance you're executed. | [Assassination](design/07-the-assassination.md) |
| **Ides** | Bonus event: harder, but less suspicion on co-conspirators. | [Cards](design/05-cards-events-and-pathing.md) |

## Paper prototype *(proposed)*

Words used in the [paper prototype](prototype/rules.md) (v0.4). Rename
freely. The thinking behind the plan, nerve and the night is in
[the plan and nerve](design/11-the-plan-and-nerve.md).

| Term | Meaning | Doc |
|---|---|---|
| **Action / Resource** | The two halves of every deck card. Each turn you act with one card; the rest give their Resource. | [Rules](prototype/rules.md#reading-a-card) |
| **Money / Influence** | The two things cards give you to spend. Unspent, they're lost at the end of the turn. | [Rules](prototype/rules.md#a-turn) |
| **Bad card** (✗) | A co-conspirator's baggage. Revealed, it adds Pressure (or costs Money); its Action trades Pressure for power. It can be tucked only under its owner. | [Cards](prototype/cards.md#their-cards-16) |
| **Mark** | The one tag printed on a co-conspirator's card. It's one of its owner's tags. | [Cards](prototype/cards.md#their-cards-16) |
| **Market** | The row of 3 face-up co-conspirators you can recruit from. | [Rules](prototype/rules.md#a-turn) |
| **Willing / Ambitious** | The two piles of co-conspirators. Ambitious ones join the market deck once Pressure reaches 5. | [Cards](prototype/cards.md#co-conspirators-8) |
| **Jumpy** | A co-conspirator who adds 1 Pressure every turn they spend in the plan. | [Cards](prototype/cards.md#co-conspirators-8) |
| **Rival** | Each co-conspirator has one. Both in the plan: −1 to each one's roll on the night. | [Cards](prototype/cards.md#co-conspirators-8) |
| **The plan** | Three slots, each filled by one of your crew: **Area**, **Access** and **Method**. | [Rules](prototype/rules.md#the-plan) |
| **Intel** | The card in each slot that says what the Emperor needs there. It starts face down. | [Cards](prototype/cards.md#intel-9) |
| **Fit** | A person fits a slot if they, or a card tucked under them, shows the tag its Intel needs. A misfit rolls at −2. | [Rules](prototype/rules.md#the-plan) |
| **Tuck** | Put a card face up under a person. It stays there until they lose it. | [Rules](prototype/rules.md#nerve) |
| **Nerve** | The cards tucked under a person. It's what they roll against on the night. | [Rules](prototype/rules.md#nerve) |
| **Commit** | Tuck a card from your hand under someone in the plan, in place of using it. One per person each turn. | [Rules](prototype/rules.md#a-turn) |
| **Steady someone** | Pay 3 to tuck a card you revealed this turn under someone in the plan. | [Rules](prototype/rules.md#a-turn) |
| **Ask around** | Pay 3 Influence to turn one Intel card face up. | [Rules](prototype/rules.md#a-turn) |
| **Take the heat** | A person in the plan loses a card to cancel Pressure they caused. Not with their last card. | [Rules](prototype/rules.md#nerve) |
| **Bolt** | A person in the plan with no cards left walks out of their slot. It costs Pressure, more in later bands. | [Rules](prototype/rules.md#nerve) |
| **Lie low** | Discard your hand instead of taking your turn; its bad cards cost nothing. | [Rules](prototype/rules.md#a-turn) |
| **Band** | One of five steps on the Pressure track: Calm, Restless, Uneasy, Reckless, Breaking. Each sets what a bolt costs and has one effect that fires the first time you reach it. | [Rules](prototype/rules.md#pressure) |
| **The Feast** | One of the two ways to lower Pressure: once a game, pay 6 for −3. | [Rules](prototype/rules.md#a-turn) |
| **Silence** | Once a game, remove a co-conspirator and their cards, for +3 Pressure. | [Rules](prototype/rules.md#a-turn) |
| **The night** | The attempt on the Emperor: one roll for each slot, in order. It can fail and be tried again. | [Rules](prototype/rules.md#the-night) |
| **Hold / crack** | The two results of a person's roll on the night. They hold on their nerve or less; a 1 always holds. | [Rules](prototype/rules.md#the-night) |
| **Secured** | A slot whose person has held. It isn't rolled again while they stay in it. | [Rules](prototype/rules.md#the-night) |
| **Call it off** | End the night at a crack: Pressure goes up, the one who cracked loses a card, and you mark a rehearsal. | [Rules](prototype/rules.md#the-night) |
| **Rehearsal** | A night that was called off. Each one is +1 to every roll on later nights. | [Rules](prototype/rules.md#the-night) |
| **Step in** | At a crack, take the person's place and roll again. If that roll or a later one cracks, you're caught. | [Rules](prototype/rules.md#the-night) |
| **The last night** | At Pressure 20 the crew goes without you. One crack and the plot is foiled. | [Rules](prototype/rules.md#the-last-night) |
| **Clean hands** | A win in which you never stepped in. | [Rules](prototype/rules.md#the-night) |
| **House rules** | The switches in the browser build that change one rule at a time. | [The plan and nerve](design/11-the-plan-and-nerve.md#ten-options-to-play-with) |

## Reputation and meta

| Term | Meaning | Doc |
|---|---|---|
| **Honorific** | A reputation earned from events or public rating, e.g. "cheater". Also a stat. | [Politics](design/08-politics-and-reputation.md) |
| **Propaganda campaign** | Costs gold; shifts public or Senate relations. | [Politics](design/08-politics-and-reputation.md) |
| **Lesson** | One of three choices after a failed run, tied to why it failed. | [Between runs](design/09-between-runs.md) |
| **Permanent upgrade** | A lasting boost from a lesson, capped per area (DD2 candles of hope). | [Between runs](design/09-between-runs.md) |
| **Crowned** | The long-term win: kill enough Emperors and take the throne. | [Between runs](design/09-between-runs.md) |
| **Pressure tokens** | Board game: they build up; at a value you must plot. | [Board game](design/10-board-game.md) |
