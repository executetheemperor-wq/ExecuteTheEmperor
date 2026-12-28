#!/usr/bin/env node
/*
 * Headless checks for the v0.4 engine.
 *
 *   node play/sim.js             the full run: 21,000 fuzz games, 400 replays, 2,000 games a bot
 *   node play/sim.js 3000        a quicker run with 3,000 fuzz games
 *   node play/sim.js 21000 500   fuzz games, then games for each bot
 *
 * Part 1, fuzz. Random legal moves through moves() and apply(). A third of
 *   the games use the default options, the rest a random mix. After every
 *   move the engine's invariants are checked. Every game must end, and
 *   within a generous number of turns. Now and then a move that is not on
 *   offer is tried too: it must be refused and change nothing.
 * Part 2, determinism. The same seed, options and moves give the same game.
 * Part 3, bots. A few simple players and a short table for each. This part
 *   is small on purpose: it is a starting point for tuning, not the tuning.
 *
 * The exit code is 1 if anything fails.
 */
'use strict';
const E = require('./engine.js');
const R = E.RULES;

const FUZZ_GAMES = Number(process.argv[2]) || 21000;
const BOT_GAMES = Number(process.argv[3]) || 2000;
const REPLAYS = 400;
const TURN_LIMIT = 40;   // time alone ends a game in about 25 turns
const MOVE_LIMIT = 4000;

// A small seeded generator for the choices made here (not the engine's own).
function rng(seed) {
  let s = 2166136261;
  for (let i = 0; i < seed.length; i++) { s ^= seed.charCodeAt(i); s = Math.imul(s, 16777619); }
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randomOpts(r) {
  const o = {};
  for (const op of E.OPTIONS) o[op.key] = op.values[Math.floor(r() * op.values.length)].id;
  return o;
}
const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1)}%` : 'n/a');
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const num = (x, d) => (Number.isFinite(x) ? x.toFixed(d == null ? 1 : d) : 'n/a');

// ------------------------------------------------------------ part 1: fuzz

// Three ways of choosing. "wild" is any legal move, evenly. "keen" leans
// towards moves that get somewhere (recruit, slot, tuck, try the night), so
// that nights, cracks and bolts are reached often. "half" plays like the
// sensible bot from part 3 but makes a random legal move one time in four,
// which reaches the late game: several nights, secured slots, rehearsals.
const STYLES = ['wild', 'keen', 'half'];
const KEEN = { tonight: 60, slot: 12, recruit: 10, act: 4, commit: 4, earlyTuck: 4, steady: 0.5, ask: 2, feast: 0.3, silence: 0.05, lieLow: 0.05, reveal: 2, endTurn: 2 };
function choose(g, ms, style, r) {
  if (style === 'wild') return ms[Math.floor(r() * ms.length)];
  if (style === 'half') return r() < 0.25 ? ms[Math.floor(r() * ms.length)] : botMove(g, BOTS[0]);
  let total = 0;
  const w = ms.map((m) => {
    let x = KEEN[m.type] == null ? 1 : KEEN[m.type];
    if (m.type === 'slot' && g.plan[m.slot]) x = 0.5;
    if (m.type === 'act' && E.cardDef(m.card).owner) x *= 3;
    total += x;
    return x;
  });
  let at = r() * total;
  for (let i = 0; i < ms.length; i++) { at -= w[i]; if (at <= 0) return ms[i]; }
  return ms[ms.length - 1];
}

const ALL_TYPES = ['act', 'commit', 'earlyTuck', 'reveal', 'lieLow', 'recruit', 'slot', 'ask', 'steady', 'feast', 'silence', 'tonight', 'endTurn', 'roll', 'heat', 'stepIn', 'reroll', 'callOff'];
// True if moves() offers this move: every part of it matches one on the list.
const offered = (ms, x) => ms.some((m) => Object.keys(x).every((k) => JSON.stringify(m[k]) === JSON.stringify(x[k])));

// A move that is probably not legal right now, to check it is refused cleanly.
function strayMove(g, r) {
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  const cards = [...g.hand, ...g.play, ...g.deck, ...g.discard, 'coffers1'];
  const m = { type: pick(ALL_TYPES) };
  if (['act', 'commit', 'earlyTuck', 'steady'].includes(m.type)) m.card = pick(cards);
  if (['commit', 'earlyTuck', 'steady', 'recruit', 'slot', 'silence'].includes(m.type)) m.who = pick(Object.keys(E.PEOPLE));
  if (['slot', 'ask'].includes(m.type)) m.slot = pick(E.SLOTS);
  if (m.type === 'heat') { m.take = r() < 0.5; if (m.take) m.who = pick(Object.keys(E.PEOPLE)); }
  return m;
}

function checkViews(g) {
  const out = [];
  const o = E.odds(g);
  const inRange = (x) => typeof x === 'number' && x >= -1e-12 && x <= 1 + 1e-12;
  if (![o.tonight, o.best, o.worst, o.expected].every(inRange)) out.push('odds out of range');
  if (o.worst > o.expected + 1e-12 || o.expected > o.best + 1e-12) out.push('odds out of order');
  if (o.second && o.second.tonight + 1e-12 < o.tonight) out.push('a second go made the odds worse');
  for (const s of E.SLOTS) {
    const v = E.nerve(g, s);
    if (v.who !== (g.plan[s] || null)) out.push(`nerve(${s}) names the wrong person`);
    if (!g.intel[s].up && (v.fit !== null || v.intel !== null)) out.push(`nerve(${s}) gives away face-down Intel`);
  }
  const f = E.forecast(g);
  if (f.endOfTurn.total < 1) out.push('the forecast says time stands still');
  const L = E.ledger(g);
  let sum = 0;
  for (const grp of L.groups) sum += grp.total;
  if (sum !== g.pressure) out.push('the ledger does not add up');
  E.band(g);
  const s = E.stepInOdds(g);
  if (s && !inRange(s.chance)) out.push('step-in odds out of range');
  return out;
}

function fuzz(n) {
  const t0 = Date.now();
  const seen = { moves: {}, ends: {}, questions: { heat: 0, crack: 0 }, bands: {}, opts: {} };
  let failures = 0;
  let moves = 0;
  let strays = 0;
  let maxTurn = 0;
  let maxMoves = 0;
  let nights = 0;
  let lastNights = 0;
  let bolts = 0;
  let defaults = 0;
  const fail = (seed, opts, what) => {
    failures += 1;
    if (failures <= 10) console.error(`  FAIL seed ${seed} ${JSON.stringify(opts)}\n       ${what}`);
  };
  for (let i = 0; i < n; i++) {
    const seed = `fuzz-${i}`;
    const r = rng(seed);
    const isDefault = i % 3 === 0;
    const opts = isDefault ? {} : randomOpts(r);
    const style = STYLES[Math.floor(i / 3) % STYLES.length];
    if (isDefault) defaults += 1;
    let g;
    let last = null;
    let steps = 0;
    try {
      g = E.newGame(seed, opts);
      for (const k of Object.keys(g.opts)) seen.opts[`${k}=${g.opts[k]}`] = true;
      let bad = E.checkInvariants(g);
      if (bad.length) throw new Error(`at the start: ${bad.join('; ')}`);
      while (g.phase !== 'over') {
        const ms = E.moves(g);
        if (!ms.length) throw new Error(`no legal move in phase ${g.phase}`);
        if (g.await) seen.questions[g.await.type] += 1;
        if (r() < 0.02) {
          const stray = strayMove(g, r);
          if (!offered(ms, stray)) {
            const before = JSON.stringify(g);
            let threw = false;
            try { E.apply(g, stray); } catch (e) { threw = true; if (!e.message || /undefined|null|not a function|Cannot read/.test(e.message)) throw new Error(`a refused move gave a poor message: ${e.message}`); }
            if (!threw) throw new Error(`a move outside moves() was accepted: ${JSON.stringify(stray)}`);
            if (JSON.stringify(g) !== before) throw new Error(`a refused move changed the game: ${JSON.stringify(stray)}`);
            strays += 1;
          }
        }
        last = choose(g, ms, style, r);
        seen.moves[last.type] = (seen.moves[last.type] || 0) + 1;
        E.apply(g, last);
        steps += 1;
        moves += 1;
        bad = E.checkInvariants(g);
        if (bad.length) throw new Error(`after ${JSON.stringify(last)}: ${bad.join('; ')}`);
        const dice = r();
        if (dice < 0.05) {
          const before = JSON.stringify(g);
          const v = checkViews(g);
          if (v.length) throw new Error(`views after ${JSON.stringify(last)}: ${v.join('; ')}`);
          if (JSON.stringify(g) !== before) throw new Error('a view changed the game');
          if (dice < 0.005 && JSON.stringify(E.clone(g)) !== before) throw new Error('clone() is not an exact copy');
        }
        if (g.turn > TURN_LIMIT) throw new Error(`still going at turn ${g.turn}`);
        if (steps > MOVE_LIMIT) throw new Error(`still going after ${steps} moves`);
      }
      if (!g.result || typeof g.result.win !== 'boolean') throw new Error('the game ended with no result');
      if (E.moves(g).length) throw new Error('moves on offer after the end');
      for (const e of g.log) {
        if (!e.text || e.text.indexOf('!') >= 0 || /undefined|NaN|\[object/.test(e.text)) throw new Error(`a poor log line: ${e.text}`);
      }
      seen.ends[g.result.how] = (seen.ends[g.result.how] || 0) + 1;
      for (const k of Object.keys(g.bandsFired)) if (g.bandsFired[k]) seen.bands[k] = (seen.bands[k] || 0) + 1;
      nights += g.nights;
      if (g.result.lastNight) lastNights += 1;
      bolts += g.tally.bolts;
      maxTurn = Math.max(maxTurn, g.turn);
      maxMoves = Math.max(maxMoves, steps);
    } catch (e) {
      fail(seed, opts, `${e.message}${last ? ` (last move ${JSON.stringify(last)})` : ''}`);
    }
  }
  // Everything should have been exercised.
  for (const t of ALL_TYPES) if (!seen.moves[t]) { failures += 1; console.error(`  FAIL the fuzz never made a "${t}" move`); }
  for (const how of ['cleanHands', 'steppedIn', 'withoutYou', 'caught', 'foiled']) if (!seen.ends[how]) { failures += 1; console.error(`  FAIL the fuzz never reached the ending "${how}"`); }
  for (const op of E.OPTIONS) for (const v of op.values) if (!seen.opts[`${op.key}=${v.id}`]) { failures += 1; console.error(`  FAIL the fuzz never used ${op.key}=${v.id}`); }

  console.log(`Part 1, fuzz: ${n} games (${defaults} with default options, ${n - defaults} with random options), ${moves} moves, ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
  console.log(`  invariants checked after every move; ${strays} illegal moves tried and refused.`);
  console.log(`  longest game: ${maxTurn} turns (limit ${TURN_LIMIT}), ${maxMoves} moves.`);
  console.log(`  nights tried ${nights}, last nights ${lastNights}, bolts ${bolts}, heat questions ${seen.questions.heat}, crack questions ${seen.questions.crack}.`);
  console.log(`  endings: ${Object.keys(seen.ends).sort().map((k) => `${k} ${seen.ends[k]}`).join(', ')}.`);
  console.log(`  bands reached: ${Object.keys(seen.bands).map((k) => `${k} ${seen.bands[k]}`).join(', ')}.`);
  console.log(`  moves made: ${ALL_TYPES.map((t) => `${t} ${seen.moves[t] || 0}`).join(', ')}.`);
  console.log(`  ${failures ? `${failures} FAILURES` : 'no failures'}.`);
  return failures;
}

// ----------------------------------------------------- part 2: determinism

function determinism(n) {
  let bad = 0;
  let moves = 0;
  for (let i = 0; i < n; i++) {
    const seed = `replay-${i}`;
    const r = rng(seed);
    const opts = i % 3 === 0 ? {} : randomOpts(r);
    const style = STYLES[Math.floor(i / 3) % STYLES.length];
    const a = E.newGame(seed, opts);
    const made = [];
    let half = null;
    while (a.phase !== 'over' && made.length < MOVE_LIMIT) {
      const m = choose(a, E.moves(a), style, r);
      made.push(JSON.parse(JSON.stringify(m)));
      E.apply(a, m);
      if (made.length === 25) half = E.clone(a);
    }
    moves += made.length;
    // The same seed, options and moves, from the start.
    const b = E.newGame(seed, opts);
    for (const m of made) E.apply(b, m);
    let okay = JSON.stringify(a) === JSON.stringify(b);
    // And from a copy taken part of the way through.
    if (okay && half) {
      for (const m of made.slice(25)) E.apply(half, m);
      okay = JSON.stringify(a) === JSON.stringify(half);
    }
    if (!okay) { bad += 1; if (bad <= 5) console.error(`  FAIL replay of seed ${seed} ${JSON.stringify(opts)} gave a different game`); }
  }
  const numeric = JSON.stringify(E.newGame(1234)) === JSON.stringify(E.newGame('1234'));
  if (!numeric) { bad += 1; console.error('  FAIL the seed 1234 and the seed "1234" gave different games'); }
  console.log(`Part 2, determinism: ${n} games replayed from their seed, options and ${moves} moves, and again from a copy made after 25 moves. ${bad ? `${bad} FAILURES` : 'All identical'}.`);
  return bad;
}

// ------------------------------------------------------------ part 3: bots
//
// One small player, steered by a policy:
//   night(g, odds)     try the night now?
//   commit             tuck cards under people in the plan?
//   stepIn(g, odds)    step in at a crack?
//   heat               'spare' (take it when they keep 2 or more), 'always', 'never'

const resourceValue = (id) => { const r = E.cardDef(id).resource; return (r.money || 0) + (r.inf || 0) - 2 * (r.pressure || 0); };

function wantScore(g, who, slot) {
  // How well would this person do in this slot, as far as we know?
  const P = E.PEOPLE[who];
  const it = g.intel[slot];
  const tags = g.crew.includes(who) ? E.tags(g, who) : P.tags;
  let fit;
  if (it.up) fit = tags.includes(E.INTEL[it.card].needs) ? 1 : 0;
  else fit = E.INTEL_BY_SLOT[slot].filter((id) => tags.includes(E.INTEL[id].needs)).length / 3;
  return fit * R.misfitPenalty;
}

function personScore(g, who) {
  const P = E.PEOPLE[who];
  const empty = E.SLOTS.filter((s) => !g.plan[s]);
  let best = 0;
  for (const s of empty) best = Math.max(best, wantScore(g, who, s));
  let v = 2 + best;
  if (g.crew.includes(P.rival)) v -= 1.5;
  if (P.jumpy) v -= 1;
  return v;
}

function botMove(g, P) {
  const ms = E.moves(g);
  const of = (type) => ms.filter((m) => m.type === type);
  if (g.await && g.await.type === 'heat') {
    const who = g.await.who.slice().sort((a, b) => g.stacks[b].length - g.stacks[a].length)[0];
    const take = P.heat === 'always' || (P.heat === 'spare' && g.stacks[who].length >= 3);
    return take ? { type: 'heat', take: true, who } : { type: 'heat', take: false };
  }
  if (g.await && g.await.type === 'crack') {
    const s = E.stepInOdds(g);
    if (s && s.how === 'reroll') return { type: 'reroll' };
    if (s && P.stepIn(g, s)) return { type: 'stepIn' };
    return { type: 'callOff' };
  }
  if (g.phase === 'night') return { type: 'roll' };

  const crewNeeded = Math.max(0, 3 - g.crew.filter((w) => !g.gone.includes(w)).length);
  if (g.phase === 'play') {
    if (!g.t.acted && !g.t.started) {
      let best = null;
      let bestV = 0;
      for (const m of of('act')) {
        const def = E.cardDef(m.card);
        let v = 0;
        for (const fx of def.action) v += (fx.money || 0) + (fx.inf || 0) + (fx.draw || 0) - 1.5 * Math.max(0, fx.pressure || 0);
        v -= Math.max(0, resourceValue(m.card));
        if (def.key === 'firmWord') v = g.pressure >= 8 ? 5 : -5;
        if (def.action.some((fx) => fx.flip) && m.flip) v += g.plan[m.flip] ? 0.5 : 1.5;
        const owner = def.owner;
        // A card of someone still outside the plan stays with them: that is nerve.
        if (owner && g.opts.early === 'act' && g.crew.includes(owner) && !E.slotOf(g, owner) && !g.gone.includes(owner) && def.key !== 'firmWord') {
          v += g.stacks[owner].length === 0 ? 6 : 3;
        }
        if (v > bestV) { bestV = v; best = m; }
      }
      if (best) return best;
    }
    if (g.opts.early === 'play') {
      const early = of('earlyTuck').sort((a, b) => resourceValue(a.card) - resourceValue(b.card))[0];
      if (early && g.stacks[early.who].length < 2) return early;
    }
    if (P.commit) {
      // The weakest person first; the least useful card first; a bad card under its owner whenever it can go.
      const keep = crewNeeded ? 3 : 0;
      const options = of('commit').filter((m) => E.cardDef(m.card).bad || g.hand.length > keep);
      options.sort((a, b) => (g.stacks[a.who].length - g.stacks[b.who].length) || (resourceValue(a.card) - resourceValue(b.card)));
      if (options.length) return options[0];
    }
    return { type: 'reveal' };
  }

  // Spend.
  if (crewNeeded || g.crew.length < 4) {
    const r = of('recruit').map((m) => ({ m, v: personScore(g, m.who) })).sort((a, b) => b.v - a.v)[0];
    if (r && (crewNeeded || r.v >= 3.5)) return r.m;
  }
  const slots = of('slot').filter((m) => !g.plan[m.slot]).map((m) => ({ m, v: wantScore(g, m.who, m.slot) + g.stacks[m.who].length })).sort((a, b) => b.v - a.v)[0];
  if (slots) return slots.m;
  if (P.commit) {
    const st = of('steady').sort((a, b) => (g.stacks[a.who].length - g.stacks[b.who].length) || (resourceValue(a.card) - resourceValue(b.card)) || (b.pay.money - a.pay.money))[0];
    if (st && g.stacks[st.who].length < 4 && !(crewNeeded && g.market.length)) return st;
  }
  const ask = of('ask').sort((a, b) => (g.plan[a.slot] ? 1 : 0) - (g.plan[b.slot] ? 1 : 0))[0];
  if (ask) return ask;
  const feast = of('feast')[0];
  if (feast && g.pressure >= 12) return feast;
  if (of('tonight').length && P.night(g, E.odds(g))) return { type: 'tonight' };
  return { type: 'endTurn' };
}

const BOTS = [
  { name: 'sensible', about: 'builds nerve, tries the night at 1 in 5 or better, or when time is short',
    commit: true, heat: 'spare',
    night: (g, o) => o.tonight >= 0.2 || g.pressure >= 13 || o.slots[0].chanceExpected >= 0.65,
    stepIn: (g, s) => s.chance >= 0.5 || g.pressure + g.await.cost >= R.pressureMax },
  { name: 'every night', about: 'the same, but tries the night every turn the plan is full',
    commit: true, heat: 'spare',
    night: () => true,
    stepIn: (g, s) => s.chance >= 0.5 || g.pressure + g.await.cost >= R.pressureMax },
  { name: 'waits for 60%', about: 'the same, but never tries the night below 60%',
    commit: true, heat: 'spare',
    night: (g, o) => o.tonight >= 0.6,
    stepIn: (g, s) => s.chance >= 0.5 || g.pressure + g.await.cost >= R.pressureMax },
  { name: 'never commits', about: 'the sensible night, but tucks nothing once people are in the plan',
    commit: false, heat: 'spare',
    night: (g, o) => o.tonight >= 0.2 || g.pressure >= 13 || o.slots[0].chanceExpected >= 0.65,
    stepIn: (g, s) => s.chance >= 0.5 || g.pressure + g.await.cost >= R.pressureMax },
];

function playBot(bot, seed, opts) {
  const g = E.newGame(seed, opts);
  let steps = 0;
  while (g.phase !== 'over') {
    E.apply(g, botMove(g, bot));
    steps += 1;
    if (steps > MOVE_LIMIT) throw new Error(`the ${bot.name} bot never finished seed ${seed}`);
  }
  const bad = E.checkInvariants(g);
  if (bad.length) throw new Error(`the ${bot.name} bot, seed ${seed}: ${bad.join('; ')}`);
  return g;
}

function bots(n) {
  let failures = 0;
  console.log(`Part 3, bots: ${n} games each, default options, the same seeds for every bot.`);
  const head = ['bot', 'wins', 'clean', 'turns', 'nights', 'first night', 'won at', 'bolt games'];
  const rows = [];
  for (const bot of BOTS) {
    const games = [];
    try {
      for (let i = 0; i < n; i++) games.push(playBot(bot, `bot-${i}`, {}));
    } catch (e) { failures += 1; console.error(`  FAIL ${e.message}`); continue; }
    const wins = games.filter((g) => g.result.win);
    const tried = games.filter((g) => g.tally.nights.length);
    rows.push([
      bot.name,
      pct(wins.length, n),
      pct(wins.filter((g) => g.result.how === 'cleanHands').length, n),
      num(avg(games.map((g) => g.result.turn))),
      num(avg(games.map((g) => g.nights))),
      tried.length ? `${num(100 * avg(tried.map((g) => g.tally.nights[0].chance)))}%` : 'n/a',
      wins.length ? `P ${num(avg(wins.map((g) => g.result.pressure)))}` : 'n/a',
      pct(games.filter((g) => g.tally.bolts > 0).length, n),
    ]);
  }
  const width = head.map((h, c) => Math.max(h.length, ...rows.map((r) => r[c].length)));
  const line = (cells) => `  ${cells.map((x, c) => (c ? x.padStart(width[c]) : x.padEnd(width[c]))).join('  ')}`;
  console.log(line(head));
  for (const r of rows) console.log(line(r));
  console.log('  wins: games won. clean: won without stepping in or the last night. turns: length of the game.');
  console.log('  nights: nights tried. first night: chance that the first night tried would finish the job.');
  console.log('  won at: Pressure when the game was won. bolt games: games with at least one bolt.');
  for (const bot of BOTS) console.log(`  ${bot.name}: ${bot.about}.`);
  return failures;
}

// --------------------------------------------------------------------- run

console.log(`Execute the Emperor, rules engine v${E.VERSION}.`);
const failed = fuzz(FUZZ_GAMES) + determinism(REPLAYS) + bots(BOT_GAMES);
console.log(failed ? `\n${failed} FAILURES.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
