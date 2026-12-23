const test = require('node:test');
const assert = require('node:assert/strict');
const Solver = require('../docs/solver');
const {ROUNDS, round} = require('../docs/game');
const words = require('../docs/words');
const {play, split} = require('../benchmark');
const results = require('../docs/results');

const solver = Solver.create(words);

test('spaces, dashes and question marks are normalized without doubling misses', () => {
  assert.deepEqual(Solver.clues(' - e ? T _ ', 'a, S, a'), {pattern:'_e_t_', missed:'as'});
});

test('conflicting or invalid clues fail before the index lookup', () => {
  for (const args of [['_'], ['p_z', 'p'], ['word!'], ['___', '0'], ['___', 'abcdefg']]) {
    assert.throws(() => solver.analyze(...args));
  }
  assert.throws(() => solver.analyze('___', '', 'other'));
});

test('matching requires every copy of every revealed letter', () => {
  const tiny = Solver.create(['letter', 'better', 'sitter', 'butter', 'setter']);
  assert.equal(tiny.analyze('_e__e_').count, 3);
  assert.equal(tiny.analyze('_e__e_', 's').count, 2);
  assert.equal(tiny.analyze('____e_').count, 2);
  assert.equal(tiny.analyze('__t___').count, 0);
});

test('bitsets include the high bit and the final partial block', () => {
  for (const count of [31, 32, 33, 63, 64, 65, 130]) {
    const sample = words.filter(w => w.length === 8 && !w.includes('q')).slice(0,count);
    const index = Solver.create(sample);
    assert.equal(index.analyze('________','q').count, count);
  }
});

test('index agrees with a direct scan for every starter word', () => {
  for (const word of ROUNDS) {
    const hits = new Set(word.slice(0,2));
    const miss = [...Solver.alphabet].find(ch => !word.includes(ch));
    const reveal = w => [...w].map(c => hits.has(c) ? c : '_').join('');
    const pattern = reveal(word);
    const matches = words.filter(w => w.length === word.length && !w.includes(miss) && reveal(w) === pattern);
    const result = solver.analyze(pattern, miss);
    assert.equal(result.count, matches.length, word);
    for (const option of result.options) {
      assert.equal(option.hits, matches.filter(w => w.includes(option.letter)).length);
      assert.ok(!hits.has(option.letter) && miss !== option.letter);
    }
  }
});

test('information gain counts positional outcomes including absence', () => {
  const tiny = Solver.create(['abb','bab','bba','bbb']);
  const a = tiny.analyze('___').options.find(o => o.letter === 'a');
  assert.deepEqual(a, {letter:'a', hits:3, chance:.75, outcomes:4, bits:2});
  assert.equal(tiny.analyze('___','','frequency').options[0].letter, 'b');
});

test('opening clue illustrates different objectives', () => {
  const gain = solver.analyze('__i____');
  const frequency = solver.analyze('__i____','','frequency');
  assert.equal(gain.count, 100);
  assert.equal(gain.options[0].letter, 't');
  assert.equal(gain.options[0].outcomes, 12);
  assert.equal(frequency.options[0].letter, 'e');
  assert.equal(frequency.options[0].hits, 77);
});

test('dictionary duplicates do not overweight letters and ties are alphabetical', () => {
  const tiny = Solver.create(['axe','axe','box']);
  const options = tiny.analyze('___').options;
  // X splits the words by position and is a guaranteed hit. The rest tie.
  assert.deepEqual(options.map(o => o.letter), ['x','a','b','e','o']);
  assert.deepEqual(options.map(o => o.chance), [1,0.5,0.5,0.5,0.5]);
});

test('empty candidate set uses context only and omits used letters', () => {
  const a = solver.analyze('__lloo_','xz');
  const b = solver.analyze('__lloo_','xz','frequency');
  assert.equal(a.mode, 'fallback');
  assert.deepEqual(a.options, b.options);
  for (const option of a.options) {
    assert.ok(!'loxz'.includes(option.letter));
    assert.ok(option.chance >= 0 && option.chance <= 1);
    assert.equal(option.bits, null);
  }
  assert.equal(solver.analyze('_'.repeat(12)).mode, 'fallback');
});

test('the referee reveals repeated letters and rejects invalid or repeated moves', () => {
  const game = round('balloon');
  assert.equal(game.answer, null);
  assert.ok(game.submit('l'));
  assert.equal(game.state.pattern,'__ll___');
  for (const letter of ['l','0','aa']) assert.equal(game.submit(letter),false);
  assert.ok(game.submit('x'));
  assert.equal(game.submit('x'), false);
  assert.equal(game.turns.length,2);
  assert.equal(game.state.missed,'x');
  assert.equal(game.restart().turns.length,0);
});

test('the sixth miss ends the game, even if the answer is then guessed', () => {
  const game = round('abc');
  for (const ch of 'defghi') game.submit(ch);
  assert.equal(game.answer,'abc');
  assert.ok(!game.won);
  assert.equal(game.submit('a'),false);
  assert.deepEqual(solver.analyze('___','defghi').options, []);
});

test('a win stops further moves and restarting restores the free clue', () => {
  const game = round('cricket','i');
  for (const ch of 'crket') game.submit(ch);
  assert.ok(game.won);
  assert.equal(game.answer, 'cricket');
  assert.equal(game.submit('a'),false);
  assert.deepEqual(game.restart().state,{pattern:'__i____',missed:''});
  assert.deepEqual(solver.analyze('cricket').options, []);
});

test('play pool is fully covered and automatic guesses always terminate', () => {
  for (const word of ROUNDS) {
    assert.ok(words.includes(word));
    for (const strategy of ['frequency','entropy','neural','tactical']) {
      const outcome = play(word, solver, strategy);
      assert.ok(!outcome.fallback && outcome.guesses <= 26);
    }
  }
});

test('benchmark split is repeatable and holds out entire words', () => {
  const {train, test: targets} = split(words);
  assert.deepEqual(split([...words].reverse()).test, targets);
  assert.equal(new Set([...train, ...targets]).size, words.length);
  assert.equal(train.length + targets.length, words.length);
  assert.equal(targets.length, 1553);
  assert.equal(results.test, targets.length);
  assert.equal(results.train, train.length);
});

test('all four strategies report every target in both conditions', () => {
  for (const condition of ['included','withheld']) {
    assert.equal(Object.keys(results[condition]).length,4);
    for (const rows of Object.values(results[condition])) {
      assert.equal(rows.all.games,results.test);
      const lengths = Object.keys(rows).filter(key => key !== 'all');
      for (const metric of ['wins','games','guesses','misses','fallback']) {
        const sum = lengths.reduce((a,k) => a + rows[k][metric],0);
        assert.equal(sum,rows.all[metric]);
      }
      if (condition === 'included') assert.equal(rows.all.fallback,0);
    }
  }
});
