// The trained model is the same for both benchmark conditions. It never sees
// the held-out words, an answer, a round object or a player's private state.
const Strategy = (() => {
  const model = typeof module === "undefined" ? NETWORK : require("./network");
  const [first, middle, last] = model.layers;
  const id = ch => ch.charCodeAt(0) - 97;
  function layer(x, parameters, relu) {
    const y = new Float64Array(parameters.bias);
    const w = parameters.weights;
    for (let i=0,k=0; i<y.length; i++) {
      let value = y[i];
      for (let j=0; j<x.length; j++) value += w[k++] * x[j];
      y[i] = relu ? Math.max(0,value) : value;
    }
    return y;
  }
  function logits(pattern, pos, used) {
    // Each slot has a single nonzero input, so add only active columns.
    const active = [];
    for (let offset=-4;offset<=4;offset++) {
      if (!offset) continue;
      const ch = pattern[pos+offset];
      active.push(active.length*28 + (ch === undefined ? 27 : ch === '_' ? 26 : id(ch)));
    }
    for (const ch of used) active.push(224 + id(ch));
    const h = new Float64Array(first.bias);
    for (let i=0;i<h.length;i++) {
      for (const k of active) h[i] += first.weights[250*i+k];
      h[i] = Math.max(0,h[i]);
    }
    return layer(layer(h,middle,true),last,false);
  }
  function predict(pattern, used, available) {
    const absent = new Float64Array(26).fill(1);
    const ids = available.map(id);
    for (let pos=0;pos<pattern.length;pos++) {
      if (pattern[pos] !== '_') continue;
      const values = logits(pattern,pos,used);
      let mass = 0;
      for (const i of ids) mass += values[i] = Math.exp(values[i]);
      for (const i of ids) absent[i] *= 1 - values[i]/mass;
    }
    return available.map(letter => ({letter, chance:1-absent[id(letter)], bits:null, hits:null, outcomes:null}));
  }

  // At most ten uniformly likely candidates. A branch costs a life only when
  // its reveal mask is zero. A singleton can be solved with no more misses.
  // Known letters never split a branch again, so (subset,lives) is sufficient.
  function endgame(entries, options, lives) {
    const memo = new Map();
    const full = (1<<entries.length)-1;
    const partitions = options.map(option => {
      const groups = new Map();
      entries.forEach((entry,i)=>{
        const mask = entry.bits[id(option.letter)];
        groups.set(mask,(groups.get(mask)||0) | (1<<i));
      });
      return [...groups];
    });
    function countWins(subset, left) {
      if (!left) return 0;
      if (!(subset & (subset-1))) return 1;
      const key = subset*8+left;
      if (memo.has(key)) return memo.get(key);
      let best = 0;
      for (const groups of partitions) {
        // Ignore letters which reveal the same mask for every possible answer.
        if (groups.some(([,bits]) => (bits & subset) === subset)) continue;
        best = Math.max(best, value(groups,subset,left));
      }
      memo.set(key,best);
      return best;
    }
    function value(groups, subset, left) {
      let total = 0;
      for (const [mask, bits] of groups) {
        const branch = bits & subset;
        if (branch) total += countWins(branch, left - Number(!mask));
      }
      return total;
    }
    options.forEach((o,i)=>{o.survivors=value(partitions[i],full,lives);});
  }
  function order(options, entries, lives) {
    if (entries.length<=10) endgame(entries,options,lives);
    // The information bonus shrinks as the miss budget runs out.
    const bonus = 0.19 * (lives-1)/5;
    const utility = o => o.chance + bonus*o.bits;
    options.sort((a,b) => (b.survivors||0)-(a.survivors||0) ||
      utility(b)-utility(a) || id(a.letter)-id(b.letter));
  }
  return {predict, logits, order};
})();
if (typeof module !== "undefined") module.exports = Strategy;
