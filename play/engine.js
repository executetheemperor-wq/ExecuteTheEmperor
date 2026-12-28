/*
 * Execute the Emperor: rules engine for paper prototype v0.4.
 *
 * Pure game logic, no DOM. Works in the browser (window.ETE) and in Node
 * (require('./engine.js')). The game is deterministic for a given seed,
 * options and list of moves: the random number state lives on the game
 * object. Every move checks it is legal, changes the game and returns it.
 * An illegal move throws an Error with a plain message and changes nothing.
 *
 * PUBLIC API
 *
 * Tables
 *   ETE.VERSION            "0.4"
 *   ETE.RULES              every tunable number. Read live: change one and the
 *                          engine, BANDS and OPTIONS help follow at once.
 *   ETE.OPTIONS            the twelve switches, in order: { key, label, help,
 *                          values: [{ id, label, help }] }. First value is the default.
 *   ETE.defaultOpts()      { drain: 'events', heat: 'own', ... }
 *   ETE.SLOTS              ['area', 'access', 'method']
 *   ETE.SLOT_NAMES         { area: 'Area', ... }      ETE.SLOT_HELP  one line each
 *   ETE.TAGS               { court: { name: 'Court' }, ... }
 *   ETE.CARDS              by card key: { key, name, owner, mark, bad, action,
 *                          actionText, resource, resourceText }
 *   ETE.PEOPLE             by person id: { id, name, title, kind, cost, tags,
 *                          rival, jumpy, cards, pron, lines: { hold, crack, bolt } }
 *   ETE.INTEL              by Intel id: { id, slot, name, quirk, needs, line }
 *   ETE.INTEL_BY_SLOT      { area: [ids], access: [ids], method: [ids] }
 *   ETE.BANDS              in order: { key, name, title, effect, min, max, bolt, lose }
 *   ETE.STARTERS           the eight starter card ids
 *
 * Playing
 *   ETE.newGame(seed, opts)   a new game object g. seed: string or number (none:
 *                             a random one). opts: any of the option keys. An
 *                             unknown key or value throws.
 *   ETE.moves(g)              every legal move right now: [{ type, ...params }]
 *   ETE.apply(g, move)        check and perform one move. Returns g.
 *   ETE.clone(g)              a deep copy
 *   ETE.checkInvariants(g)    [] if the game is consistent, else what is wrong
 *
 * Moves
 *   play phase, in this order: one act, then tucks, then reveal.
 *     { type: 'act', card, flip? }     flip: the slot whose Intel to turn up; needed
 *                                      when the card flips Intel and some is face down
 *     { type: 'commit', card, who }    tuck a hand card under someone in the plan
 *     { type: 'earlyTuck', card, who } option early=play only: tuck a hand card under
 *                                      someone not in the plan, on the strength of one
 *                                      of their cards (acted with, or about to be revealed)
 *     { type: 'reveal' }               reveal the rest of the hand; go to spend
 *     { type: 'lieLow' }               only before anything else this turn
 *   spend phase, any order:
 *     { type: 'recruit', who }
 *     { type: 'slot', who, slot }
 *     { type: 'ask', slot }
 *     { type: 'steady', card, who, pay? }   pay: { money, inf }; left out: Money first
 *     { type: 'feast', pay? }
 *     { type: 'silence', who }
 *     { type: 'tonight' }              start the night (all three slots filled)
 *     { type: 'endTurn' }
 *   night phase:
 *     { type: 'roll' }                 roll the slot named in g.night.slot
 *   answers, when g.await is set (then moves(g) lists only these):
 *     { type: 'heat', take: true, who } or { type: 'heat', take: false }
 *     { type: 'stepIn' }  { type: 'reroll' } (option there=reroll)  { type: 'callOff' }
 *
 * The game object (plain JSON)
 *   g.phase     'play' | 'spend' | 'night' | 'over'
 *   g.await     null, or the question the engine is waiting on:
 *               { type: 'heat', who: [ids who may take it], top: { id: card they
 *                 would lose }, amount, cause, text }
 *               { type: 'crack', slot, who, roll, nerve, cost, options: [move types], text }
 *               A question can come up in any phase. Show it first.
 *   g.turn, g.pressure, g.rehearsals, g.nights (nights you have tried)
 *   g.version, g.opts, g.seed (always a string), g.rng (the random number state)
 *   g.todo      what the engine still has to do once a question is answered.
 *               Leave it alone; it is here so a copy or a save can carry on.
 *   g.hand, g.deck, g.play, g.discard, g.removed    arrays of card ids
 *   g.stacks    { person: [card ids] }, newest last (the top card)
 *   g.crew (everyone you have, plan included), g.plan { slot: person or null },
 *   g.secured { slot: bool }, g.gone (bolted for good, option bolt=gone),
 *   g.market, g.marketDeck, g.aside (the Ambitious, until they stir), g.silenced
 *   g.intel     { slot: { card, up } }. Do not show card while up is false.
 *   g.money, g.inf      what you have to spend this turn
 *   g.feastUsed, g.silenceUsed   how many times each has been used this game
 *   g.bandsFired   { restless, uneasy, reckless, breaking }: 1 once it has happened
 *   g.t         this turn: acted (card or null), started (tucking has begun),
 *               commits, extra (tuck N more), tucked, revealed, recruits,
 *               recruitLimit, freeRecruit, slots, asks, steadies, earlyUsed
 *   g.night     null, or { n, last (the last night), slot (the slot to roll next),
 *               steppedIn, rerolls, won, rolls: [{ slot, who, roll, nerve, hold,
 *               by: 'them' | 'you' | 'reroll' }] }
 *   g.result    null, or { win, how, text, turn, pressure, nights, rehearsals, lastNight }
 *               how: 'cleanHands' | 'steppedIn' | 'withoutYou' | 'caught' | 'foiled'
 *   g.log       [{ i, turn, kind, text, night?, ...details }], see the kinds below
 *   g.ledger    every change to Pressure: { turn, amount, asked, from, to, cause, text }
 *               cause: { kind: 'time' | 'card' | 'jumpy' | 'bolt' | 'crack' | 'silence'
 *               | 'feast', who?, card?, how?, slot?, mouths? }
 *   g.soaked    every hit cancelled by taking the heat: { turn, who, amount, cause,
 *               cards, text }
 *   g.tally     counters for the simulator: { bolts, heat, cracks, lieLow, nights:
 *               [{ night, turn, pressure, rehearsals, chance }] }
 *
 * Views (none of them changes g)
 *   ETE.band(g)            the band you are in: { key, name, title, effect, min, max,
 *                          index, bolt (what a bolt costs now) }
 *   ETE.nerve(g, slot)     { slot, who, secured, intelUp, intel, needs, cards, tags,
 *                          rehearsals, rehearsalBonus, fit (true, false, null when the
 *                          Intel is face down), fitChance, misfit, misfitPenalty,
 *                          rival, rivalWho, total, totalIfFit, totalIfMisfit, chance,
 *                          chanceIfFit, chanceIfMisfit, chanceExpected }
 *   ETE.odds(g)            { night, canTry, known, slots: [nerve rows for each slot
 *                          still to roll], weakest, tonight, best, worst, expected,
 *                          second: null or { how, tonight, best, worst, expected } }
 *   ETE.stepInOdds(g)      during a crack: { slot, who, nerve, how, first, later,
 *                          chance, best, worst, expected, known }; otherwise null
 *   ETE.forecast(g)        { pressure, band, boltCost, crackCost, endOfTurn: { items,
 *                          total, after, lastNight, drain, outcome }, next: the next band }
 *                          items, total and after only add up time and the Jumpy.
 *                          outcome is where the turn would really end if nobody took
 *                          the heat, bands and bolts included: { after, added,
 *                          lastNight, bands, lose: [{ who, card, why }], bolts:
 *                          [{ who, slot, cost }], steps: [{ cause, who, amount, text }] };
 *                          null while a question is open or a night is on.
 *   ETE.ledger(g)          { pressure, added, removed, groups: [{ key, who, name,
 *                          total, added, removed, items }], soaked }
 *   ETE.cardDef(id), ETE.cardName(id), ETE.tags(g, who), ETE.slotOf(g, who),
 *   ETE.costText(who), ETE.boltCost(g), ETE.crackCost(g, slot),
 *   ETE.rehearsalBonus(g), ETE.bandOf(pressure), ETE.rollDie(g) (for tests)
 *
 * Log kinds
 *   setup, turn, draw, shuffle, market, intel, act, effect, remove, tuck, reveal,
 *   pool, pressure, heat, band, lose, bolt, recruit, slot, ask, feast, silence,
 *   lieLow, discard, night, nerve, roll, hold, crack, choice, rehearsal, result.
 *   A stack can be retold from the log: recruit starts it at none, tuck adds
 *   one, lose and heat take one, bolt empties it, and a silence entry lists in
 *   `lost` each card it took from under somebody else: [{ who, card, cards }].
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ETE = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VERSION = '0.4';

  // ---------------------------------------------------------------- numbers

  // Every number in the game that might be tuned. Nothing below this table
  // has a number of its own, apart from the card and people tables.
  const RULES = {
    // Cards and the market
    handSize: 5,
    starterCopies: { coffers: 5, friends: 3 },
    marketSize: 3,

    // Tucking
    stackCap: 2,             // the most cards under one person
    commitsPerPerson: 1,     // commits under each person in the plan, each turn
    slotNeedsCards: 1,       // cards someone needs under them to be slotted
    earlyTucksPerCard: 1,    // option early=play: tucks each of their cards allows

    // Spending
    recruitsPerTurn: 1,
    slotsPerTurn: 1,
    asksPerTurn: 1,
    askCost: 3,              // Influence
    steadiesPerTurn: 1,
    steadyCost: 3,           // Money and Influence, any mix
    feastsPerGame: 1,
    feastCost: 6,            // any mix
    feastDrop: 3,
    silencesPerGame: 1,
    silencePressure: 3,

    // Pressure
    pressureMax: 20,
    timePressure: 1,         // every turn
    jumpyPressure: 1,        // each Jumpy person in the plan, every turn
    mouthsPerPressure: 2,    // option clock=mouths: crew members per point
    mouthsMin: 1,
    bandStarts: { calm: 0, restless: 5, uneasy: 10, reckless: 15, breaking: 20 },
    boltCost: { calm: 1, restless: 1, uneasy: 2, reckless: 3, breaking: 0 },
    boltCostFlat: 2,         // option bolt=flat
    bandCardLoss: { calm: 0, restless: 0, uneasy: 1, reckless: 1, breaking: 0 },
    heatCardLoss: 1,         // cards lost to take the heat; they must keep at least one
    drainCards: 1,           // option drain=rounds

    // The night
    dieSides: 6,
    oneAlwaysHolds: true,
    misfitPenalty: 2,
    rivalPenalty: 1,
    rehearsalBonus: 1,       // option rehearsal=1
    rehearsalBonusBig: 2,    // option rehearsal=2
    crackCost: 2,            // option crack=2
    crackCostBig: 3,         // option crack=3
    crackCostDeeper: { area: 1, access: 2, method: 3 },
    crackCardLoss: 1,
    rerollsPerNight: 1,      // option there=reroll

    // Setup
    intelKnownAtStart: 1,
  };

  // ------------------------------------------------------------------ names

  const SLOTS = ['area', 'access', 'method'];
  const SLOT_NAMES = { area: 'Area', access: 'Access', method: 'Method' };
  const SLOT_HELP = {
    area: 'Where it happens.',
    access: 'Who gets near him.',
    method: 'How it is done.',
  };

  const TAGS = {
    court: { name: 'Court' },
    women: { name: 'Women' },
    gold: { name: 'Gold' },
    steel: { name: 'Steel' },
    street: { name: 'Street' },
    stage: { name: 'Stage' },
    vials: { name: 'Vials' },
  };

  // ------------------------------------------------------------------ cards

  // action: a list, done top to bottom. Each step is one of
  //   { money }, { inf }, { pressure }, { draw }, { tuckMore }, { flip },
  //   { recruits }, { freeRecruit }, { removeSelf }.
  // resource: { money, inf, pressure }.
  const CARDS = {
    coffers: { name: 'Family Coffers', owner: null, mark: null, bad: false,
      action: [{ money: 2 }], actionText: '+2 Money',
      resource: { money: 1 }, resourceText: '+1 Money' },
    friends: { name: 'Old Friends', owner: null, mark: null, bad: false,
      action: [{ inf: 2 }], actionText: '+2 Influence',
      resource: { inf: 1 }, resourceText: '+1 Influence' },

    dinner: { name: 'Dinner Invitation', owner: 'aurelia', mark: 'court', bad: false,
      action: [{ recruits: 2 }], actionText: 'Recruit twice this turn',
      resource: { inf: 2 }, resourceText: '+2 Influence' },
    tallTales: { name: 'Tall Tales', owner: 'aurelia', mark: 'women', bad: true,
      action: [{ pressure: 2 }, { inf: 4 }], actionText: '+2 Pressure, +4 Influence',
      resource: { pressure: 1 }, resourceText: '+1 Pressure' },

    purse: { name: "Veterans' Purse", owner: 'gaius', mark: 'steel', bad: false,
      action: [{ money: 1 }, { tuckMore: 1 }], actionText: '+1 Money, tuck 1 more',
      resource: { money: 2 }, resourceText: '+2 Money' },
    brawl: { name: 'Barracks Brawl', owner: 'gaius', mark: 'street', bad: true,
      action: [{ pressure: 2 }, { freeRecruit: true }], actionText: '+2 Pressure; your recruit this turn is free',
      resource: { pressure: 1 }, resourceText: '+1 Pressure' },

    muscle: { name: 'Muscle for Hire', owner: 'marcus', mark: 'street', bad: false,
      action: [{ money: 3 }], actionText: '+3 Money',
      resource: { money: 2 }, resourceText: '+2 Money' },
    knowsMan: { name: 'Knows a Man', owner: 'marcus', mark: 'stage', bad: false,
      action: [{ draw: 2 }], actionText: 'Draw 2 cards',
      resource: { money: 1 }, resourceText: '+1 Money' },

    pillow: { name: 'Pillow Talk', owner: 'felix', mark: 'stage', bad: false,
      action: [{ flip: 1 }], actionText: 'Flip one Intel',
      resource: { inf: 2 }, resourceText: '+2 Influence' },
    husband: { name: 'A Jealous Husband', owner: 'felix', mark: 'vials', bad: true,
      action: [{ pressure: 2 }, { draw: 3 }], actionText: '+2 Pressure, draw 3 cards',
      resource: { pressure: 1 }, resourceText: '+1 Pressure' },

    opening: { name: 'Opening Night', owner: 'livia', mark: 'stage', bad: false,
      action: [{ money: 2 }, { inf: 2 }], actionText: '+2 Money, +2 Influence',
      resource: { money: 1, inf: 1 }, resourceText: '+1 Money, +1 Influence' },
    mask: { name: 'A Mask for Every Face', owner: 'livia', mark: 'women', bad: false,
      action: [{ inf: 1 }, { tuckMore: 1 }], actionText: '+1 Influence, tuck 1 more',
      resource: { inf: 1 }, resourceText: '+1 Influence' },

    openPurse: { name: 'Open Purse', owner: 'titus', mark: 'gold', bad: false,
      action: [{ money: 4 }], actionText: '+4 Money',
      resource: { money: 3 }, resourceText: '+3 Money' },
    interest: { name: 'Interest Due', owner: 'titus', mark: 'court', bad: true,
      action: [{ pressure: 1 }, { money: 5 }], actionText: '+1 Pressure, +5 Money',
      resource: { money: -2 }, resourceText: '−2 Money' },

    changing: { name: 'Changing of the Guard', owner: 'cassius', mark: 'steel', bad: false,
      action: [{ tuckMore: 2 }], actionText: 'Tuck 2 more',
      resource: { inf: 2 }, resourceText: '+2 Influence' },
    firmWord: { name: 'Firm Word', owner: 'cassius', mark: 'court', bad: false,
      action: [{ pressure: -2 }, { removeSelf: true }], actionText: '−2 Pressure, then remove this card from the game',
      resource: { inf: 1 }, resourceText: '+1 Influence' },

    errand: { name: 'Discreet Errand', owner: 'sextus', mark: 'vials', bad: false,
      action: [{ flip: 1 }], actionText: 'Flip one Intel',
      resource: { money: 2 }, resourceText: '+2 Money' },
    nervous: { name: 'Nervous Hands', owner: 'sextus', mark: 'street', bad: true,
      action: [{ pressure: 2 }, { tuckMore: 2 }], actionText: '+2 Pressure, tuck 2 more',
      resource: { pressure: 1 }, resourceText: '+1 Pressure' },
  };
  for (const key of Object.keys(CARDS)) CARDS[key].key = key;

  // ----------------------------------------------------------------- people

  const PEOPLE = {
    aurelia: { name: 'Aurelia', title: 'the Socialite', kind: 'willing', pron: 'she',
      cost: { inf: 3 }, tags: ['court', 'women', 'gold'], rival: 'marcus', jumpy: false,
      cards: ['dinner', 'tallTales'],
      lines: {
        hold: 'Aurelia laughs at the right moment, and the room looks at her and not the door.',
        crack: 'Aurelia sees a face she knows, and remembers how much she has to lose.',
        bolt: 'Aurelia sends her regrets. She is at her villa in Baiae and expects to be for some time.',
      } },
    gaius: { name: 'Gaius', title: 'the Military Man', kind: 'willing', pron: 'he',
      cost: { money: 3 }, tags: ['steel', 'street'], rival: 'livia', jumpy: false,
      cards: ['purse', 'brawl'],
      lines: {
        hold: 'Gaius stands where he was told to stand. He has done harder things for worse men.',
        crack: "Gaius hears the Guard's challenge and answers it like a soldier: loudly, and at once.",
        bolt: 'Gaius has rejoined his legion. The letter is three lines long.',
      } },
    marcus: { name: 'Marcus', title: 'the Lout', kind: 'willing', pron: 'he',
      cost: { money: 2 }, tags: ['street', 'stage'], rival: 'aurelia', jumpy: true,
      cards: ['muscle', 'knowsMan'],
      lines: {
        hold: 'Marcus is, for once, exactly where he should be, and sober.',
        crack: 'Marcus stopped for one drink. Then he told the tavern why he needed it.',
        bolt: 'Marcus is gone. So is your second-best cloak.',
      } },
    felix: { name: 'Felix', title: 'the Womaniser', kind: 'willing', pron: 'he',
      cost: { inf: 2 }, tags: ['vials', 'stage'], rival: 'titus', jumpy: false,
      cards: ['pillow', 'husband'],
      lines: {
        hold: 'Felix smiles, and a door that should be locked is not.',
        crack: 'Felix is recognised by a husband.',
        bolt: 'Felix has left the city by a window.',
      } },
    livia: { name: 'Livia', title: 'the Actress', kind: 'willing', pron: 'she',
      cost: { money: 2 }, tags: ['stage', 'women'], rival: 'gaius', jumpy: false,
      cards: ['opening', 'mask'],
      lines: {
        hold: 'Livia plays the part as if the house were full.',
        crack: 'Livia forgets her line. It has never happened before.',
        bolt: 'Livia has taken a touring part. Six months, in the provinces.',
      } },
    titus: { name: 'Titus', title: 'the Moneylender', kind: 'ambitious', pron: 'he',
      cost: { inf: 4 }, tags: ['gold', 'court'], rival: 'felix', jumpy: false,
      cards: ['openPurse', 'interest'],
      lines: {
        hold: 'Titus counts out the coin, and his hands do not shake.',
        crack: 'Titus works out what he stands to lose, to the last sesterce, and stays at home.',
        bolt: 'Titus has called in your debts and shut his door.',
      } },
    cassius: { name: 'Cassius', title: 'the Praetorian', kind: 'ambitious', pron: 'he',
      cost: { money: 3, inf: 2 }, tags: ['steel', 'court'], rival: 'sextus', jumpy: false,
      cards: ['changing', 'firmWord'],
      lines: {
        hold: 'Cassius gives the watchword. The Guard lets him pass.',
        crack: 'Cassius looks up at the standards and remembers his oath.',
        bolt: 'Cassius is back on duty at the palace gate. He does not meet your eye.',
      } },
    sextus: { name: 'Sextus', title: 'the Poisoner', kind: 'ambitious', pron: 'he',
      cost: { money: 4 }, tags: ['vials', 'street'], rival: 'cassius', jumpy: true,
      cards: ['errand', 'nervous'],
      lines: {
        hold: 'Sextus measures the dose twice and pours once.',
        crack: "Sextus's hands shake. Half the vial goes on the floor.",
        bolt: "Sextus's shop is shuttered. The neighbours say he left before dawn.",
      } },
  };
  for (const id of Object.keys(PEOPLE)) PEOPLE[id].id = id;
  const ALL_PEOPLE = Object.keys(PEOPLE);
  const WILLING = ALL_PEOPLE.filter((p) => PEOPLE[p].kind === 'willing');
  const AMBITIOUS = ALL_PEOPLE.filter((p) => PEOPLE[p].kind === 'ambitious');

  // ------------------------------------------------------------------ intel

  const INTEL = {
    theatre: { slot: 'area', name: 'The Theatre', quirk: null, needs: 'stage',
      line: 'He never misses a first night.' },
    palace: { slot: 'area', name: 'The Palace', quirk: null, needs: 'court',
      line: 'He rarely leaves it.' },
    streets: { slot: 'area', name: 'The Streets', quirk: 'Creature of Habit', needs: 'street',
      line: 'The same walk, the same hour, every day.' },
    wife: { slot: 'access', name: 'His wife', quirk: 'Take My Wife, Please', needs: 'women',
      line: 'He trusts whoever she trusts.' },
    actors: { slot: 'access', name: 'The company of actors', quirk: null, needs: 'stage',
      line: 'He keeps actors about him.' },
    theGuard: { slot: 'access', name: 'The Guard', quirk: null, needs: 'steel',
      line: 'Only his Praetorians get near him.' },
    poison: { slot: 'method', name: 'Poison', quirk: null, needs: 'vials',
      line: 'He drinks deep and never looks at the cup.' },
    blade: { slot: 'method', name: 'A blade on his blind side', quirk: 'Partially Blind', needs: 'steel',
      line: 'He sees nothing on his left.' },
    gold: { slot: 'method', name: 'Gold', quirk: null, needs: 'gold',
      line: 'Pay the man who tastes his food.' },
  };
  for (const id of Object.keys(INTEL)) INTEL[id].id = id;
  const INTEL_BY_SLOT = {};
  for (const s of SLOTS) INTEL_BY_SLOT[s] = Object.keys(INTEL).filter((id) => INTEL[id].slot === s);

  // ------------------------------------------------------------------ bands

  // min, max, bolt and lose are read from RULES each time they are asked for.
  const BAND_KEYS = ['calm', 'restless', 'uneasy', 'reckless', 'breaking'];
  const BAND_TEXT = {
    calm: { name: 'Calm', title: null },
    restless: { name: 'Restless', title: 'The Ambitious stir.' },
    uneasy: { name: 'Uneasy', title: 'Whispers reach the palace.' },
    reckless: { name: 'Reckless', title: 'Arrests.' },
    breaking: { name: 'Breaking', title: 'The crew goes without you.' },
  };
  const loseText = (n) => `Everyone in the plan loses ${n === 1 ? 'a card' : `${n} cards`}.`;
  const BANDS = BAND_KEYS.map((key, i) => {
    const b = { key, name: BAND_TEXT[key].name, title: BAND_TEXT[key].title };
    const live = (prop, get) => Object.defineProperty(b, prop, { enumerable: true, get });
    live('effect', () => {
      if (key === 'restless') return `Shuffle ${listText(AMBITIOUS.map(pname))} into the market deck.`;
      if (key === 'breaking') return `If Pressure is still ${RULES.pressureMax} at the end of the turn, the last night happens.`;
      return RULES.bandCardLoss[key] ? loseText(RULES.bandCardLoss[key]) : null;
    });
    live('min', () => RULES.bandStarts[key]);
    live('max', () => (i + 1 < BAND_KEYS.length ? RULES.bandStarts[BAND_KEYS[i + 1]] - 1 : RULES.pressureMax));
    live('bolt', () => RULES.boltCost[key]);
    live('lose', () => RULES.bandCardLoss[key]);
    return b;
  });

  // ---------------------------------------------------------------- options

  // The switches. The first value of each is the default. Help text with a
  // number in it reads the number from RULES.
  const opt = (key, label, help, values) => ({ key, label, help, values });
  const val = (id, label, help) => {
    const v = { id, label };
    Object.defineProperty(v, 'help', { enumerable: true, get: typeof help === 'function' ? help : () => help });
    return v;
  };
  const OPTIONS = [
    opt('drain', 'How nerve wears away', 'What makes people in the plan lose cards.', [
      val('events', 'Events only', 'People lose cards only when something happens: a band, a crack, taking the heat.'),
      val('rounds', 'Every turn', 'At the end of each turn, each person in the plan who did not get a card tucked under them that turn loses a card. Bands still apply.'),
    ]),
    opt('heat', 'Taking the heat', 'Who may lose a card to cancel a hit of Pressure.', [
      val('own', 'Their own', 'Someone in the plan may take the heat for Pressure they caused themselves: their own bad card, or being Jumpy.'),
      val('any', 'Anyone', 'Anyone in the plan with a card to spare may take the heat for any Pressure a person caused, bolts and cracks included.'),
      val('off', 'Nobody', 'Nobody can take the heat.'),
    ]),
    opt('tuck', 'What may be tucked', 'Which cards may go under which people. A bad card only ever goes under its owner.', [
      val('any', 'Anything', 'Any card under anyone.'),
      val('norival', 'Not under a rival', "A card never goes under its owner's rival."),
      val('nostarters', 'No starters', 'Starter cards cannot be tucked at all.'),
    ]),
    opt('early', 'Nerve before the slot', 'How someone gains cards before they are in the plan.', [
      val('act', 'Act with their card', 'Act with one of their cards and it is tucked under them.'),
      val('play', 'Play their card', 'When you act with or reveal one of their cards, you may tuck one other card from your hand under them. The card itself is not tucked.'),
    ]),
    opt('marks', 'Marks on tucked cards', 'Whether a tucked card can make someone fit a slot.', [
      val('on', 'Marks count', 'Someone fits if they, or any card tucked under them, shows the tag the Intel needs.'),
      val('off', 'Nerve only', "Tucked cards add nerve only. Only the person's own tags count for fit."),
    ]),
    opt('bolt', 'What a bolt costs', 'What happens when someone in the plan runs out of cards.', [
      val('band', 'By band', () => `A bolt costs more as Pressure climbs: ${BANDS.filter((b) => b.key !== 'breaking').map((b) => `+${b.bolt} when ${b.name}`).join(', ')}.`),
      val('flat', 'Flat', () => `A bolt always costs +${RULES.boltCostFlat}.`),
      val('gone', 'Gone for good', 'The band cost, and the person can never go back into the plan.'),
    ]),
    opt('night', 'What the night asks', 'How the rolls on the night work.', [
      val('secure', 'Slot by slot', 'Each slot is rolled in order. A slot that holds stays secured on later nights.'),
      val('all', 'All at once', 'Nothing stays secured between nights. All three must hold on the same night.'),
      val('weakest', 'The weakest link', 'One roll against the lowest nerve in the plan. A hold wins the game.'),
    ]),
    opt('rehearsal', 'What a rehearsal adds', 'What each called-off night adds to every later roll.', [
      val('1', 'A little', () => `+${RULES.rehearsalBonus} to every later roll.`),
      val('2', 'A lot', () => `+${RULES.rehearsalBonusBig} to every later roll.`),
      val('0', 'Nothing', 'Nothing. A called-off night teaches the crew nothing.'),
    ]),
    opt('crack', 'What calling it off costs', 'The Pressure for a night that is called off.', [
      val('2', 'The usual', () => `+${RULES.crackCost} Pressure.`),
      val('deeper', 'Deeper is dearer', () => `+${RULES.crackCostDeeper.area} at Area, +${RULES.crackCostDeeper.access} at Access, +${RULES.crackCostDeeper.method} at Method.`),
      val('3', 'Dear', () => `+${RULES.crackCostBig} Pressure.`),
    ]),
    opt('there', 'When someone cracks', 'What you can do about a crack, apart from calling the night off.', [
      val('stepin', 'Step in', 'You may take their place and roll again. But you have been seen: if that roll or any later roll tonight cracks, you are caught.'),
      val('reroll', 'Try again', () => (RULES.rerollsPerNight === 1 ? 'Once a night you may re-roll one crack at no risk.' : `${RULES.rerollsPerNight} times a night you may re-roll a crack at no risk.`)),
      val('never', 'Nothing', 'Every crack calls the night off.'),
    ]),
    opt('intel', 'What you know at the start', 'How much of the Intel starts face up.', [
      val('one', 'One thing', 'One of the three Intel cards starts face up.'),
      val('hidden', 'Nothing', 'All three start face down.'),
      val('open', 'Everything', 'All three start face up.'),
      val('cased', 'Case the place', "One starts face up, and slotting someone turns that slot's Intel face up."),
    ]),
    opt('clock', 'What time costs', 'The Pressure that comes at the end of every turn.', [
      val('time', 'Time passing', () => `+${RULES.timePressure} Pressure at the end of every turn.`),
      val('mouths', 'Mouths to feed', () => `No flat +${RULES.timePressure}. At the end of each turn Pressure rises by one for every ${RULES.mouthsPerPressure} people in your crew, rounded up, and by at least ${RULES.mouthsMin}.`),
    ]),
  ];

  function defaultOpts() {
    const o = {};
    for (const op of OPTIONS) o[op.key] = op.values[0].id;
    return o;
  }

  function readOpts(given) {
    const o = defaultOpts();
    if (given == null) return o;
    assert(typeof given === 'object', 'Options must be an object, such as { night: "all" }.');
    for (const key of Object.keys(given)) {
      const op = OPTIONS.find((x) => x.key === key);
      assert(op, `There is no option called "${key}". The options are: ${OPTIONS.map((x) => x.key).join(', ')}.`);
      const v = String(given[key]);
      assert(op.values.some((x) => x.id === v), `The option "${key}" cannot be "${v}". It can be: ${op.values.map((x) => x.id).join(', ')}.`);
      o[key] = v;
    }
    return o;
  }

  // -------------------------------------------------------------------- rng

  // mulberry32; the state is an int32 kept on the game.
  function rand(g) {
    let t = (g.rng = (g.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(g, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand(g) * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function rollDie(g) { return 1 + Math.floor(rand(g) * RULES.dieSides); }

  // Any seed is treated as text and hashed to an int32, so the seed shown to
  // the player (always a string) reproduces the game.
  function seedFrom(value) {
    const s = String(value);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h | 0;
  }

  // ---------------------------------------------------------------- helpers

  function assert(cond, msg) { if (!cond) throw new Error(msg); }
  // A name of our own in a table, not one every object has (such as "constructor").
  const own = (table, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const cardKey = (id) => String(id).replace(/\d+$/, '');
  function cardDef(id) { return CARDS[cardKey(id)] || null; }
  function cardName(id) { const c = cardDef(id); return c ? `${c.bad ? '✗ ' : ''}${c.name}` : String(id); }
  const cname = cardName;

  const pname = (who) => (own(PEOPLE, who) ? PEOPLE[who].name : String(who));
  const him = (who) => (PEOPLE[who].pron === 'she' ? 'her' : 'him');
  const his = (who) => (PEOPLE[who].pron === 'she' ? 'her' : 'his');
  const His = (who) => (PEOPLE[who].pron === 'she' ? 'Her' : 'His');
  const sname = (slot) => SLOT_NAMES[slot];
  const tname = (tag) => TAGS[tag].name;

  const count = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;
  const cardsText = (n) => count(n, 'card');
  const plain = (n) => (n < 0 ? `−${-n}` : String(n));
  function listText(items) {
    if (items.length <= 1) return items.join('');
    return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
  }
  function payText(pay) {
    const parts = [];
    if (pay.money) parts.push(`${pay.money} Money`);
    if (pay.inf) parts.push(`${pay.inf} Influence`);
    return parts.length ? parts.join(' and ') : 'nothing';
  }
  function costText(who) {
    const c = PEOPLE[who].cost;
    const parts = [];
    if (c.money) parts.push(`${c.money} Money`);
    if (c.inf) parts.push(`${c.inf} Influence`);
    return parts.join(' + ');
  }

  function starterIds() {
    const ids = [];
    for (const key of Object.keys(RULES.starterCopies)) {
      for (let i = 1; i <= RULES.starterCopies[key]; i++) ids.push(`${key}${i}`);
    }
    return ids;
  }

  function take(arr, x) {
    const i = arr.indexOf(x);
    if (i >= 0) arr.splice(i, 1);
    return i >= 0;
  }

  function slotOf(g, who) {
    for (const s of SLOTS) if (g.plan[s] === who) return s;
    return null;
  }
  function planPeople(g) { return SLOTS.map((s) => g.plan[s]).filter(Boolean); }

  function bandOf(pressure) {
    let b = BANDS[0];
    for (const x of BANDS) if (pressure >= x.min) b = x;
    return b;
  }
  function boltCost(g) {
    return g.opts.bolt === 'flat' ? RULES.boltCostFlat : RULES.boltCost[bandOf(g.pressure).key];
  }
  function crackCost(g, slot) {
    if (g.opts.crack === 'deeper') return RULES.crackCostDeeper[slot];
    return g.opts.crack === '3' ? RULES.crackCostBig : RULES.crackCost;
  }
  function rehearsalBonus(g) {
    if (g.opts.rehearsal === '0') return 0;
    return g.opts.rehearsal === '2' ? RULES.rehearsalBonusBig : RULES.rehearsalBonus;
  }

  function say(g, kind, text, data) {
    const e = { i: g.log.length, turn: g.turn, kind, text };
    if (g.night) e.night = g.night.last ? 'last' : g.night.n;
    if (data) for (const k of Object.keys(data)) e[k] = data[k];
    g.log.push(e);
    return e;
  }

  // ------------------------------------------------------------ cards moving

  const ZONES = ['deck', 'hand', 'play', 'discard', 'removed'];

  function draw(g, n, why) {
    const got = [];
    for (let i = 0; i < n; i++) {
      if (g.deck.length === 0) {
        if (g.discard.length === 0) break;
        g.deck = shuffle(g, g.discard.splice(0));
        say(g, 'shuffle', 'Your deck has run out. You shuffle your discard pile into a new deck.', { cards: g.deck.length });
      }
      const id = g.deck.pop();
      g.hand.push(id);
      got.push(id);
    }
    let text;
    if (!got.length) text = 'There are no cards left to draw.';
    else if (got.length < n) text = `You draw ${listText(got.map(cname))}. That is all there is.`;
    else text = `You draw ${listText(got.map(cname))}.`;
    say(g, 'draw', text, { cards: got, wanted: n, why });
    return got;
  }

  function tuck(g, id, who, how, text) {
    g.stacks[who].push(id);
    g.t.tucked[who] = true;
    say(g, 'tuck', text, { card: id, who, how, cards: g.stacks[who].length });
  }

  // The top card goes to the discard pile. Returns the card, or null.
  function loseTop(g, who, why) {
    const st = g.stacks[who];
    if (!st || !st.length) return null;
    const id = st.pop();
    g.discard.push(id);
    const left = st.length ? `${cardsText(st.length)} left under ${him(who)}` : `${PEOPLE[who].pron === 'she' ? 'She' : 'He'} has none left`;
    // A band or a crack is announced just before. The drain has no line of its own, so say why here.
    const lead = why === 'drain' ? `No card was tucked under ${pname(who)} this turn. ` : '';
    say(g, 'lose', `${lead}${pname(who)} loses ${cname(id)}. ${left}.`, { who, card: id, cards: st.length, why });
    return id;
  }

  function flipIntel(g, slot, why) {
    const it = g.intel[slot];
    if (it.up) return false;
    it.up = true;
    const d = INTEL[it.card];
    say(g, 'intel', `${sname(slot)}: ${d.name}. ${d.line} Whoever takes ${sname(slot)} should show ${tname(d.needs)}.`,
      { slot, card: it.card, needs: d.needs, why });
    return true;
  }

  // What stops this card going under this person, or null. Used by commit,
  // steady and the early tuck.
  function tuckBar(g, id, who) {
    const def = cardDef(id);
    if (def.bad && def.owner !== who) return `${cname(id)} is a bad card. It can only be tucked under ${pname(def.owner)}.`;
    if (g.opts.tuck === 'norival' && def.owner && PEOPLE[def.owner].rival === who) {
      return `${cname(id)} is ${pname(def.owner)}'s card. It cannot go under ${his(def.owner)} rival, ${pname(who)}.`;
    }
    if (g.opts.tuck === 'nostarters' && !def.owner) return 'Starter cards cannot be tucked in this game.';
    if (g.stacks[who].length >= RULES.stackCap) return `${pname(who)} already has ${cardsText(RULES.stackCap)}. Nobody can hold more.`;
    return null;
  }

  function commitRoom(g, who) {
    let extraUsed = 0;
    for (const p of Object.keys(g.t.commits)) extraUsed += Math.max(0, g.t.commits[p] - RULES.commitsPerPerson);
    return (g.t.commits[who] || 0) < RULES.commitsPerPerson || extraUsed < g.t.extra;
  }

  // Option early=play. The card of theirs that lets you tuck `id` under
  // `who`: the one you acted with, else one still in your hand to reveal.
  function earlyTrigger(g, id, who) {
    const free = (c) => (g.t.earlyUsed[c] || 0) < RULES.earlyTucksPerCard;
    if (g.t.acted && cardDef(g.t.acted).owner === who && free(g.t.acted)) return g.t.acted;
    for (const h of g.hand) if (h !== id && cardDef(h).owner === who && free(h)) return h;
    return null;
  }
  function earlyBar(g, id, who) {
    if (g.opts.early !== 'play') return 'In this game, the only way to give someone nerve before the plan is to act with one of their cards.';
    if (!g.crew.includes(who)) return `${pname(who)} is not in your crew.`;
    if (slotOf(g, who)) return `${pname(who)} is in the plan. Commit cards to ${him(who)} instead.`;
    if (g.gone.includes(who)) return `${pname(who)} has bolted for good and will take no more cards.`;
    const bar = tuckBar(g, id, who);
    if (bar) return bar;
    if (!earlyTrigger(g, id, who)) return `To tuck a card under ${pname(who)} you need one of ${his(who)} cards: one you acted with, or another in your hand to reveal.`;
    return null;
  }

  // ---------------------------------------------------------------- pressure
  //
  // The engine keeps a list of things still to do (g.todo, last one first).
  // Each step is a small plain object, so the list survives clone() and a
  // save. When a step needs an answer it sets g.await and the list waits.
  // That is how a chain of Pressure can stop for "take the heat?" in the
  // middle of a reveal or at the end of a turn and then carry on.

  const STEP = {};

  function push(g, ...tasks) {
    for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i]) g.todo.push(tasks[i]);
  }

  function run(g) {
    let guard = 0;
    while (g.todo.length && !g.await && g.phase !== 'over') {
      guard += 1;
      if (guard > 10000) throw new Error('The engine is going round in circles. This is a bug in the build, not a rule.');
      const t = g.todo.pop();
      STEP[t.t](g, t);
    }
    if (g.phase === 'over') { g.todo.length = 0; g.await = null; }
    return g;
  }

  function causeText(c) {
    switch (c.kind) {
      case 'time': return c.mouths ? `a crew of ${c.mouths} is hard to keep quiet` : 'time passing';
      case 'card': return `${pname(c.who)}'s ${cname(c.card)}${c.how === 'reveal' ? ', revealed' : ''}`;
      case 'jumpy': return `${pname(c.who)} is Jumpy`;
      case 'bolt': return `${pname(c.who)} bolted`;
      case 'crack': return `${pname(c.who)} cracked`;
      case 'silence': return `the crew saw what you did to ${pname(c.who)}`;
      case 'feast': return 'the Feast';
      default: return 'something happened';
    }
  }

  // Who may take the heat for this hit (resolution order, step 1).
  function heatTakers(g, cause) {
    const mode = g.opts.heat;
    if (mode === 'off') return [];
    const spare = (who) => g.stacks[who].length > RULES.heatCardLoss;
    if (mode === 'own') {
      const soakable = cause.kind === 'card' || cause.kind === 'jumpy';
      return soakable && slotOf(g, cause.who) && spare(cause.who) ? [cause.who] : [];
    }
    if (!['card', 'jumpy', 'bolt', 'crack'].includes(cause.kind)) return [];
    return planPeople(g).filter(spare);
  }

  // Steps 1 to 4. `defer` leaves steps 3 and 4 to the caller (a called-off night).
  STEP.pressure = function (g, t) {
    if (!(t.n > 0)) return;
    // At the top of the track the hit moves nothing, so there is nothing to soak.
    const who = g.pressure >= RULES.pressureMax ? [] : heatTakers(g, t.cause);
    if (!who.length) { STEP.hit(g, t); return; }
    g.todo.push({ t: 'hit', n: t.n, cause: t.cause, defer: t.defer });
    const top = {};
    for (const p of who) top[p] = g.stacks[p][g.stacks[p].length - 1];
    const what = `${causeText(t.cause)}: +${t.n} Pressure`;
    const text = who.length === 1
      ? `${cap(what)}. Take the heat? ${pname(who[0])} loses ${his(who[0])} top card, ${cname(top[who[0]])}, and the Pressure is cancelled.`
      : `${cap(what)}. Take the heat? One of ${listText(who.map(pname))} loses their top card and the Pressure is cancelled.`;
    g.await = { type: 'heat', who, top, amount: t.n, cause: t.cause, text };
  };

  // Step 2, then 3 and 4.
  STEP.hit = function (g, t) {
    const from = g.pressure;
    const to = Math.min(RULES.pressureMax, from + t.n);
    const moved = to - from;
    g.pressure = to;
    const why = causeText(t.cause);
    if (moved !== 0) g.ledger.push({ turn: g.turn, amount: moved, asked: t.n, from, to, cause: t.cause, text: why });
    let text;
    if (moved === t.n) text = `+${moved} Pressure: ${why}. Pressure is now ${to} (${bandOf(to).name}).`;
    else if (moved > 0) text = `+${moved} Pressure, not +${t.n}: ${why}. Pressure is now ${to} and cannot go higher.`;
    else text = `Pressure is already ${to} and cannot go higher: ${why}.`;
    say(g, 'pressure', text, { amount: moved, asked: t.n, from, to, band: bandOf(to).key, cause: t.cause, who: t.cause.who || null });
    if (!t.defer) push(g, { t: 'bands' }, { t: 'bolts' });
  };

  function relief(g, n, cause) {
    const from = g.pressure;
    const to = Math.max(0, from - n);
    g.pressure = to;
    const why = causeText(cause);
    if (to !== from) g.ledger.push({ turn: g.turn, amount: to - from, asked: -n, from, to, cause, text: why });
    const text = to === from
      ? `Pressure is already ${to} and cannot go lower: ${why}.`
      : `−${from - to} Pressure: ${why}. Pressure is now ${to} (${bandOf(to).name}).`;
    say(g, 'pressure', text, { amount: to - from, asked: -n, from, to, band: bandOf(to).key, cause, who: cause.who || null });
  }

  // Step 3: each band reached for the first time, lowest first.
  STEP.bands = function (g) {
    for (const b of BANDS) {
      if (b.key === 'calm' || g.bandsFired[b.key] || g.pressure < b.min) continue;
      g.bandsFired[b.key] += 1;
      fireBand(g, b);
    }
  };

  function fireBand(g, b) {
    const head = `${b.name}. ${b.title}`;
    if (b.key === 'restless') {
      const who = g.aside.splice(0);
      g.marketDeck.push(...who);
      shuffle(g, g.marketDeck);
      say(g, 'band', `${head} ${listText(who.map(pname))} are shuffled into the market deck.`, { band: b.key, pressure: g.pressure, who: null, people: who });
      return;
    }
    if (b.key === 'breaking') {
      say(g, 'band', `${head} If Pressure is still ${RULES.pressureMax} at the end of the turn, the last night happens.`, { band: b.key, pressure: g.pressure, who: null });
      return;
    }
    const n = RULES.bandCardLoss[b.key];
    const hit = planPeople(g);
    say(g, 'band', hit.length ? `${head} ${loseText(n)}` : `${head} Nobody is in the plan, so nobody loses a card.`,
      { band: b.key, pressure: g.pressure, who: null, people: hit, lose: n });
    for (const s of SLOTS) {
      const who = g.plan[s];
      if (!who) continue;
      for (let i = 0; i < n; i++) loseTop(g, who, 'band');
    }
  }

  // Step 4: the first person in the plan with no cards bolts. Their bolt
  // adds Pressure (steps 1 to 4 again), and then we look again.
  STEP.bolts = function (g) {
    for (const s of SLOTS) {
      const who = g.plan[s];
      if (!who || g.stacks[who].length > 0) continue;
      const cost = boltCost(g);
      leaveSlot(g, s, who, null, cost);
      push(g, { t: 'pressure', n: cost, cause: { kind: 'bolt', who } }, { t: 'bolts' });
      return;
    }
  };

  // Someone leaves their slot and goes back to the crew: a bolt.
  function leaveSlot(g, slot, who, pushedBy, cost) {
    const wasSecured = !!g.secured[slot];
    if (g.plan[slot] === who) g.plan[slot] = null;
    g.secured[slot] = false;
    const back = g.stacks[who].splice(0);
    g.discard.push(...back);
    const gone = g.opts.bolt === 'gone';
    if (gone && !g.gone.includes(who)) g.gone.push(who);
    g.tally.bolts += 1;
    let text = PEOPLE[who].lines.bolt;
    text += pushedBy ? ` ${pname(who)} is pushed out of ${sname(slot)} and bolts.` : ` ${pname(who)} bolts from ${sname(slot)}.`;
    if (back.length) text += ` ${His(who)} ${back.length === 1 ? 'card goes' : `${back.length} cards go`} to your discard pile.`;
    if (wasSecured) text += ` ${sname(slot)} is no longer secured.`;
    text += gone ? ` ${pname(who)} will not come back to the plan.` : ` ${pname(who)} is back in your crew with no cards.`;
    say(g, 'bolt', text, { who, slot, cost, how: pushedBy ? 'pushed' : 'empty', by: pushedBy || null, wasSecured, returned: back, gone });
  }

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ------------------------------------------------------------------ setup

  function freshTurn() {
    return {
      acted: null, started: false,
      commits: {}, extra: 0, tucked: {},
      revealed: [], earlyUsed: {},
      recruits: 0, recruitLimit: RULES.recruitsPerTurn, freeRecruit: false,
      slots: 0, asks: 0, steadies: 0,
    };
  }

  function newGame(seed, opts) {
    const given = seed != null ? String(seed).trim() : '';
    const s = given || String(Math.floor(Math.random() * 1e9));
    const o = readOpts(opts);
    const g = {
      version: VERSION,
      seed: s,
      rng: seedFrom(s),
      opts: o,
      turn: 1,
      phase: 'play',
      await: null,
      todo: [],
      pressure: 0,
      rehearsals: 0,
      nights: 0,
      bandsFired: { restless: 0, uneasy: 0, reckless: 0, breaking: 0 },
      intel: {},
      plan: { area: null, access: null, method: null },
      secured: { area: false, access: false, method: false },
      deck: [], hand: [], play: [], discard: [], removed: [],
      stacks: {},
      market: [], marketDeck: [], aside: AMBITIOUS.slice(),
      crew: [], silenced: [], gone: [],
      money: 0, inf: 0,
      feastUsed: 0, silenceUsed: 0,
      t: freshTurn(),
      night: null,
      result: null,
      ledger: [],
      soaked: [],
      log: [],
      tally: { bolts: 0, heat: 0, cracks: 0, lieLow: 0, nights: [] },
    };

    const changed = OPTIONS.filter((op) => o[op.key] !== op.values[0].id).map((op) => `${op.key}: ${o[op.key]}`);
    say(g, 'setup', `A new plot. Seed ${s}.${changed.length ? ` Options changed: ${changed.join(', ')}.` : ''}`, { seed: s, opts: Object.assign({}, o) });

    // Intel: one card from each pile, face down. The others are put away
    // unseen. The shuffles are always spent, so an option does not change the deal.
    for (const slot of SLOTS) {
      const pile = shuffle(g, INTEL_BY_SLOT[slot].slice());
      g.intel[slot] = { card: pile[0], up: false };
    }
    const order = shuffle(g, SLOTS.slice());
    let known = [];
    if (o.intel === 'open') known = SLOTS.slice();
    else if (o.intel !== 'hidden') known = SLOTS.filter((x) => order.indexOf(x) < RULES.intelKnownAtStart);
    if (!known.length) say(g, 'setup', 'You know nothing about the Emperor yet. All three Intel cards are face down.', {});
    for (const slot of known) flipIntel(g, slot, 'setup');

    g.deck = shuffle(g, starterIds());
    draw(g, RULES.handSize, 'setup');

    const willing = shuffle(g, WILLING.slice());
    g.market = willing.slice(0, RULES.marketSize);
    g.marketDeck = willing.slice(RULES.marketSize);
    say(g, 'market', `In the market: ${listText(g.market.map(pname))}.`, { added: g.market.slice(), market: g.market.slice() });

    say(g, 'turn', `Turn ${g.turn}.`, {});
    return g;
  }

  // --------------------------------------------------------------- the turn

  const DO = {};

  function inPlay(g, late, verb) {
    assert(g.phase !== 'spend', late);
    assert(g.phase === 'play', `You cannot ${verb} during the night.`);
  }
  function inSpend(g, what) {
    assert(g.phase !== 'play', `Reveal your hand first. Then you can ${what}.`);
    assert(g.phase === 'spend', `You cannot ${what} during the night.`);
  }
  function person(who) {
    assert(own(PEOPLE, who), 'Say who. There is nobody by that name.');
    return who;
  }
  function slotName(slot) {
    assert(SLOTS.includes(slot), 'Say which slot: area, access or method.');
    return slot;
  }

  // 1. Act.
  DO.act = function (g, m) {
    inPlay(g, 'You have already revealed your hand. Acting comes before that.', 'act');
    assert(!g.t.acted, 'You have already acted this turn. You act with one card a turn.');
    assert(!g.t.started, 'Acting comes first. You have already started tucking cards this turn.');
    const id = m.card;
    assert(g.hand.includes(id), 'That card is not in your hand.');
    const def = cardDef(id);
    let flip = null;
    if (def.action.some((fx) => fx.flip)) {
      const down = SLOTS.filter((s) => !g.intel[s].up);
      if (down.length) {
        assert(down.includes(m.flip), `Choose which Intel to turn face up: ${listText(down.map(sname))}.`);
        flip = m.flip;
      }
    }
    take(g.hand, id);
    g.play.push(id);
    g.t.acted = id;
    const owner = def.owner;
    // Where the card ends up is settled as you play it.
    const stays = owner && g.opts.early === 'act' && g.crew.includes(owner) && !slotOf(g, owner) &&
      !g.gone.includes(owner) && !def.action.some((fx) => fx.removeSelf);
    say(g, 'act', `You act with ${cname(id)}: ${def.actionText}.`, { card: id, who: owner });
    push(g, { t: 'fx', card: id, i: 0, flip }, { t: 'afterAct', card: id, tuckTo: stays ? owner : null });
  };

  // A card's effects happen top to bottom, one step at a time.
  STEP.fx = function (g, t) {
    const def = cardDef(t.card);
    const fx = def.action[t.i];
    if (t.i + 1 < def.action.length) g.todo.push({ t: 'fx', card: t.card, i: t.i + 1, flip: t.flip });
    const cause = { kind: 'card', who: def.owner, card: t.card, how: 'act' };
    if (fx.money) g.money += fx.money;
    if (fx.inf) g.inf += fx.inf;
    if (fx.pressure > 0) push(g, { t: 'pressure', n: fx.pressure, cause });
    if (fx.pressure < 0) relief(g, -fx.pressure, cause);
    if (fx.draw) draw(g, fx.draw, 'card');
    if (fx.tuckMore) {
      if (planPeople(g).length) {
        g.t.extra += fx.tuckMore;
        say(g, 'effect', `You may tuck ${fx.tuckMore} more ${fx.tuckMore === 1 ? 'card' : 'cards'} this turn.`, { card: t.card, effect: 'tuckMore', n: fx.tuckMore });
      } else {
        say(g, 'effect', 'Nobody is in the plan, so there is nobody to tuck more cards under.', { card: t.card, effect: 'tuckMore', n: 0 });
      }
    }
    if (fx.flip) {
      if (t.flip) flipIntel(g, t.flip, 'card');
      else say(g, 'effect', 'All the Intel is already face up, so there is nothing to turn.', { card: t.card, effect: 'flip', n: 0 });
    }
    if (fx.recruits) {
      g.t.recruitLimit = Math.max(g.t.recruitLimit, fx.recruits);
      say(g, 'effect', `You may recruit ${fx.recruits === 2 ? 'twice' : `${fx.recruits} times`} this turn.`, { card: t.card, effect: 'recruits', n: fx.recruits });
    }
    if (fx.freeRecruit) {
      g.t.freeRecruit = true;
      say(g, 'effect', 'Your next recruit this turn costs nothing.', { card: t.card, effect: 'freeRecruit', n: 1 });
    }
    if (fx.removeSelf) {
      take(g.play, t.card);
      g.removed.push(t.card);
      say(g, 'remove', `${cname(t.card)} is removed from the game.`, { card: t.card, who: def.owner, why: 'card' });
    }
  };

  // "If its owner is in your crew and not in the plan, the card then stays with them."
  STEP.afterAct = function (g, t) {
    const who = t.tuckTo;
    if (!who || !g.play.includes(t.card) || !g.crew.includes(who) || slotOf(g, who)) return;
    if (g.stacks[who].length >= RULES.stackCap) {
      say(g, 'effect', `${pname(who)} already has ${cardsText(RULES.stackCap)}, so ${cname(t.card)} stays in play.`, { card: t.card, effect: 'full', n: 0 });
      return;
    }
    take(g.play, t.card);
    const n = g.stacks[who].length + 1;
    tuck(g, t.card, who, 'act', `${cname(t.card)} stays with ${pname(who)}: it is tucked under ${him(who)}. ${pname(who)} now has ${cardsText(n)}.`);
  };

  // 2. Commit.
  DO.commit = function (g, m) {
    inPlay(g, 'You have already revealed your hand. Committing cards comes before that. To tuck a card now, steady someone.', 'commit cards');
    const id = m.card;
    assert(g.hand.includes(id), 'That card is not in your hand.');
    const who = person(m.who);
    assert(g.crew.includes(who), `${pname(who)} is not in your crew.`);
    assert(slotOf(g, who), `${pname(who)} is not in the plan. You can only commit cards to people in the plan.`);
    assert(!g.t.earlyUsed[id], `You are showing ${cname(id)} to tuck another card, so it has to be revealed.`);
    const bar = tuckBar(g, id, who);
    assert(!bar, bar);
    assert(commitRoom(g, who), g.t.extra
      ? `You have no tucks left this turn: one under each person, and ${g.t.extra} more.`
      : `You have already tucked a card under ${pname(who)} this turn. One under each person a turn.`);
    g.t.started = true;
    g.t.commits[who] = (g.t.commits[who] || 0) + 1;
    take(g.hand, id);
    const n = g.stacks[who].length + 1;
    tuck(g, id, who, 'commit', `You tuck ${cname(id)} under ${pname(who)}, who now has ${cardsText(n)}.`);
  };

  // Option early=play.
  DO.earlyTuck = function (g, m) {
    inPlay(g, 'You have already revealed your hand. Tucking cards comes before that.', 'tuck cards');
    const id = m.card;
    assert(g.hand.includes(id), 'That card is not in your hand.');
    const who = person(m.who);
    assert(!g.t.earlyUsed[id], `You are showing ${cname(id)} to tuck another card, so it has to be revealed.`);
    const bar = earlyBar(g, id, who);
    assert(!bar, bar);
    const by = earlyTrigger(g, id, who);
    g.t.started = true;
    g.t.earlyUsed[by] = (g.t.earlyUsed[by] || 0) + 1;
    take(g.hand, id);
    const n = g.stacks[who].length + 1;
    const how = by === g.t.acted ? `You acted with ${cname(by)}` : `You will reveal ${cname(by)}`;
    tuck(g, id, who, 'early', `${how}, so you tuck ${cname(id)} under ${pname(who)}, who now has ${cardsText(n)}.`);
    g.log[g.log.length - 1].by = by;
  };

  // 3. Reveal the rest.
  DO.reveal = function (g) {
    inPlay(g, 'You have already revealed your hand this turn.', 'reveal your hand');
    g.t.started = true;
    const ids = g.hand.splice(0);
    let money = 0;
    let inf = 0;
    const cards = [];
    const hits = [];
    for (const id of ids) {
      const def = cardDef(id);
      const r = def.resource;
      g.play.push(id);
      g.t.revealed.push(id);
      money += r.money || 0;
      inf += r.inf || 0;
      cards.push({ card: id, money: r.money || 0, inf: r.inf || 0, pressure: r.pressure || 0 });
      if (r.pressure > 0) hits.push({ t: 'pressure', n: r.pressure, cause: { kind: 'card', who: def.owner, card: id, how: 'reveal' } });
    }
    // Money and Influence never go below 0.
    g.money = Math.max(0, g.money + money);
    g.inf = Math.max(0, g.inf + inf);
    const text = ids.length
      ? `You reveal ${listText(ids.map((id) => `${cname(id)} (${cardDef(id).resourceText})`))}.`
      : 'You have no cards left to reveal.';
    say(g, 'reveal', text, { cards, money, inf });
    push(g, ...hits, { t: 'revealDone' });
  };

  STEP.revealDone = function (g) {
    g.phase = 'spend';
    say(g, 'pool', `You have ${g.money} Money and ${g.inf} Influence to spend.`, { money: g.money, inf: g.inf });
  };

  // Lie low: instead of steps 1 to 5.
  DO.lieLow = function (g) {
    inPlay(g, 'You can only lie low at the start of your turn, before you do anything else.', 'lie low');
    assert(!g.t.acted && !g.t.started, 'You can only lie low before you do anything else this turn.');
    g.tally.lieLow += 1;
    say(g, 'lieLow', `You lie low and discard your hand (${cardsText(g.hand.length)}). Nothing in it counts.`, { cards: g.hand.length });
    g.discard.push(...g.hand.splice(0));
    endOfTurn(g);
  };

  // 4. Spend.
  function canAfford(g, who) {
    const c = PEOPLE[who].cost;
    return (c.money || 0) <= g.money && (c.inf || 0) <= g.inf;
  }

  // The ways to pay a cost that can be any mix of Money and Influence. Most Money first.
  function splits(g, cost) {
    const out = [];
    for (let m = Math.min(g.money, cost); m >= 0; m--) {
      if (cost - m <= g.inf) out.push({ money: m, inf: cost - m });
    }
    return out;
  }
  function readPay(g, cost, pay, what) {
    const all = splits(g, cost);
    assert(all.length, `${what} costs ${cost}, in Money and Influence, any mix. You have ${g.money} Money and ${g.inf} Influence.`);
    if (pay == null) return all[0];
    const found = all.find((x) => x.money === pay.money && x.inf === pay.inf);
    assert(found, `You cannot pay that way. ${what} costs ${cost}, and you have ${g.money} Money and ${g.inf} Influence.`);
    return found;
  }

  DO.recruit = function (g, m) {
    inSpend(g, 'recruit');
    assert(g.t.recruits < g.t.recruitLimit, g.t.recruitLimit > 1 ? 'You have used all your recruits this turn.' : 'You have already recruited this turn.');
    const who = person(m.who);
    assert(g.market.includes(who), `${pname(who)} is not in the market.`);
    const free = g.t.freeRecruit;
    assert(free || canAfford(g, who), `You cannot afford ${pname(who)}, who costs ${costText(who)}. You have ${g.money} Money and ${g.inf} Influence.`);
    const c = PEOPLE[who].cost;
    const paid = free ? { money: 0, inf: 0 } : { money: c.money || 0, inf: c.inf || 0 };
    g.money -= paid.money;
    g.inf -= paid.inf;
    g.t.freeRecruit = false;
    g.t.recruits += 1;
    take(g.market, who);
    g.crew.push(who);
    g.stacks[who] = [];
    g.discard.push(...PEOPLE[who].cards);
    say(g, 'recruit', `${pname(who)}, ${PEOPLE[who].title}, joins your crew for ${free ? 'nothing' : costText(who)}. ${His(who)} cards, ${listText(PEOPLE[who].cards.map(cname))}, go to your discard pile.`,
      { who, money: paid.money, inf: paid.inf, free, cards: PEOPLE[who].cards.slice() });
  };

  function slotBar(g, who) {
    if (!g.crew.includes(who)) return `${pname(who)} is not in your crew.`;
    if (slotOf(g, who)) return `${pname(who)} is already in ${sname(slotOf(g, who))}. Nobody moves from slot to slot.`;
    if (g.gone.includes(who)) return `${pname(who)} has bolted for good and will not come back to the plan.`;
    if (g.stacks[who].length < RULES.slotNeedsCards) {
      return `${pname(who)} needs at least ${cardsText(RULES.slotNeedsCards)} under ${him(who)} before ${PEOPLE[who].pron} can go into the plan. Act with one of ${his(who)} cards first.`;
    }
    return null;
  }

  DO.slot = function (g, m) {
    inSpend(g, 'put someone in the plan');
    assert(g.t.slots < RULES.slotsPerTurn, 'You have already put someone into the plan this turn.');
    const who = person(m.who);
    const slot = slotName(m.slot);
    const bar = slotBar(g, who);
    assert(!bar, bar);
    const old = g.plan[slot];
    g.t.slots += 1;
    const cost = old ? boltCost(g) : 0;
    const wasSecured = !!g.secured[slot];
    g.plan[slot] = who;
    say(g, 'slot', `You put ${pname(who)} in ${sname(slot)} with ${cardsText(g.stacks[who].length)}${old ? `, in ${pname(old)}'s place` : ''}.`, { who, slot, cards: g.stacks[who].length, pushed: old || null });
    if (old) {
      g.secured[slot] = wasSecured; // so the bolt entry can say what was lost
      leaveSlot(g, slot, old, who, cost);
    }
    g.secured[slot] = false;
    if (g.opts.intel === 'cased') flipIntel(g, slot, 'cased');
    if (old) push(g, { t: 'pressure', n: cost, cause: { kind: 'bolt', who: old } }, { t: 'bolts' });
  };

  DO.ask = function (g, m) {
    inSpend(g, 'ask around');
    assert(g.t.asks < RULES.asksPerTurn, 'You have already asked around this turn.');
    const slot = slotName(m.slot);
    assert(!g.intel[slot].up, `The ${sname(slot)} Intel is already face up.`);
    assert(g.inf >= RULES.askCost, `Asking around costs ${RULES.askCost} Influence. You have ${g.inf}.`);
    g.inf -= RULES.askCost;
    g.t.asks += 1;
    say(g, 'ask', `You ask around, for ${RULES.askCost} Influence.`, { slot, inf: RULES.askCost });
    flipIntel(g, slot, 'ask');
  };

  DO.steady = function (g, m) {
    inSpend(g, 'steady someone');
    assert(g.t.steadies < RULES.steadiesPerTurn, 'You have already steadied someone this turn.');
    const id = m.card;
    assert(g.t.revealed.includes(id) && g.play.includes(id), 'You can only steady someone with a card you revealed this turn.');
    const who = person(m.who);
    assert(slotOf(g, who), `${pname(who)} is not in the plan. You can only steady people in the plan.`);
    const bar = tuckBar(g, id, who);
    assert(!bar, bar);
    const pay = readPay(g, RULES.steadyCost, m.pay, 'Steadying someone');
    g.money -= pay.money;
    g.inf -= pay.inf;
    g.t.steadies += 1;
    take(g.play, id);
    const n = g.stacks[who].length + 1;
    tuck(g, id, who, 'steady', `You steady ${pname(who)}: for ${payText(pay)}, you tuck ${cname(id)} under ${him(who)}. ${pname(who)} now has ${cardsText(n)}.`);
    g.log[g.log.length - 1].pay = pay;
  };

  DO.feast = function (g, m) {
    inSpend(g, 'hold the Feast');
    assert(g.feastUsed < RULES.feastsPerGame, 'You have already held the Feast this game.');
    const pay = readPay(g, RULES.feastCost, m.pay, 'The Feast');
    g.money -= pay.money;
    g.inf -= pay.inf;
    g.feastUsed += 1;
    say(g, 'feast', `You hold the Feast, for ${payText(pay)}.`, { money: pay.money, inf: pay.inf });
    relief(g, RULES.feastDrop, { kind: 'feast' });
  };

  DO.silence = function (g, m) {
    inSpend(g, 'silence someone');
    assert(g.silenceUsed < RULES.silencesPerGame, 'You have already silenced someone this game.');
    const who = person(m.who);
    assert(g.crew.includes(who), `${pname(who)} is not in your crew.`);
    g.silenceUsed += 1;
    const slot = slotOf(g, who);
    if (slot) { g.plan[slot] = null; g.secured[slot] = false; }
    // Both their cards leave the game, wherever they are. `lost` notes the
    // ones that were under somebody else, so the log can say who is a card short.
    const lost = [];
    for (const id of PEOPLE[who].cards) {
      for (const z of ['deck', 'hand', 'play', 'discard']) take(g[z], id);
      for (const p of Object.keys(g.stacks)) {
        if (take(g.stacks[p], id) && p !== who) lost.push({ who: p, card: id, cards: g.stacks[p].length });
      }
      if (!g.removed.includes(id)) g.removed.push(id);
    }
    // Whatever else was under them goes to the discard pile.
    const back = g.stacks[who].splice(0);
    g.discard.push(...back);
    delete g.stacks[who];
    take(g.crew, who);
    take(g.gone, who);
    g.silenced.push(who);
    let text = `You silence ${pname(who)}. ${pname(who)} and ${his(who)} cards, ${listText(PEOPLE[who].cards.map(cname))}, are out of the game.`;
    if (slot) text += ` ${sname(slot)} is empty again.`;
    if (back.length) text += ` The ${back.length === 1 ? 'card' : `${back.length} cards`} under ${him(who)} ${back.length === 1 ? 'goes' : 'go'} to your discard pile.`;
    for (const x of lost) text += ` ${cname(x.card)} was under ${pname(x.who)}, who now has ${x.cards ? cardsText(x.cards) : 'none'}.`;
    say(g, 'silence', text, { who, slot, removed: PEOPLE[who].cards.slice(), returned: back, lost });
    push(g, { t: 'pressure', n: RULES.silencePressure, cause: { kind: 'silence', who } }, { t: 'bolts' });
  };

  // 5. Tonight?
  DO.tonight = function (g) {
    inSpend(g, 'try the night');
    const empty = SLOTS.filter((s) => !g.plan[s]);
    assert(!empty.length, `You cannot try the night yet. ${listText(empty.map(sname))} ${empty.length > 1 ? 'are' : 'is'} empty.`);
    beginNight(g, false);
  };

  // 6. End of turn.
  DO.endTurn = function (g) {
    inSpend(g, 'end your turn');
    endOfTurn(g);
  };

  function endOfTurn(g) {
    push(g,
      { t: 'eotDiscard' },
      g.opts.drain === 'rounds' ? { t: 'eotDrain' } : null,
      { t: 'eotTime' },
      { t: 'eotJumpy', i: 0 }, { t: 'eotJumpy', i: 1 }, { t: 'eotJumpy', i: 2 },
      { t: 'eotMarket' },
      { t: 'eotDraw' },
      { t: 'eotDone' });
  }

  STEP.eotDiscard = function (g) {
    const n = g.hand.length + g.play.length;
    g.discard.push(...g.play.splice(0), ...g.hand.splice(0));
    const lost = g.money + g.inf > 0 ? ` ${cap(payText({ money: g.money, inf: g.inf }))} ${g.money + g.inf === 1 ? 'goes' : 'go'} unspent.` : '';
    say(g, 'discard', `The end of turn ${g.turn}.${n ? ` You discard ${cardsText(n)}.` : ''}${lost}`, { cards: n, money: g.money, inf: g.inf });
    g.money = 0;
    g.inf = 0;
  };

  // Option drain=rounds.
  STEP.eotDrain = function (g) {
    for (const s of SLOTS) {
      const who = g.plan[s];
      if (!who || g.t.tucked[who]) continue;
      for (let i = 0; i < RULES.drainCards; i++) loseTop(g, who, 'drain');
    }
    push(g, { t: 'bolts' });
  };

  STEP.eotTime = function (g) {
    if (g.opts.clock === 'mouths') {
      const n = Math.max(RULES.mouthsMin, Math.ceil(g.crew.length / RULES.mouthsPerPressure));
      push(g, { t: 'pressure', n, cause: { kind: 'time', mouths: g.crew.length } });
    } else {
      push(g, { t: 'pressure', n: RULES.timePressure, cause: { kind: 'time' } });
    }
  };

  STEP.eotJumpy = function (g, t) {
    const who = g.plan[SLOTS[t.i]];
    if (who && PEOPLE[who].jumpy) push(g, { t: 'pressure', n: RULES.jumpyPressure, cause: { kind: 'jumpy', who } });
  };

  STEP.eotMarket = function (g) {
    const added = [];
    while (g.market.length < RULES.marketSize && g.marketDeck.length) {
      const who = g.marketDeck.shift();
      g.market.push(who);
      added.push(who);
    }
    if (added.length) say(g, 'market', `${listText(added.map(pname))} ${added.length > 1 ? 'come' : 'comes'} to the market.`, { added, market: g.market.slice() });
  };

  STEP.eotDraw = function (g) {
    draw(g, RULES.handSize, 'turn');
  };

  STEP.eotDone = function (g) {
    if (g.pressure >= RULES.pressureMax) { beginNight(g, true); return; }
    g.turn += 1;
    g.t = freshTurn();
    g.phase = 'play';
    say(g, 'turn', `Turn ${g.turn}.`, {});
  };

  // -------------------------------------------------------------- the night

  function holds(roll, total) {
    return (RULES.oneAlwaysHolds && roll === 1) || roll <= total;
  }
  function chanceOf(total) {
    return clamp(total, RULES.oneAlwaysHolds ? 1 : 0, RULES.dieSides) / RULES.dieSides;
  }
  function holdsOnText(total) {
    if (total >= RULES.dieSides) return 'holds on any roll';
    if (total <= 1) return RULES.oneAlwaysHolds ? 'holds only on a 1' : (total === 1 ? 'holds only on a 1' : 'cannot hold');
    return `holds on ${total} or less`;
  }

  function beginNight(g, last) {
    if (g.opts.night === 'all') for (const s of SLOTS) g.secured[s] = false;
    if (!last) g.nights += 1;
    g.phase = 'night';
    g.night = { n: g.nights, last, slot: null, steppedIn: false, rerolls: 0, won: false, rolls: [] };
    if (last) {
      say(g, 'night', `Pressure is ${g.pressure}. The crew goes without you. This is the last night, and you can only watch.`, { last: true, pressure: g.pressure });
    } else {
      const chance = trueChance(g);
      g.tally.nights.push({ night: g.nights, turn: g.turn, pressure: g.pressure, rehearsals: g.rehearsals, chance });
      say(g, 'night', `Night ${g.nights}. You try it tonight.`, { last: false, pressure: g.pressure, rehearsals: g.rehearsals });
    }
    push(g, { t: 'nightNext' });
  }

  // Line up the next roll, or end the night if there is none.
  STEP.nightNext = function (g) {
    const N = g.night;
    if (g.opts.night === 'weakest') {
      if (N.won) { winNight(g); return; }
      const empty = SLOTS.filter((s) => !g.plan[s]);
      if (empty.length) { emptySlot(g, empty[0]); return; }
      for (const s of SLOTS) flipIntel(g, s, 'night');
      let low = null;
      for (const s of SLOTS) {
        const total = nerve(g, s).total;
        if (low === null || total < low.total) low = { slot: s, total };
      }
      N.slot = low.slot;
      nerveLine(g, low.slot, 'The weakest tonight. ');
      return;
    }
    const s = SLOTS.find((x) => !g.secured[x]);
    if (!s) { winNight(g); return; }
    if (!g.plan[s]) { emptySlot(g, s); return; }
    flipIntel(g, s, 'night');
    N.slot = s;
    nerveLine(g, s, '');
  };

  function nerveLine(g, s, lead) {
    const v = nerve(g, s);
    const parts = [cardsText(v.cards)];
    if (v.rehearsalBonus) parts.push(`+${v.rehearsalBonus} for ${count(v.rehearsals, 'rehearsal')}`);
    if (v.misfit) parts.push(`−${v.misfit} for not showing ${tname(v.needs)}`);
    if (v.rival) parts.push(`−${v.rival} with ${pname(v.rivalWho)} in the plan`);
    say(g, 'nerve', `${lead}${sname(s)}: ${pname(v.who)}. Nerve tonight ${plain(v.total)} (${parts.join(', ')}). ${pname(v.who)} ${holdsOnText(v.total)}.`,
      { slot: s, who: v.who, nerve: v.total, cards: v.cards, rehearsalBonus: v.rehearsalBonus, misfit: v.misfit, rival: v.rival, fit: v.fit, chance: v.chance });
  }

  function emptySlot(g, s) {
    say(g, 'crack', `Nobody is in ${sname(s)}. Nobody is where they should be.`, { slot: s, who: null, roll: null, nerve: null });
    finish(g, false, 'foiled', `${sname(s)} was empty on the last night. The plot is foiled. You lose.`);
  }

  function winNight(g) {
    const N = g.night;
    if (N.last) finish(g, true, 'withoutYou', 'The Emperor is dead. The crew went without you, and nobody will ever know you had a hand in it. You win.');
    else if (N.steppedIn) finish(g, true, 'steppedIn', 'The Emperor is dead. You had to step in yourself, and you were seen. You win, but not with clean hands.');
    else finish(g, true, 'cleanHands', 'The Emperor is dead. You win, with clean hands.');
  }

  function finish(g, win, how, text) {
    g.result = { win, how, text, turn: g.turn, pressure: g.pressure, nights: g.nights, rehearsals: g.rehearsals, lastNight: !!(g.night && g.night.last) };
    say(g, 'result', text, { win, how });
    g.phase = 'over';
    g.await = null;
    g.todo.length = 0;
  }

  DO.roll = function (g) {
    assert(g.phase === 'night' && g.night && g.night.slot, 'There is nothing to roll for. You roll during the night.');
    const N = g.night;
    const s = N.slot;
    const who = g.plan[s];
    const total = nerve(g, s).total;
    const roll = rollDie(g);
    const hold = holds(roll, total);
    N.rolls.push({ slot: s, who, roll, nerve: total, hold, by: 'them' });
    say(g, 'roll', `${pname(who)} rolls ${roll} against nerve ${plain(total)}.${hold && roll > total ? ' A 1 always holds.' : ''}`, { slot: s, who, roll, nerve: total, hold, by: 'them' });
    if (hold) onHold(g, s, who, PEOPLE[who].lines.hold);
    else onCrack(g, s, who, roll, total, false);
  };

  function onHold(g, s, who, line) {
    const N = g.night;
    const weakest = g.opts.night === 'weakest';
    if (weakest) N.won = true; else g.secured[s] = true;
    N.slot = null;
    say(g, 'hold', weakest ? line : `${line} ${sname(s)} is secured.`, { slot: s, who, secured: !weakest });
    push(g, { t: 'nightNext' });
  }

  function onCrack(g, s, who, roll, total, again) {
    const N = g.night;
    g.tally.cracks += 1;
    say(g, 'crack', again ? `${pname(who)} cracks again.` : PEOPLE[who].lines.crack, { slot: s, who, roll, nerve: total });
    if (N.last) { finish(g, false, 'foiled', `${pname(who)} cracked on the last night, and nobody was there to call it off. The plot is foiled. You lose.`); return; }
    if (N.steppedIn) { finish(g, false, 'caught', `${pname(who)} cracked, and you had already been seen tonight. You are caught. You lose.`); return; }
    const options = [];
    if (g.opts.there === 'stepin') options.push('stepIn');
    if (g.opts.there === 'reroll' && N.rerolls < RULES.rerollsPerNight) options.push('reroll');
    options.push('callOff');
    const cost = crackCost(g, s);
    let ask = `${pname(who)} has cracked in ${sname(s)}. `;
    if (options.includes('stepIn')) ask += `Call it off (+${cost} Pressure, ${pname(who)} loses a card, and you mark a rehearsal), or step in and roll again yourself?`;
    else if (options.includes('reroll')) ask += `Call it off (+${cost} Pressure, ${pname(who)} loses a card, and you mark a rehearsal), or try once more at no risk?`;
    else ask += `The night is off: +${cost} Pressure, ${pname(who)} loses a card, and you mark a rehearsal.`;
    g.await = { type: 'crack', slot: s, who, roll, nerve: total, cost, options, text: ask };
  }

  function crackAnswer(g, type, no) {
    const a = g.await;
    assert(a && a.type === 'crack', 'Nobody has cracked. There is nothing to answer.');
    assert(a.options.includes(type), no);
    return a;
  }

  DO.stepIn = function (g) {
    const a = crackAnswer(g, 'stepIn', 'You cannot step in here.');
    const N = g.night;
    g.await = null;
    N.steppedIn = true;
    say(g, 'choice', `You step in and take ${pname(a.who)}'s place.`, { choice: 'stepIn', slot: a.slot, who: a.who });
    const roll = rollDie(g);
    const hold = holds(roll, a.nerve);
    N.rolls.push({ slot: a.slot, who: a.who, roll, nerve: a.nerve, hold, by: 'you' });
    say(g, 'roll', `You roll ${roll} against the same nerve, ${plain(a.nerve)}.${hold && roll > a.nerve ? ' A 1 always holds.' : ''}`, { slot: a.slot, who: a.who, roll, nerve: a.nerve, hold, by: 'you' });
    if (hold) onHold(g, a.slot, a.who, 'You do it yourself, and it holds. But you have been seen.');
    else finish(g, false, 'caught', `You stepped in for ${pname(a.who)} and it went wrong. You are caught. You lose.`);
  };

  // Option there=reroll.
  DO.reroll = function (g) {
    const a = crackAnswer(g, 'reroll', 'You cannot try again here.');
    const N = g.night;
    g.await = null;
    N.rerolls += 1;
    say(g, 'choice', `You give ${pname(a.who)} one more try.`, { choice: 'reroll', slot: a.slot, who: a.who });
    const roll = rollDie(g);
    const hold = holds(roll, a.nerve);
    N.rolls.push({ slot: a.slot, who: a.who, roll, nerve: a.nerve, hold, by: 'reroll' });
    say(g, 'roll', `${pname(a.who)} rolls again: ${roll} against nerve ${plain(a.nerve)}.${hold && roll > a.nerve ? ' A 1 always holds.' : ''}`, { slot: a.slot, who: a.who, roll, nerve: a.nerve, hold, by: 'reroll' });
    if (hold) onHold(g, a.slot, a.who, PEOPLE[a.who].lines.hold);
    else onCrack(g, a.slot, a.who, roll, a.nerve, true);
  };

  // Call it off: Pressure, then they lose a card, then the rehearsal, then
  // the usual checks, then the last night or the end of the turn.
  DO.callOff = function (g) {
    const a = crackAnswer(g, 'callOff', 'You cannot call it off here.');
    g.await = null;
    const undone = g.opts.night === 'all' ? SLOTS.filter((s) => g.secured[s]) : [];
    say(g, 'choice', `You call it off.${undone.length ? ` ${listText(undone.map(sname))} ${undone.length > 1 ? 'are' : 'is'} no longer secured: all three must hold on the same night.` : ''}`,
      { choice: 'callOff', slot: a.slot, who: a.who });
    if (g.opts.night === 'all') for (const s of SLOTS) g.secured[s] = false;
    push(g,
      { t: 'pressure', n: a.cost, cause: { kind: 'crack', who: a.who, slot: a.slot }, defer: true },
      { t: 'crackLose', who: a.who },
      { t: 'rehearsal' },
      { t: 'bands' },
      { t: 'bolts' },
      { t: 'afterCallOff' });
  };

  STEP.crackLose = function (g, t) {
    if (!g.crew.includes(t.who)) return;
    for (let i = 0; i < RULES.crackCardLoss; i++) loseTop(g, t.who, 'crack');
  };

  STEP.rehearsal = function (g) {
    g.rehearsals += 1;
    const each = rehearsalBonus(g);
    const text = each
      ? `That was a rehearsal. The crew knows the way now: +${g.rehearsals * each} to every roll from here on.`
      : 'That was a rehearsal. In this game it teaches the crew nothing.';
    say(g, 'rehearsal', text, { rehearsals: g.rehearsals, bonus: g.rehearsals * each });
  };

  STEP.afterCallOff = function (g) {
    g.night = null;
    g.phase = 'spend'; // the night is over; all that is left of the turn is its end
    if (g.pressure >= RULES.pressureMax) beginNight(g, true);
    else endOfTurn(g);
  };

  // ---------------------------------------------------------------- answers

  DO.heat = function (g, m) {
    const a = g.await;
    assert(a && a.type === 'heat', 'Nobody is being asked to take the heat.');
    if (!m.take) { g.await = null; return; }
    const who = m.who == null && a.who.length === 1 ? a.who[0] : m.who;
    assert(who != null, `Say who takes the heat: ${listText(a.who.map(pname))}.`);
    assert(a.who.includes(who), `${pname(who)} cannot take the heat for this.`);
    g.await = null;
    g.todo.pop(); // the hit that was waiting: cancelled, the whole of it
    g.tally.heat += 1;
    const lost = [];
    for (let i = 0; i < RULES.heatCardLoss; i++) {
      const id = g.stacks[who].pop();
      g.discard.push(id);
      lost.push(id);
    }
    g.soaked.push({ turn: g.turn, who, amount: a.amount, cause: a.cause, cards: lost, text: causeText(a.cause) });
    say(g, 'heat', `${pname(who)} takes the heat and loses ${listText(lost.map(cname))}. No Pressure: ${causeText(a.cause)}. ${pname(who)} has ${cardsText(g.stacks[who].length)} left.`,
      { who, card: lost[0], cards: g.stacks[who].length, amount: a.amount, cause: a.cause });
  };

  const ANSWERS = { heat: ['heat'], crack: ['stepIn', 'reroll', 'callOff'] };

  function apply(g, move) {
    assert(g && typeof g === 'object' && g.log, 'That is not a game.');
    assert(move && typeof move.type === 'string', 'That is not a move.');
    assert(g.phase !== 'over', 'The game is over.');
    const fn = own(DO, move.type) ? DO[move.type] : null;
    assert(fn, `There is no move called "${move.type}".`);
    if (g.await) assert(ANSWERS[g.await.type].includes(move.type), `First, an answer. ${g.await.text}`);
    fn(g, move);
    return run(g);
  }

  function moves(g) {
    const out = [];
    if (g.phase === 'over') return out;
    if (g.await) {
      if (g.await.type === 'heat') {
        for (const who of g.await.who) out.push({ type: 'heat', take: true, who });
        out.push({ type: 'heat', take: false });
      } else {
        for (const type of g.await.options) out.push({ type });
      }
      return out;
    }
    if (g.phase === 'play') {
      const fresh = !g.t.acted && !g.t.started;
      if (fresh) {
        for (const id of g.hand) {
          const down = cardDef(id).action.some((fx) => fx.flip) ? SLOTS.filter((s) => !g.intel[s].up) : [];
          if (down.length) for (const s of down) out.push({ type: 'act', card: id, flip: s });
          else out.push({ type: 'act', card: id });
        }
      }
      const inPlan = planPeople(g);
      for (const id of g.hand) {
        if (g.t.earlyUsed[id]) continue;
        for (const who of inPlan) {
          if (!tuckBar(g, id, who) && commitRoom(g, who)) out.push({ type: 'commit', card: id, who });
        }
      }
      if (g.opts.early === 'play') {
        for (const id of g.hand) {
          if (g.t.earlyUsed[id]) continue;
          for (const who of g.crew) if (!earlyBar(g, id, who)) out.push({ type: 'earlyTuck', card: id, who });
        }
      }
      out.push({ type: 'reveal' });
      if (fresh) out.push({ type: 'lieLow' });
      return out;
    }
    if (g.phase === 'spend') {
      if (g.t.recruits < g.t.recruitLimit) {
        for (const who of g.market) if (g.t.freeRecruit || canAfford(g, who)) out.push({ type: 'recruit', who });
      }
      if (g.t.slots < RULES.slotsPerTurn) {
        for (const who of g.crew) if (!slotBar(g, who)) for (const slot of SLOTS) out.push({ type: 'slot', who, slot });
      }
      if (g.t.asks < RULES.asksPerTurn && g.inf >= RULES.askCost) {
        for (const slot of SLOTS) if (!g.intel[slot].up) out.push({ type: 'ask', slot });
      }
      if (g.t.steadies < RULES.steadiesPerTurn) {
        const pays = splits(g, RULES.steadyCost);
        const inPlan = pays.length ? planPeople(g) : [];
        for (const id of g.t.revealed) {
          if (!g.play.includes(id)) continue;
          for (const who of inPlan) {
            if (tuckBar(g, id, who)) continue;
            for (const pay of pays) out.push({ type: 'steady', card: id, who, pay });
          }
        }
      }
      if (g.feastUsed < RULES.feastsPerGame) for (const pay of splits(g, RULES.feastCost)) out.push({ type: 'feast', pay });
      if (g.silenceUsed < RULES.silencesPerGame) for (const who of g.crew) out.push({ type: 'silence', who });
      if (SLOTS.every((s) => g.plan[s])) out.push({ type: 'tonight' });
      out.push({ type: 'endTurn' });
      return out;
    }
    if (g.phase === 'night' && g.night && g.night.slot) out.push({ type: 'roll' });
    return out;
  }

  // ------------------------------------------------------------------ views

  function band(g) {
    const b = bandOf(g.pressure);
    return { key: b.key, name: b.name, title: b.title, effect: b.effect, min: b.min, max: b.max, index: BANDS.indexOf(b), bolt: boltCost(g) };
  }

  // The tags someone shows: their own, and the marks on the cards under them.
  function tags(g, who) {
    const out = PEOPLE[who].tags.slice();
    if (g.opts.marks === 'on' && g.stacks[who]) {
      for (const id of g.stacks[who]) {
        const mark = cardDef(id).mark;
        if (mark && !out.includes(mark)) out.push(mark);
      }
    }
    return out;
  }

  function nerveParts(g, slot) {
    const who = g.plan[slot];
    if (!who) return null;
    const cards = g.stacks[who].length;
    const bonus = g.rehearsals * rehearsalBonus(g);
    const rv = PEOPLE[who].rival;
    const rivalWho = slotOf(g, rv) ? rv : null;
    const rival = rivalWho ? RULES.rivalPenalty : 0;
    return { who, cards, bonus, rival, rivalWho, tags: tags(g, who), base: cards + bonus - rival };
  }

  function nerve(g, slot) {
    slotName(slot);
    const it = g.intel[slot];
    const p = nerveParts(g, slot);
    const out = {
      slot,
      who: p ? p.who : null,
      secured: !!g.secured[slot],
      intelUp: it.up,
      intel: it.up ? it.card : null,
      needs: it.up ? INTEL[it.card].needs : null,
      cards: p ? p.cards : 0,
      tags: p ? p.tags : [],
      rehearsals: g.rehearsals,
      rehearsalBonus: p ? p.bonus : g.rehearsals * rehearsalBonus(g),
      fit: null, fitChance: null,
      misfit: null, misfitPenalty: RULES.misfitPenalty,
      rival: p ? p.rival : 0, rivalWho: p ? p.rivalWho : null,
      total: null, totalIfFit: null, totalIfMisfit: null,
      chance: p ? null : 0, chanceIfFit: null, chanceIfMisfit: null, chanceExpected: p ? null : 0,
    };
    if (!p) return out;
    if (it.up) {
      out.fit = p.tags.includes(INTEL[it.card].needs);
      out.fitChance = out.fit ? 1 : 0;
    } else {
      const all = INTEL_BY_SLOT[slot];
      out.fitChance = all.filter((id) => p.tags.includes(INTEL[id].needs)).length / all.length;
    }
    out.totalIfFit = p.base;
    out.totalIfMisfit = p.base - RULES.misfitPenalty;
    out.chanceIfFit = chanceOf(out.totalIfFit);
    out.chanceIfMisfit = chanceOf(out.totalIfMisfit);
    out.chanceExpected = out.fitChance * out.chanceIfFit + (1 - out.fitChance) * out.chanceIfMisfit;
    if (out.fit !== null) {
      out.misfit = out.fit ? 0 : RULES.misfitPenalty;
      out.total = out.fit ? out.totalIfFit : out.totalIfMisfit;
      out.chance = chanceOf(out.total);
    }
    return out;
  }

  // Nerve tonight in a slot, if its Intel were this card.
  function totalWith(g, slot, intelId) {
    const p = nerveParts(g, slot);
    return p.base - (p.tags.includes(INTEL[intelId].needs) ? 0 : RULES.misfitPenalty);
  }

  // The chance the night is won from here, for one way the Intel could lie.
  // `second`: with one more go at the first crack (a step in, or a re-roll).
  function chanceWith(g, slots, pick, second) {
    if (g.opts.night === 'weakest') {
      if (SLOTS.some((s) => !g.plan[s])) return 0;
      const p = chanceOf(Math.min(...SLOTS.map((s) => totalWith(g, s, pick[s]))));
      return second ? p + (1 - p) * p : p;
    }
    const ps = slots.map((s) => (g.plan[s] ? chanceOf(totalWith(g, s, pick[s])) : 0));
    let all = 1;
    for (const p of ps) all *= p;
    if (!second) return all;
    let total = all;
    for (let i = 0; i < ps.length; i++) {
      let x = (1 - ps[i]) * ps[i];
      for (let j = 0; j < ps.length; j++) if (j !== i) x *= ps[j];
      total += x;
    }
    return total;
  }

  // Every way the face-down Intel in these slots could turn out. Each is as
  // likely as the next: one card in three, pile by pile.
  function intelCases(g, slots, real) {
    let cases = [{}];
    for (const s of slots) {
      const ids = g.intel[s].up || real ? [g.intel[s].card] : INTEL_BY_SLOT[s];
      const next = [];
      for (const c of cases) for (const id of ids) next.push(Object.assign({}, c, { [s]: id }));
      cases = next;
    }
    return cases;
  }

  function spread(g, slots, second, fn) {
    const all = intelCases(g, g.opts.night === 'weakest' ? SLOTS : slots).map((pick) => (fn ? fn(pick) : chanceWith(g, slots, pick, second)));
    let sum = 0;
    for (const x of all) sum += x;
    return { best: Math.max(...all), worst: Math.min(...all), expected: sum / all.length };
  }

  // The slots a night would roll, or still has to roll.
  function slotsToRoll(g) {
    return g.opts.night === 'weakest' ? SLOTS.slice() : SLOTS.filter((s) => !g.secured[s]);
  }

  // The real chance, with the Intel as it truly lies. For the tally only.
  function trueChance(g) {
    const slots = slotsToRoll(g);
    return chanceWith(g, slots, intelCases(g, SLOTS, true)[0], false);
  }

  function odds(g) {
    const mode = g.opts.night;
    const slots = slotsToRoll(g);
    const rows = slots.map((s) => nerve(g, s));
    const canTry = SLOTS.every((s) => g.plan[s]);
    const known = rows.every((r) => !r.who || r.intelUp);
    const main = spread(g, slots, false);
    let weakest = null;
    if (mode === 'weakest' && canTry && known) {
      for (const r of rows) if (weakest === null || r.total < nerve(g, weakest).total) weakest = r.slot;
    }
    const N = g.night;
    let how = null;
    if (!(N && N.last)) {
      if (g.opts.there === 'stepin' && !(N && N.steppedIn)) how = 'stepIn';
      if (g.opts.there === 'reroll' && (N ? N.rerolls : 0) < RULES.rerollsPerNight) how = 'reroll';
    }
    let second = null;
    if (how) {
      const sp = spread(g, slots, true);
      second = { how, tonight: sp.expected, best: sp.best, worst: sp.worst, expected: sp.expected };
    }
    return { night: mode, canTry, known, slots: rows, weakest, tonight: main.expected, best: main.best, worst: main.worst, expected: main.expected, second };
  }

  // During a crack: the chance the night still succeeds if you step in (or
  // re-roll) now. This roll must hold, and so must every roll after it.
  function stepInOdds(g) {
    const a = g.await;
    if (!a || a.type !== 'crack') return null;
    const how = a.options.includes('stepIn') ? 'stepIn' : a.options.includes('reroll') ? 'reroll' : null;
    if (!how) return null;
    const first = chanceOf(a.nerve);
    const later = g.opts.night === 'weakest' ? [] : SLOTS.filter((s) => !g.secured[s] && s !== a.slot);
    const sp = spread(g, later, false, (pick) => {
      let x = first;
      for (const s of later) x *= g.plan[s] ? chanceOf(totalWith(g, s, pick[s])) : 0;
      return x;
    });
    return {
      slot: a.slot, who: a.who, nerve: a.nerve, how,
      first,
      later: later.map((s) => nerve(g, s)),
      chance: sp.expected, best: sp.best, worst: sp.worst, expected: sp.expected,
      known: later.every((s) => g.intel[s].up),
    };
  }

  // forecast() adds up the hits the end of the turn asks for. This says where
  // the turn really ends: the same steps the engine will run (the drain if
  // that option is on, time, the Jumpy, then every band and bolt that
  // follows), played on a copy, with nobody taking the heat. Null while a
  // question is open or a night is on. Only the parts those steps change
  // are copied; nothing in g is touched.
  function endOfTurnOutcome(g) {
    if (g.phase === 'over' || g.phase === 'night' || g.await || g.todo.length) return null;
    const stacks = {};
    for (const who of Object.keys(g.stacks)) stacks[who] = g.stacks[who].slice();
    const c = Object.assign({}, g, {
      log: [], ledger: [], soaked: [], todo: [], night: null,
      opts: Object.assign({}, g.opts, { heat: 'off' }),
      plan: Object.assign({}, g.plan), secured: Object.assign({}, g.secured),
      bandsFired: Object.assign({}, g.bandsFired), stacks,
      discard: g.discard.slice(), gone: g.gone.slice(), aside: g.aside.slice(), marketDeck: g.marketDeck.slice(),
      tally: { bolts: 0, heat: 0, cracks: 0, lieLow: 0, nights: [] },
    });
    push(c, c.opts.drain === 'rounds' ? { t: 'eotDrain' } : null, { t: 'eotTime' },
      { t: 'eotJumpy', i: 0 }, { t: 'eotJumpy', i: 1 }, { t: 'eotJumpy', i: 2 });
    run(c);
    const of = (kind) => c.log.filter((e) => e.kind === kind);
    return {
      after: c.pressure,
      added: c.pressure - g.pressure,
      lastNight: c.pressure >= RULES.pressureMax,
      bands: of('band').map((e) => e.band),
      lose: of('lose').map((e) => ({ who: e.who, card: e.card, why: e.why })),
      bolts: of('bolt').map((e) => ({ who: e.who, slot: e.slot, cost: e.cost })),
      steps: of('pressure').map((e) => ({ cause: e.cause.kind, who: e.cause.who || null, amount: e.amount, text: e.text })),
    };
  }

  function forecast(g) {
    const items = [];
    if (g.opts.clock === 'mouths') {
      const n = Math.max(RULES.mouthsMin, Math.ceil(g.crew.length / RULES.mouthsPerPressure));
      items.push({ cause: 'time', who: null, amount: n, canSoak: false, text: causeText({ kind: 'time', mouths: g.crew.length }) });
    } else {
      items.push({ cause: 'time', who: null, amount: RULES.timePressure, canSoak: false, text: causeText({ kind: 'time' }) });
    }
    for (const s of SLOTS) {
      const who = g.plan[s];
      if (!who || !PEOPLE[who].jumpy) continue;
      const cause = { kind: 'jumpy', who };
      items.push({ cause: 'jumpy', who, slot: s, amount: RULES.jumpyPressure, canSoak: heatTakers(g, cause).length > 0, text: causeText(cause) });
    }
    let total = 0;
    for (const it of items) total += it.amount;
    const after = Math.min(RULES.pressureMax, g.pressure + total);
    const drain = [];
    if (g.opts.drain === 'rounds') {
      for (const s of SLOTS) {
        const who = g.plan[s];
        if (!who || g.t.tucked[who]) continue;
        drain.push({ who, slot: s, cards: g.stacks[who].length, wouldBolt: g.stacks[who].length <= RULES.drainCards });
      }
    }
    const nb = BANDS.find((b) => b.min > g.pressure) || null;
    let next = null;
    if (nb) {
      const fired = !!g.bandsFired[nb.key];
      const inPlan = planPeople(g);
      const lose = fired ? 0 : nb.lose;
      next = {
        band: nb.key, name: nb.name, title: nb.title, effect: nb.effect,
        at: nb.min, away: nb.min - g.pressure, fired,
        lose,
        wouldLose: lose ? inPlan.filter((who) => g.stacks[who].length > 0) : [],
        wouldBolt: lose ? inPlan.filter((who) => g.stacks[who].length > 0 && g.stacks[who].length <= lose) : [],
        lastNight: nb.key === 'breaking',
      };
    }
    const crack = {};
    for (const s of SLOTS) crack[s] = crackCost(g, s);
    return {
      pressure: g.pressure,
      band: bandOf(g.pressure).key,
      boltCost: boltCost(g),
      crackCost: crack,
      endOfTurn: { items, total, after, lastNight: after >= RULES.pressureMax, drain, outcome: endOfTurnOutcome(g) },
      next,
    };
  }

  function ledger(g) {
    const groups = [];
    const by = {};
    let added = 0;
    let removed = 0;
    for (const it of g.ledger) {
      const kind = it.cause.kind;
      const key = kind === 'time' ? 'time' : (kind === 'silence' || kind === 'feast') ? 'you' : it.cause.who;
      if (!by[key]) {
        by[key] = { key, who: PEOPLE[key] ? key : null, name: PEOPLE[key] ? pname(key) : key === 'time' ? 'Time' : 'You', total: 0, added: 0, removed: 0, items: [] };
        groups.push(by[key]);
      }
      const grp = by[key];
      grp.items.push({ turn: it.turn, amount: it.amount, asked: it.asked, from: it.from, to: it.to, kind, card: it.cause.card || null, text: it.text });
      grp.total += it.amount;
      if (it.amount > 0) { grp.added += it.amount; added += it.amount; } else { grp.removed -= it.amount; removed -= it.amount; }
    }
    return { pressure: g.pressure, added, removed, groups, soaked: g.soaked.map((x) => Object.assign({}, x)) };
  }

  // --------------------------------------------------------------- checking

  // Consistency checks, used by the tests and the simulator after every move.
  function checkInvariants(g) {
    const bad = [];
    const settled = !g.await && g.todo.length === 0;

    // People: everyone is in exactly one place.
    const everyone = [...g.market, ...g.marketDeck, ...g.aside, ...g.crew, ...g.silenced];
    if (everyone.length !== ALL_PEOPLE.length || new Set(everyone).size !== ALL_PEOPLE.length || everyone.some((p) => !PEOPLE[p])) {
      bad.push(`people out of place: ${everyone.join(',')}`);
    }
    if (g.market.length > RULES.marketSize) bad.push(`the market holds ${g.market.length}`);
    for (const who of g.gone) if (!g.crew.includes(who)) bad.push(`${who} is gone but not in the crew`);

    // Cards: every card the crew owns, and every starter, is in exactly one zone.
    const where = {};
    const note = (id, zone) => {
      if (!cardDef(id)) bad.push(`unknown card ${id} in ${zone}`);
      if (where[id]) bad.push(`card ${id} is in ${where[id]} and in ${zone}`);
      where[id] = zone;
    };
    for (const z of ZONES) for (const id of g[z]) note(id, z);
    for (const who of Object.keys(g.stacks)) {
      if (!g.crew.includes(who)) bad.push(`${who} has a stack but is not in the crew`);
      if (g.stacks[who].length > RULES.stackCap) bad.push(`${who} holds ${g.stacks[who].length} cards, over the cap`);
      for (const id of g.stacks[who]) {
        note(id, `the stack under ${who}`);
        const def = cardDef(id);
        if (def && def.bad && def.owner !== who) bad.push(`bad card ${id} is under ${who}`);
      }
    }
    for (const who of g.crew) if (!g.stacks[who]) bad.push(`${who} is in the crew with no stack`);
    const owned = starterIds();
    for (const who of [...g.crew, ...g.silenced]) owned.push(...PEOPLE[who].cards);
    for (const id of owned) if (!where[id]) bad.push(`card ${id} is nowhere`);
    const found = Object.keys(where).length;
    if (found !== owned.length) bad.push(`expected ${owned.length} cards in all, found ${found}`);
    let removedOfCrew = 0;
    for (const id of g.removed) {
      const def = cardDef(id);
      if (!def || !def.owner) { bad.push(`${id} should not be removed`); continue; }
      if (g.crew.includes(def.owner)) {
        removedOfCrew += 1;
        if (!def.action.some((fx) => fx.removeSelf)) bad.push(`${id} is removed but ${def.owner} is still in the crew`);
      }
    }
    for (const who of g.silenced) for (const id of PEOPLE[who].cards) if (where[id] !== 'removed') bad.push(`${id} belongs to the silenced ${who} but is in ${where[id]}`);
    const live = found - g.removed.length;
    let wantLive = starterIds().length - removedOfCrew;
    for (const who of g.crew) wantLive += PEOPLE[who].cards.length;
    if (live !== wantLive) bad.push(`expected ${wantLive} cards in the game, found ${live}`);

    // The plan.
    const seen = {};
    for (const s of SLOTS) {
      const who = g.plan[s];
      if (g.secured[s] && !who) bad.push(`${s} is secured but empty`);
      if (!who) continue;
      if (!g.crew.includes(who)) bad.push(`${who} is in ${s} but not in the crew`);
      if (seen[who]) bad.push(`${who} is in ${seen[who]} and in ${s}`);
      seen[who] = s;
      if (g.gone.includes(who)) bad.push(`${who} is gone for good but is in ${s}`);
      if (settled && g.stacks[who] && g.stacks[who].length === 0) bad.push(`${who} is in ${s} with no cards`);
    }

    // Pressure and bands.
    if (!Number.isInteger(g.pressure) || g.pressure < 0 || g.pressure > RULES.pressureMax) bad.push(`Pressure is ${g.pressure}`);
    for (const b of BANDS) {
      if (b.key === 'calm') continue;
      if (g.bandsFired[b.key] > 1) bad.push(`${b.key} fired ${g.bandsFired[b.key]} times`);
      if (settled && g.pressure >= b.min && !g.bandsFired[b.key]) bad.push(`Pressure is ${g.pressure} but ${b.key} never fired`);
    }
    let sum = 0;
    for (const it of g.ledger) sum += it.amount;
    if (sum !== g.pressure) bad.push(`the ledger adds up to ${sum} but Pressure is ${g.pressure}`);

    // The rest.
    if (!['play', 'spend', 'night', 'over'].includes(g.phase)) bad.push(`phase is ${g.phase}`);
    if ((g.phase === 'over') !== !!g.result) bad.push('phase and result disagree');
    if (g.money < 0 || g.inf < 0) bad.push(`Money ${g.money}, Influence ${g.inf}`);
    if (g.phase === 'spend' && g.hand.length) bad.push('cards in hand while spending');
    if (!Number.isInteger(g.rehearsals) || g.rehearsals < 0) bad.push(`rehearsals ${g.rehearsals}`);
    if (g.feastUsed > RULES.feastsPerGame) bad.push('too many Feasts');
    if (g.silenceUsed > RULES.silencesPerGame || g.silenced.length > g.silenceUsed) bad.push('too many silenced');
    if (g.await && !ANSWERS[g.await.type]) bad.push(`unknown question ${g.await.type}`);
    if (g.await && g.await.type === 'heat') {
      for (const who of g.await.who) if (!slotOf(g, who) || g.stacks[who].length <= RULES.heatCardLoss) bad.push(`${who} is asked to take the heat but cannot`);
    }
    if (g.phase === 'night' && !g.night) bad.push('the night phase with no night');
    if (g.night && g.phase !== 'night' && g.phase !== 'over') bad.push(`a night going on in the ${g.phase} phase`);
    if (g.phase === 'night' && settled && !(g.night && g.night.slot)) bad.push('a night with nothing to roll');
    if (settled && g.todo.length) bad.push('work left over');
    return bad;
  }

  function clone(g) { return JSON.parse(JSON.stringify(g)); }

  return {
    VERSION, RULES, OPTIONS, defaultOpts,
    SLOTS, SLOT_NAMES, SLOT_HELP, TAGS, CARDS, PEOPLE, INTEL, INTEL_BY_SLOT, BANDS,
    get STARTERS() { return starterIds(); },
    newGame, moves, apply, clone, checkInvariants,
    band, nerve, odds, stepInOdds, forecast, ledger,
    cardDef, cardName, tags, slotOf, costText, boltCost, crackCost, rehearsalBonus, bandOf, rollDie,
  };
});
