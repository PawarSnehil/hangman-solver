// Run the exact same solver as the browser, without a DOM or third-party packages.
const fs = require('node:fs');
const path = require('node:path');
const Solver = require('./docs/solver');
const words = require('./docs/words');
const policies = ['tactical','neural','frequency','entropy'];

function split(vocabulary, seed = 42) {
  const train = [], test = [];
  // Shuffle each length independently using a reproducible pseudo-random stream.
  for (const length of [...new Set(vocabulary.map(w => w.length))].sort((a, b) => a - b)) {
    const group = vocabulary.filter(w => w.length === length).sort();
    for (let i = group.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 2 ** 32 * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    const n = Math.round(group.length / 5);
    test.push(...group.slice(0, n));
    train.push(...group.slice(n));
  }
  return {train, test};
}

function play(secret, solver, strategy) {
  let state = Solver.clues('_'.repeat(secret.length));
  let guesses = 0, fallback = false;
  while (state.pattern.includes('_') && state.missed.length < Solver.limit) {
    const result = solver.analyze(state.pattern, state.missed, strategy);
    fallback ||= result.count === 0;
    const next = Solver.guess(secret, state, result.options[0].letter);
    if (next === state) throw Error('Repeated or invalid guess');
    state = next;
    guesses++;
  }
  return {won: state.pattern === secret, misses: state.missed.length, guesses, fallback};
}

function evaluate(vocabulary, targets) {
  const solver = Solver.create(vocabulary);
  const summary = {};
  for (const strategy of policies) {
    const rows = {};
    for (const target of targets) {
      const game = play(target, solver, strategy);
      for (const key of [target.length, 'all']) {
        const row = rows[key] ??= {games:0, wins:0, misses:0, guesses:0, fallback:0};
        row.games++;
        row.wins += Number(game.won);
        row.misses += game.misses;
        row.guesses += game.guesses;
        row.fallback += Number(game.fallback);
      }
    }
    summary[strategy] = rows;
  }
  return summary;
}

if (require.main === module) {
  const {train, test} = split(words);
  const report = {size: words.length, train: train.length, test: test.length,
    included: evaluate(words, test), withheld: evaluate(train, test)};
  for (const condition of ['included', 'withheld']) {
    for (const strategy of policies) {
      const r = report[condition][strategy].all;
      console.log(condition, strategy, r.wins + '/' + r.games,
        (100*r.wins/r.games).toFixed(1) + '%', (r.misses/r.games).toFixed(2), 'mean misses');
    }
  }
  const output = 'const RESULTS = ' + JSON.stringify(report, null, 2) +
    ';\nif (typeof module !== "undefined") module.exports = RESULTS;\n';
  fs.writeFileSync(path.join(__dirname, 'docs/results.js'), output);
}
module.exports = {split, play, evaluate};
