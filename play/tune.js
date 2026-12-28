'use strict';
// node play/tune.js N ['rules'] ['policy'] : the careful bot's results over N games.
// 'rules' is JSON that overrides numbers in ETE.RULES, e.g. '{"handSize":4}'.
const B = require('./bots.js');
const n = Number(process.argv[2]) || 1500;
B.setRules(JSON.parse(process.argv[3] || '{}'));
const pol = JSON.parse(process.argv[4] || '{}');
const S = B.summarise(B.run(B.policy(pol), n));
const f = (x, d) => (Number.isFinite(x) ? x.toFixed(d == null ? 1 : d) : 'n/a');
console.log(`games ${n}  win ${f(S.win)}%  clean ${f(S.cleanHands)} steppedIn ${f(S.steppedIn)} withoutYou ${f(S.withoutYou)} caught ${f(S.caught)} foiled ${f(S.foiled)}`);
console.log(`turns ${f(S.turns)} (10th-90th ${S.turns10}-${S.turns90}; in 10-14: ${f(S.turnsIn, 0)}%)  nights ${f(S.nights)} (3-5 nights: ${f(S.nightsIn, 0)}%)`);
for (let k = 0; k < 6; k++) console.log(`  night ${k + 1}: reached ${f(S.nightReach[k], 0)}%  chance ${f(S.nightChance[k])}%  turn ${f(S.nightTurn[k])}  Pressure ${f(S.nightPressure[k])}`);
console.log(`end Pressure ${f(S.endP)}  won at ${f(S.winP)} (14+: ${f(S.winPIn, 0)}%)  last night ${f(S.lastNight)}% of games, won ${f(S.lastNightWon)}%`);
console.log(`loose cards at end ${f(S.loose)}  tucked ${f(S.tucked)}  crew ${f(S.crew)}`);
console.log(`bolt games ${f(S.boltGames)}%  bolts/game ${f(S.bolts, 2)}  avg Pressure ${f(S.boltP)}  by band: ${Object.keys(S.boltByBand).map((k) => `${k} ${f(S.boltByBand[k].share, 0)}% (+${f(S.boltByBand[k].cost)})`).join(', ')}`);
console.log('per game: ' + Object.keys(S.acts).map((k) => `${k} ${f(S.acts[k], 2)}`).join('  '));
console.log('games using: ' + Object.keys(S.used).map((k) => `${k} ${f(S.used[k], 0)}%`).join('  '));
const e = S.emperors;
console.log(`Emperors: ${e.length}; hardest ${e.slice(0, 3).map((x) => `${x.key} ${f(x.win, 0)}% (${x.n})`).join(', ')}; easiest ${e.slice(-3).map((x) => `${x.key} ${f(x.win, 0)}% (${x.n})`).join(', ')}`);
