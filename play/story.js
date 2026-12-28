'use strict';
// node play/story.js SEED [key=value ...] : prints one game by the careful bot, line by line.
const B = require('./bots.js');
const seed = process.argv[2] || 'story-1';
const over = {};
const pol = {};
for (const a of process.argv.slice(3)) {
  const [k, v] = a.split('=');
  if (k.startsWith('P.')) pol[k.slice(2)] = isNaN(Number(v)) ? v : Number(v);
  else over[k] = Number(v);
}
B.setRules(over);
const g = B.playGame(B.policy(pol), seed, {});
const skip = new Set(['draw', 'shuffle', 'pool', 'discard']);
for (const e of g.log) {
  if (process.env.FULL || !skip.has(e.kind)) console.log(`${String(e.turn).padStart(2)} ${e.kind.padEnd(9)} ${e.text}`);
  if (e.kind === 'turn') {
    // nothing
  }
}
console.log(JSON.stringify(g.result));
console.log('night odds', g.x.nightOdds.map((x) => x.toFixed(3)).join(' '), 'intel', JSON.stringify(g.intel));
