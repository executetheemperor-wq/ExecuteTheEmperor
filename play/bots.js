'use strict';
/*
 * Bots and measuring for tuning v0.4: a more careful player than the simple
 * bots in sim.js. Used by tune.js and story.js.
 */
const E = require('./engine.js');
const R = E.RULES;
const SLOTS = E.SLOTS;
const PEOPLE = E.PEOPLE;
const INTEL = E.INTEL;
const def = E.cardDef;
const MOVE_LIMIT = 4000;

// ------------------------------------------------------------------ helpers

const liveCrew = (g) => g.crew.filter((w) => !g.gone.includes(w));
const loose = (g) => [...g.deck, ...g.hand, ...g.discard, ...g.play];
const tagsOf = (g, who) => (g.crew.includes(who) ? E.tags(g, who) : PEOPLE[who].tags);
const staysSecured = (g, s) => g.secured[s] && g.opts.night === 'secure';

// Cards everyone in the plan still stands to lose to bands not yet reached.
function pendingLosses(g) {
  let n = 0;
  for (const b of E.BANDS) if (b.lose && !g.bandsFired[b.key]) n += b.lose;
  return n;
}

// How far Pressure is from the next band that costs everyone a card.
function nextLossIn(g) {
  for (const b of E.BANDS) if (b.lose && !g.bandsFired[b.key] && b.min > g.pressure) return b.min - g.pressure;
  return 99;
}

// Marks on good cards that could still be tucked: tag -> [owner ids].
function marksOnOffer(g, extra) {
  const out = {};
  if (g.opts.marks !== 'on') return out;
  const add = (key) => {
    const d = E.CARDS[key];
    if (!d.mark || d.bad) return;
    (out[d.mark] = out[d.mark] || []).push(d.owner);
  };
  for (const id of loose(g)) add(def(id).key);
  if (extra) for (const key of PEOPLE[extra].cards) add(key);
  return out;
}

// The share of the Intel this slot could hold that this person would not fit.
// A missing tag that a card of ours could supply counts as part of a miss.
function miss(g, P, who, slot, marks) {
  const tags = tagsOf(g, who);
  const it = g.intel[slot];
  const needs = it.up ? [INTEL[it.card].needs] : E.INTEL_BY_SLOT[slot].map((id) => INTEL[id].needs);
  let m = 0;
  for (const t of needs) {
    if (tags.includes(t)) continue;
    const fix = marks[t] && marks[t].some((owner) => !(g.opts.tuck === 'norival' && PEOPLE[owner].rival === who));
    m += fix ? P.fixable : 1;
  }
  return m / needs.length;
}

// The best way to fill the plan from the crew (and one more person, if given).
// People already in the plan stay where they are, except that someone who is
// known not to fit, and has not held yet, may be pushed out for someone better.
function assign(g, P, extra) {
  const marks = marksOnOffer(g, extra);
  const free = liveCrew(g).filter((w) => !E.slotOf(g, w));
  if (extra) free.push(extra);
  const val = (w, s) => -R.misfitPenalty * miss(g, P, w, s, marks)
    - (PEOPLE[w].jumpy ? P.jumpyCost : 0)
    + 0.25 * Math.min(2, (g.stacks[w] || []).length)
    - (!g.plan[s] || g.plan[s] !== w ? ((g.stacks[w] || []).length < R.slotNeedsCards ? P.unreadyCost : 0) : 0);
  const open = [];
  let base = 0;
  for (const s of SLOTS) {
    const who = g.plan[s];
    if (!who) { open.push(s); continue; }
    if (P.replace && !staysSecured(g, s) && g.intel[s].up && miss(g, P, who, s, marks) >= 0.99) open.push(s);
    else base += val(who, s);
  }
  let best = null;
  const plan = {};
  const used = [];
  const rec = (i, score) => {
    if (i === open.length) {
      let sc = score;
      const all = SLOTS.map((s) => plan[s] || g.plan[s]).filter(Boolean);
      for (const w of all) if (all.includes(PEOPLE[w].rival)) sc -= R.rivalPenalty;
      if (!best || sc > best.score + 1e-9) best = { score: sc, plan: Object.assign({}, plan) };
      return;
    }
    const s = open[i];
    const old = g.plan[s];
    for (const w of free) {
      if (used.includes(w)) continue;
      plan[s] = w; used.push(w);
      // Pushing someone out costs a bolt and the cards under them.
      rec(i + 1, score + val(w, s) - (old ? P.pV * E.boltCost(g) + 0.7 * g.stacks[old].length + 0.5 : 0));
      used.pop();
    }
    plan[s] = null;
    rec(i + 1, old ? score + val(old, s) : score - P.emptyCost);
  };
  rec(0, base);
  return best;
}

// Nerve tonight as far as we know it (the expected value while Intel is down).
function effNerve(g, s) {
  const v = E.nerve(g, s);
  if (!v.who) return 0;
  if (v.total != null) return v.total;
  return v.fitChance * v.totalIfFit + (1 - v.fitChance) * v.totalIfMisfit;
}

// How much one more card under this person in the plan is worth (about 1 = a card that helps).
function needOf(g, P, who) {
  const s = E.slotOf(g, who);
  const cards = g.stacks[who].length;
  if (cards >= R.stackCap) return 0;
  const pending = pendingLosses(g);
  let need;
  if (staysSecured(g, s)) need = cards <= pending ? (nextLossIn(g) <= 3 ? 1.7 : 0.9) : 0.1;
  else {
    const eff = effNerve(g, s);
    if (eff >= R.dieSides + Math.min(1, pending)) need = 0.15;
    else need = 1 + 1 / Math.max(1, eff);
    if (cards <= 1) need += 0.3;
  }
  if (g.opts.drain === 'rounds' && !g.t.tucked[who]) need += 1.2;
  return need;
}

// Would this card under this person make them fit (more often)? In nerve points.
function markFix(g, card, who) {
  if (g.opts.marks !== 'on') return 0;
  const d = def(card);
  const s = E.slotOf(g, who);
  if (!d.mark || !s) return 0;
  const tags = E.tags(g, who);
  if (tags.includes(d.mark)) return 0;
  const it = g.intel[s];
  if (it.up) return INTEL[it.card].needs === d.mark ? R.misfitPenalty : 0;
  const all = E.INTEL_BY_SLOT[s];
  return R.misfitPenalty * all.filter((id) => INTEL[id].needs === d.mark).length / all.length;
}

// What we give up, beyond this turn's Money and Influence, by burying a card.
function keepValue(g, P, ctx, card) {
  const d = def(card);
  if (d.bad) return -2.5;                                   // out of the deck for good
  let v = 0;
  if (d.owner && g.crew.includes(d.owner) && !E.slotOf(g, d.owner) && !g.gone.includes(d.owner) && g.opts.early === 'act') {
    const n = g.stacks[d.owner].length;
    const wanted = SLOTS.some((s) => ctx.asg.plan[s] === d.owner);
    if (wanted && n === 0) v += 4;                          // the only way to give them nerve
    else if (wanted) v += 1;
    else v += 0.3;
  }
  if (d.key === 'firmWord') v += 3;
  if (d.action.some((fx) => fx.flip) && ctx.askValue > 0) v += 1;
  if (d.action.some((fx) => fx.tuckMore)) v += 0.5;
  if (d.action.some((fx) => fx.draw)) v += 0.4;
  if (d.action.some((fx) => fx.recruits) && ctx.wanted.length > 1) v += 0.5;
  const r = d.resource;
  if (ctx.wanted.length) v += 0.15 * ((r.money || 0) + (r.inf || 0));
  return v;
}

function pressureValue(g, P, n) {
  let v = P.pV * n;
  const to = g.pressure + n;
  for (const b of E.BANDS) {
    if (!b.lose || g.bandsFired[b.key] || g.pressure >= b.min || to < b.min) continue;
    v += 0.4 * SLOTS.filter((s) => g.plan[s]).length;      // it only comes sooner, it would come anyway
  }
  if (to >= R.pressureMax) v += 3;
  return v;
}

// What this person's top card is worth to them, if they gave it up.
function topCardValue(g, P, who) {
  const s = E.slotOf(g, who);
  const cards = g.stacks[who].length;
  const after = cards - R.heatCardLoss;
  const pending = pendingLosses(g);
  let v;
  if (staysSecured(g, s)) v = after > pending ? 0.2 : 1.6;
  else {
    const eff = effNerve(g, s) - R.heatCardLoss;
    v = eff >= R.dieSides ? 0.2 : 1 + 1 / Math.max(1, eff);
    if (after <= pending) v += 0.6;
    if (after <= 1) v += 0.6;
  }
  // Losing the card that makes them fit costs the fit as well.
  const top = g.stacks[who][cards - 1];
  const mark = def(top).mark;
  const it = g.intel[s];
  if (g.opts.marks === 'on' && mark && it.up && INTEL[it.card].needs === mark && !PEOPLE[who].tags.includes(mark)
    && !g.stacks[who].slice(0, -1).some((id) => def(id).mark === mark)) v += R.misfitPenalty;
  return v;
}

// ------------------------------------------------------------- the context

function context(g, P) {
  const asg = assign(g, P, null);
  const crewN = liveCrew(g).length;
  const wanted = [];
  for (const m of g.market) {
    const with1 = assign(g, P, m);
    let gain = with1.score - asg.score;
    const c = PEOPLE[m].cost;
    gain -= 0.05 * ((c.money || 0) + (c.inf || 0));
    const bad = PEOPLE[m].cards.filter((k) => E.CARDS[k].bad).length;
    if (crewN >= 3) {
      if (g.opts.clock === 'mouths') gain -= (Math.ceil((g.crew.length + 1) / R.mouthsPerPressure) > Math.ceil(g.crew.length / R.mouthsPerPressure)) ? 4 : 1;
      else if (crewN < P.maxCrew) gain += P.extraGood * (2 - bad) - P.extraBad * bad;
      else gain -= 0.5 * bad;
    }
    if (gain > P.recruitMin) wanted.push({ who: m, gain, cost: c });
  }
  wanted.sort((a, b) => b.gain - a.gain);
  // Is anything worth asking about?
  let askValue = 0;
  let askSlot = null;
  for (const s of SLOTS) {
    if (g.intel[s].up) continue;
    let v;
    const who = g.plan[s];
    if (!who) v = 1.5;
    else {
      const fc = E.nerve(g, s).fitChance;
      v = fc > 0 && fc < 1 ? 0.8 : 0.4;
    }
    if (v > askValue) { askValue = v; askSlot = s; }
  }
  const planN = SLOTS.filter((s) => g.plan[s]).length;
  const tuckers = SLOTS.map((s) => g.plan[s]).filter((w) => w && needOf(g, P, w) >= 0.6);
  const feastWanted = g.feastUsed < R.feastsPerGame && g.pressure >= Math.max(R.feastDrop, P.feastAt);
  return { asg, wanted, askValue, askSlot, planN, tuckers, feastWanted, crewN };
}

// What the turn's Money and Influence could buy, in the same units as tucks.
function purchases(g, P, ctx, M, I, fl) {
  let v = 0;
  let n = g.t.recruits;
  let free = fl && fl.free;
  const limit = Math.max(g.t.recruitLimit, (fl && fl.limit) || 0);
  for (const w of ctx.wanted) {
    if (n >= limit) break;
    const cm = w.cost.money || 0;
    const ci = w.cost.inf || 0;
    if (free) { free = false; v += w.gain; n += 1; continue; }
    if (cm <= M && ci <= I) { M -= cm; I -= ci; v += w.gain; n += 1; }
  }
  if (ctx.askValue > 0 && g.t.asks < R.asksPerTurn && I >= R.askCost) { I -= R.askCost; v += ctx.askValue; }
  if (ctx.feastWanted && M + I >= R.feastCost) { let pay = R.feastCost; const m = Math.min(M, pay); M -= m; pay -= m; I -= pay; v += R.feastDrop * P.pV; }
  if (P.commit && (ctx.tuckers.length || ctx.planN < 3) && ctx.planN + (ctx.asgReady ? 1 : 0) > 0 && g.t.steadies < R.steadiesPerTurn && M + I >= R.steadyCost) v += 0.9;
  return v;
}

function handResources(g, without) {
  let M = g.money;
  let I = g.inf;
  let m = 0;
  let i = 0;
  for (const id of g.hand) {
    if (id === without) continue;
    const r = def(id).resource;
    m += r.money || 0;
    i += r.inf || 0;
  }
  return { M: Math.max(0, M + m), I: Math.max(0, I + i) };
}

// ----------------------------------------------------------------- playing

function actValue(g, P, ctx, m) {
  const d = def(m.card);
  const owner = d.owner;
  const base = handResources(g, null);
  const left = handResources(g, m.card);
  let am = 0;
  let ai = 0;
  let pressure = 0;
  let v = 0;
  const fl = { free: false, limit: 0 };
  for (const fx of d.action) {
    if (fx.money) am += fx.money;
    if (fx.inf) ai += fx.inf;
    if (fx.pressure > 0) pressure += fx.pressure;
    if (fx.pressure < 0) v += g.pressure >= -fx.pressure ? P.pV * -fx.pressure + 0.5 : -5;
    if (fx.draw) v += 0.9 * fx.draw;
    if (fx.tuckMore) {
      if (P.commit) {
        const room = SLOTS.map((s) => g.plan[s]).filter((w) => w && needOf(g, P, w) >= 0.6).length;
        const spare = Math.max(0, g.hand.length - 1 - ctx.planN);
        v += 0.9 * Math.min(fx.tuckMore, room, spare);
      }
    }
    if (fx.flip) v += m.flip ? (m.flip === ctx.askSlot ? ctx.askValue : 0.3) : 0;
    if (fx.recruits) fl.limit = fx.recruits;
    if (fx.freeRecruit) fl.free = true;
  }
  v += purchases(g, P, ctx, left.M + am, left.I + ai, fl) - purchases(g, P, ctx, base.M, base.I, null);
  // A card of someone still outside the plan stays with them: that is nerve.
  const stays = owner && g.opts.early === 'act' && g.crew.includes(owner) && !E.slotOf(g, owner) && !g.gone.includes(owner)
    && !d.action.some((fx) => fx.removeSelf) && g.stacks[owner].length < R.stackCap;
  if (stays) {
    const n = g.stacks[owner].length;
    const wanted = SLOTS.some((s) => ctx.asg.plan[s] === owner);
    if (wanted) v += n === 0 ? 8 : n === 1 ? 3 : 1.5;
    else v += n === 0 ? 1.5 : 0.6;
    if (d.bad) v += P.buryBad * P.pV;                       // and a bad card leaves the deck: no more reveals of it
  }
  if (d.resource.pressure) v += P.pV * d.resource.pressure; // acted with, it is not revealed this turn
  if (pressure) {
    let cost = pressureValue(g, P, pressure);
    if (P.heat !== 'never' && owner && E.slotOf(g, owner) && g.opts.heat !== 'off' && g.stacks[owner].length > R.heatCardLoss) {
      cost = P.heat === 'always' ? topCardValue(g, P, owner) : Math.min(cost, topCardValue(g, P, owner));
    }
    v -= cost;
  }
  return v;
}

function bestTuck(g, P, ctx, ms) {
  let best = null;
  const all = handResources(g, null);
  const pvAll = purchases(g, P, ctx, all.M, all.I, null);
  for (const m of ms) {
    if (m.type !== 'commit' && m.type !== 'earlyTuck') continue;
    let need;
    if (m.type === 'commit') need = needOf(g, P, m.who);
    else {
      const n = g.stacks[m.who].length;
      const wanted = SLOTS.some((s) => ctx.asg.plan[s] === m.who);
      need = wanted ? (n === 0 ? 5 : n === 1 ? 1.6 : 0.8) : (n === 0 ? 0.8 : 0.2);
    }
    if (need <= 0) continue;
    const less = handResources(g, m.card);
    const loss = pvAll - purchases(g, P, ctx, less.M, less.I, null);
    const net = need + (m.type === 'commit' ? markFix(g, m.card, m.who) : 0) - keepValue(g, P, ctx, m.card) - loss;
    if (net > 0.05 && (!best || net > best.net + 1e-9)) best = { m, net };
  }
  return best ? best.m : null;
}

function playMove(g, P, ms) {
  const ctx = context(g, P);
  const fresh = !g.t.acted && !g.t.started;
  if (fresh) {
    let best = null;
    for (const m of ms) {
      if (m.type !== 'act') continue;
      const v = actValue(g, P, ctx, m);
      if (!best || v > best.v + 1e-9) best = { m, v };
    }
    if (best && best.v > 0.05) return best.m;
  }
  if (P.commit || g.opts.early === 'play') {
    const pick = P.commit ? ms : ms.filter((m) => m.type === 'earlyTuck');
    const t = bestTuck(g, P, ctx, pick);
    if (t) return t;
  }
  if (fresh && P.lieLow) {
    // Lie low when all the hand would do is add Pressure.
    let hit = 0;
    for (const id of g.hand) hit += def(id).resource.pressure || 0;
    const r = handResources(g, null);
    if (hit > 0 && purchases(g, P, ctx, r.M, r.I, null) < 0.5 * P.pV * hit) return { type: 'lieLow' };
  }
  return { type: 'reveal' };
}

function spendMove(g, P, ms) {
  const ctx = context(g, P);
  const of = (type) => ms.filter((m) => m.type === type);
  // Ask around first if it could change who to hire or where to put them,
  // and there is Influence enough for both.
  const rec = of('recruit');
  const asks = of('ask');
  const top = ctx.wanted.find((w) => rec.some((x) => x.who === w.who));
  if (asks.length && ctx.askValue >= P.askMin) {
    const m = asks.find((x) => x.slot === ctx.askSlot);
    const ci = top && !g.t.freeRecruit ? (top.cost.inf || 0) : 0;
    if (m && (!top || g.inf - R.askCost >= ci)) return m;
  }
  // Recruit.
  if (top) return rec.find((x) => x.who === top.who);
  if (asks.length && ctx.askValue >= P.askMin) {
    const m = asks.find((x) => x.slot === ctx.askSlot);
    if (m) return m;
  }
  // Slot whoever is ready, where the best plan wants them.
  const slots = of('slot');
  if (slots.length) {
    let best = null;
    for (const s of SLOTS) {
      const who = ctx.asg.plan[s];
      if (!who) continue;
      const m = slots.find((x) => x.who === who && x.slot === s);
      if (!m) continue;
      const v = g.stacks[who].length - miss(g, P, who, s, {});
      if (!best || v > best.v) best = { m, v };
    }
    if (best) return best.m;
  }
  // The Feast.
  const feast = of('feast');
  if (feast.length && ctx.feastWanted) return feast[0];
  // Steady the one who needs it most.
  if (P.steady) {
    let best = null;
    for (const m of of('steady')) {
      const need = needOf(g, P, m.who);
      if (need < 0.6) continue;
      const net = need + markFix(g, m.card, m.who) - Math.max(0, keepValue(g, P, ctx, m.card)) + (def(m.card).bad ? 1 : 0) + 0.001 * m.pay.money;
      if (!best || net > best.net + 1e-9) best = { m, net };
    }
    if (best) return best.m;
  }
  if (asks.length && ctx.askValue > 0) {
    const m = asks.find((x) => x.slot === ctx.askSlot);
    if (m) return m;
  }
  if (of('tonight').length && wantNight(g, P)) return { type: 'tonight' };
  return { type: 'endTurn' };
}


// ------------------------------------------------- the night, thought ahead
//
// A small model of the rest of the game, for the two big choices: try the
// night or wait, and step in or call it off. It knows only what the player
// can see: Pressure, rehearsals, the cards under each person, whether they
// fit (or how likely), what a crack and a bolt cost, when the bands bite, and
// how many loose cards are left to tuck. It assumes one more card under each
// person still to roll, each turn, while loose cards last. It then works out,
// by going through every way the dice can fall, the chance of winning if you
// play the nights as well as they can be played. It is a judgement, not the
// truth: the real game also has the market, bad cards and the Feast.

const hChance = (t) => Math.max(R.oneAlwaysHolds ? 1 : 0, Math.min(R.dieSides, t)) / R.dieSides;

function nightModel(g, P) {
  const mode = g.opts.night;
  const there = g.opts.there;
  const rb = E.rehearsalBonus(g);
  const cap = R.stackCap;
  const MAXP = R.pressureMax;
  const fc = [];
  const rival = [];
  const cc = [];
  for (const s of SLOTS) {
    const v = E.nerve(g, s);
    fc.push(v.who ? v.fitChance : 0);
    rival.push(v.rival || 0);
    cc.push(E.crackCost(g, s));
  }
  const drift = Math.max(1, E.forecast(g).endOfTurn.total);
  const bands = E.BANDS.filter((b) => b.lose > 0 && !g.bandsFired[b.key]).map((b) => ({ min: b.min, lose: b.lose }));
  const boltAt = (p) => (g.opts.bolt === 'flat' ? R.boltCostFlat : R.boltCost[E.bandOf(p).key]);
  const grow = P.modelGrow;
  const memo = new Map();
  const hold = (i, c, r) => {
    if (c <= 0) return 0;
    const t = c + r * rb - rival[i];
    return fc[i] * hChance(t) + (1 - fc[i]) * hChance(t - R.misfitPenalty);
  };
  // Pressure goes up by `add`: bands strip cards, and anyone left with none bolts.
  // sl is changed in place. Returns [pressure, spare].
  function press(p0, add, sl, spare, cracked) {
    let from = p0;
    let p = Math.min(MAXP, p0 + add);
    if (cracked >= 0) {
      const lost = Math.min(sl[cracked], R.crackCardLoss);
      sl[cracked] -= lost; spare += lost;
    }
    const empty = [false, false, false];
    for (let i = 0; i < 3; i++) if (sl[i] === 0 && !(cracked === i)) empty[i] = true;   // already empty: no bolt to pay
    for (let guard = 0; guard < 8; guard++) {
      for (const b of bands) {
        if (b.min > from && b.min <= p) {
          for (let i = 0; i < 3; i++) if (sl[i] > 0) { const lost = Math.min(sl[i], b.lose); sl[i] -= lost; spare += lost; }
        }
      }
      from = p;
      let bolted = false;
      for (let i = 0; i < 3; i++) {
        if (sl[i] === 0 && !empty[i]) { empty[i] = true; p = Math.min(MAXP, p + boltAt(p) + P.boltExtra); bolted = true; break; }
      }
      if (!bolted) break;
    }
    return [p, Math.min(9, spare)];
  }
  function lastNight(r, sl) {
    if (mode === 'weakest') {
      let low = 1;
      for (let i = 0; i < 3; i++) low = Math.min(low, hold(i, sl[i], r));
      return low;
    }
    let x = 1;
    for (let i = 0; i < 3; i++) if (sl[i] >= 0) x *= hold(i, sl[i], r);
    return x;
  }
  function endTurn(p, r, spare, sl0) {
    const sl = sl0.slice();
    const [p1, sp] = press(p, drift, sl, spare, -1);
    if (p1 >= MAXP) return lastNight(r, sl);
    let spare1 = sp;
    for (let n = 0; n < grow; n++) {
      for (let i = 0; i < 3; i++) if (sl[i] >= 0 && sl[i] < cap && spare1 > 0 && (n === 0 || sl[i] > 0)) { sl[i] += 1; spare1 -= 1; }
    }
    return V(p1, r, spare1, sl);
  }
  function callOff(p, r, spare, sl0, i, held) {
    const sl = sl0.slice();
    if (mode === 'secure') for (const j of held) sl[j] = -1;
    const [p1, sp] = press(p, cc[i], sl, spare, i);
    if (p1 >= MAXP) return lastNight(r + 1, sl);
    return endTurn(p1, r + 1, sp, sl);
  }
  function tryNight(p, r, spare, sl) {
    if (mode === 'weakest') {
      let low = 2; let who = 0;
      for (let i = 0; i < 3; i++) { const h = hold(i, sl[i], r); if (h < low) { low = h; who = i; } }
      const co = callOff(p, r, spare, sl, who, []);
      if (there === 'stepin') return low + (1 - low) * Math.max(co, low);
      if (there === 'reroll') return low + (1 - low) * (low + (1 - low) * co);
      return low + (1 - low) * co;
    }
    const order = [];
    for (let i = 0; i < 3; i++) if (sl[i] >= 0) order.push(i);
    const hs = order.map((i) => hold(i, sl[i], r));
    const seq = (k, reroll) => {
      if (k === order.length) return 1;
      const h = hs[k];
      const cont = seq(k + 1, reroll);
      const co = callOff(p, r, spare, sl, order[k], order.slice(0, k));
      let crack = co;
      if (there === 'stepin') {
        let si = h;
        for (let m = k + 1; m < order.length; m++) si *= hs[m];
        crack = Math.max(co, si);
      } else if (there === 'reroll' && reroll > 0) {
        crack = Math.max(co, h * seq(k + 1, reroll - 1) + (1 - h) * co);
      }
      return h * cont + (1 - h) * crack;
    };
    return seq(0, there === 'reroll' ? R.rerollsPerNight : 0);
  }
  function V(p, r, spare, sl) {
    const rr = Math.min(r, 15);
    const key = ((((p * 16 + rr) * 10 + spare) * 8 + sl[0] + 1) * 8 + sl[1] + 1) * 8 + sl[2] + 1;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let v = endTurn(p, rr, spare, sl);
    if (sl.every((c) => c !== 0)) v = Math.max(v, tryNight(p, rr, spare, sl));
    memo.set(key, v);
    return v;
  }
  const sl = SLOTS.map((s) => (!g.plan[s] ? 0 : staysSecured(g, s) ? -1 : g.stacks[g.plan[s]].length));
  const spare = Math.min(9, g.deck.length + g.discard.length + g.play.length + g.hand.length);
  const now = { p: g.pressure, r: g.rehearsals, spare, sl };
  return {
    now,
    tryV: () => tryNight(now.p, now.r, now.spare, now.sl),
    waitV: () => endTurn(now.p, now.r, now.spare, now.sl),
    callOffV: (slot) => callOff(now.p, now.r, now.spare, now.sl, SLOTS.indexOf(slot), []),
    // the game as it stands, but with this much more Pressure, or with a card fewer under someone
    withPressure: (n) => { const s2 = now.sl.slice(); const [p1, sp] = press(now.p, n, s2, now.spare, -1); return p1 >= MAXP ? Math.min(lastNight(now.r, s2), V(MAXP - 1, now.r, sp, s2)) : V(p1, now.r, sp, s2); },
    withLoss: (slot, n) => { const s2 = now.sl.slice(); const i = SLOTS.indexOf(slot); if (s2[i] > 0) s2[i] = Math.max(0, s2[i] - n); return V(now.p, now.r, Math.min(9, now.spare + n), s2); },
  };
}

// Chance that the first crack tonight makes somebody bolt.
function boltRisk(g) {
  const o = E.odds(g);
  let reach = 1;
  let risk = 0;
  for (const row of o.slots) {
    const p = row.chance != null ? row.chance : row.chanceExpected;
    if (row.cards <= R.crackCardLoss) risk += reach * (1 - p);
    reach *= p;
  }
  return risk;
}

// Could anyone still to roll get stronger if we waited a turn?
function canGrow(g) {
  const cardsAbout = g.deck.length + g.discard.length + g.play.length + g.hand.length;
  if (!cardsAbout) return false;
  return SLOTS.some((s) => g.plan[s] && !staysSecured(g, s) && g.stacks[g.plan[s]].length < R.stackCap && effNerve(g, s) < R.dieSides);
}

function wantNight(g, P) {
  const o = E.odds(g);
  if (!o.canTry) return false;
  if (P.night === 'always') return true;
  if (P.night === 'wait60') return o.tonight >= 0.6;
  if (P.night === 'never') return false;
  const f = E.forecast(g);
  if (f.endOfTurn.lastNight) return true;                   // the last night is coming anyway: this is a free extra go
  if (P.night === 'full') {
    // A rule of thumb: go when nobody who still has to roll could hold another card.
    return SLOTS.every((s) => staysSecured(g, s) || g.stacks[g.plan[s]].length >= R.stackCap);
  }
  if (P.night === 'rule') {
    const p = o.tonight;
    if (p >= P.goAt) return true;
    if (!canGrow(g)) return true;                           // waiting would only cost Pressure
    if (g.pressure >= P.lateAt) return true;
    if (boltRisk(g) > P.boltRisk) return false;
    return p >= P.tryAt;
  }
  const M = nightModel(g, P);
  return M.tryV() >= M.waitV() + P.tryBias;
}

function heatMove(g, P) {
  const a = g.await;
  if (P.heat === 'never') return { type: 'heat', take: false };
  let best = null;
  for (const w of a.who) {
    const c = topCardValue(g, P, w);
    if (!best || c < best.c) best = { w, c };
  }
  if (P.heat === 'always') return { type: 'heat', take: true, who: best.w };
  if (P.heat === 'model' && SLOTS.every((s) => g.plan[s]) && g.phase !== 'night') {
    // Which leaves the better game: the Pressure, or a card fewer under them?
    const M = nightModel(g, P);
    let pick = null;
    for (const w of a.who) {
      const s = E.slotOf(g, w);
      const v = staysSecured(g, s) ? (g.stacks[w].length - R.heatCardLoss > pendingLosses(g) ? 1 : 0) : M.withLoss(s, R.heatCardLoss);
      if (!pick || v > pick.v) pick = { w, v };
    }
    return pick.v > M.withPressure(a.amount) + 0.002 ? { type: 'heat', take: true, who: pick.w } : { type: 'heat', take: false };
  }
  return pressureValue(g, P, a.amount) + P.heatBias > best.c ? { type: 'heat', take: true, who: best.w } : { type: 'heat', take: false };
}

// The chance of winning from here if the night is called off, as well as a
// player could judge it. If calling off leads straight to the last night the
// odds helper gives it exactly; otherwise it is the usual result from that Pressure.
function callOffValue(g, P) {
  const down = SLOTS.filter((s) => !g.intel[s].up);
  const c = E.clone(g);
  E.apply(c, { type: 'callOff' });
  let guard = 0;
  while (c.await && c.await.type === 'heat' && guard++ < 50) E.apply(c, heatMove(c, P));
  if (c.phase === 'over') return c.result.win ? 1 : 0;
  if (c.night && c.night.last) {
    for (const s of down) c.intel[s].up = false;
    return E.odds(c).expected;
  }
  const table = P.vTable || DEFAULT_V;
  return table[Math.min(c.pressure, table.length - 1)];
}
const DEFAULT_V = [];
for (let p = 0; p <= 20; p++) DEFAULT_V.push(Math.max(0.1, 0.92 - 0.03 * p));

function crackMove(g, P) {
  const a = g.await;
  if (a.options.includes('reroll')) return { type: 'reroll' };
  if (!a.options.includes('stepIn')) return { type: 'callOff' };
  if (P.stepIn === 'always') return { type: 'stepIn' };
  if (P.stepIn === 'never') return { type: 'callOff' };
  const s = E.stepInOdds(g);
  if (typeof P.stepIn === 'number') return s.chance >= P.stepIn ? { type: 'stepIn' } : { type: 'callOff' };
  if (P.stepIn === 'table') return s.chance > callOffValue(g, P) ? { type: 'stepIn' } : { type: 'callOff' };
  const M = nightModel(g, P);
  return s.chance > M.callOffV(a.slot) + P.stepBias ? { type: 'stepIn' } : { type: 'callOff' };
}

function botMove(g, P) {
  if (g.await) return g.await.type === 'heat' ? heatMove(g, P) : crackMove(g, P);
  if (g.phase === 'night') return { type: 'roll' };
  const ms = E.moves(g);
  return g.phase === 'play' ? playMove(g, P, ms) : spendMove(g, P, ms);
}

// ------------------------------------------------------------------ policies

const BASE = {
  name: 'sensible',
  commit: true, steady: true, lieLow: true,
  night: 'smart', stepIn: 'smart', heat: 'smart',
  // judgement
  pV: 3,              // what a point of Pressure is worth, in cards
  jumpyCost: 3,       // how much less a Jumpy person is wanted
  fixable: 0.7,       // a misfit a card of ours could mend counts as this much of one
  emptyCost: 4.5,
  recruitMin: 0.3,
  maxCrew: 6, extraGood: 0.4, extraBad: 0.8, replace: true,
  askMin: 1.0,
  feastAt: 6,
  // the night
  goAt: 0.5, tryAt: 0, boltRisk: 0.34, lateAt: 99,
  tryBias: 0, stepBias: 0, modelGrow: 1, boltExtra: 1, unreadyCost: 0, buryBad: 1, heatBias: 0.5,
  vTable: null,
};
const policy = (over) => Object.assign({}, BASE, over);

// --------------------------------------------------------------- measuring

function playGame(P, seed, opts) {
  const g = E.newGame(seed, opts);
  const x = { nightOdds: [], nightAt: [], callOffs: [] };
  let steps = 0;
  while (g.phase !== 'over') {
    const m = botMove(g, P);
    if (m.type === 'tonight') { x.nightOdds.push(E.odds(g).tonight); x.nightAt.push({ turn: g.turn, pressure: g.pressure }); }
    const wasCall = m.type === 'callOff';
    E.apply(g, m);
    if (wasCall && g.phase !== 'over' && !(g.night && g.night.last)) x.callOffs.push(g.pressure);
    steps += 1;
    if (steps > MOVE_LIMIT) throw new Error(`the ${P.name} bot never finished seed ${seed}`);
  }
  const bad = E.checkInvariants(g);
  if (bad.length) throw new Error(`the ${P.name} bot, seed ${seed}: ${bad.join('; ')}`);
  g.x = x;
  return g;
}

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const pct = (a, b) => (b ? 100 * a / b : NaN);
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : 'n/a');
const f0 = (x) => (Number.isFinite(x) ? x.toFixed(0) : 'n/a');
function quant(xs, q) { if (!xs.length) return NaN; const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }

function summarise(games) {
  const n = games.length;
  const wins = games.filter((g) => g.result.win);
  const S = { n };
  S.win = pct(wins.length, n);
  for (const how of ['cleanHands', 'steppedIn', 'withoutYou', 'caught', 'foiled']) S[how] = pct(games.filter((g) => g.result.how === how).length, n);
  S.turns = avg(games.map((g) => g.result.turn));
  S.turns10 = quant(games.map((g) => g.result.turn), 0.1);
  S.turns90 = quant(games.map((g) => g.result.turn), 0.9);
  S.turnsIn = pct(games.filter((g) => g.result.turn >= 10 && g.result.turn <= 14).length, n);
  S.nights = avg(games.map((g) => g.nights));
  S.nightsIn = pct(games.filter((g) => g.nights >= 3 && g.nights <= 5).length, n);
  S.nightChance = [];
  S.nightReach = [];
  S.nightTurn = [];
  S.nightPressure = [];
  for (let k = 0; k < 7; k++) {
    const gs = games.filter((g) => g.x.nightOdds.length > k);
    S.nightReach.push(pct(gs.length, n));
    S.nightChance.push(100 * avg(gs.map((g) => g.x.nightOdds[k])));
    S.nightTurn.push(avg(gs.map((g) => g.x.nightAt[k].turn)));
    S.nightPressure.push(avg(gs.map((g) => g.x.nightAt[k].pressure)));
  }
  S.endP = avg(games.map((g) => g.result.pressure));
  S.winP = avg(wins.map((g) => g.result.pressure));
  S.winPIn = pct(wins.filter((g) => g.result.pressure >= 14).length, wins.length);
  S.lastNight = pct(games.filter((g) => g.result.lastNight).length, n);
  S.lastNightWon = pct(games.filter((g) => g.result.lastNight && g.result.win).length, games.filter((g) => g.result.lastNight).length);
  S.loose = avg(games.map((g) => g.deck.length + g.hand.length + g.discard.length + g.play.length));
  S.tucked = avg(games.map((g) => Object.keys(g.stacks).reduce((a, w) => a + g.stacks[w].length, 0)));
  S.crew = avg(games.map((g) => g.crew.length));
  // Bolts, and the Pressure they happened at.
  const bolts = [];
  let boltGames = 0;
  const acts = { recruit: 0, slot: 0, ask: 0, steady: 0, feast: 0, silence: 0, night: 0, lieLow: 0, heat: 0, commit: 0, act: 0, stepIn: 0, callOff: 0 };
  const used = { recruit: 0, slot: 0, ask: 0, steady: 0, feast: 0, silence: 0, night: 0, lieLow: 0, heat: 0, commit: 0, act: 0, stepIn: 0, callOff: 0 };
  for (const g of games) {
    let cur = 0;
    let any = false;
    const seen = {};
    for (const e of g.log) {
      if (e.kind === 'pressure') cur = e.to;
      if (e.kind === 'bolt') { bolts.push({ p: cur, cost: e.cost, how: e.how, band: E.bandOf(cur).key }); any = true; }
      let k = null;
      if (e.kind === 'recruit' || e.kind === 'slot' || e.kind === 'ask' || e.kind === 'feast' || e.kind === 'silence' || e.kind === 'lieLow' || e.kind === 'heat' || e.kind === 'act') k = e.kind;
      else if (e.kind === 'night' && !e.last) k = 'night';
      else if (e.kind === 'tuck' && e.how === 'steady') k = 'steady';
      else if (e.kind === 'tuck' && e.how === 'commit') k = 'commit';
      else if (e.kind === 'choice' && e.choice === 'stepIn') k = 'stepIn';
      else if (e.kind === 'choice' && e.choice === 'callOff') k = 'callOff';
      if (k) { acts[k] += 1; seen[k] = true; }
    }
    for (const k of Object.keys(seen)) used[k] += 1;
    if (any) boltGames += 1;
  }
  S.boltGames = pct(boltGames, n);
  S.bolts = bolts.length / n;
  S.boltP = avg(bolts.map((b) => b.p));
  S.boltByBand = {};
  for (const b of E.BANDS) {
    const bs = bolts.filter((x) => x.band === b.key);
    S.boltByBand[b.key] = { share: pct(bs.length, bolts.length), cost: avg(bs.map((x) => x.cost)) };
  }
  S.acts = {};
  S.used = {};
  for (const k of Object.keys(acts)) { S.acts[k] = acts[k] / n; S.used[k] = pct(used[k], n); }
  // Emperors.
  const emp = {};
  for (const g of games) {
    const key = SLOTS.map((s) => g.intel[s].card).join('+');
    (emp[key] = emp[key] || { n: 0, w: 0, turns: 0 });
    emp[key].n += 1;
    emp[key].w += g.result.win ? 1 : 0;
    emp[key].turns += g.result.turn;
  }
  S.emperors = Object.keys(emp).map((k) => ({ key: k, n: emp[k].n, win: pct(emp[k].w, emp[k].n), turns: emp[k].turns / emp[k].n })).sort((a, b) => a.win - b.win);
  // The usual result after a called-off night, by Pressure.
  const tab = [];
  for (let p = 0; p <= R.pressureMax; p++) tab.push({ n: 0, w: 0 });
  for (const g of games) for (const p of g.x.callOffs) { tab[p].n += 1; tab[p].w += g.result.win ? 1 : 0; }
  S.callOffTable = tab;
  return S;
}

function run(P, n, opts, tag) {
  const games = [];
  for (let i = 0; i < n; i++) games.push(playGame(P, `${tag || 'tune'}-${i}`, opts || {}));
  return games;
}

function line(name, S) {
  const nc = S.nightChance.slice(0, 5).map((x) => f0(x).padStart(3)).join(' ');
  return `${name.padEnd(22)} win ${f1(S.win).padStart(5)}  turns ${f1(S.turns).padStart(4)} (${S.turns10}-${S.turns90})  nights ${f1(S.nights)}  n1..5% ${nc}  endP ${f1(S.endP)} winP ${f1(S.winP)}  boltG ${f0(S.boltGames)}% boltP ${f1(S.boltP)}  last ${f0(S.lastNight)}%  loose ${f1(S.loose)}  crew ${f1(S.crew)}`;
}

// Change numbers in RULES for a while. Keys may be dotted: 'bandStarts.uneasy'.
function setRules(over) {
  const old = [];
  for (const key of Object.keys(over || {})) {
    const parts = key.split('.');
    let o = R;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    const last = parts[parts.length - 1];
    old.push([o, last, o[last]]);
    o[last] = over[key];
  }
  return () => { for (const [o, k, v] of old.reverse()) o[k] = v; };
}

// The usual result after a called-off night, smoothed, for the step-in choice.
function learnTable(P, n, opts) {
  const S = summarise(run(P, n, opts, 'learn'));
  const t = S.callOffTable;
  const out = [];
  for (let p = 0; p <= R.pressureMax; p++) {
    // pool with neighbours until there is enough to go on
    let w = t[p].w; let c = t[p].n; let d = 1;
    while (c < 150 && d <= R.pressureMax) {
      if (p - d >= 0) { w += t[p - d].w; c += t[p - d].n; }
      if (p + d <= R.pressureMax) { w += t[p + d].w; c += t[p + d].n; }
      d += 1;
    }
    out.push(c ? w / c : 0.5);
  }
  return out;
}

module.exports = { E, R, BASE, policy, botMove, nightModel, playGame, summarise, run, line, setRules, learnTable, avg, pct, f1, f0, wantNight, context, assign };
