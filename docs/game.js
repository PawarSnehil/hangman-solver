// The curated play pool is separate from the strategy benchmark.
const gameRules = typeof module !== 'undefined' ? require('./solver') : Solver;
const ROUNDS = [
  'basket','breeze','camera','candle','cheese','chess','cloud','clover',
  'coconut','crayon','dance','dolphin','drizzle','eagle','eclipse','elephant',
  'fountain','fox','frisbee','garden','glitter','jacket','kitten','lantern',
  'laptop','lemon','lion','mango','music','ocean','owl','panda','parrot',
  'pencil','purple','ribbon','snowman','squid','tiger','train','tulip',
  'umbrella','village','violin','waffle','water','wobble','zebra','backpack',
  'rocket','apricot','crystal','coffee','wizard','banana','puzzle','shadow',
  'fable','glacier','tropical','letter','clever','cactus'
];

function round(secret, free = '') {
  if (!/^[a-z]{3,12}$/.test(secret)) throw Error('Use 3–12 letters A–Z.');
  let state = gameRules.clues('_'.repeat(secret.length));
  if (free) state = gameRules.guess(secret, state, free);
  const turns = [];
  let conceded = false;
  function finished() {
    return conceded || !state.pattern.includes('_') || state.missed.length === gameRules.limit;
  }
  function submit(letter, source) {
    if (finished()) return false;
    const next = gameRules.guess(secret, state, letter);
    if (next === state) return false;
    turns.push({letter, source, hit: next.pattern !== state.pattern, pattern: next.pattern});
    state = next;
    return true;
  }
  return {
    get state() { return state; },
    get answer() { return finished() ? secret : null; },
    get won() { return !state.pattern.includes('_'); },
    concede() { if (!finished()) conceded = true; },
    restart: () => round(secret, free),
    free, turns, submit, finished
  };
}

// One entry per UTC day. A fixed stride visits the entire play pool.
function dailyWord(now = Date.now()) {
  return ROUNDS[(Math.floor(now / 86400000) * (ROUNDS.length - 1)) % ROUNDS.length];
}

// The two referees share a puzzle. Only the opponent's own public clues
// reach the agent. The clock advances only during visible play.
function duel(player, solver) {
  const rival = player.restart();
  const interval = 4000;
  let remaining = interval;
  function tick(ms) {
    if (!player.turns.length || player.finished() || rival.finished()) return false;
    remaining -= ms;
    let moved = false;
    while (remaining <= 0 && !rival.finished()) {
      const {pattern, missed} = rival.state;
      const choice = solver.analyze(pattern, missed, 'tactical').options[0];
      rival.submit(choice.letter, 'Rival');
      remaining += interval;
      moved = true;
    }
    if (rival.won) player.concede();
    return moved;
  }
  return {
    tick, rival,
    get remaining() { return Math.max(0, remaining); },
    get progress() { return Math.max(0, remaining / interval); }
  };
}

function points(game) {
  let combo = 0, score = 0;
  for (const turn of game.turns) {
    combo = turn.hit ? combo+1 : 0;
    score += 10 * Math.min(5, combo);
  }
  if (game.won) score += 25 * (gameRules.limit - game.state.missed.length);
  return {score, combo: Math.min(5, combo)};
}

if (typeof module !== 'undefined') module.exports = {ROUNDS, round, dailyWord, duel, points};
