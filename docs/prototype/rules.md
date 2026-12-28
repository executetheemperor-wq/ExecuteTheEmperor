# Paper prototype v0.4 — rules

> Claude's draft: v0.3's turn, with the strike replaced by
> [the plan and nerve](../design/11-the-plan-and-nerve.md) from your notes
> of 2026-12-28. It builds a version of the night, which
> [D1](../decisions.md) parks, and keeps a stack of cards for each person,
> which may be past [D7](../decisions.md). Both are your call. Every number
> is a guess. In a rough simulation a careful bot won about 5 games in 6,
> in about 11 turns and three or four nights, and a careless one won 1 in 4
> or fewer. If real games feel too easy, draw 4 cards a turn and make the
> Feast worth −2 first. Cards are in [cards.md](cards.md); log games in
> [playtest-log.md](playtest-log.md). The [browser build](../../play/README.md)
> plays these rules and can switch ten of them.

**Solo, about 11 turns.** Recruit a crew, put three of them into the plan, keep their nerve
up, and try the night until it works or Pressure runs out.

## What changed from v0.3

| v0.3 | v0.4 | Where it comes from |
|---|---|---|
| Three stats, built up to hit the Emperor's target. | Money and Influence to spend, and a plan of three slots to fill with people. | *(Chat › Note 11)* · *(OneNote › 3.3 Co-Conspirator Areas)* |
| A person's cards are only cards. | The cards tucked under a person are their nerve. | *(Chat › Notes 12–13)* |
| Pressure a person causes always goes on the track. | Someone in the plan can take the heat for their own trouble, and loses a card to do it. | *(Chat › Note 14)* |
| Uneasy raises the target; Reckless sends an uninvited guest. | Each takes a card from everyone in the plan. A person with none bolts, cheaply early and dearly late. | *(Chat › Notes 12, 14, 15)* |
| One strike and one nerve roll. A miss loses. | The night: a roll for each slot. A failed night costs Pressure, and you try again with better odds. | *(Chat › Note 17)* |
| An Emperor card: two stats, a target and a quirk. | Three hidden Intel cards, one for each slot. | *(OneNote › 4. The Emperor)* |
| At 20 you must strike next turn. | At 20 the crew goes without you. | *(OneNote › 1.1 Pressure)* |
| Strike roles, Preparations, Push. | Cut, to keep it board-game sized. | [D7](../decisions.md) |

## You need

- **41 cards** from [cards.md](cards.md): 8 starter cards, 8
  co-conspirators with 2 cards each, and 9 Intel cards.
- **A sheet** with the plan, the **Pressure** track (0–20) and a row of
  boxes for rehearsals.
- **One six-sided die.**

## Reading a card

Every card in your deck has two halves:

- **Action** (top): what it does if it's the one card you act with.
- **Resource** (bottom): what it gives if you reveal it with the rest of
  your hand.

A **bad card** (✗) is a co-conspirator's baggage. Its Resource is a cost.
Each co-conspirator's card also names its **owner** and shows one **mark**,
which is one of the owner's tags.

## The plan

The plan is three slots: **Area**, **Access** and **Method**. Each holds one
**Intel** card, which says what the Emperor needs there, and one of your
crew.

A person **fits** a slot if they, or any card tucked under them, shows the
tag its Intel asks for. So the wrong person can be made to fit, by tucking
the right person's card under them.

## Setup

1. Pressure 0. The plan is empty.
2. Shuffle each pile of Intel and deal one card face down to its slot. Put
   the rest away unseen. Turn one of the three, chosen at random, face up.
   That's the one thing you know about him.
3. Shuffle the 8 starter cards into your deck. Draw 5.
4. Shuffle the 5 Willing and lay 3 face up as the **market**. The other 2
   are the market deck. Set the 3 Ambitious aside.

## A turn

Do these in order.

1. **Act.** You may play one card from your hand for its Action. If its
   owner is in your crew and not in the plan, tuck the card under its
   owner. Before someone is in the plan, this is the only way to give them
   nerve.
2. **Commit.** You may tuck cards from your hand under people in the plan:
   one card under each person each turn. A committed card gives you nothing
   else this turn. A bad card can be tucked only under its owner. Nobody
   can hold more than 2 cards.
3. **Reveal the rest.** Every card left in your hand gives its Resource.
   Add up your Money and Influence, and take any Pressure.
4. **Spend.** In any order, each once a turn:
   - **Recruit** one person from the market. Pay their cost, put them in
     your crew, and put their 2 cards in your discard pile.
   - **Slot** one of your crew who has at least 1 card under them. Put
     them, with their cards, into a slot. Anyone already there is pushed
     out and bolts. Nobody moves from one slot to another.
   - **Ask around.** Pay 3 Influence to turn one Intel card face up.
   - **Steady someone.** Pay 3, in any mix of Money and Influence, to tuck
     one card you revealed this turn under someone in the plan.
   - **The Feast**, once a game. Pay 6, in any mix, for −3 Pressure.
   - **Silence**, once a game. Remove one co-conspirator and both of their
     cards from the game, wherever they are. The cards under them go to
     your discard pile. +3 Pressure.

   Money and Influence you don't spend are lost.
5. **Tonight?** If all three slots are filled, you may try
   [the night](#the-night).
6. **End the turn.** Discard everything you played and everything in your
   hand. Pressure +1 for time passing, then +1 for each Jumpy person in the
   plan. Refill the market to 3. Draw 5, shuffling your discard pile if the
   deck runs out. If Pressure is 20, it's [the last night](#the-last-night).

**Lie low.** Instead of steps 1 to 5, discard your hand. Nothing in it
counts, bad cards included. Then end the turn as usual.

## Nerve

The cards tucked under a person are their **nerve**. The newest goes on
top. When a person loses a card it's the top one, and it goes to your
discard pile. So baggage you bury comes back.

- **Taking the heat.** When someone in the plan causes Pressure, with their
  bad card or by being Jumpy, you may have them lose a card instead. The
  track doesn't move. They can't do it with their last card.
- **Bolting.** A person in the plan with no cards under them bolts at once.
  They leave the slot and go back to your crew, and Pressure goes up by
  their band's bolt cost. Their two cards stay in your deck. You can slot
  them again once they have a card.

## Pressure

Every point has a cause. Time passing is the only one with no name on it.

| Band | Pressure | A bolt costs | The first time you reach it |
|---|---|---|---|
| **Calm** | 0–4 | +1 | — |
| **Restless** | 5–9 | +1 | **The Ambitious stir.** Shuffle the 3 Ambitious into the market deck. |
| **Uneasy** | 10–14 | +2 | **Whispers reach the palace.** Everyone in the plan loses a card. |
| **Reckless** | 15–19 | +3 | **Arrests.** Everyone in the plan loses a card. |
| **Breaking** | 20 | — | **The crew goes without you.** |

Each band's effect happens once. Pressure never goes above 20. It comes
down in only two ways: the Feast, and Cassius's Firm Word.

When Pressure goes up, do things in this order: move the track; do the
effect of any band you've reached for the first time, with losses in the
order Area, Access, Method; then check the plan in the same order for
anyone with no cards. Each bolt is priced at the band you're in when it
happens, and may set off the next.

## The night

Take the slots that aren't yet **secured**, in order: Area, Access, Method.
For each one:

1. Turn its Intel face up.
2. Work out the person's **nerve tonight**: the cards under them, **+1**
   for each rehearsal, **−2** if they don't fit the slot, **−1** if their
   rival is also in the plan.
3. Roll the die. They **hold** on that number or less. A 1 always holds.
4. If they hold, the slot is **secured**. It stays secured for as long as
   that person stays in it, and it isn't rolled again.
5. If they **crack**, choose:
   - **Call it off.** Pressure +2. The one who cracked loses a card. Mark a
     **rehearsal**: every roll on every later night is at +1. The night is
     over; end the turn.
   - **Step in.** You take their place and roll again, against the same
     number. If it holds, the slot is secured and the night goes on. But
     you've been seen. If that roll, or any later roll tonight, cracks,
     you're caught.

When all three slots are secured, the Emperor is dead.

| Nerve tonight | 1 | 2 | 3 | 4 | 5 | 6 or more |
|---|---|---|---|---|---|---|
| Chance they hold | 17% | 33% | 50% | 67% | 83% | 100% |

Nobody can hold more than two cards, so the first night is close to
hopeless: three people at full nerve finish the job 1 time in 27, and a
misfit or a pair of rivals makes it worse. Every night you call off adds 1
to every later roll, and a slot that has held stays held. Work out your
odds before you roll, and say them out loud.

### The last night

If Pressure is 20 at the end of a turn, or after you call a night off, the
crew goes without you. Roll each slot that isn't secured, in order. An
empty slot cracks. You can't step in. At the first crack, the plot is
foiled.

## Winning and losing

| | |
|---|---|
| **Win, with clean hands** | All three slots secured, and you never stepped in. |
| **Win, having stepped in** | All three secured, and you stepped in at least once. |
| **Win, without you** | The crew's last night works. Nobody will ever know you had a hand in it. |
| **Caught** | You stepped in, and somebody cracked. |
| **Foiled** | The last night fails. |

## Small rulings

- A card's effects happen top to bottom, as written.
- Money and Influence can't go below 0.
- "Tuck 1 more" does nothing if nobody is in the plan. "Turn one Intel face
  up" does nothing if all three already are.
- Acting with Firm Word removes it from the game. It's never tucked.
- A person who is pushed out of a slot loses their cards to your discard
  pile, and bolts at the band's cost.
- Silencing someone in a slot empties the slot. There's no bolt cost.
- If Pressure reaches 20 in the middle of a turn, finish the turn. You can
  still bring it down, or try the night yourself.
- A turn on which you tried the night still ends with the usual Pressure.

## House rules

Ten of these rules are open questions, and the browser build has a switch
for each: how nerve is lost, who can take the heat, what can be tucked, how
a night carries over, what a failed night costs, and whether you can step
in. They're set out in
[the plan and nerve](../design/11-the-plan-and-nerve.md#ten-options-to-play-with).

## Cut for now

The three stats and the stat target, strike roles, the Preparations track,
the single nerve roll, Push and the uninvited guest. They're still in the
design docs and in this file's history.
