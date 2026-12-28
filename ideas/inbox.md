# Ideas inbox

Dump new ideas here — no formatting needed. Date each one. Spelling doesn't
matter.

Every so often, sort the inbox: move each idea into the right design doc
under `docs/design/` (or answer a question in `docs/open-questions.md`),
then delete it from here.

---

<!-- Format:
## YYYY-MM-DD
- idea
-->

## 2026-12-28

Source: [raw notes, 2026-12-28](raw/2026-12-28-chat-notes.md) (Notes 10–16).
Lines marked **Claude** are Claude's suggestions from that chat, not
decided.

### The main worry: it's two games *(Note 11)*

- The conspiracy is a game about managing people; the palace plan is a
  spatial puzzle. This is your main concern with the design.
- **Claude:** your own notes already hold a fix. In *3.3 Co-Conspirator
  Areas* the plan is three needs, each filled by a person: area, access and
  method. Make the plan a row of slots you fill with your crew, and drop the
  palace map (it could come back in a digital version). The night is then
  each slot revealed in turn: did that person hold their nerve? Being there
  or not still works: present, you see each reveal; absent, you get each
  person's account.

### Design space: conspirators in slots, with nerves *(Notes 12–14)*

- Put conspirators into the plan's slots.
- The more of someone's cards you've played before you slot them, the more
  nerves they have.
- The more rounds they spend in the slot, the more nerves they lose, until
  perhaps they bolt. Bolting is Pressure.
- Like committing cards to a skill test in Arkham Horror: The Card Game,
  cards could be tucked behind a slotted conspirator for bonuses.
- Someone slotted early has fewer nerves, but gains advantages from cards
  tucked beneath them that can counteract it. Borrows from Daybreak too.
- Maybe nerves aren't lost every round. Instead a certain event triggers it,
  or Pressure can be absorbed by losing a tucked card instead of going onto
  the global track.

### Claude's comments on it *(not decided)*

- **Tucked cards could be the nerves.** The stack behind a person is how
  steady they are, so there are no tokens to track. Lost cards go back to
  your discard pile; an empty stack means they bolt.
- **What each game lends.** Arkham: a card is played for its effect or
  committed, never both, so every tuck costs that card's money or action.
  Daybreak: the cards behind a stack power the one on top, so a slot ability
  could get stronger with what's tucked under it.
- **Why slot early.** Only slotted people can take tucked cards. Tucking is
  also how a bad card leaves your deck for a while; it comes back when their
  nerve drains, so the baggage is buried, not gone.
- **Split Pressure by source, or the clock stops.** The +1 each turn always
  hits the global track. Pressure a person causes can be absorbed by that
  person's own stack. *(You liked this.)*
- **Events as the big hits.** The Pressure thresholds are a natural place:
  "whispers reach the palace: every slotted conspirator loses a card".
- **Card count.** Two cards per person is too few to tuck. Either people
  bring three or four, or anyone's cards can go under anyone. Test the
  any-card version first, with a rival's cards counting for nothing.
- **Bolting as a bargain.** If someone who bolts takes their bad cards with
  them, it's a cheap way to trim the deck. Make it steep, or leave their
  baggage behind.

### Check in play *(Note 15)*

- **The bolting chain reaction.** An empty stack bolts, which is Pressure,
  which others absorb, which empties their stacks. Late in the game that's
  the Five Nights at Freddy's collapse you want. If it can start on turn
  three from one bad draw it'll feel unfair, so bolting early probably wants
  to cost less than bolting late.

### Claude's read of the OneNote notes *(Note 10; opinion)*

- **Strongest:** sticky co-conspirators whose bad cards you play to keep
  them happy; the pivot when intel shows your crew is wrong for this
  Emperor; Pressure's ending, where the plot carries on without you; being
  there or not on the night, with reports to interpret.
- **Worries:** it describes a world, not a turn (about 30 stats, and the
  pages stop at "what do they actually do?" and "how do we find out about
  the Emperor?"); it's two games; a flat +1 a turn doesn't feel like a crew;
  lying allies and unreliable reports are hard in a solo board game.
- Prototype v0.3 cut happiness, lying and intel for scope, so it tests the
  parts least like the notebook. A smaller test of the heart: six
  handwritten people and one happiness token each.

### The night can fail, and you try again *(Note 17)*

Source: [raw notes, 2026-12-28, second session](raw/2026-12-28-chat-notes-2.md).

- Whatever is held against the people in the slots is a roll against them.
  It can fail. Failing raises Pressure, but the game goes on.
- The first chance should be close to failing every time, about 1 in 36,
  and cause a redo. Each later roll is more likely to win, until it's
  basically certain before it gets annoying.
- The end needs to feel desperate, like a struggle. A failure is something
  you pivot from.
- **Claude:** built into [prototype v0.4](../docs/prototype/rules.md) as a
  night you can try again. Slots that hold stay held, and each called-off
  night is a rehearsal worth +1 to later rolls. The other readings of the
  note are switches 7 to 10 in
  [the plan and nerve](../docs/design/11-the-plan-and-nerve.md).
- **Claude:** "step in" is mine, not yours. At a crack you can take the
  person's place and roll again, but one more crack that night and you're
  caught. It's a second way to lose. Cut it if the note meant that the only
  way to lose is Pressure.

### Options to try, and games to play *(Note 18)*

- You asked for about ten options in a design spec, and for similar games.
  They're in [the plan and nerve](../docs/design/11-the-plan-and-nerve.md)
  and [games to play](../docs/research/2026-12-28-games-to-play.md).

### How we work

- Everything for this game is stored in this repo by default. *(Note 16)*
