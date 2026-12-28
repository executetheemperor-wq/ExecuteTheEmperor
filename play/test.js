#!/usr/bin/env node
/*
 * Scenario tests for the v0.4 engine.
 *
 *   node play/test.js
 *
 * One line per test. The exit code is 1 if any test fails.
 *
 * Each test builds an exact game state with mk(), makes a few moves and
 * checks the ruling. Numbers are read from ETE.RULES and the card table
 * wherever that is possible, so the tests survive tuning. The few worked
 * examples that depend on where the bands sit run with the numbers pinned
 * (see SPEC below).
 */
'use strict';
const E = require('./engine.js');
const R = E.RULES;

// The scenarios below were written for stacks of up to 5 cards, a hand of 5
// and a Feast worth 3. Tuning later lowered all three (see TUNED). The tests
// check rulings, not balance, so they run on the numbers they were written
// for. The fuzz in sim.js plays the shipped numbers.
const TUNED = { handSize: R.handSize, stackCap: R.stackCap, feastDrop: R.feastDrop };
Object.assign(R, { handSize: 5, stackCap: 5, feastDrop: 3 });
const C = E.CARDS;

// ------------------------------------------------------------- the harness

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok    ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`FAIL  ${name}\n      ${String(e && e.message).split('\n').join('\n      ')}`);
  }
}
function ok(cond, what) { if (!cond) throw new Error(what || 'expected this to be true'); }
function eq(got, want, what) {
  const a = JSON.stringify(got);
  const b = JSON.stringify(want);
  if (a !== b) throw new Error(`${what || 'value'}: expected ${b}, got ${a}`);
}
function near(got, want, tol, what) {
  if (!(Math.abs(got - want) <= tol)) throw new Error(`${what || 'value'}: expected ${want} give or take ${tol}, got ${got}`);
}
// The move must be refused, with a message that matches, and change nothing.
function refuses(g, move, re, what) {
  const before = JSON.stringify(g);
  let msg = null;
  try { E.apply(g, move); } catch (e) { msg = e.message; }
  if (msg === null) throw new Error(`${what || move.type}: expected the move to be refused`);
  if (re && !re.test(msg)) throw new Error(`${what || move.type}: refused, but with the wrong message: ${msg}`);
  if (JSON.stringify(g) !== before) throw new Error(`${what || move.type}: a refused move changed the game`);
  if (E.moves(g).some((m) => same(m, move))) throw new Error(`${what || move.type}: refused, but moves() lists it`);
  return msg;
}
function same(a, b) {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return JSON.stringify(ka) === JSON.stringify(kb) && ka.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
}
// Perform a move that moves() must be offering, and check the game after it.
function go(g, type, params) {
  const move = Object.assign({ type }, params || {});
  const listed = E.moves(g).some((m) => same(m, move) || (m.type === type && subset(move, m)));
  if (!listed) throw new Error(`moves() does not offer ${JSON.stringify(move)}`);
  E.apply(g, move);
  const bad = E.checkInvariants(g);
  if (bad.length) throw new Error(`after ${JSON.stringify(move)}: ${bad.join('; ')}`);
  return g;
}
function subset(a, b) { return Object.keys(a).every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k])); }
function kinds(g, from) { return g.log.slice(from || 0).map((e) => e.kind); }
function entries(g, kind) { return g.log.filter((e) => e.kind === kind); }

// Run fn with some RULES numbers changed, then put them back.
function withRules(changes, fn) {
  const saved = JSON.parse(JSON.stringify(R));
  try {
    for (const k of Object.keys(changes)) R[k] = changes[k];
    return fn();
  } finally {
    for (const k of Object.keys(R)) delete R[k];
    Object.assign(R, saved);
  }
}
// The numbers in the spec, for the worked examples that are checked by hand.
const SPEC = {
  pressureMax: 20, timePressure: 1, jumpyPressure: 1, silencePressure: 3,
  bandStarts: { calm: 0, restless: 5, uneasy: 10, reckless: 15, breaking: 20 },
  boltCost: { calm: 1, restless: 1, uneasy: 2, reckless: 3, breaking: 0 },
  bandCardLoss: { calm: 0, restless: 0, uneasy: 1, reckless: 1, breaking: 0 },
  crackCost: 2, crackCardLoss: 1, rehearsalBonus: 1, misfitPenalty: 2, rivalPenalty: 1,
  heatCardLoss: 1, stackCap: 5, handSize: 5, dieSides: 6, oneAlwaysHolds: true,
};

/*
 * Build a game in an exact state.
 *   crew      { marcus: ['muscle', 'coffers1'] }: who you have and the cards
 *             under them, bottom first (the last one is the top card)
 *   plan      { area: 'marcus' }
 *   secured   ['area']
 *   hand, play, discard, deck (top last), removed: card ids
 *   rest      where your other cards go: 'deck' (default, at the bottom) or 'discard'
 *   revealed  cards in play that count as revealed this turn (for Steady)
 *   pressure  and every band at or below it has already fired, unless fired: [...]
 *   intel     { area: 'theatre' } face up, or { area: ['theatre', false] }
 *   phase     'play' (default) or 'spend'; money, inf; rehearsals; turn; opts
 *   market, silenced
 */
function mk(o) {
  o = o || {};
  const g = E.newGame(o.seed || 'test', o.opts);
  const crew = o.crew || {};
  g.crew = Object.keys(crew);
  g.stacks = {};
  for (const w of g.crew) g.stacks[w] = crew[w].slice();
  g.silenced = (o.silenced || []).slice();
  g.removed = (o.removed || []).slice();
  for (const w of g.silenced) g.removed.push(...E.PEOPLE[w].cards);
  g.silenceUsed = g.silenced.length;
  const rest = Object.keys(E.PEOPLE).filter((w) => !g.crew.includes(w) && !g.silenced.includes(w));
  g.market = o.market ? o.market.slice() : rest.filter((w) => E.PEOPLE[w].kind === 'willing').slice(0, R.marketSize);
  const others = rest.filter((w) => !g.market.includes(w));

  g.pressure = o.pressure || 0;
  for (const b of E.BANDS) {
    if (b.key === 'calm') continue;
    g.bandsFired[b.key] = (o.fired ? o.fired.includes(b.key) : g.pressure >= b.min) ? 1 : 0;
  }
  if (g.bandsFired.restless) { g.marketDeck = others; g.aside = []; } else {
    g.marketDeck = others.filter((w) => E.PEOPLE[w].kind === 'willing');
    g.aside = others.filter((w) => E.PEOPLE[w].kind === 'ambitious');
  }
  g.ledger = g.pressure ? [{ turn: 0, amount: g.pressure, asked: g.pressure, from: 0, to: g.pressure, cause: { kind: 'time' }, text: 'before the test began' }] : [];

  const owned = E.STARTERS.slice();
  for (const w of g.crew) owned.push(...E.PEOPLE[w].cards);
  g.hand = (o.hand || []).slice();
  g.play = (o.play || []).slice();
  g.discard = (o.discard || []).slice();
  const top = (o.deck || []).slice();
  const placed = new Set([...g.hand, ...g.play, ...g.discard, ...top, ...g.removed]);
  for (const w of g.crew) for (const id of g.stacks[w]) placed.add(id);
  const spare = owned.filter((id) => !placed.has(id));
  if (o.rest === 'discard') { g.discard.push(...spare); g.deck = top; } else g.deck = [...spare, ...top];

  g.plan = Object.assign({ area: null, access: null, method: null }, o.plan || {});
  g.secured = { area: false, access: false, method: false };
  for (const s of o.secured || []) g.secured[s] = true;
  for (const s of E.SLOTS) {
    if (!o.intel || !o.intel[s]) continue;
    const v = o.intel[s];
    g.intel[s] = Array.isArray(v) ? { card: v[0], up: v[1] } : { card: v, up: true };
  }
  g.rehearsals = o.rehearsals || 0;
  g.phase = o.phase || 'play';
  g.money = o.money || 0;
  g.inf = o.inf || 0;
  g.t.revealed = (o.revealed || []).slice();
  g.turn = o.turn || 3;
  g.log = [];
  const bad = E.checkInvariants(g);
  if (bad.length) throw new Error(`the test built a broken state: ${bad.join('; ')}`);
  return g;
}

// Make the next dice come up as given.
const rigCache = {};
function rig(g, rolls) {
  const key = rolls.join(',');
  if (!(key in rigCache)) {
    let found = null;
    for (let s = 1; s < 20000000 && found === null; s++) {
      const t = { rng: s };
      let good = true;
      for (const r of rolls) if (E.rollDie(t) !== r) { good = false; break; }
      if (good) found = s;
    }
    if (found === null) throw new Error(`could not rig the dice to ${key}`);
    rigCache[key] = found;
  }
  g.rng = rigCache[key];
  return g;
}

const S = E.STARTERS; // coffers1..5, friends1..3
const money = S.filter((id) => E.cardDef(id).key === 'coffers');
const infl = S.filter((id) => E.cardDef(id).key === 'friends');

// A full plan of three people who are nobody's rival here and not Jumpy.
// Livia shows Stage (the Theatre), Felix shows Stage (the actors), Cassius
// shows Steel (the blade): everyone fits.
function fullPlan(extra) {
  return Object.assign({
    crew: { livia: ['opening', 'mask'], felix: ['pillow', money[0]], cassius: ['changing', money[1]] },
    plan: { area: 'livia', access: 'felix', method: 'cassius' },
    intel: { area: 'theatre', access: 'actors', method: 'blade' },
    phase: 'spend',
  }, extra || {});
}

// ------------------------------------------------------------------- setup

test('the tables: version, rules, twelve options with defaults, slots, people and their lines', () => {
  eq(E.VERSION, '0.4', 'version');
  eq(E.SLOTS, ['area', 'access', 'method'], 'slots');
  eq(E.OPTIONS.map((o) => o.key), ['drain', 'heat', 'tuck', 'early', 'marks', 'bolt', 'night', 'rehearsal', 'crack', 'there', 'intel', 'clock'], 'option keys');
  eq(E.defaultOpts(), { drain: 'events', heat: 'own', tuck: 'any', early: 'act', marks: 'on', bolt: 'band', night: 'secure', rehearsal: '1', crack: '2', there: 'stepin', intel: 'one', clock: 'time' }, 'defaults');
  for (const o of E.OPTIONS) {
    ok(o.label && o.help, `${o.key} has a label and help`);
    for (const v of o.values) ok(v.id && v.label && v.help, `${o.key}=${v.id} has a label and help`);
  }
  eq(Object.keys(E.PEOPLE).length, 8, 'people');
  eq(Object.keys(E.CARDS).length, 18, 'kinds of card');
  eq(Object.keys(E.INTEL).length, 9, 'Intel cards');
  eq(E.STARTERS.length, 8, 'starters');
  for (const w of Object.keys(E.PEOPLE)) {
    const p = E.PEOPLE[w];
    ok(p.lines.hold && p.lines.crack && p.lines.bolt, `${w} has lines`);
    eq(p.cards.map((id) => C[id].owner), [w, w], `${w}'s cards`);
    ok(p.tags.includes(C[p.cards[0]].mark) && p.tags.includes(C[p.cards[1]].mark), `${w}'s marks are their own tags`);
    eq(E.PEOPLE[p.rival].rival, w, `${w}'s rival is mutual`);
  }
  eq(E.BANDS.map((b) => b.min), [R.bandStarts.calm, R.bandStarts.restless, R.bandStarts.uneasy, R.bandStarts.reckless, R.bandStarts.breaking], 'band starts');
});

test('a new game: 5 cards, 3 Willing in the market, the Ambitious aside, one Intel known', () => {
  const g = E.newGame('hello');
  eq(g.hand.length, R.handSize, 'hand');
  eq(g.deck.length, 8 - R.handSize, 'deck');
  eq(g.market.length, R.marketSize, 'market');
  ok(g.market.every((w) => E.PEOPLE[w].kind === 'willing'), 'the market is Willing');
  eq(g.marketDeck.length, 5 - R.marketSize, 'market deck');
  eq(g.aside.slice().sort(), ['cassius', 'sextus', 'titus'], 'aside');
  eq(E.SLOTS.filter((s) => g.intel[s].up).length, R.intelKnownAtStart, 'Intel face up');
  for (const s of E.SLOTS) eq(E.INTEL[g.intel[s].card].slot, s, `${s} Intel comes from its own pile`);
  eq([g.pressure, g.rehearsals, g.turn, g.phase], [0, 0, 1, 'play'], 'start');
  eq(E.checkInvariants(g), [], 'invariants');
});

test('seeds: a string and the same number give the same game; different seeds differ', () => {
  eq(JSON.stringify(E.newGame(42)), JSON.stringify(E.newGame('42')), 'number and string');
  eq(JSON.stringify(E.newGame('rome')), JSON.stringify(E.newGame('rome')), 'same seed twice');
  ok(JSON.stringify(E.newGame('rome')) !== JSON.stringify(E.newGame('ostia')), 'different seeds');
  ok(E.newGame().seed.length > 0, 'no seed: one is made up');
});

test('unknown option keys and values throw', () => {
  let m = null;
  try { E.newGame('x', { nights: 'all' }); } catch (e) { m = e.message; }
  ok(m && /no option called "nights"/.test(m), `unknown key: ${m}`);
  m = null;
  try { E.newGame('x', { night: 'both' }); } catch (e) { m = e.message; }
  ok(m && /cannot be "both"/.test(m), `unknown value: ${m}`);
  eq(E.newGame('x', { rehearsal: 2 }).opts.rehearsal, '2', 'a number is read as its id');
  eq(E.newGame('x', { night: 'all' }).opts.heat, 'own', 'the rest stay at their defaults');
});

test('an option does not change the deal', () => {
  const a = E.newGame('same-deal');
  const b = E.newGame('same-deal', { intel: 'hidden', night: 'all', clock: 'mouths' });
  eq(E.SLOTS.map((s) => b.intel[s].card), E.SLOTS.map((s) => a.intel[s].card), 'Intel');
  eq(b.hand, a.hand, 'hand');
  eq(b.market, a.market, 'market');
});

// --------------------------------------------------------------------- act

test('acting with an unslotted person\'s card tucks it under them', () => {
  const g = mk({ crew: { marcus: [] }, hand: ['muscle', money[0], money[1], infl[0], infl[1]] });
  go(g, 'act', { card: 'muscle' });
  eq(g.stacks.marcus, ['muscle'], 'under Marcus');
  ok(!g.play.includes('muscle') && !g.hand.includes('muscle'), 'it is nowhere else');
  eq(g.money, C.muscle.action[0].money, 'the action still happened');
  const e = entries(g, 'tuck')[0];
  eq([e.who, e.card, e.how, e.cards], ['marcus', 'muscle', 'act', 1], 'the log says so');
});

test('acting with a slotted person\'s card does not tuck it; nor does a starter', () => {
  const g = mk({ crew: { marcus: ['knowsMan'] }, plan: { area: 'marcus' }, hand: ['muscle', money[0], money[1], infl[0], infl[1]] });
  go(g, 'act', { card: 'muscle' });
  eq(g.stacks.marcus, ['knowsMan'], 'Marcus keeps what he had');
  ok(g.play.includes('muscle'), 'the card stays in play');
  const h = mk({ crew: { marcus: [] }, hand: [money[0], 'muscle'] });
  go(h, 'act', { card: money[0] });
  ok(h.play.includes(money[0]), 'a starter stays in play');
  eq(h.stacks.marcus, [], 'and nobody gains a card');
});

test('one act a turn, and acting comes before tucking', () => {
  const g = mk({ crew: { livia: ['opening'] }, plan: { area: 'livia' }, hand: [money[0], money[1], infl[0]] });
  go(g, 'act', { card: money[0] });
  refuses(g, { type: 'act', card: money[1] }, /already acted/);
  const h = mk({ crew: { livia: ['opening'] }, plan: { area: 'livia' }, hand: [money[0], money[1], infl[0]] });
  go(h, 'commit', { card: money[0], who: 'livia' });
  refuses(h, { type: 'act', card: money[1] }, /Acting comes first/);
  refuses(h, { type: 'lieLow' }, /before you do anything else/);
  refuses(h, { type: 'act', card: 'muscle' }, /./, 'a card you do not hold');
});

test('where an acted card ends up is settled as you play it', () => {
  // Aurelia is in the plan with one card. Her Tall Tales tips Pressure into
  // Uneasy, she loses that card and bolts. The card was played while she was
  // in the plan, so it stays in play: it does not follow her out.
  withRules(SPEC, () => {
    const g = mk({ crew: { aurelia: ['dinner'] }, plan: { area: 'aurelia' }, hand: ['tallTales'], pressure: 8 });
    go(g, 'act', { card: 'tallTales' });
    eq(g.plan.area, null, 'she bolted');
    eq(g.pressure, 12, 'Pressure: 8 + 2 for the card + 2 for the bolt');
    eq(g.stacks.aurelia, [], 'nothing under her');
    ok(g.play.includes('tallTales'), 'the card is in play');
    eq(g.inf, 4, 'and the rest of the card still happened');
  });
});

test('a card\'s effects happen top to bottom: Tall Tales adds Pressure, then Influence', () => {
  const g = mk({ crew: { aurelia: [] }, hand: ['tallTales', money[0]], pressure: R.bandStarts.restless - 1 });
  go(g, 'act', { card: 'tallTales' });
  eq(g.pressure, R.bandStarts.restless - 1 + C.tallTales.action[0].pressure, 'Pressure');
  eq(g.inf, C.tallTales.action[1].inf, 'Influence');
  const ks = kinds(g);
  ok(ks.indexOf('pressure') < ks.indexOf('tuck'), 'the action comes before the tuck');
  eq(g.stacks.aurelia, ['tallTales'], 'a bad card goes under its owner');
});

test('Flip one Intel: you choose which; with nothing face down it does nothing', () => {
  const g = mk({ crew: { felix: [] }, hand: ['pillow', money[0]], intel: { area: ['theatre', true], access: ['wife', false], method: ['gold', false] } });
  refuses(g, { type: 'act', card: 'pillow' }, /Choose which Intel/);
  refuses(g, { type: 'act', card: 'pillow', flip: 'area' }, /Choose which Intel/);
  eq(E.moves(g).filter((m) => m.type === 'act' && m.card === 'pillow').map((m) => m.flip), ['access', 'method'], 'one move for each face-down Intel');
  go(g, 'act', { card: 'pillow', flip: 'method' });
  ok(g.intel.method.up && !g.intel.access.up, 'the one you chose is face up');
  const h = mk({ crew: { felix: [] }, hand: ['pillow', money[0]], intel: { area: 'theatre', access: 'wife', method: 'gold' } });
  go(h, 'act', { card: 'pillow' });
  eq(h.stacks.felix, ['pillow'], 'the card is still played, and tucked');
  ok(entries(h, 'effect').some((e) => e.effect === 'flip' && e.n === 0), 'the log says nothing was turned');
});

test('Knows a Man draws 2; A Jealous Husband adds Pressure and draws 3', () => {
  const g = mk({ crew: { marcus: [], felix: [] }, hand: ['knowsMan', 'husband'], pressure: 0 });
  go(g, 'act', { card: 'knowsMan' });
  eq(g.hand.length, 1 + C.knowsMan.action[0].draw, 'hand after Knows a Man');
  const h = mk({ crew: { marcus: [], felix: [] }, hand: ['knowsMan', 'husband'], pressure: 0 });
  go(h, 'act', { card: 'husband' });
  eq(h.pressure, C.husband.action[0].pressure, 'Pressure');
  eq(h.hand.length, 1 + C.husband.action[1].draw, 'hand after A Jealous Husband');
});

// ------------------------------------------------------------------ commit

test('commit: one card under each person in the plan each turn', () => {
  const g = mk({ crew: { gaius: ['brawl'], felix: ['pillow'], marcus: [] }, plan: { area: 'gaius', access: 'felix' }, hand: [money[0], money[1], money[2], infl[0], infl[1]] });
  eq(R.commitsPerPerson, 1, 'this test assumes one commit each');
  go(g, 'commit', { card: money[0], who: 'gaius' });
  eq(g.stacks.gaius, ['brawl', money[0]], 'newest on top');
  refuses(g, { type: 'commit', card: money[1], who: 'gaius' }, /already tucked a card under Gaius/);
  go(g, 'commit', { card: money[1], who: 'felix' });
  refuses(g, { type: 'commit', card: money[2], who: 'felix' }, /already tucked a card under Felix/);
  refuses(g, { type: 'commit', card: money[2], who: 'marcus' }, /not in the plan/);
  refuses(g, { type: 'commit', card: money[2], who: 'livia' }, /not in your crew/);
  ok(!E.moves(g).some((m) => m.type === 'commit'), 'no commits left');
  go(g, 'reveal');
  eq(g.money, 1 * C.coffers.resource.money, 'a committed card gives nothing else: only one Coffers was revealed');
  eq(g.inf, 2 * C.friends.resource.inf, 'Influence from the two that were revealed');
});

test('"tuck 1 more" (Veterans\' Purse) and "tuck 2 more" (Changing of the Guard)', () => {
  const g = mk({ crew: { gaius: ['brawl'], felix: ['pillow'] }, plan: { area: 'gaius', access: 'felix' }, hand: ['purse', money[0], money[1], money[2], infl[0]] });
  go(g, 'act', { card: 'purse' });
  eq(g.t.extra, C.purse.action[1].tuckMore, 'one more');
  go(g, 'commit', { card: money[0], who: 'gaius' });
  go(g, 'commit', { card: money[1], who: 'gaius' });
  refuses(g, { type: 'commit', card: money[2], who: 'gaius' }, /no tucks left/);
  go(g, 'commit', { card: money[2], who: 'felix' });
  refuses(g, { type: 'commit', card: infl[0], who: 'felix' }, /no tucks left/);

  const h = mk({ crew: { cassius: [], gaius: ['brawl'] }, plan: { area: 'gaius' }, hand: ['changing', money[0], money[1], money[2], money[3]] });
  go(h, 'act', { card: 'changing' });
  eq(h.stacks.cassius, ['changing'], 'Cassius is not in the plan, so his card stays with him');
  go(h, 'commit', { card: money[0], who: 'gaius' });
  go(h, 'commit', { card: money[1], who: 'gaius' });
  go(h, 'commit', { card: money[2], who: 'gaius' });
  eq(h.stacks.gaius.length, 1 + R.commitsPerPerson + C.changing.action[0].tuckMore, 'one and two more');
  refuses(h, { type: 'commit', card: money[3], who: 'gaius' }, /no tucks left/);
});

test('"tuck N more" with nobody in the plan does nothing', () => {
  const g = mk({ crew: { cassius: [] }, hand: ['changing', money[0]] });
  go(g, 'act', { card: 'changing' });
  eq(g.t.extra, 0, 'no extra tucks');
  ok(!E.moves(g).some((m) => m.type === 'commit'), 'and nobody to commit to');
});

test('a bad card may only be tucked under its owner', () => {
  const g = mk({ crew: { aurelia: ['dinner'], felix: ['pillow'] }, plan: { area: 'aurelia', access: 'felix' }, hand: ['tallTales', money[0]] });
  refuses(g, { type: 'commit', card: 'tallTales', who: 'felix' }, /bad card.*only be tucked under Aurelia/);
  go(g, 'commit', { card: 'tallTales', who: 'aurelia' });
  eq(g.stacks.aurelia, ['dinner', 'tallTales'], 'under its owner');
  const h = mk({ crew: { aurelia: ['dinner'], felix: ['pillow'] }, plan: { area: 'aurelia', access: 'felix' }, phase: 'spend', money: R.steadyCost, play: ['tallTales'], revealed: ['tallTales'] });
  refuses(h, { type: 'steady', card: 'tallTales', who: 'felix' }, /bad card/);
  go(h, 'steady', { card: 'tallTales', who: 'aurelia' });
});

test('no stack may hold more than the cap', () => {
  const full = ['opening', 'mask', ...S].slice(0, R.stackCap);
  const spare = S.filter((id) => !full.includes(id));
  const g = mk({ crew: { livia: full }, plan: { area: 'livia' }, hand: [spare[0]] });
  refuses(g, { type: 'commit', card: spare[0], who: 'livia' }, /Nobody can hold more/);
  const h = mk({ crew: { livia: full.slice(0, -1) }, plan: { area: 'livia' }, hand: [spare[0], spare[1]] });
  go(h, 'commit', { card: spare[0], who: 'livia' });
  eq(h.stacks.livia.length, R.stackCap, 'up to the cap is fine');
  const s = mk({ crew: { livia: full }, plan: { area: 'livia' }, phase: 'spend', money: R.steadyCost, play: [spare[0]], revealed: [spare[0]] });
  refuses(s, { type: 'steady', card: spare[0], who: 'livia' }, /Nobody can hold more/);
});

// ------------------------------------------------------------------ reveal

test('reveal: every card left gives its Resource; Money never goes below 0', () => {
  const g = mk({ crew: { titus: [], livia: [] }, hand: ['interest', money[0], 'opening', infl[0]] });
  go(g, 'reveal');
  eq(g.phase, 'spend', 'phase');
  eq(g.money, Math.max(0, C.interest.resource.money + C.coffers.resource.money + C.opening.resource.money), 'Money');
  eq(g.inf, C.opening.resource.inf + C.friends.resource.inf, 'Influence');
  eq(g.hand, [], 'hand');
  eq(g.play.length, 4, 'in play');
  const h = mk({ crew: { titus: [] }, hand: ['interest'] });
  go(h, 'reveal');
  eq(h.money, 0, 'Interest Due alone leaves 0, not less');
  const k = mk({ crew: { titus: [], marcus: [] }, hand: ['muscle', 'interest'] });
  go(k, 'act', { card: 'muscle' });
  go(k, 'reveal');
  eq(k.money, C.muscle.action[0].money + C.interest.resource.money, 'it comes off the whole turn\'s Money');
});

test('revealing a bad card adds its Pressure, with its owner as the cause', () => {
  const g = mk({ crew: { aurelia: [], gaius: [] }, hand: ['tallTales', 'brawl', money[0]], pressure: 1 });
  go(g, 'reveal');
  eq(g.pressure, 1 + C.tallTales.resource.pressure + C.brawl.resource.pressure, 'Pressure');
  eq(entries(g, 'pressure').map((e) => [e.cause.kind, e.cause.who, e.cause.how]), [['card', 'aurelia', 'reveal'], ['card', 'gaius', 'reveal']], 'causes, in hand order');
});

// -------------------------------------------------------------------- heat

test('taking the heat: allowed with 2 cards, and it cancels the whole hit', () => {
  const g = mk({ crew: { aurelia: ['dinner', money[0]] }, plan: { area: 'aurelia' }, hand: ['tallTales', money[1]], pressure: 3 });
  E.apply(g, { type: 'act', card: 'tallTales' });
  eq(g.await && g.await.type, 'heat', 'the engine asks');
  eq(g.await.who, ['aurelia'], 'who may take it');
  eq(g.await.amount, C.tallTales.action[0].pressure, 'how much is at stake');
  eq(g.await.top, { aurelia: money[0] }, 'what she would lose');
  eq(E.moves(g), [{ type: 'heat', take: true, who: 'aurelia' }, { type: 'heat', take: false }], 'only the answers are offered');
  refuses(g, { type: 'reveal' }, /First, an answer/);
  eq(g.inf, 0, 'the rest of the card waits for the answer');
  go(g, 'heat', { take: true, who: 'aurelia' });
  eq(g.pressure, 3, 'no Pressure at all, though the hit was 2 and she lost 1 card');
  eq(g.stacks.aurelia, ['dinner'], 'she lost her top card');
  ok(g.discard.includes(money[0]), 'which went to the discard pile');
  eq(g.inf, C.tallTales.action[1].inf, 'then the card carried on');
  ok(g.play.includes('tallTales'), 'she is in the plan, so her card stays in play');
  eq(g.await, null, 'no more questions');
  eq(E.ledger(g).soaked.length, 1, 'the ledger remembers who soaked what');
});

test('taking the heat: you may say no, and then the hit lands', () => {
  const g = mk({ crew: { aurelia: ['dinner', money[0]] }, plan: { area: 'aurelia' }, hand: ['tallTales'], pressure: 3 });
  E.apply(g, { type: 'act', card: 'tallTales' });
  go(g, 'heat', { take: false });
  eq(g.pressure, 3 + C.tallTales.action[0].pressure, 'Pressure');
  eq(g.stacks.aurelia.length, 2, 'she keeps her cards');
});

test('taking the heat: refused with one card, for someone not in the plan, and for time', () => {
  const one = mk({ crew: { aurelia: ['dinner'] }, plan: { area: 'aurelia' }, hand: ['tallTales'], pressure: 3 });
  E.apply(one, { type: 'act', card: 'tallTales' });
  eq(one.await, null, 'no question with her last card');
  eq(one.pressure, 3 + C.tallTales.action[0].pressure, 'the hit lands');
  refuses(one, { type: 'heat', take: true, who: 'aurelia' }, /Nobody is being asked/);

  const out = mk({ crew: { aurelia: ['dinner', money[0]], livia: ['opening', 'mask'] }, plan: { area: 'livia' }, hand: ['tallTales'], pressure: 3 });
  E.apply(out, { type: 'reveal' });
  eq(out.await, null, 'Aurelia is not in the plan, and Livia cannot take it for her');
  eq(out.pressure, 3 + C.tallTales.resource.pressure, 'the hit lands');

  const time = mk({ crew: { livia: ['opening', 'mask'] }, plan: { area: 'livia' }, phase: 'spend', pressure: 3 });
  E.apply(time, { type: 'endTurn' });
  eq(time.await, null, 'nobody can take the heat for time passing');
  eq(time.pressure, 3 + R.timePressure, 'time passes');
});

test('a Jumpy person in the plan adds Pressure each turn, and may take the heat for it', () => {
  const g = mk({ crew: { marcus: ['muscle', 'knowsMan'] }, plan: { area: 'marcus' }, phase: 'spend', pressure: 2 });
  E.apply(g, { type: 'endTurn' });
  eq(g.await && g.await.type, 'heat', 'the turn stops to ask');
  eq(g.pressure, 2 + R.timePressure, 'time has already passed');
  eq(g.turn, 3, 'the turn has not ended yet');
  go(g, 'heat', { take: true });
  eq(g.pressure, 2 + R.timePressure, 'Jumpy Pressure cancelled');
  eq(g.stacks.marcus, ['muscle'], 'Marcus lost his top card');
  eq([g.turn, g.phase, g.hand.length], [4, 'play', R.handSize], 'and the turn carried on to the next');

  const h = mk({ crew: { marcus: ['muscle', 'knowsMan'] }, plan: { area: 'marcus' }, phase: 'spend', pressure: 2 });
  E.apply(h, { type: 'endTurn' });
  go(h, 'heat', { take: false });
  eq(h.pressure, 2 + R.timePressure + R.jumpyPressure, 'time and Jumpy');

  const k = mk({ crew: { marcus: ['muscle', 'knowsMan'] }, phase: 'spend', pressure: 2 });
  go(k, 'endTurn');
  eq(k.pressure, 2 + R.timePressure, 'a Jumpy person who is not in the plan adds nothing');
});

test('two Jumpy people are asked one at a time, in slot order', () => {
  const g = mk({ crew: { sextus: ['errand', money[0]], marcus: ['muscle', 'knowsMan'] }, plan: { area: 'sextus', method: 'marcus' }, phase: 'spend', pressure: 0 });
  E.apply(g, { type: 'endTurn' });
  eq(g.await.who, ['sextus'], 'Sextus, in Area, first');
  go(g, 'heat', { take: false });
  eq(g.await.who, ['marcus'], 'then Marcus, in Method');
  go(g, 'heat', { take: true, who: 'marcus' });
  eq(g.pressure, R.timePressure + R.jumpyPressure, 'time, and Sextus only');
  eq(g.turn, 4, 'then the turn ends');
});

test('nobody is asked to take the heat when Pressure is already 20', () => {
  const g = mk({ crew: { marcus: ['muscle', 'knowsMan'] }, plan: { area: 'marcus' }, intel: { area: 'streets' }, phase: 'spend', pressure: R.pressureMax });
  E.apply(g, { type: 'endTurn' });
  eq(g.await, null, 'the hit would move nothing, so there is nothing to soak');
  eq(g.stacks.marcus.length, 2, 'Marcus keeps his cards');
  eq([g.phase, g.night.last], ['night', true], 'and the last night begins');
});

test('a chain stops and carries on in the middle of a reveal', () => {
  const g = mk({
    crew: { aurelia: ['dinner', money[0]], felix: ['pillow', money[1]] }, plan: { area: 'aurelia', access: 'felix' },
    hand: ['tallTales', money[2], 'husband', infl[0]], pressure: 1,
  });
  E.apply(g, { type: 'reveal' });
  eq(g.await.who, ['aurelia'], 'first Tall Tales');
  eq(g.phase, 'play', 'still mid-reveal');
  eq(g.hand, [], 'the hand is already on the table');
  eq(E.checkInvariants(g), [], 'invariants while waiting');
  go(g, 'heat', { take: true, who: 'aurelia' });
  eq(g.await.who, ['felix'], 'then A Jealous Husband');
  eq(g.pressure, 1, 'nothing yet');
  go(g, 'heat', { take: false });
  eq(g.await, null, 'done');
  eq(g.phase, 'spend', 'the reveal finished');
  eq(g.pressure, 1 + C.husband.resource.pressure, 'only the hit that was not soaked');
  eq([g.money, g.inf], [C.coffers.resource.money, C.friends.resource.inf], 'and the Resources were counted');
  eq(g.stacks.aurelia.length, 1, 'Aurelia paid');
  eq(g.stacks.felix.length, 2, 'Felix did not');
});

test('a saved game can stop at a question and carry on from the copy', () => {
  const g = mk({ crew: { marcus: ['muscle', 'knowsMan'] }, plan: { area: 'marcus' }, phase: 'spend', pressure: 2 });
  E.apply(g, { type: 'endTurn' });
  const copy = E.clone(g);
  E.apply(g, { type: 'heat', take: false });
  E.apply(copy, { type: 'heat', take: false });
  eq(JSON.stringify(copy), JSON.stringify(g), 'the copy plays on the same way');
});

// ------------------------------------------------------------------- bands

test('each band effect fires once, the first time Pressure reaches it', () => {
  const g = mk(fullPlan({ pressure: R.bandStarts.uneasy - 1, crew: { livia: ['opening', 'mask'], felix: ['pillow', money[0]], cassius: ['changing', money[1]], gaius: [] }, money: R.feastCost }));
  go(g, 'endTurn');
  eq(g.pressure, R.bandStarts.uneasy - 1 + R.timePressure, 'Pressure');
  eq(g.bandsFired.uneasy, 1, 'Uneasy fired');
  eq(E.SLOTS.map((s) => g.stacks[g.plan[s]].length), [2 - R.bandCardLoss.uneasy, 2 - R.bandCardLoss.uneasy, 2 - R.bandCardLoss.uneasy], 'everyone in the plan lost a card');
  eq(entries(g, 'lose').map((e) => e.who), ['livia', 'felix', 'cassius'], 'in slot order');
  // Bring it down with the Feast, then push it back up: no second effect.
  go(g, 'reveal');
  g.money = R.feastCost;
  go(g, 'feast');
  ok(g.pressure < R.bandStarts.uneasy, 'back under Uneasy');
  const before = E.SLOTS.map((s) => g.stacks[g.plan[s]].length);
  go(g, 'silence', { who: 'gaius' });
  ok(g.pressure >= R.bandStarts.uneasy, 'and up again');
  eq(E.SLOTS.map((s) => g.stacks[g.plan[s]].length), before, 'nobody loses a card the second time');
  eq(g.bandsFired.uneasy, 1, 'still fired once');
  eq(entries(g, 'band').length, 1, 'one band entry in the log');
});

test('a jump over two bands fires every band on the way, lowest first', () => {
  withRules(Object.assign({}, SPEC, { silencePressure: 11 }), () => {
    const g = mk({
      crew: { livia: ['opening', 'mask', money[0]], felix: ['pillow', 'husband', money[1]], cassius: ['changing', money[2], money[3]], gaius: [] },
      plan: { area: 'livia', access: 'felix', method: 'cassius' }, phase: 'spend', pressure: 4,
    });
    go(g, 'silence', { who: 'gaius' });
    eq(g.pressure, 15, 'Pressure 4 + 11');
    eq(entries(g, 'band').map((e) => e.band), ['restless', 'uneasy', 'reckless'], 'three bands, lowest first');
    eq([g.bandsFired.restless, g.bandsFired.uneasy, g.bandsFired.reckless, g.bandsFired.breaking], [1, 1, 1, 0], 'fired');
    eq(E.SLOTS.map((s) => g.stacks[g.plan[s]].length), [1, 1, 1], 'two cards lost each: one for Uneasy, one for Reckless');
    eq(g.aside, [], 'the Ambitious have stirred');
    ok(['titus', 'cassius', 'sextus'].every((w) => w === 'cassius' || g.marketDeck.includes(w)), 'into the market deck');
    eq(E.checkInvariants(g), [], 'invariants');
  });
});

test('Restless: the Ambitious are shuffled into the market deck and can then be recruited', () => {
  const g = mk({ pressure: R.bandStarts.restless - 1, phase: 'spend' });
  eq(g.aside.length, 3, 'aside to begin with');
  go(g, 'endTurn');
  eq(g.aside, [], 'none aside');
  eq(g.marketDeck.slice().sort(), ['aurelia', 'cassius', 'felix', 'gaius', 'livia', 'marcus', 'sextus', 'titus'].filter((w) => !g.market.includes(w)), 'all in the market deck');
});

// ------------------------------------------------------------------- bolts

test('a bolt chain, checked by hand: order, and the price of the band you are in now', () => {
  // Pressure 11, Uneasy. Livia (Area) and Felix (Access) have 1 card each,
  // Cassius (Method) has 3. Livia cracks and you call it off:
  //   +2 for the crack: 13.  Livia loses her card: 0.  One rehearsal.
  //   Bolt check: Livia bolts. Uneasy, so +2: 15. That reaches Reckless:
  //   everyone in the plan loses a card. Felix 0, Cassius 2.
  //   Bolt check: Felix bolts. Reckless now, so +3: 18.
  //   End of turn: +1 for time: 19.
  withRules(SPEC, () => {
    const g = mk({
      crew: { livia: ['opening'], felix: ['pillow'], cassius: ['changing', money[0], money[1]] },
      plan: { area: 'livia', access: 'felix', method: 'cassius' },
      intel: { area: 'theatre', access: 'actors', method: 'blade' },
      phase: 'spend', pressure: 11,
    });
    go(g, 'tonight');
    rig(g, [6]);
    go(g, 'roll');
    go(g, 'callOff');
    eq(g.pressure, 19, 'Pressure: 11 + 2 + 2 + 3 + 1');
    eq(g.ledger.slice(1).map((x) => [x.cause.kind, x.cause.who || null, x.amount, x.to]),
      [['crack', 'livia', 2, 13], ['bolt', 'livia', 2, 15], ['bolt', 'felix', 3, 18], ['time', null, 1, 19]], 'the ledger, step by step');
    eq(entries(g, 'bolt').map((e) => [e.who, e.slot, e.cost]), [['livia', 'area', 2], ['felix', 'access', 3]], 'bolts in slot order, each at the price of its moment');
    eq(g.plan, { area: null, access: null, method: 'cassius' }, 'the plan');
    eq(g.stacks.cassius.length, 2, 'Cassius lost one to Reckless');
    eq([g.stacks.livia, g.stacks.felix], [[], []], 'the bolters are back in the crew with nothing');
    eq(g.rehearsals, 1, 'rehearsal');
    eq(g.tally.bolts, 2, 'tally');
    const ks = kinds(g);
    const at = (k, n) => { let i = -1; for (let c = 0; c <= (n || 0); c++) i = ks.indexOf(k, i + 1); return i; };
    ok(at('choice') < at('pressure') && at('pressure') < at('lose') && at('lose') < at('rehearsal') && at('rehearsal') < at('bolt') &&
      at('bolt') < at('band') && at('band') < at('bolt', 1), 'the order of events in the log');
    eq([g.turn, g.phase], [4, 'play'], 'and the game goes on');
  });
});

test('a bolt chain that runs into 20: the last bolt is free, and the track stops', () => {
  // Pressure 12. Three people with 1 card each. Silence a fourth: +3 = 15,
  // Reckless: all three lose their card. Livia bolts +3 = 18. Felix bolts
  // +3, but the track stops at 20. Cassius bolts in Breaking: no cost.
  withRules(SPEC, () => {
    const g = mk({
      crew: { livia: ['opening'], felix: ['pillow'], cassius: ['changing'], gaius: [] },
      plan: { area: 'livia', access: 'felix', method: 'cassius' }, phase: 'spend', pressure: 12,
    });
    go(g, 'silence', { who: 'gaius' });
    eq(g.pressure, 20, 'Pressure');
    eq(g.ledger.slice(1).map((x) => [x.cause.kind, x.cause.who, x.amount, x.asked]),
      [['silence', 'gaius', 3, 3], ['bolt', 'livia', 3, 3], ['bolt', 'felix', 2, 3]], 'the ledger');
    eq(entries(g, 'bolt').map((e) => [e.who, e.cost]), [['livia', 3], ['felix', 3], ['cassius', 0]], 'three bolts in slot order');
    eq(g.plan, { area: null, access: null, method: null }, 'the plan is empty');
    eq(g.bandsFired.breaking, 1, 'Breaking was reached');
    eq(g.phase, 'spend', 'and nothing else happens yet');
  });
});

test('bolting unsecures the slot, and the stack goes back to the discard pile', () => {
  const g = mk(fullPlan({
    crew: { livia: ['opening'], felix: ['pillow', money[0]], cassius: ['changing', money[1]] },
    secured: ['area'], pressure: R.bandStarts.uneasy - 1,
  }));
  go(g, 'endTurn');
  eq(g.plan.area, null, 'Livia has left Area');
  eq(g.secured.area, false, 'Area is no longer secured');
  ok(g.crew.includes('livia'), 'she is back in the crew');
  eq(g.stacks.livia, [], 'with no cards');
  ok(['deck', 'discard', 'hand'].some((z) => g[z].includes('opening')), 'her card went back into your cards');
  ok(!g.removed.includes('opening') && !g.removed.includes('mask'), 'her two cards stay yours');
  const e = entries(g, 'bolt')[0];
  eq([e.who, e.slot, e.wasSecured, e.how], ['livia', 'area', true, 'empty'], 'the log entry');
  ok(e.text.indexOf(E.PEOPLE.livia.lines.bolt) === 0, 'it uses her line');
  eq(g.pressure, R.bandStarts.uneasy - 1 + R.timePressure + R.boltCost.uneasy, 'time, then the bolt at the Uneasy price');
  go(g, 'reveal');
  refuses(g, { type: 'slot', who: 'livia', slot: 'area' }, /needs at least/, 'she cannot go back until she has a card');
});

test('a pushed-out person bolts: their cards go to the discard pile and the band cost is paid', () => {
  const g = mk({ crew: { livia: ['opening', 'mask', money[0]], felix: ['pillow'] }, plan: { area: 'livia' }, secured: ['area'], phase: 'spend', pressure: 3 });
  go(g, 'slot', { who: 'felix', slot: 'area' });
  eq(g.plan.area, 'felix', 'Felix has the slot');
  eq(g.secured.area, false, 'which is not secured any more');
  eq(g.stacks.livia, [], 'Livia has nothing');
  ok(['opening', 'mask', money[0]].every((id) => g.discard.includes(id)), 'her three cards are in the discard pile');
  eq(g.pressure, 3 + R.boltCost[E.bandOf(3).key], 'the bolt cost for the band');
  eq(g.ledger[g.ledger.length - 1].cause, { kind: 'bolt', who: 'livia' }, 'and Livia is the cause');
  const e = entries(g, 'bolt')[0];
  eq([e.who, e.how, e.by, e.returned.length], ['livia', 'pushed', 'felix', 3], 'the log entry');
  refuses(g, { type: 'slot', who: 'livia', slot: 'access' }, /already put someone into the plan/);
});

test('pushing someone out can bring the newcomer down too', () => {
  // Pressure 9. Felix, with 1 card, takes Area from Livia. Her bolt is +1: 10,
  // Uneasy. Everyone in the plan loses a card: Felix has none left and bolts, +2: 12.
  withRules(SPEC, () => {
    const g = mk({ crew: { livia: ['opening', 'mask'], felix: ['pillow'] }, plan: { area: 'livia' }, phase: 'spend', pressure: 9 });
    go(g, 'slot', { who: 'felix', slot: 'area' });
    eq(g.pressure, 12, 'Pressure');
    eq(g.plan.area, null, 'Area is empty');
    eq(entries(g, 'bolt').map((e) => [e.who, e.how, e.cost]), [['livia', 'pushed', 1], ['felix', 'empty', 2]], 'two bolts');
    eq([g.stacks.livia, g.stacks.felix], [[], []], 'both back in the crew with nothing');
  });
});

test('slotting: needs a card, once a turn, and nobody moves from slot to slot', () => {
  const g = mk({ crew: { felix: [], livia: ['opening'], gaius: ['purse'] }, plan: { area: 'gaius' }, phase: 'spend' });
  refuses(g, { type: 'slot', who: 'felix', slot: 'access' }, /needs at least 1 card/);
  refuses(g, { type: 'slot', who: 'gaius', slot: 'access' }, /Nobody moves from slot to slot/);
  refuses(g, { type: 'slot', who: 'marcus', slot: 'access' }, /not in your crew/);
  refuses(g, { type: 'slot', who: 'livia', slot: 'cellar' }, /which slot/);
  go(g, 'slot', { who: 'livia', slot: 'method' });
  eq(g.plan.method, 'livia', 'slotted');
  eq(g.stacks.livia, ['opening'], 'with her cards');
  g.stacks.felix.push('pillow'); g.deck.splice(g.deck.indexOf('pillow'), 1);
  refuses(g, { type: 'slot', who: 'felix', slot: 'access' }, /already put someone into the plan this turn/);
});

// ------------------------------------------------------------------- nerve

test('fit: through the person\'s own tags, or through a tucked card\'s mark', () => {
  const g = mk({ crew: { gaius: ['purse'] }, plan: { access: 'gaius' }, intel: { access: 'wife' }, phase: 'spend' });
  let v = E.nerve(g, 'access');
  eq([v.who, v.cards, v.fit, v.misfit, v.total], ['gaius', 1, false, R.misfitPenalty, 1 - R.misfitPenalty], 'Gaius does not show Women');
  g.stacks.gaius.push('mask'); g.crew.push('livia'); g.stacks.livia = []; g.market = g.market.filter((w) => w !== 'livia'); g.marketDeck = g.marketDeck.filter((w) => w !== 'livia');
  g.deck.push('opening');
  eq(E.checkInvariants(g), [], 'the state is still sound');
  v = E.nerve(g, 'access');
  eq([v.cards, v.fit, v.misfit, v.total], [2, true, 0, 2], 'with Livia\'s card under him (mark: Women) he fits');
  ok(v.tags.includes('women'), 'the mark shows among his tags');
  g.intel.access = { card: 'theGuard', up: true };
  eq(E.nerve(g, 'access').fit, true, 'and Steel is his own tag');
});

test('nerve with the Intel face down: fit is null, and both totals are given', () => {
  const g = mk({ crew: { gaius: ['purse', money[0]] }, plan: { access: 'gaius' }, intel: { access: ['wife', false] }, phase: 'spend' });
  const v = E.nerve(g, 'access');
  eq([v.fit, v.total, v.chance, v.intel, v.needs], [null, null, null, null, null], 'nothing that gives the Intel away');
  eq([v.totalIfFit, v.totalIfMisfit], [2, 2 - R.misfitPenalty], 'both cases');
  near(v.fitChance, 1 / 3, 1e-12, 'he fits one of the three Access cards (the Guard)');
  near(v.chanceExpected, (v.chanceIfFit + 2 * v.chanceIfMisfit) / 3, 1e-12, 'the expected chance');
  const empty = E.nerve(g, 'area');
  eq([empty.who, empty.chance, empty.total], [null, 0, null], 'an empty slot');
});

test('the rival penalty applies to both when rivals are in the plan together', () => {
  const g = mk({ crew: { gaius: ['purse', 'brawl'], livia: ['opening', 'mask'], felix: ['pillow'] }, plan: { area: 'gaius', access: 'livia' }, intel: { area: 'streets', access: 'wife', method: 'poison' }, phase: 'spend' });
  let a = E.nerve(g, 'area');
  let b = E.nerve(g, 'access');
  eq([a.rival, a.rivalWho, a.total], [R.rivalPenalty, 'livia', 2 - R.rivalPenalty], 'Gaius');
  eq([b.rival, b.rivalWho, b.total], [R.rivalPenalty, 'gaius', 2 - R.rivalPenalty], 'Livia');
  go(g, 'slot', { who: 'felix', slot: 'access' });
  a = E.nerve(g, 'area');
  eq([a.rival, a.rivalWho, a.total], [0, null, 2], 'with Livia gone, Gaius is himself again');
  eq(E.nerve(g, 'access').rival, 0, 'Felix has no rival here');
});

test('rehearsals add to every later roll', () => {
  const g = mk(fullPlan({ rehearsals: 2, crew: { livia: ['opening'], felix: ['pillow', money[0]], cassius: ['changing', money[1]] } }));
  const v = E.nerve(g, 'area');
  eq([v.rehearsals, v.rehearsalBonus, v.total], [2, 2 * R.rehearsalBonus, 1 + 2 * R.rehearsalBonus], 'nerve tonight');
  go(g, 'tonight');
  rig(g, [1 + 2 * R.rehearsalBonus]);
  go(g, 'roll');
  ok(g.secured.area, 'a roll that only holds thanks to the rehearsals');
  const e = entries(g, 'roll')[0];
  eq([e.slot, e.who, e.roll, e.nerve, e.hold], ['area', 'livia', 1 + 2 * R.rehearsalBonus, 1 + 2 * R.rehearsalBonus, true], 'the roll is logged with its nerve');
});

// --------------------------------------------------------------- the night

test('the night needs all three slots filled', () => {
  const g = mk({ crew: { livia: ['opening'], felix: ['pillow'] }, plan: { area: 'livia', access: 'felix' }, phase: 'spend' });
  refuses(g, { type: 'tonight' }, /Method is empty/);
  refuses(g, { type: 'roll' }, /nothing to roll/);
});

test('a clean night: three holds, in order, and you win with clean hands', () => {
  const g = mk(fullPlan({ intel: { area: ['theatre', false], access: ['actors', false], method: ['blade', true] } }));
  go(g, 'tonight');
  eq([g.phase, g.night.slot, g.nights], ['night', 'area', 1], 'the night begins at Area');
  ok(g.intel.area.up && !g.intel.access.up, 'Area\'s Intel is turned up as its turn comes');
  eq(E.moves(g), [{ type: 'roll' }], 'one move: roll');
  rig(g, [2, 1, 2]);
  go(g, 'roll');
  eq([g.secured.area, g.night.slot], [true, 'access'], 'Area secured, Access next');
  ok(g.intel.access.up, 'Access Intel up');
  go(g, 'roll');
  go(g, 'roll');
  eq(g.phase, 'over', 'over');
  eq([g.result.win, g.result.how, g.result.nights, g.result.turn, g.result.pressure], [true, 'cleanHands', 1, g.turn, g.pressure], 'the result');
  eq(E.moves(g), [], 'no moves when the game is over');
  refuses(g, { type: 'roll' }, /game is over/);
  const ks = kinds(g);
  for (const k of ['night', 'intel', 'nerve', 'roll', 'hold', 'result']) ok(ks.includes(k), `the log has a ${k} entry`);
  eq(entries(g, 'hold').map((e) => e.text.indexOf(E.PEOPLE[e.who].lines.hold)), [0, 0, 0], 'each hold uses the person\'s line');
});

test('a secured slot is not rolled again', () => {
  const g = mk(fullPlan({ secured: ['area'] }));
  go(g, 'tonight');
  eq(g.night.slot, 'access', 'the night starts at the first slot that is not secured');
  rig(g, [1, 1]);
  go(g, 'roll');
  go(g, 'roll');
  eq(g.result.how, 'cleanHands', 'two rolls were enough');
  eq(g.night.rolls.map((r) => r.slot), ['access', 'method'], 'Area was never rolled');
});

test('call it off: Pressure, the card, the rehearsal, then the end of the turn', () => {
  const g = mk(fullPlan({ pressure: 1 }));
  go(g, 'tonight');
  rig(g, [1, 6]);
  go(g, 'roll');
  E.apply(g, { type: 'roll' });
  eq(g.await && g.await.type, 'crack', 'a crack asks for an answer');
  eq([g.await.slot, g.await.who, g.await.roll, g.await.nerve, g.await.cost], ['access', 'felix', 6, 2, R.crackCost], 'the question');
  eq(g.await.options, ['stepIn', 'callOff'], 'the answers');
  eq(E.moves(g), [{ type: 'stepIn' }, { type: 'callOff' }], 'moves are the answers');
  refuses(g, { type: 'roll' }, /First, an answer/);
  const from = g.log.length;
  go(g, 'callOff');
  eq(g.pressure, 1 + R.crackCost + R.timePressure, 'the crack, then the usual end of turn');
  eq(g.stacks.felix, ['pillow'], 'the one who cracked lost his top card');
  eq(g.rehearsals, 1, 'one rehearsal');
  eq([g.secured.area, g.secured.access], [true, false], 'Area held and stays secured; Access did not');
  eq([g.turn, g.phase, g.night, g.hand.length], [4, 'play', null, R.handSize], 'a new turn');
  eq(kinds(g, from).slice(0, 4), ['choice', 'pressure', 'lose', 'rehearsal'], 'in that order');
  const p = g.log[from + 1];
  eq([p.cause.kind, p.cause.who, p.amount], ['crack', 'felix', R.crackCost], 'the Pressure is Felix\'s doing');
  ok(entries(g, 'crack')[0].text === E.PEOPLE.felix.lines.crack, 'the crack uses his line');
});

test('call it off at 20: the last night follows at once', () => {
  const g = mk(fullPlan({ pressure: R.pressureMax - R.crackCost }));
  go(g, 'tonight');
  rig(g, [6, 1, 1, 1]);
  go(g, 'roll');
  go(g, 'callOff');
  eq(g.pressure, R.pressureMax, 'Pressure');
  eq([g.phase, g.night.last, g.turn], ['night', true, 3], 'the last night, in the same turn');
  eq(g.ledger.filter((x) => x.cause.kind === 'time' && x.turn === 3).length, 0, 'with no end of turn in between');
  eq(E.moves(g), [{ type: 'roll' }], 'you can only watch');
  eq(g.rehearsals, 1, 'the rehearsal still counts for it');
  go(g, 'roll');
  go(g, 'roll');
  go(g, 'roll');
  eq([g.result.win, g.result.how, g.result.lastNight], [true, 'withoutYou', true], 'the crew does it without you');
});

test('after a called-off night the turn still ends as usual, questions and all', () => {
  const g = mk({
    crew: { marcus: ['muscle', 'knowsMan', money[0]], felix: ['pillow', money[1]], cassius: ['changing', money[2]] },
    plan: { area: 'marcus', access: 'felix', method: 'cassius' }, intel: { area: 'streets', access: 'actors', method: 'blade' },
    phase: 'spend', pressure: 0,
  });
  go(g, 'tonight');
  eq(g.tally.nights.length, 1, 'the night is counted');
  near(g.tally.nights[0].chance, (3 / R.dieSides) * (2 / R.dieSides) * (2 / R.dieSides), 1e-12, 'with its chance, for the bots');
  rig(g, [1, 6]);
  go(g, 'roll');
  go(g, 'roll');
  E.apply(g, { type: 'callOff' });
  eq([g.await.type, g.await.who, g.await.cause.kind], ['heat', ['marcus'], 'jumpy'], 'Marcus is Jumpy at the end of the turn');
  eq([g.phase, g.night], ['spend', null], 'the night is over by then');
  eq(E.checkInvariants(g), [], 'invariants while waiting');
  go(g, 'heat', { take: true, who: 'marcus' });
  eq([g.turn, g.phase, g.pressure], [4, 'play', R.crackCost + R.timePressure], 'then the next turn');
  eq(g.secured, { area: true, access: false, method: false }, 'Area stays secured');
});

test('step in: a hold secures the slot and the night carries on', () => {
  const g = mk(fullPlan());
  go(g, 'tonight');
  rig(g, [6, 2, 1, 1]);
  go(g, 'roll');
  const odds = E.stepInOdds(g);
  near(odds.first, 2 / R.dieSides, 1e-12, 'the step-in roll uses the same nerve');
  go(g, 'stepIn');
  eq([g.secured.area, g.night.steppedIn, g.night.slot, g.await], [true, true, 'access', null], 'Area is secured and the night goes on');
  eq(g.night.rolls.map((r) => [r.by, r.roll, r.nerve, r.hold]), [['them', 6, 2, false], ['you', 2, 2, true]], 'both rolls, same nerve');
  go(g, 'roll');
  go(g, 'roll');
  eq([g.result.win, g.result.how], [true, 'steppedIn'], 'you win, but not with clean hands');
  eq(g.stacks.livia.length, 2, 'nobody lost a card');
  eq(g.rehearsals, 0, 'and there was no rehearsal');
});

test('step in: a later crack that night means you are caught', () => {
  const g = mk(fullPlan());
  go(g, 'tonight');
  rig(g, [6, 2, 6]);
  go(g, 'roll');
  go(g, 'stepIn');
  go(g, 'roll');
  eq([g.phase, g.result.win, g.result.how], ['over', false, 'caught'], 'caught, with no question asked');
  const h = mk(fullPlan());
  go(h, 'tonight');
  rig(h, [6, 6]);
  go(h, 'roll');
  go(h, 'stepIn');
  eq([h.result.win, h.result.how], [false, 'caught'], 'and so does the step-in roll itself');
});

test('a rolled 1 always holds', () => {
  const g = mk(fullPlan({ crew: { gaius: ['purse'], felix: ['pillow', money[0]], cassius: ['changing', money[1]] }, plan: { area: 'gaius', access: 'felix', method: 'cassius' } }));
  const v = E.nerve(g, 'area');
  eq(v.total, 1 - R.misfitPenalty, 'Gaius in the Theatre: 1 card, and he does not fit');
  ok(v.total < 1, 'which is below 1');
  near(v.chance, 1 / R.dieSides, 1e-12, 'the chance is never less than 1 in 6');
  go(g, 'tonight');
  rig(g, [1]);
  go(g, 'roll');
  ok(g.secured.area, 'a 1 holds');
  const h = mk(fullPlan({ crew: { gaius: ['purse'], felix: ['pillow', money[0]], cassius: ['changing', money[1]] }, plan: { area: 'gaius', access: 'felix', method: 'cassius' } }));
  go(h, 'tonight');
  rig(h, [2]);
  E.apply(h, { type: 'roll' });
  eq(h.await.type, 'crack', 'a 2 does not');
  withRules({ oneAlwaysHolds: false }, () => {
    const k = mk(fullPlan({ crew: { gaius: ['purse'], felix: ['pillow', money[0]], cassius: ['changing', money[1]] }, plan: { area: 'gaius', access: 'felix', method: 'cassius' } }));
    eq(E.nerve(k, 'area').chance, 0, 'with the rule switched off the chance is 0');
    go(k, 'tonight');
    rig(k, [1]);
    E.apply(k, { type: 'roll' });
    eq(k.await.type, 'crack', 'and a 1 cracks');
  });
});

test('nerve of 6 or more cannot crack', () => {
  const g = mk(fullPlan({ rehearsals: 4 }));
  eq(E.nerve(g, 'area').chance, 1, 'the chance is 6 in 6');
  go(g, 'tonight');
  rig(g, [6, 6, 6]);
  go(g, 'roll'); go(g, 'roll'); go(g, 'roll');
  eq(g.result.how, 'cleanHands', 'three sixes still win');
});

// ---------------------------------------------------------- the last night

test('the last night: at 20 at the end of the turn the crew goes without you', () => {
  const g = mk(fullPlan({ pressure: R.pressureMax - R.timePressure }));
  go(g, 'endTurn');
  eq([g.pressure, g.phase, g.night.last, g.turn], [R.pressureMax, 'night', true, 3], 'the last night');
  eq(g.hand.length, R.handSize, 'it comes after the draw');
  eq(g.nights, 0, 'it does not count as a night you tried');
  rig(g, [1, 1, 6]);
  go(g, 'roll'); go(g, 'roll'); go(g, 'roll');
  eq([g.result.win, g.result.how, g.await], [false, 'foiled', null], 'a crack foils the plot: you cannot step in or call it off');
});

test('the last night with an empty slot loses', () => {
  const g = mk({ crew: { livia: ['opening', 'mask'] }, plan: { area: 'livia' }, intel: { area: 'theatre' }, phase: 'spend', pressure: R.pressureMax - R.timePressure });
  go(g, 'endTurn');
  eq([g.phase, g.night.slot], ['night', 'area'], 'Area is rolled first');
  near(E.odds(g).tonight, 0, 0, 'the odds say it is hopeless');
  rig(g, [1]);
  go(g, 'roll');
  eq([g.result.win, g.result.how], [false, 'foiled'], 'Access is empty, so it cracks');
  const h = mk({ phase: 'spend', pressure: R.pressureMax - R.timePressure });
  go(h, 'endTurn');
  eq([h.phase, h.result.how], ['over', 'foiled'], 'with an empty plan it is over at once');
});

test('reaching 20 in the middle of a turn does nothing until the end of the turn', () => {
  const g = mk({ crew: { aurelia: [] }, hand: ['tallTales', money[0], money[1], money[2], infl[0]], pressure: R.pressureMax - 1 });
  go(g, 'act', { card: 'tallTales' });
  eq(g.pressure, R.pressureMax, 'the track stops at 20');
  eq(g.ledger[g.ledger.length - 1].amount, 1, 'only the point that fitted is recorded');
  eq([g.phase, g.result, g.night], ['play', null, null], 'and the turn goes on');
  eq(g.bandsFired.breaking, 1, 'Breaking has been reached');
  go(g, 'reveal');
  g.money = R.feastCost;
  go(g, 'feast');
  eq(g.pressure, R.pressureMax - R.feastDrop, 'you can still bring it down');
  go(g, 'endTurn');
  eq([g.phase, g.turn, g.pressure], ['play', 4, R.pressureMax - R.feastDrop + R.timePressure], 'and then there is no last night');

  const h = mk({ crew: { aurelia: [] }, hand: ['tallTales'], pressure: R.pressureMax - 1 });
  go(h, 'act', { card: 'tallTales' });
  go(h, 'reveal');
  go(h, 'endTurn');
  eq([h.phase, h.result.how], ['over', 'foiled'], 'left at 20, the last night comes at the end of the turn');
});

test('at 20 you may still try the night yourself', () => {
  const g = mk(fullPlan({ pressure: R.pressureMax }));
  go(g, 'tonight');
  eq(g.night.last, false, 'your own night');
  rig(g, [1, 1, 1]);
  go(g, 'roll'); go(g, 'roll'); go(g, 'roll');
  eq(g.result.how, 'cleanHands', 'and win it');
});

// ---------------------------------------------------------------- spending

test('recruit: pay the cost; their 2 cards go to the discard pile; once a turn', () => {
  const g = mk({ market: ['aurelia', 'gaius', 'marcus'], phase: 'spend', money: 5, inf: 3 });
  refuses(g, { type: 'recruit', who: 'livia' }, /not in the market/);
  go(g, 'recruit', { who: 'gaius' });
  eq([g.money, g.inf], [5 - E.PEOPLE.gaius.cost.money, 3], 'paid');
  ok(g.crew.includes('gaius') && !g.market.includes('gaius'), 'in the crew');
  ok(g.discard.includes('purse') && g.discard.includes('brawl'), 'cards in the discard pile');
  eq(g.stacks.gaius, [], 'with no cards under him');
  refuses(g, { type: 'recruit', who: 'aurelia' }, /already recruited/);
  go(g, 'endTurn');
  eq(g.market.length, R.marketSize, 'the market is refilled at the end of the turn');
  const poor = mk({ market: ['aurelia', 'gaius', 'marcus'], phase: 'spend', money: 1, inf: 1 });
  refuses(poor, { type: 'recruit', who: 'aurelia' }, /cannot afford Aurelia/);
  refuses(mk({ market: ['aurelia', 'gaius', 'marcus'] }), { type: 'recruit', who: 'marcus' }, /Reveal your hand first/);
});

test('Dinner Invitation: recruit twice this turn', () => {
  const g = mk({ crew: { aurelia: [] }, market: ['gaius', 'marcus', 'livia'], hand: ['dinner'] });
  go(g, 'act', { card: 'dinner' });
  go(g, 'reveal');
  g.money = 10;
  go(g, 'recruit', { who: 'gaius' });
  go(g, 'recruit', { who: 'marcus' });
  refuses(g, { type: 'recruit', who: 'livia' }, /used all your recruits/);
  eq(g.crew.slice().sort(), ['aurelia', 'gaius', 'marcus'], 'two joined');
  eq(g.money, 10 - E.PEOPLE.gaius.cost.money - E.PEOPLE.marcus.cost.money, 'both were paid for');
});

test('Barracks Brawl: Pressure, and your next recruit this turn is free', () => {
  const g = mk({ crew: { gaius: [], aurelia: [] }, market: ['marcus', 'livia', 'felix'], hand: ['brawl', 'dinner'], pressure: 0 });
  go(g, 'act', { card: 'brawl' });
  eq(g.pressure, C.brawl.action[0].pressure, 'Pressure');
  go(g, 'reveal');
  eq([g.money, g.inf], [0, C.dinner.resource.inf], 'nothing to pay with but Influence');
  go(g, 'recruit', { who: 'marcus' });
  eq([g.money, g.inf], [0, C.dinner.resource.inf], 'Marcus cost nothing');
  ok(entries(g, 'recruit')[0].free, 'the log says it was free');
  refuses(g, { type: 'recruit', who: 'livia' }, /already recruited/);
  // With two recruits, only the first is free.
  const h = mk({ crew: { gaius: [], aurelia: [] }, market: ['marcus', 'livia', 'felix'], hand: ['brawl'], pressure: 0 });
  go(h, 'act', { card: 'brawl' });
  go(h, 'reveal');
  h.t.recruitLimit = 2;
  go(h, 'recruit', { who: 'marcus' });
  refuses(h, { type: 'recruit', who: 'livia' }, /cannot afford Livia/);
});

test('ask around: Influence for one Intel, once a turn', () => {
  const g = mk({ intel: { area: ['theatre', true], access: ['wife', false], method: ['gold', false] }, phase: 'spend', inf: 2 * R.askCost });
  refuses(g, { type: 'ask', slot: 'area' }, /already face up/);
  go(g, 'ask', { slot: 'access' });
  ok(g.intel.access.up, 'face up');
  eq(g.inf, R.askCost, 'paid');
  refuses(g, { type: 'ask', slot: 'method' }, /already asked around/);
  const poor = mk({ intel: { access: ['wife', false] }, phase: 'spend', inf: R.askCost - 1, money: 9 });
  refuses(poor, { type: 'ask', slot: 'access' }, /costs .* Influence/, 'Money does not buy it');
});

test('steady: pay any mix to tuck a card you revealed; it does not use the commit', () => {
  const g = mk({ crew: { livia: ['opening'] }, plan: { area: 'livia' }, hand: [money[0], money[1], infl[0], infl[1], infl[2]] });
  go(g, 'commit', { card: money[0], who: 'livia' });
  go(g, 'reveal');
  eq([g.money, g.inf], [1, 3], 'one Money, three Influence');
  const offered = E.moves(g).filter((m) => m.type === 'steady' && m.card === money[1]).map((m) => m.pay);
  eq(offered, [{ money: 1, inf: R.steadyCost - 1 }, { money: 0, inf: R.steadyCost }], 'the ways to pay');
  refuses(g, { type: 'steady', card: money[1], who: 'livia', pay: { money: 2, inf: 1 } }, /cannot pay/);
  refuses(g, { type: 'steady', card: money[0], who: 'livia' }, /card you revealed this turn/, 'a tucked card was not revealed');
  go(g, 'steady', { card: money[1], who: 'livia', pay: { money: 0, inf: R.steadyCost } });
  eq(g.stacks.livia, ['opening', money[0], money[1]], 'two cards under her this turn');
  eq([g.money, g.inf], [1, 3 - R.steadyCost], 'paid as asked');
  refuses(g, { type: 'steady', card: infl[0], who: 'livia' }, /already steadied/);
  const h = mk({ crew: { livia: ['opening'] }, plan: { area: 'livia' }, hand: ['mask', money[0]] });
  go(h, 'act', { card: 'mask' });
  go(h, 'reveal');
  h.money = R.steadyCost;
  ok(h.play.includes('mask'), 'the card you acted with is in play');
  refuses(h, { type: 'steady', card: 'mask', who: 'livia' }, /card you revealed this turn/, 'but it was not revealed');
});

test('the Feast: once a game, any mix, and Pressure comes down', () => {
  const g = mk({ phase: 'spend', pressure: 8, money: 4, inf: R.feastCost });
  eq(E.moves(g).filter((m) => m.type === 'feast').map((m) => m.pay.money), [4, 3, 2, 1, 0], 'the ways to pay');
  go(g, 'feast', { pay: { money: 2, inf: R.feastCost - 2 } });
  eq(g.pressure, 8 - R.feastDrop, 'Pressure');
  eq([g.money, g.inf], [2, 2], 'paid');
  eq(E.ledger(g).groups.find((x) => x.key === 'you').total, -R.feastDrop, 'the ledger puts the Feast down to you');
  g.money = R.feastCost;
  refuses(g, { type: 'feast' }, /already held the Feast/);
  const low = mk({ phase: 'spend', pressure: 1, money: R.feastCost });
  go(low, 'feast');
  eq(low.pressure, 0, 'never below 0');
  refuses(mk({ phase: 'spend', pressure: 8, money: R.feastCost - 1 }), { type: 'feast' }, /The Feast costs/);
});

test('Firm Word: Pressure down, then the card leaves the game and is never tucked', () => {
  const g = mk({ crew: { cassius: [] }, hand: ['firmWord', money[0]], pressure: 7 });
  go(g, 'act', { card: 'firmWord' });
  eq(g.pressure, 7 + C.firmWord.action[0].pressure, 'Pressure');
  eq(g.removed, ['firmWord'], 'removed from the game');
  eq(g.stacks.cassius, [], 'not tucked, though Cassius is outside the plan');
  ok(!g.play.includes('firmWord'), 'and not in play');
  eq(g.ledger[g.ledger.length - 1].cause.who, 'cassius', 'the relief is Cassius\'s doing');
  go(g, 'reveal'); go(g, 'endTurn');
  ok(![...g.deck, ...g.hand, ...g.discard].includes('firmWord'), 'it never comes back');
  const h = mk({ crew: { cassius: [] }, hand: ['firmWord'], pressure: 0 });
  go(h, 'reveal');
  eq(h.inf, C.firmWord.resource.inf, 'revealed, it is an ordinary card');
  eq(h.removed, [], 'and stays in the game');
});

test('silence: once a game; the person and both cards leave; what was under them comes back', () => {
  const g = mk({
    crew: { marcus: ['muscle', money[0]], livia: ['opening', 'knowsMan'] }, plan: { area: 'marcus', access: 'livia' }, secured: ['area'],
    phase: 'spend', pressure: 2,
  });
  go(g, 'silence', { who: 'marcus' });
  eq(g.pressure, 2 + R.silencePressure, 'Pressure, with no bolt cost for the slot');
  eq(g.ledger.length, 2, 'one hit only');
  eq([g.plan.area, g.secured.area], [null, false], 'the slot is empty and not secured');
  ok(!g.crew.includes('marcus') && g.silenced.includes('marcus'), 'he is out of the game');
  eq(g.removed.slice().sort(), ['knowsMan', 'muscle'], 'both his cards are removed, wherever they were');
  eq(g.stacks.livia, ['opening'], 'even the one under Livia');
  ok(g.discard.includes(money[0]), 'the other card under him went to the discard pile');
  eq(g.stacks.marcus, undefined, 'he has no stack');
  eq(E.ledger(g).groups.map((x) => x.key), ['time', 'you'], 'the ledger puts it down to you');
  refuses(g, { type: 'silence', who: 'livia' }, /already silenced someone/);
  refuses(mk({ phase: 'spend' }), { type: 'silence', who: 'marcus' }, /not in your crew/);
});

test('silence can empty someone else\'s stack, and then they bolt', () => {
  const g = mk({ crew: { marcus: [], livia: ['muscle'] }, plan: { access: 'livia' }, phase: 'spend', pressure: 0 });
  go(g, 'silence', { who: 'marcus' });
  eq(g.plan.access, null, 'Livia had only his card, so she bolts');
  eq(g.pressure, R.silencePressure + R.boltCost[E.bandOf(R.silencePressure).key], 'silence, then her bolt');
  eq(entries(g, 'bolt').map((e) => e.who), ['livia'], 'one bolt');
});

test('silencing Cassius after Firm Word has gone', () => {
  const g = mk({ crew: { cassius: [] }, removed: ['firmWord'], phase: 'spend' });
  go(g, 'silence', { who: 'cassius' });
  eq(g.removed.slice().sort(), ['changing', 'firmWord'], 'both his cards are out, each counted once');
});

test('lie low: discard your hand, nothing in it counts, and the turn ends as usual', () => {
  const g = mk({ crew: { aurelia: [], marcus: ['muscle', 'knowsMan'] }, plan: { area: 'marcus' }, hand: ['tallTales', money[0], money[1]], pressure: 2 });
  E.apply(g, { type: 'lieLow' });
  eq(g.await.type, 'heat', 'Marcus is still Jumpy');
  go(g, 'heat', { take: false });
  eq(g.pressure, 2 + R.timePressure + R.jumpyPressure, 'no Pressure from Tall Tales; the usual end of turn');
  eq([g.turn, g.phase, g.hand.length], [4, 'play', R.handSize], 'a new turn and a new hand');
  eq([g.money, g.inf], [0, 0], 'nothing to spend');
  eq(g.tally.lieLow, 1, 'tally');
  const h = mk({ hand: [money[0], money[1]] });
  go(h, 'act', { card: money[0] });
  refuses(h, { type: 'lieLow' }, /before you do anything else/);
  go(h, 'reveal');
  refuses(h, { type: 'lieLow' }, /start of your turn/);
});

test('the end of a turn: discard, time, the market, a new hand; unspent Money is lost', () => {
  const g = mk({ hand: [money[0], money[1], infl[0]], deck: [money[2], money[3], money[4], infl[1], infl[2]] });
  go(g, 'act', { card: money[0] });
  go(g, 'reveal');
  ok(g.money > 0, 'Money to spend');
  go(g, 'endTurn');
  eq([g.money, g.inf], [0, 0], 'unspent Money and Influence are lost');
  eq(g.play, [], 'nothing left in play');
  eq(g.hand.slice().sort(), [money[2], money[3], money[4], infl[1], infl[2]].sort(), 'five from the top of the deck');
  eq(g.discard.slice().sort(), [money[0], money[1], infl[0]].sort(), 'the turn\'s cards are in the discard pile');
  eq([g.turn, g.pressure, g.t.acted], [4, R.timePressure, null], 'a fresh turn');
});

test('reshuffle only when the deck runs out, and draw what there is when cards are short', () => {
  const g = mk({ hand: [], deck: [money[0], money[1]], rest: 'discard', phase: 'spend' });
  eq(g.discard.length, 6, 'six in the discard pile');
  go(g, 'endTurn');
  eq(g.hand.length, R.handSize, 'a full hand');
  ok(g.hand.includes(money[0]) && g.hand.includes(money[1]), 'the two from the deck first');
  eq(entries(g, 'shuffle').length, 1, 'one reshuffle');
  eq(g.deck.length, 8 - R.handSize, 'the rest of the new deck');
  eq(g.discard, [], 'the discard pile is empty');

  const exact = mk({ hand: [], deck: S.slice(0, R.handSize), rest: 'discard', phase: 'spend' });
  go(exact, 'endTurn');
  eq(entries(exact, 'shuffle').length, 0, 'no reshuffle while the deck lasts');
  eq(exact.deck, [], 'the deck is empty and stays so until the next draw');

  const under = { livia: ['opening', 'mask', S[0], S[1], S[2]].slice(0, R.stackCap), felix: ['pillow', 'husband', S[3], S[4], S[5]].slice(0, R.stackCap) };
  const short = mk({ crew: under, plan: { area: 'livia', access: 'felix' }, hand: [], phase: 'spend' });
  const loose = 12 - under.livia.length - under.felix.length;
  go(short, 'endTurn');
  eq(short.hand.length, Math.min(R.handSize, loose), 'you draw what there is');
  const d = entries(short, 'draw')[0];
  eq([d.cards.length, d.wanted], [Math.min(R.handSize, loose), R.handSize], 'and the log says so');
});

// -------------------------------------------------------------------- odds

function playNight(h, stepIn) {
  // Try the night; at a crack, call it off (or step in once). True if it wins.
  E.apply(h, { type: 'tonight' });
  while (h.phase === 'night' && h.night && !h.night.last) {
    if (h.await) {
      if (h.await.type !== 'crack') throw new Error('unexpected question');
      if (stepIn && h.await.options.includes(stepIn)) { E.apply(h, { type: stepIn }); continue; }
      return false;
    }
    E.apply(h, { type: 'roll' });
  }
  return !!(h.result && h.result.win);
}
function mix(i) { let x = (i + 1) * 2654435761; x ^= x >>> 15; x = Math.imul(x, 2246822519); x ^= x >>> 13; return x | 0; }

const oddsState = () => mk({
  // Livia 3 cards, fits. Gaius 2 cards, does not fit, and Livia is his rival. Cassius 4 cards, fits.
  crew: { livia: ['opening', 'mask', money[0]], gaius: ['purse', money[1]], cassius: ['changing', money[2], money[3], money[4]] },
  plan: { area: 'livia', access: 'gaius', method: 'cassius' },
  intel: { area: 'theatre', access: 'wife', method: 'blade' },
  phase: 'spend', rehearsals: 1,
});

test('odds(): each slot and the night, against a count by hand', () => {
  const g = oddsState();
  const o = E.odds(g);
  const want = [3 + R.rehearsalBonus - R.rivalPenalty, 2 + R.rehearsalBonus - R.misfitPenalty - R.rivalPenalty, 4 + R.rehearsalBonus];
  eq(o.slots.map((r) => r.total), want, 'nerve tonight');
  const p = want.map((n) => Math.max(1, Math.min(R.dieSides, n)) / R.dieSides);
  eq(o.slots.map((r) => r.chance), p, 'chance for each slot');
  near(o.tonight, p[0] * p[1] * p[2], 1e-12, 'the night is the three multiplied');
  eq([o.known, o.canTry, o.best, o.worst], [true, true, o.tonight, o.tonight], 'all known');
  near(o.second.tonight, p[0] * p[1] * p[2] * (1 + (1 - p[0]) + (1 - p[1]) + (1 - p[2])), 1e-12, 'with one step in');
  g.secured.area = true;
  near(E.odds(g).tonight, p[1] * p[2], 1e-12, 'a secured slot drops out');
  eq(E.odds(g).slots.map((r) => r.slot), ['access', 'method'], 'and is not listed');
});

test('odds(): equal to brute force over every possible roll', () => {
  const g = oddsState();
  const sides = R.dieSides;
  let wins = 0;
  let stepWins = 0;
  let n = 0;
  for (let a = 1; a <= sides; a++) for (let b = 1; b <= sides; b++) for (let c = 1; c <= sides; c++) {
    const h = E.clone(g);
    rig(h, [a, b, c]);
    if (playNight(h, null)) wins += 1;
    n += 1;
  }
  near(E.odds(g).tonight, wins / n, 1e-12, 'clean night, all 216 rolls');
  // With a step in there is one more die: the step-in roll.
  n = 0;
  for (let a = 1; a <= sides; a++) for (let b = 1; b <= sides; b++) for (let c = 1; c <= sides; c++) for (let d = 1; d <= sides; d++) {
    const h = E.clone(g);
    rig(h, [a, b, c, d]);
    if (playNight(h, 'stepIn')) stepWins += 1;
    n += 1;
  }
  near(E.odds(g).second.tonight, stepWins / n, 1e-12, 'stepping in at the first crack, all 1,296 rolls');
});

test('odds(): equal to 20,000 simulated nights', () => {
  const g = oddsState();
  const N = 20000;
  let wins = 0;
  for (let i = 0; i < N; i++) {
    const h = E.clone(g);
    h.rng = mix(i);
    if (playNight(h, null)) wins += 1;
  }
  const want = E.odds(g).tonight;
  near(wins / N, want, 4 * Math.sqrt(want * (1 - want) / N), `${wins} wins in ${N}`);
});

test('odds() with Intel face down: best, worst and expected, against simulation', () => {
  const g = oddsState();
  g.intel.access = { card: 'wife', up: false };
  g.intel.method = { card: 'blade', up: false };
  const o = E.odds(g);
  eq([o.known, o.slots[1].chance, o.slots[1].fit], [false, null, null], 'Access is not known');
  // By hand: Gaius (Steel, Street) fits 1 Access card in 3. Cassius (Steel, Court) fits 1 Method card in 3.
  const pA = (3 + R.rehearsalBonus - R.rivalPenalty) / R.dieSides;
  const base = 2 + R.rehearsalBonus - R.rivalPenalty;
  const cl = (n) => Math.max(1, Math.min(R.dieSides, n)) / R.dieSides;
  const gFit = cl(base); const gNot = cl(base - R.misfitPenalty);
  const cFit = cl(4 + R.rehearsalBonus); const cNot = cl(4 + R.rehearsalBonus - R.misfitPenalty);
  near(o.best, pA * gFit * cFit, 1e-12, 'best');
  near(o.worst, pA * gNot * cNot, 1e-12, 'worst');
  near(o.expected, pA * ((gFit + 2 * gNot) / 3) * ((cFit + 2 * cNot) / 3), 1e-12, 'expected');
  eq(o.tonight, o.expected, 'tonight is the expected value');
  const N = 20000;
  let wins = 0;
  for (let i = 0; i < N; i++) {
    const h = E.clone(g);
    h.rng = mix(i);
    // Deal the hidden Intel afresh, as the player cannot know it.
    h.intel.access.card = E.INTEL_BY_SLOT.access[Math.abs(mix(i * 3 + 1)) % 3];
    h.intel.method.card = E.INTEL_BY_SLOT.method[Math.abs(mix(i * 7 + 2)) % 3];
    if (playNight(h, null)) wins += 1;
  }
  near(wins / N, o.expected, 4 * Math.sqrt(o.expected * (1 - o.expected) / N), `${wins} wins in ${N}`);
  const before = JSON.stringify(g);
  E.odds(g); E.nerve(g, 'access');
  eq(JSON.stringify(g), before, 'and the views do not turn the Intel over');
});

test('stepInOdds(): this roll and every later roll must hold', () => {
  const g = oddsState();
  eq(E.stepInOdds(g), null, 'nothing to say when nobody has cracked');
  go(g, 'tonight');
  rig(g, [6]);
  go(g, 'roll');
  const s = E.stepInOdds(g);
  const o = E.odds(g);
  near(s.chance, o.slots[0].chance * o.slots[1].chance * o.slots[2].chance, 1e-12, 'all three, as Area cracked first');
  eq([s.slot, s.who, s.how, s.known, s.later.map((r) => r.slot)], ['area', 'livia', 'stepIn', true, ['access', 'method']], 'the details');
  let wins = 0;
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const h = E.clone(g);
    h.rng = mix(i);
    E.apply(h, { type: 'stepIn' });
    while (h.phase === 'night') E.apply(h, { type: 'roll' });
    if (h.result.win) wins += 1;
  }
  near(wins / N, s.chance, 4 * Math.sqrt(s.chance * (1 - s.chance) / N), `${wins} wins in ${N}`);
});

// ------------------------------------------------------------------- views

test('band(), forecast() and ledger() describe the game and change nothing', () => {
  const g = mk({
    crew: { marcus: ['muscle', 'knowsMan'], livia: ['opening'], aurelia: [] }, plan: { area: 'marcus', access: 'livia' },
    phase: 'spend', pressure: R.bandStarts.uneasy - 2,
  });
  const before = JSON.stringify(g);
  const b = E.band(g);
  eq([b.key, b.min, b.max, b.bolt, b.index], ['restless', R.bandStarts.restless, R.bandStarts.uneasy - 1, R.boltCost.restless, 1], 'band');
  const f = E.forecast(g);
  eq(f.endOfTurn.items.map((x) => [x.cause, x.who, x.amount, x.canSoak]), [['time', null, R.timePressure, false], ['jumpy', 'marcus', R.jumpyPressure, true]], 'what the end of the turn adds, and from whom');
  eq([f.endOfTurn.total, f.endOfTurn.after, f.endOfTurn.lastNight], [R.timePressure + R.jumpyPressure, g.pressure + R.timePressure + R.jumpyPressure, false], 'the total');
  eq([f.next.band, f.next.at, f.next.away, f.next.fired, f.next.lose], ['uneasy', R.bandStarts.uneasy, 2, false, R.bandCardLoss.uneasy], 'the next band');
  eq([f.next.wouldLose, f.next.wouldBolt], [['marcus', 'livia'], ['livia']], 'who would lose a card, and who would bolt');
  eq(f.boltCost, R.boltCost.restless, 'what a bolt costs now');
  eq(f.crackCost, { area: R.crackCost, access: R.crackCost, method: R.crackCost }, 'what a crack costs');
  E.odds(g); E.nerve(g, 'area'); E.ledger(g); E.moves(g); E.stepInOdds(g); E.checkInvariants(g);
  eq(JSON.stringify(g), before, 'no view changed the game');
});

test('ledger(): every point has a cause, grouped by person, time and you', () => {
  const g = mk({ crew: { aurelia: [], marcus: ['muscle', 'knowsMan'], felix: [] }, plan: { area: 'marcus' }, hand: ['tallTales', 'husband'], pressure: 0 });
  go(g, 'act', { card: 'tallTales' });
  go(g, 'reveal');
  go(g, 'silence', { who: 'felix' });
  E.apply(g, { type: 'endTurn' });
  go(g, 'heat', { take: false });
  const L = E.ledger(g);
  const by = {};
  for (const grp of L.groups) by[grp.key] = grp.total;
  eq(by, { aurelia: C.tallTales.action[0].pressure, felix: C.husband.resource.pressure, you: R.silencePressure, time: R.timePressure, marcus: R.jumpyPressure }, 'who did what');
  let sum = 0;
  for (const grp of L.groups) for (const it of grp.items) sum += it.amount;
  eq([sum, L.pressure, L.added - L.removed], [g.pressure, g.pressure, g.pressure], 'it adds up to the Pressure on the track');
  eq(L.groups.find((x) => x.key === 'marcus').name, 'Marcus', 'names for the page');
});

test('the log is complete enough to tell the story of a failed night', () => {
  const g = mk(fullPlan({ pressure: 1, intel: { area: ['theatre', false], access: ['actors', true], method: ['blade', true] } }));
  go(g, 'tonight');
  rig(g, [6]);
  go(g, 'roll');
  go(g, 'callOff');
  const story = g.log.map((e) => e.kind);
  eq(story.slice(0, 8), ['night', 'intel', 'nerve', 'roll', 'crack', 'choice', 'pressure', 'lose'], 'the night, beat by beat');
  for (const k of ['rehearsal', 'discard', 'pressure', 'draw', 'turn']) ok(story.includes(k), `then ${k}`);
  for (const e of g.log) {
    ok(typeof e.text === 'string' && e.text.length > 0, `entry ${e.i} has text`);
    ok(typeof e.turn === 'number' && typeof e.kind === 'string' && e.i === g.log.indexOf(e), `entry ${e.i} has a turn, a kind and its place`);
    ok(e.text.indexOf('!') < 0, `no exclamation marks: ${e.text}`);
  }
  eq(g.log.filter((e) => e.night === 1).length > 5, true, 'night entries are marked with the night they belong to');
  const nv = entries(g, 'nerve')[0];
  eq([nv.slot, nv.who, nv.nerve, nv.cards, nv.fit], ['area', 'livia', 2, 2, true], 'the nerve entry carries the numbers');
});

test('moves() and apply() agree: illegal moves throw plain messages', () => {
  const g = E.newGame('agree');
  refuses(g, { type: 'dance' }, /no move called "dance"/);
  refuses(g, { type: 'endTurn' }, /Reveal your hand first/);
  refuses(g, { type: 'tonight' }, /Reveal your hand first/);
  refuses(g, { type: 'stepIn' }, /Nobody has cracked/);
  refuses(g, { type: 'callOff' }, /Nobody has cracked/);
  refuses(g, { type: 'commit', card: g.hand[0], who: 'nobody' }, /nobody by that name/);
  refuses(g, { type: 'earlyTuck', card: g.hand[0], who: 'marcus' }, /only way to give someone nerve/);
  let m = null;
  try { E.apply(g, null); } catch (e) { m = e.message; }
  ok(/not a move/.test(m), 'a missing move');
  go(g, 'reveal');
  refuses(g, { type: 'reveal' }, /already revealed/);
  refuses(g, { type: 'act', card: 'coffers1' }, /Acting comes before/);
  refuses(g, { type: 'commit', card: 'coffers1', who: 'marcus' }, /steady someone/);
});

test('the file works in a browser: it sets window.ETE and touches no page', () => {
  const vm = require('vm');
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8');
  const win = {};
  vm.runInNewContext(src, { self: win });
  eq(win.ETE.VERSION, '0.4', 'window.ETE');
  const g = win.ETE.newGame('browser');
  win.ETE.apply(g, win.ETE.moves(g)[0]);
  eq(win.ETE.checkInvariants(g).length, 0, 'and it plays');
  // Felix leaves by a window in his bolt line, so look for code, not the word.
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  ok(!/\b(document|window|localStorage|navigator)(\.\w|\[)|\brequire\s*\(/.test(code), 'no DOM and nothing loaded');
});

test('RULES is read live: change a number and the game follows', () => {
  withRules({ timePressure: 3 }, () => {
    const g = mk({ phase: 'spend' });
    go(g, 'endTurn');
    eq(g.pressure, 3, 'time costs 3 now');
    ok(/\+3 Pressure/.test(E.OPTIONS.find((o) => o.key === 'clock').values[0].help), 'and the option help says so');
  });
  withRules({ bandStarts: { calm: 0, restless: 2, uneasy: 4, reckless: 6, breaking: 8 }, pressureMax: 8 }, () => {
    eq(E.BANDS.map((b) => [b.min, b.max]), [[0, 1], [2, 3], [4, 5], [6, 7], [8, 8]], 'the band table follows');
    eq(E.bandOf(5).key, 'uneasy', 'and so does the band you are in');
  });
  eq(E.BANDS[1].min, R.bandStarts.restless, 'and everything is put back');
});

// ----------------------------------------------------------------- options

test('option drain=rounds: at the end of a turn, anyone in the plan who got no card loses one', () => {
  const g = mk({ opts: { drain: 'rounds' }, crew: { livia: ['opening', 'mask'], felix: ['pillow', 'husband'], cassius: ['changing'] }, plan: { area: 'livia', access: 'felix', method: 'cassius' }, hand: [money[0], money[1]] });
  go(g, 'commit', { card: money[0], who: 'livia' });
  eq(E.forecast(g).endOfTurn.drain.map((d) => [d.who, d.wouldBolt]), [['felix', false], ['cassius', true]], 'the forecast warns you');
  go(g, 'reveal');
  go(g, 'endTurn');
  eq(g.stacks.livia.length, 3, 'Livia got a card this turn and keeps them all');
  eq(g.stacks.felix, ['pillow'], 'Felix did not, and loses his top card');
  eq(g.plan.method, null, 'Cassius lost his last card and bolted');
  eq(entries(g, 'lose').map((e) => [e.who, e.why]), [['felix', 'drain'], ['cassius', 'drain']], 'the log says why');
  eq(g.pressure, R.boltCost.calm + R.timePressure, 'the bolt, then time');
  const d = mk({ crew: { livia: ['opening', 'mask'] }, plan: { area: 'livia' }, phase: 'spend' });
  go(d, 'endTurn');
  eq(d.stacks.livia.length, 2, 'by default nobody is drained');
});

test('option heat=any: anyone in the plan with a card to spare may take any hit a person caused', () => {
  const o = { heat: 'any' };
  // A bad card whose owner is outside the plan.
  const g = mk({ opts: o, crew: { aurelia: [], livia: ['opening', 'mask'], felix: ['pillow'], cassius: ['changing', money[0]] }, plan: { area: 'livia', access: 'felix', method: 'cassius' }, hand: ['tallTales'], pressure: 0 });
  E.apply(g, { type: 'act', card: 'tallTales' });
  eq(g.await.who, ['livia', 'cassius'], 'Livia and Cassius can; Felix has only one card');
  refuses(g, { type: 'heat', take: true }, /Say who takes the heat/);
  refuses(g, { type: 'heat', take: true, who: 'felix' }, /Felix cannot take the heat/);
  go(g, 'heat', { take: true, who: 'cassius' });
  eq([g.pressure, g.stacks.cassius.length, g.stacks.livia.length], [0, 1, 2], 'Cassius paid for Aurelia\'s card');
  // A bolt.
  const b = mk({ opts: o, crew: { livia: ['opening', 'mask'], felix: ['pillow'], gaius: ['purse'] }, plan: { area: 'livia', access: 'felix' }, phase: 'spend', pressure: 0 });
  E.apply(b, { type: 'slot', who: 'gaius', slot: 'access' });
  eq([b.await.type, b.await.cause.kind, b.await.who], ['heat', 'bolt', ['livia']], 'a bolt can be soaked');
  go(b, 'heat', { take: true, who: 'livia' });
  eq(b.pressure, 0, 'and then it costs nothing');
  // A crack.
  const c = mk(fullPlan({ opts: o, pressure: 0 }));
  go(c, 'tonight');
  rig(c, [6]);
  go(c, 'roll');
  E.apply(c, { type: 'callOff' });
  eq([c.await.type, c.await.cause.kind, c.await.who], ['heat', 'crack', ['livia', 'felix', 'cassius']], 'a crack can be soaked, even by the one who cracked');
  go(c, 'heat', { take: true, who: 'felix' });
  eq([c.pressure, c.rehearsals, c.stacks.felix.length, c.stacks.livia.length], [R.timePressure, 1, 1, 1], 'no crack Pressure; Livia still loses her card and the rehearsal is marked');
  // Time and silence are nobody's fault in the plan.
  const t = mk({ opts: o, crew: { livia: ['opening', 'mask'], gaius: [] }, plan: { area: 'livia' }, phase: 'spend' });
  E.apply(t, { type: 'silence', who: 'gaius' });
  eq(t.await, null, 'silence cannot be soaked');
  E.apply(t, { type: 'endTurn' });
  eq(t.await, null, 'nor can time');
});

test('option heat=off: nobody is ever asked', () => {
  const g = mk({ opts: { heat: 'off' }, crew: { marcus: ['muscle', 'knowsMan', money[0]] }, plan: { area: 'marcus' }, phase: 'spend', pressure: 0 });
  go(g, 'endTurn');
  eq([g.await, g.pressure, g.stacks.marcus.length], [null, R.timePressure + R.jumpyPressure, 3], 'the Jumpy Pressure lands');
  eq(E.forecast(g).endOfTurn.items[1].canSoak, false, 'and the forecast knows');
});

test('option tuck=norival: a card never goes under its owner\'s rival', () => {
  const o = { tuck: 'norival' };
  const g = mk({ opts: o, crew: { gaius: ['purse'], livia: ['opening'], felix: ['pillow'] }, plan: { area: 'gaius', access: 'livia', method: 'felix' }, hand: ['brawl', 'mask', money[0]] });
  refuses(g, { type: 'commit', card: 'mask', who: 'gaius' }, /cannot go under her rival, Gaius/);
  go(g, 'commit', { card: 'mask', who: 'felix' });
  go(g, 'commit', { card: money[0], who: 'gaius' });
  const d = mk({ crew: { gaius: ['purse'], livia: ['opening'] }, plan: { area: 'gaius', access: 'livia' }, hand: ['mask'] });
  go(d, 'commit', { card: 'mask', who: 'gaius' });
});

test('option tuck=nostarters: starter cards cannot be tucked at all', () => {
  const o = { tuck: 'nostarters' };
  const g = mk({ opts: o, crew: { livia: ['opening'] }, plan: { area: 'livia' }, hand: ['mask', money[0], infl[0]] });
  refuses(g, { type: 'commit', card: money[0], who: 'livia' }, /Starter cards cannot be tucked/);
  go(g, 'commit', { card: 'mask', who: 'livia' });
  go(g, 'reveal');
  g.money = R.steadyCost;
  refuses(g, { type: 'steady', card: money[0], who: 'livia' }, /Starter cards cannot be tucked/);
  ok(!E.moves(g).some((m) => m.type === 'steady'), 'and nothing else is on offer');
});

test('option early=play: playing someone\'s card lets you tuck another card under them', () => {
  const o = { early: 'play' };
  const g = mk({ opts: o, crew: { marcus: [], aurelia: [] }, hand: ['muscle', 'knowsMan', 'tallTales', money[0], money[1], infl[0]] });
  go(g, 'act', { card: 'muscle' });
  ok(g.play.includes('muscle'), 'the card itself is not tucked');
  eq(g.stacks.marcus, [], 'not yet');
  go(g, 'earlyTuck', { card: money[0], who: 'marcus' });
  eq(g.stacks.marcus, [money[0]], 'one other card, on the strength of the card you acted with');
  // Knows a Man is still in hand: it will be revealed, so it allows one more.
  go(g, 'earlyTuck', { card: money[1], who: 'marcus' });
  eq(g.stacks.marcus, [money[0], money[1]], 'and one more for the card you will reveal');
  refuses(g, { type: 'earlyTuck', card: infl[0], who: 'marcus' }, /you need one of his cards/, 'each of his cards allows one tuck');
  refuses(g, { type: 'earlyTuck', card: 'knowsMan', who: 'marcus' }, /has to be revealed/, 'the card you are showing cannot itself be tucked');
  refuses(g, { type: 'earlyTuck', card: 'tallTales', who: 'aurelia' }, /you need one of her cards/, 'Tall Tales cannot vouch for itself');
  refuses(g, { type: 'earlyTuck', card: 'tallTales', who: 'marcus' }, /bad card/);
  refuses(g, { type: 'commit', card: infl[0], who: 'marcus' }, /not in the plan/);
  go(g, 'earlyTuck', { card: infl[0], who: 'aurelia' });
  eq(g.stacks.aurelia, [infl[0]], 'Tall Tales, about to be revealed, lets a card go under Aurelia');
  go(g, 'reveal');
  ok(g.play.includes('knowsMan') && g.play.includes('tallTales'), 'the cards you showed were revealed');
  eq(g.pressure, C.tallTales.resource.pressure, 'with their Resources, good and bad');
  eq(entries(g, 'tuck').map((e) => [e.how, e.by]), [['early', 'muscle'], ['early', 'knowsMan'], ['early', 'tallTales']], 'the log says which card allowed each tuck');
  // A bad card can be put away under its owner by showing her other card.
  const h = mk({ opts: o, crew: { aurelia: [] }, hand: ['dinner', 'tallTales'] });
  go(h, 'earlyTuck', { card: 'tallTales', who: 'aurelia' });
  go(h, 'reveal');
  eq([h.pressure, h.stacks.aurelia], [0, ['tallTales']], 'Tall Tales is under Aurelia and did no harm');
  // People in the plan are committed to, as usual.
  const k = mk({ opts: o, crew: { marcus: ['muscle'] }, plan: { area: 'marcus' }, hand: ['knowsMan', money[0]] });
  refuses(k, { type: 'earlyTuck', card: money[0], who: 'marcus' }, /Commit cards to him instead/);
});

test('option marks=off: only the person\'s own tags count for fit', () => {
  const g = mk({ opts: { marks: 'off' }, crew: { gaius: ['purse', 'mask'], livia: [] }, plan: { access: 'gaius' }, intel: { access: 'wife' }, phase: 'spend' });
  const v = E.nerve(g, 'access');
  eq([v.cards, v.fit, v.total], [2, false, 2 - R.misfitPenalty], 'the card adds nerve but its mark does not make him fit');
  eq(v.tags, E.PEOPLE.gaius.tags, 'his tags are his own');
});

test('option bolt=flat: a bolt costs the same in every band', () => {
  const p = R.bandStarts.reckless + 1;
  const g = mk({ opts: { bolt: 'flat' }, crew: { livia: ['opening'], felix: ['pillow'] }, plan: { area: 'livia' }, phase: 'spend', pressure: p });
  eq(E.band(g).bolt, R.boltCostFlat, 'the band view shows the flat cost');
  go(g, 'slot', { who: 'felix', slot: 'area' });
  eq(g.pressure, p + R.boltCostFlat, 'flat, even when Reckless');
});

test('option bolt=gone: someone who bolts never goes back into the plan', () => {
  const g = mk({ opts: { bolt: 'gone' }, crew: { livia: ['opening'], felix: ['pillow'] }, plan: { area: 'livia' }, phase: 'spend', pressure: 0 });
  go(g, 'slot', { who: 'felix', slot: 'area' });
  eq(g.gone, ['livia'], 'Livia is gone');
  eq(g.pressure, R.boltCost.calm, 'at the band cost');
  ok(g.crew.includes('livia'), 'her cards stay in your deck, so she stays in the crew');
  ok(/will not come back/.test(entries(g, 'bolt')[0].text), 'the log says she will not come back');
  const h = mk({ opts: { bolt: 'gone' }, crew: { livia: [], felix: ['pillow'] }, plan: { area: 'felix' }, hand: ['mask', money[0]] });
  h.gone.push('livia');
  go(h, 'act', { card: 'mask' });
  eq(h.stacks.livia, [], 'her cards are no longer tucked under her');
  ok(h.play.includes('mask'), 'they stay in play');
  const k = mk({ opts: { bolt: 'gone' }, crew: { livia: ['opening'], felix: ['pillow'] }, plan: { area: 'felix' }, phase: 'spend' });
  k.gone.push('livia');
  refuses(k, { type: 'slot', who: 'livia', slot: 'access' }, /bolted for good/, 'even with a card under her');
  const d = mk({ crew: { livia: ['opening'], felix: ['pillow'] }, plan: { area: 'livia' }, phase: 'spend', pressure: 0 });
  go(d, 'slot', { who: 'felix', slot: 'area' });
  eq(d.gone, [], 'by default a bolter can come back once they have a card');
});

test('option night=all: nothing stays secured after a night that fails', () => {
  const g = mk(fullPlan({ opts: { night: 'all' }, pressure: 0 }));
  go(g, 'tonight');
  rig(g, [1, 6]);
  go(g, 'roll');
  eq(g.secured.area, true, 'Area holds for tonight');
  go(g, 'roll');
  go(g, 'callOff');
  eq(g.secured, { area: false, access: false, method: false }, 'and is not secured afterwards');
  go(g, 'reveal');
  eq(E.odds(g).slots.map((r) => r.slot), ['area', 'access', 'method'], 'the odds count all three again');
  go(g, 'tonight');
  eq(g.night.slot, 'area', 'the next night starts again at Area');
  rig(g, [1, 1, 1]);
  go(g, 'roll'); go(g, 'roll'); go(g, 'roll');
  eq(g.result.how, 'cleanHands', 'all three on the same night wins');
  // The last night rolls all three as well.
  const h = mk(fullPlan({ opts: { night: 'all' }, pressure: R.pressureMax - R.crackCost }));
  go(h, 'tonight');
  rig(h, [1, 6, 1, 1, 1]);
  go(h, 'roll'); go(h, 'roll');
  go(h, 'callOff');
  eq([h.night.last, h.night.slot, h.secured.area], [true, 'area', false], 'the last night starts again at Area');
  go(h, 'roll'); go(h, 'roll'); go(h, 'roll');
  eq(h.result.how, 'withoutYou', 'three holds win it');
});

test('option night=weakest: one roll against the lowest nerve, and a hold wins', () => {
  const o = { night: 'weakest' };
  const st = () => mk(fullPlan({ opts: o, crew: { livia: ['opening', 'mask', money[2]], felix: ['pillow'], cassius: ['changing', money[1]] }, intel: { area: ['theatre', false], access: ['actors', false], method: ['blade', true] } }));
  const g = st();
  near(E.odds(g).best, 1 / R.dieSides, 1e-12, 'the odds are those of the weakest: Felix, 1 card');
  go(g, 'tonight');
  eq(g.night.slot, 'access', 'Felix is the weakest');
  ok(E.SLOTS.every((s) => g.intel[s].up), 'all the Intel is turned up to find the weakest');
  eq(E.odds(g).weakest, 'access', 'the odds name the slot');
  rig(g, [1]);
  go(g, 'roll');
  eq([g.result.win, g.result.how, g.night.rolls.length], [true, 'cleanHands', 1], 'one hold wins the game');
  const h = st();
  go(h, 'tonight');
  rig(h, [5]);
  go(h, 'roll');
  eq([h.await.type, h.await.who, h.await.options], ['crack', 'felix', ['stepIn', 'callOff']], 'a crack is handled like any crack');
  go(h, 'callOff');
  eq([h.rehearsals, h.plan.access], [1, null], 'Felix lost his only card and bolted');
  const k = st();
  go(k, 'tonight');
  rig(k, [5, 1]);
  go(k, 'roll');
  go(k, 'stepIn');
  eq(k.result.how, 'steppedIn', 'stepping in and holding wins it');
  // The last night: one roll, and an empty slot loses at once.
  const last = mk(fullPlan({ opts: o, pressure: R.pressureMax - R.timePressure }));
  go(last, 'endTurn');
  eq([last.night.last, last.night.slot], [true, 'area'], 'all at 2 cards: the first of the lowest is rolled');
  rig(last, [2]);
  go(last, 'roll');
  eq([last.result.how, last.night.rolls.length], ['withoutYou', 1], 'one hold on the last night wins');
  const gap = mk({ opts: o, crew: { livia: ['opening', 'mask'] }, plan: { area: 'livia' }, phase: 'spend', pressure: R.pressureMax - R.timePressure });
  go(gap, 'endTurn');
  eq([gap.phase, gap.result.how], ['over', 'foiled'], 'with a slot empty there is no roll at all');
});

test('option rehearsal=2 and rehearsal=0', () => {
  const two = mk(fullPlan({ opts: { rehearsal: '2' }, rehearsals: 1 }));
  eq([E.nerve(two, 'area').rehearsalBonus, E.rehearsalBonus(two)], [R.rehearsalBonusBig, R.rehearsalBonusBig], 'each rehearsal is worth more');
  eq(E.nerve(two, 'area').total, 2 + R.rehearsalBonusBig, 'in the total');
  const none = mk(fullPlan({ opts: { rehearsal: '0' }, rehearsals: 3 }));
  eq([E.nerve(none, 'area').rehearsalBonus, E.nerve(none, 'area').total], [0, 2], 'or nothing');
  go(none, 'tonight');
  rig(none, [6]);
  go(none, 'roll');
  go(none, 'callOff');
  eq(none.rehearsals, 4, 'it is still counted');
});

test('option crack=deeper and crack=3', () => {
  for (const slot of E.SLOTS) {
    const g = mk(fullPlan({ opts: { crack: 'deeper' }, pressure: 0, secured: E.SLOTS.slice(0, E.SLOTS.indexOf(slot)) }));
    eq(E.crackCost(g, slot), R.crackCostDeeper[slot], `the cost at ${slot}`);
    go(g, 'tonight');
    rig(g, [6]);
    go(g, 'roll');
    eq([g.await.slot, g.await.cost], [slot, R.crackCostDeeper[slot]], `the question at ${slot}`);
    go(g, 'callOff');
    eq(g.pressure, R.crackCostDeeper[slot] + R.timePressure, `Pressure after a crack at ${slot}`);
  }
  const g = mk(fullPlan({ opts: { crack: '3' }, pressure: 0 }));
  go(g, 'tonight');
  rig(g, [6]);
  go(g, 'roll');
  go(g, 'callOff');
  eq(g.pressure, R.crackCostBig + R.timePressure, 'the dearer crack');
});

test('option there=reroll: once a night you may re-roll one crack at no risk', () => {
  const o = { there: 'reroll' };
  const g = mk(fullPlan({ opts: o, pressure: 0 }));
  go(g, 'tonight');
  rig(g, [6, 2, 6]);
  go(g, 'roll');
  eq(g.await.options, ['reroll', 'callOff'], 'you cannot step in; you can try again');
  eq(E.stepInOdds(g).how, 'reroll', 'the odds are for the re-roll');
  refuses(g, { type: 'stepIn' }, /cannot step in/);
  go(g, 'reroll');
  eq([g.secured.area, g.night.rerolls, g.night.steppedIn], [true, 1, false], 'it held, and you were not seen');
  go(g, 'roll');
  eq(g.await.options, ['callOff'], 'a second crack: no second re-roll, and you are not caught');
  go(g, 'callOff');
  eq([g.phase, g.rehearsals], ['play', 1], 'the game goes on');
  const h = mk(fullPlan({ opts: o, pressure: 0 }));
  go(h, 'tonight');
  rig(h, [6, 6]);
  go(h, 'roll');
  go(h, 'reroll');
  eq([h.await.type, h.await.options, h.phase], ['crack', ['callOff'], 'night'], 'a failed re-roll costs nothing more');
  const w = mk(fullPlan({ opts: o, pressure: 0 }));
  go(w, 'tonight');
  rig(w, [6, 1, 1, 1]);
  go(w, 'roll'); go(w, 'reroll'); go(w, 'roll'); go(w, 'roll');
  eq(w.result.how, 'cleanHands', 'a win after a re-roll is with clean hands');
});

test('option there=never: every crack calls the night off', () => {
  const g = mk(fullPlan({ opts: { there: 'never' }, pressure: 0 }));
  go(g, 'tonight');
  rig(g, [6]);
  go(g, 'roll');
  eq(g.await.options, ['callOff'], 'the only answer');
  eq(E.stepInOdds(g), null, 'there are no odds for stepping in');
  eq(E.odds(g).second, null, 'nor a second chance in the odds');
  refuses(g, { type: 'stepIn' }, /cannot step in/);
  go(g, 'callOff');
  eq(g.rehearsals, 1, 'called off');
});

test('option intel=hidden, open and cased', () => {
  const hidden = E.newGame('intel', { intel: 'hidden' });
  eq(E.SLOTS.filter((s) => hidden.intel[s].up), [], 'hidden: nothing is known');
  const open = E.newGame('intel', { intel: 'open' });
  eq(E.SLOTS.filter((s) => open.intel[s].up), E.SLOTS, 'open: everything is known');
  eq(E.moves(mk({ opts: { intel: 'open' }, crew: { felix: [] }, hand: ['pillow'] })).filter((m) => m.type === 'act'), [{ type: 'act', card: 'pillow' }], 'open: nothing to flip');
  const cased = E.newGame('intel', { intel: 'cased' });
  eq(E.SLOTS.filter((s) => cased.intel[s].up).length, R.intelKnownAtStart, 'cased: one thing is known');
  const g = mk({ opts: { intel: 'cased' }, crew: { livia: ['opening'] }, intel: { area: ['theatre', false], access: ['wife', false], method: ['gold', false] }, phase: 'spend' });
  go(g, 'slot', { who: 'livia', slot: 'access' });
  eq(E.SLOTS.filter((s) => g.intel[s].up), ['access'], 'cased: slotting someone turns that slot\'s Intel up');
  const d = mk({ crew: { livia: ['opening'] }, intel: { area: ['theatre', false], access: ['wife', false], method: ['gold', false] }, phase: 'spend' });
  go(d, 'slot', { who: 'livia', slot: 'access' });
  eq(E.SLOTS.filter((s) => d.intel[s].up), [], 'by default it does not');
});

test('option clock=mouths: Pressure rises by half your crew, rounded up, at least 1', () => {
  const o = { clock: 'mouths' };
  const want = (n) => Math.max(R.mouthsMin, Math.ceil(n / R.mouthsPerPressure));
  const crews = [{}, { livia: [] }, { livia: [], felix: [], cassius: [] }, { livia: [], felix: [], cassius: [], gaius: [], aurelia: [] }];
  for (const crew of crews) {
    const n = Object.keys(crew).length;
    const g = mk({ opts: o, crew, phase: 'spend' });
    eq(E.forecast(g).endOfTurn.total, want(n), `forecast with a crew of ${n}`);
    go(g, 'endTurn');
    eq(g.pressure, want(n), `Pressure with a crew of ${n}`);
    eq(E.ledger(g).groups.map((x) => x.key), ['time'], 'it is still put down to time');
  }
  eq([want(0), want(1), want(3), want(5)], [1, 1, 2, 3], 'with the spec numbers: 1, 1, 2, 3');
});

// ------------------------------------------- found by independent testing

test('a move named after something every object has is refused in words', () => {
  const g = mk({ crew: { livia: ['opening'] }, plan: { area: 'livia' }, hand: [money[0]] });
  for (const type of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    refuses(g, { type }, /no move called/, `a move called ${type}`);
  }
  for (const who of ['constructor', 'toString', '__proto__']) {
    refuses(g, { type: 'commit', card: money[0], who }, /nobody by that name/, `someone called ${who}`);
  }
  go(g, 'reveal');
  refuses(g, { type: 'silence', who: '__proto__' }, /nobody by that name/);
  refuses(g, { type: 'recruit', who: 'constructor' }, /nobody by that name/);
});

test('silence: the log says whose stack is a card short', () => {
  const g = mk({
    crew: { marcus: [], livia: ['opening', 'muscle', 'knowsMan'], felix: ['pillow', money[0]] },
    plan: { area: 'livia', access: 'felix' }, phase: 'spend',
  });
  go(g, 'silence', { who: 'marcus' });
  const e = entries(g, 'silence')[0];
  eq(e.lost, [{ who: 'livia', card: 'muscle', cards: 2 }, { who: 'livia', card: 'knowsMan', cards: 1 }], 'each card that was under someone else, and what they have left');
  ok(/Muscle for Hire was under Livia, who now has 2 cards\./.test(e.text), `the text says so: ${e.text}`);
  ok(/Knows a Man was under Livia, who now has 1 card\./.test(e.text), `for both cards: ${e.text}`);
  eq(g.stacks.livia, ['opening'], 'and that is what she has');

  const last = mk({ crew: { marcus: [], livia: ['muscle'] }, plan: { access: 'livia' }, phase: 'spend' });
  go(last, 'silence', { who: 'marcus' });
  ok(/was under Livia, who now has none\./.test(entries(last, 'silence')[0].text), 'her last card: the log says she has none, and then she bolts');
  eq(kinds(last).filter((k) => k === 'silence' || k === 'bolt'), ['silence', 'bolt'], 'the silence, then the bolt');

  const own = mk({ crew: { marcus: ['muscle', money[1]], livia: ['opening'] }, plan: { area: 'livia' }, phase: 'spend' });
  go(own, 'silence', { who: 'marcus' });
  eq(entries(own, 'silence')[0].lost, [], 'nothing to add when his cards were under nobody else');
});

test('the log alone retells the track and every stack, through bolts, heat and a silence', () => {
  let silences = 0;
  let shorted = 0;
  for (let i = 0; i < 60; i++) {
    const g = E.newGame(`retell-${i}`, i % 3 === 2 ? { drain: 'rounds', heat: 'any', early: 'play' } : {});
    let r = i * 7919 + 1;
    const rnd = (n) => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return r % n; };
    const stacks = {};
    let track = 0;
    let at = 0;
    let steps = 0;
    while (g.phase !== 'over') {
      const ms = E.moves(g);
      const keen = ms.filter((m) => ['recruit', 'slot', 'act', 'commit', 'earlyTuck', 'steady', 'tonight'].includes(m.type));
      // Silence someone whose card sits under somebody else, when there is such a person.
      const reach = ms.filter((m) => m.type === 'silence' && g.crew.some((w) => w !== m.who && g.stacks[w].some((id) => E.cardDef(id).owner === m.who)));
      const rest = ms.filter((m) => m.type !== 'silence');
      if (reach.length && rnd(100) < 50) E.apply(g, reach[rnd(reach.length)]);
      else E.apply(g, keen.length && rnd(100) < 75 ? keen[rnd(keen.length)] : rest[rnd(rest.length)]);
      for (; at < g.log.length; at++) {
        const e = g.log[at];
        if (e.kind === 'pressure') { eq(e.from, track, `retell-${i}: each Pressure entry follows on from the last`); track = e.to; }
        if (e.kind === 'recruit') stacks[e.who] = 0;
        if (e.kind === 'tuck') stacks[e.who] += 1;
        if (e.kind === 'lose' || e.kind === 'heat') stacks[e.who] -= 1;
        if (e.kind === 'bolt') stacks[e.who] = 0;
        if (e.kind === 'silence') {
          silences += 1;
          delete stacks[e.who];
          for (const x of e.lost || []) { shorted += 1; stacks[x.who] -= 1; eq(stacks[x.who], x.cards, `retell-${i}: the count in the silence entry`); }
        }
      }
      eq(track, g.pressure, `retell-${i}: the track, from the log alone`);
      const real = {};
      for (const w of g.crew) real[w] = g.stacks[w].length;
      eq(stacks, real, `retell-${i}: every stack, from the log alone (turn ${g.turn})`);
      steps += 1;
      ok(steps < 3000, `retell-${i}: the game ends`);
    }
  }
  ok(silences >= 5 && shorted >= 5, `the games must include silences that reach into other stacks (${silences} silences, ${shorted} cards)`);
});

test('the log says why: a card lost to the drain, and what a called-off night undoes under night=all', () => {
  const g = mk({ opts: { drain: 'rounds' }, crew: { livia: ['opening', 'mask'] }, plan: { area: 'livia' }, phase: 'spend' });
  go(g, 'endTurn');
  const lost = entries(g, 'lose')[0];
  eq([lost.who, lost.why], ['livia', 'drain'], 'the drain takes a card');
  ok(/^No card was tucked under Livia this turn\. Livia loses /.test(lost.text), `and the line says why: ${lost.text}`);

  const all = mk(fullPlan({ opts: { night: 'all' } }));
  go(all, 'tonight');
  rig(all, [1, R.dieSides]);
  go(all, 'roll');
  go(all, 'roll');
  go(all, 'callOff');
  ok(/^You call it off\. Area is no longer secured: all three must hold on the same night\.$/.test(entries(all, 'choice')[0].text), `night=all: ${entries(all, 'choice')[0].text}`);
  eq(all.secured, { area: false, access: false, method: false }, 'and it is not');

  const usual = mk(fullPlan());
  go(usual, 'tonight');
  rig(usual, [1, R.dieSides]);
  go(usual, 'roll');
  go(usual, 'roll');
  go(usual, 'callOff');
  eq(entries(usual, 'choice')[0].text, 'You call it off.', 'by default Area stays secured and nothing more is said');
  eq(usual.secured.area, true, 'and it does');
});

test('forecast().endOfTurn.outcome: where the turn really ends, bands and bolts included', () => withRules(SPEC, () => {
  // 9. Time makes it 10: Uneasy. All three lose a card. Livia and Felix had one
  // each and bolt at the Uneasy price, +2 and +2: 14.
  const g = mk({
    crew: { livia: ['opening'], gaius: ['purse', money[0]], felix: ['pillow'] }, plan: { area: 'livia', access: 'gaius', method: 'felix' },
    phase: 'spend', pressure: 9,
  });
  const before = JSON.stringify(g);
  const f = E.forecast(g).endOfTurn;
  eq([f.total, f.after, f.lastNight], [1, 10, false], 'the sum of the hits: time only');
  const o = f.outcome;
  eq([o.after, o.added, o.lastNight], [14, 5, false], 'where the turn really ends');
  eq(o.bands, ['uneasy'], 'the band it reaches');
  eq(o.lose.map((x) => [x.who, x.why]), [['livia', 'band'], ['gaius', 'band'], ['felix', 'band']], 'who loses a card');
  eq(o.bolts, [{ who: 'livia', slot: 'area', cost: 2 }, { who: 'felix', slot: 'method', cost: 2 }], 'who bolts, and for how much');
  eq(o.steps.map((x) => [x.cause, x.who, x.amount]), [['time', null, 1], ['bolt', 'livia', 2], ['bolt', 'felix', 2]], 'each step of Pressure');
  eq(JSON.stringify(g), before, 'looking ahead changes nothing');
  go(g, 'endTurn');
  eq(g.pressure, 14, 'and that is what happens');

  // 14. Time makes it 15: Reckless. All three lose their only card. Marcus +3,
  // Livia +3 (the track stops at 20), Felix for nothing. Marcus is Jumpy, but
  // he has gone before his turn comes. The sum says 16 and no last night.
  const h = mk({
    crew: { marcus: ['muscle'], livia: ['opening'], felix: ['pillow'] }, plan: { area: 'marcus', access: 'livia', method: 'felix' },
    phase: 'spend', pressure: 14,
  });
  const fh = E.forecast(h).endOfTurn;
  eq([fh.total, fh.after, fh.lastNight], [2, 16, false], 'the sum of the hits');
  eq([fh.outcome.after, fh.outcome.lastNight], [20, true], 'the real end: the last night');
  eq(fh.outcome.bolts.map((b) => [b.who, b.cost]), [['marcus', 3], ['livia', 3], ['felix', 0]], 'three bolts');
  eq(fh.outcome.steps.map((x) => x.cause), ['time', 'bolt', 'bolt'], 'and no Jumpy hit');
  go(h, 'endTurn');
  eq([h.pressure, h.phase, h.result.lastNight], [20, 'over', true], 'and that is what happens');

  // It assumes nobody takes the heat.
  const j = mk({ crew: { marcus: ['muscle', 'knowsMan'] }, plan: { area: 'marcus' }, phase: 'spend', pressure: 2 });
  eq(E.forecast(j).endOfTurn.outcome.after, 4, 'time and Marcus, with no heat taken');
  eq(j.opts.heat, 'own', 'the option on the real game is left alone');

  // The drain comes first, and its bolt is counted.
  const d = withRules({ drainCards: 1 }, () => {
    const x = mk({ opts: { drain: 'rounds' }, crew: { livia: ['opening'], gaius: ['purse', money[0]] }, plan: { area: 'livia', access: 'gaius' }, phase: 'spend', pressure: 3 });
    const out = E.forecast(x).endOfTurn.outcome;
    eq([out.after, out.bolts.map((b) => b.who), out.lose.map((l) => l.why)], [5, ['livia'], ['drain', 'drain']], 'drain, bolt, then time');
    go(x, 'endTurn');
    eq(x.pressure, 5, 'and that is what happens');
    return out;
  });
  ok(d, 'the drain case ran');

  // No answer while a question is open, or during a night.
  go(j, 'endTurn');
  ok(j.await && j.await.type === 'heat', 'Marcus is asked');
  eq(E.forecast(j).endOfTurn.outcome, null, 'no outcome while a question is open');
  const n = mk(fullPlan());
  go(n, 'tonight');
  eq(E.forecast(n).endOfTurn.outcome, null, 'no outcome during a night');
}));

test('forecast().endOfTurn.outcome is what happens, in 40 games with every option', () => {
  let checked = 0;
  let differed = 0;
  for (let i = 0; i < 40; i++) {
    let r = i * 104729 + 7;
    const rnd = (n) => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return r % n; };
    const opts = {};
    if (i % 2) for (const op of E.OPTIONS) opts[op.key] = op.values[rnd(op.values.length)].id;
    const g = E.newGame(`outcome-${i}`, opts);
    let steps = 0;
    while (g.phase !== 'over') {
      if (g.phase === 'spend' && !g.await) {
        const snap = JSON.stringify(g);
        const f = E.forecast(g).endOfTurn;
        eq(JSON.stringify(g), snap, `outcome-${i}: the forecast changes nothing`);
        const c = E.clone(g);
        const from = c.log.length;
        E.apply(c, { type: 'endTurn' });
        while (c.await && c.await.type === 'heat') E.apply(c, { type: 'heat', take: false });
        const rest = c.log.slice(from);
        const stop = rest.findIndex((e) => e.kind === 'night' || e.kind === 'turn');
        const turn = stop < 0 ? rest : rest.slice(0, stop);
        const hits = turn.filter((e) => e.kind === 'pressure');
        const real = hits.length ? hits[hits.length - 1].to : g.pressure;
        eq(f.outcome.after, real, `outcome-${i}, turn ${g.turn}: Pressure at the end of the turn`);
        eq(f.outcome.bolts.map((b) => b.who), turn.filter((e) => e.kind === 'bolt').map((e) => e.who), `outcome-${i}, turn ${g.turn}: who bolts`);
        eq(f.outcome.lastNight, !!((c.night && c.night.last) || (c.result && c.result.lastNight)), `outcome-${i}, turn ${g.turn}: the last night`);
        checked += 1;
        if (f.after !== real) differed += 1;
      }
      const ms = E.moves(g);
      const keen = ms.filter((m) => ['recruit', 'slot', 'act', 'commit', 'earlyTuck', 'steady'].includes(m.type));
      E.apply(g, keen.length && rnd(100) < 75 ? keen[rnd(keen.length)] : ms[rnd(ms.length)]);
      steps += 1;
      ok(steps < 3000, `outcome-${i}: the game ends`);
    }
  }
  ok(checked > 300, `enough ends of turn checked (${checked})`);
  ok(differed > 0, 'and some of them are turns where the plain sum would have been wrong');
});

// ---------------------------------------------------------------- the end

test('a whole game by a simple script: the invariants hold after every move and it ends', () => {
  for (const seed of ['whole-1', 'whole-2', 'whole-3', 'whole-4', 'whole-5', 'whole-6']) {
    const g = E.newGame(seed);
    let steps = 0;
    while (g.phase !== 'over') {
      const ms = E.moves(g);
      ok(ms.length > 0, `${seed}: there is always a move (phase ${g.phase})`);
      // Prefer progress: slot, recruit, tonight, act; else the first move offered.
      const pick = ms.find((m) => m.type === 'tonight') || ms.find((m) => m.type === 'slot' && !g.plan[m.slot]) ||
        ms.find((m) => m.type === 'recruit') || ms.find((m) => m.type === 'act' && E.cardDef(m.card).owner) ||
        ms.find((m) => m.type === 'roll' || m.type === 'callOff') || ms.find((m) => m.type === 'reveal' || m.type === 'endTurn') || ms[0];
      E.apply(g, pick);
      eq(E.checkInvariants(g), [], `${seed}: invariants after ${JSON.stringify(pick)}`);
      steps += 1;
      ok(steps < 2000, `${seed}: the game ends`);
    }
    ok(g.result && typeof g.result.win === 'boolean' && g.result.turn === g.turn, `${seed}: a result`);
    ok(g.turn <= 40, `${seed}: within 40 turns`);
  }
});

console.log(`\n${passed} passed, ${failures.length} failed.`);
if (failures.length) {
  console.log(`Failed:\n${failures.map((n) => `  ${n}`).join('\n')}`);
  process.exit(1);
}
