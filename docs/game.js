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
  function finished() {
    return !state.pattern.includes('_') || state.missed.length === gameRules.limit;
  }
  function submit(letter, source) {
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
    restart: () => round(secret, free),
    free, turns, submit, finished
  };
}

if (typeof module !== 'undefined') module.exports = {ROUNDS, round};
