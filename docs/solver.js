// Shared browser and Node solver. Its only inputs during a round are public clues.
const Solver = (() => {
  const agent = typeof module === 'undefined' ? Strategy : require('./strategy');
  const alphabet = 'abcdefghijklmnopqrstuvwxyz';
  const limit = 6;
  const code = c => c.charCodeAt(0) - 97;

  function clues(pattern, missed = '') {
    const visible = pattern.toLowerCase().replace(/\s/g, '').replace(/[-?]/g, '_');
    const wrong = missed.toLowerCase().replace(/[\s,]/g, '');
    if (!/^[a-z_]{3,12}$/.test(visible)) throw Error('Use 3–12 letters and underscores for gaps.');
    if (!/^[a-z]*$/.test(wrong)) throw Error('Misses must be letters A–Z.');
    const misses = [...new Set(wrong)].join('');
    if (misses.length > limit) throw Error('Use at most six different misses.');
    if ([...misses].some(c => visible.includes(c))) throw Error('A visible letter cannot also be a miss.');
    return {pattern: visible, missed: misses};
  }

  // Bit i is set exactly when position i contains this letter. An absent letter
  // has mask zero. A match must reveal *all* occurrences, including repeats.
  function masks(word) {
    const bits = new Uint16Array(26);
    for (let i = 0; i < word.length; i++) {
      if (word[i] !== '_') bits[code(word[i])] |= 1 << i;
    }
    return bits;
  }

  function indexWords(words) {
    const byLength = new Map();
    for (const word of words) {
      if (!/^[a-z]{3,12}$/.test(word)) throw Error('Invalid dictionary entry: ' + word);
      if (!byLength.has(word.length)) byLength.set(word.length, []);
      byLength.get(word.length).push({word, bits: masks(word)});
    }
    const index = new Map();
    for (const [length, entries] of byLength) {
      const blocks = Math.ceil(entries.length / 32);
      const tables = Array.from({length: 26}, () => new Map());
      entries.forEach(({bits}, id) => {
        for (let c = 0; c < 26; c++) {
          const table = tables[c];
          if (!table.has(bits[c])) table.set(bits[c], new Uint32Array(blocks));
          table.get(bits[c])[id >>> 5] |= 1 << (id & 31);
        }
      });
      index.set(length, {entries, blocks, tables});
    }
    return index;
  }

  function candidates(bucket, pattern, guessed) {
    if (!bucket) return [];
    if (!guessed.size) return bucket.entries;
    const visible = masks(pattern);
    const active = new Uint32Array(bucket.blocks).fill(0xffffffff);
    for (const ch of guessed) {
      const c = code(ch);
      const filter = bucket.tables[c].get(visible[c]);
      if (!filter) return [];
      for (let i = 0; i < active.length; i++) active[i] &= filter[i];
    }
    const found = [];
    for (let i = 0; i < active.length; i++) {
      for (let block = active[i]; block; block &= block - 1) {
        const bit = 31 - Math.clz32(block & -block);
        found.push(bucket.entries[32 * i + bit]);
      }
    }
    return found;
  }

  function measure(entries, letter) {
    const counts = new Map();
    const c = code(letter);
    for (const entry of entries) {
      const mask = entry.bits[c];
      counts.set(mask, (counts.get(mask) || 0) + 1);
    }
    let bits = 0;
    for (const count of counts.values()) {
      const p = count / entries.length;
      bits -= p * Math.log2(p);
    }
    const hits = entries.length - (counts.get(0) || 0);
    return {letter, hits, chance: hits / entries.length, bits, outcomes: counts.size};
  }

  // When no word fits, estimate each blank from its visible neighbors.
  // Train only on the supplied vocabulary, including start and end boundaries.
  function contexts(words) {
    const counts = new Map();
    for (const word of words) {
      const s = '^' + word + '$';
      for (let i = 1; i <= word.length; i++) {
        const left = s[i - 1], right = s[i + 1];
        for (const key of ['__', left + '_', '_' + right, left + right]) {
          if (!counts.has(key)) counts.set(key, new Uint32Array(26));
          counts.get(key)[code(s[i])]++;
        }
      }
    }
    return counts;
  }

  function fallback(pattern, remaining, counts) {
    const s = '^' + pattern + '$';
    const miss = new Float64Array(26).fill(1);
    for (let i = 1; i < s.length - 1; i++) {
      if (s[i] !== '_') continue;
      const key = s[i-1] + s[i+1];
      const global = counts.get('__');
      const near = counts.get(key);
      const weights = remaining.map(ch => {
        const c = code(ch);
        return (near?.[c] || 0) + (global[c] + 1) * 0.001;
      });
      const total = weights.reduce((a, b) => a + b, 0);
      remaining.forEach((ch, j) => { miss[code(ch)] *= 1 - weights[j] / total; });
    }
    return remaining.map(letter => ({
      letter, chance: 1 - miss[code(letter)], hits: null, bits: null, outcomes: null
    }));
  }

  function rank(a, b, strategy) {
    if (strategy === 'entropy' && Math.abs(a.bits - b.bits) > 1e-10) return b.bits - a.bits;
    return b.chance - a.chance || code(a.letter) - code(b.letter);
  }

  function create(vocabulary) {
    const words = [...new Set(vocabulary)];
    if (!words.length) throw Error('A dictionary is required.');
    const index = indexWords(words);
    const counts = contexts(words);
    function analyze(pattern, missed = '', strategy = 'entropy') {
      if (!['frequency', 'entropy', 'tactical','neural'].includes(strategy)) throw Error('Unknown strategy.');
      const state = clues(pattern, missed);
      const used = new Set(state.pattern.replace(/_/g, '') + state.missed);
      const matches = candidates(index.get(state.pattern.length), state.pattern, used);
      const available = [...alphabet].filter(c => !used.has(c));
      const done = !state.pattern.includes('_') || state.missed.length >= limit;
      let options = [];
      const useNetwork = strategy === 'neural' || (!matches.length && strategy === 'tactical');
      if (!done && useNetwork) {
        options = agent.predict(state.pattern, used, available);
        options.sort((a,b) => rank(a,b,'frequency'));
      } else if (!done) {
        options = matches.length
          ? available.map(c => measure(matches, c)).filter(option => option.hits)
          : fallback(state.pattern, available, counts);
        if (strategy === 'tactical') agent.order(options, matches, limit-state.missed.length);
        else options.sort((a, b) => rank(a, b, strategy));
      }
      return {count: matches.length, options, mode:useNetwork ? 'neural' : matches.length ? 'exact' : 'fallback'};
    }
    return {analyze};
  }

  // The referee alone has the secret. It reveals every matching position.
  function guess(secret, state, letter) {
    if (!/^[a-z]$/.test(letter) || !state.pattern.includes('_') ||
        state.missed.length >= limit || (state.pattern + state.missed).includes(letter)) return state;
    if (!secret.includes(letter)) return {...state, missed: state.missed + letter};
    const pattern = [...state.pattern].map((c, i) => secret[i] === letter ? letter : c).join('');
    return {...state, pattern};
  }

  return {create, guess, clues, limit, alphabet};
})();
if (typeof module !== 'undefined') module.exports = Solver;
