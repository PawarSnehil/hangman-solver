const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {round, duel, dailyWord, points, ROUNDS} = require('../docs/game');
const Solver = require('../docs/solver');
const learned = require('../docs/network');
const results = require('../docs/results');
const serve = require('../server');

test('a repeated letter scores once, a miss breaks a combo, lives earn a win bonus', () => {
  const g = round('letter');
  for (const letter of 'leet') g.submit(letter);
  assert.deepEqual(points(g), {score:60, combo:3});
  g.submit('x');
  assert.deepEqual(points(g), {score:60, combo:0});
  g.submit('r');
  assert.deepEqual(points(g), {score:195, combo:1});
});

test('daily board stays fixed until midnight UTC and covers the pool', () => {
  const day = 86400000;
  const start = Date.UTC(2026,11,31);
  assert.equal(dailyWord(start),dailyWord(start+day-1));
  assert.notEqual(dailyWord(start),dailyWord(start+day));
  assert.equal(new Set(ROUNDS.map((_,i) => dailyWord(start+i*day))).size,ROUNDS.length);
});

test('rival starts on first move, receives its own clues and can end a round', () => {
  const player = round('aaa');
  const calls = [];
  const match = duel(player,{analyze(...args){
    calls.push(args);
    return {options:[{letter:'a'}]};
  }});
  assert.equal(match.tick(30000),false);
  player.submit('z');
  assert.equal(match.tick(3999),false);
  assert.equal(match.remaining,1);
  assert.equal(match.tick(1),true);
  assert.deepEqual(calls,[['___','','tactical']]);
  assert.ok(match.rival.won && player.finished() && !player.won);
  assert.equal(player.answer,'aaa');
  assert.equal(player.submit('a'),false);
  assert.equal(match.tick(5000),false);
});

test('an eliminated rival leaves the player free to finish', () => {
  const g = round('owl');
  const race = duel(g,{analyze:(_,missed) => ({options:[{letter:'abcdef'[missed.length]}]})});
  g.submit('w');
  race.tick(30000);
  assert.equal(race.rival.state.missed,'abcdef');
  assert.equal(g.answer,null);
  g.submit('o');
  g.submit('l');
  assert.ok(g.won);
});

test('tactical search counts winnable words with one, two and three lives', () => {
  const s = Solver.create(['bat','cat','rat']);
  for (let lives=1;lives<=3;lives++) {
    const r = s.analyze('_at','efghi'.slice(0,6-lives),'tactical');
    assert.deepEqual(r.options.map(o=>o.survivors),[lives,lives,lives]);
  }
});

test('a split across positions can guarantee a win with a single life', () => {
  const s = Solver.create(['ant','tan','nta']);
  const r = s.analyze('___','efghi','tactical');
  assert.equal(r.options[0].survivors,3);
  assert.equal(r.options[0].outcomes,3);
  assert.equal(s.analyze('___','efghij','tactical').options.length,0);
});

test('neural estimates ignore dictionary coverage and exclude every used letter', () => {
  const full = Solver.create(['bat','rat','cat']);
  const other = Solver.create(['dog']);
  const expected = full.analyze('_at','bx','neural').options;
  assert.deepEqual(other.analyze('_at','bx','tactical').options,expected);
  assert.ok(expected.length===22 && expected.every(o => !'atbx'.includes(o.letter)));
  assert.ok(Math.abs(expected.reduce((sum,o)=>sum+o.chance,0)-1)<1e-10);
  assert.equal(learned.vocabSize,results.train);
  assert.equal(results.included.neural.all.wins,results.withheld.neural.all.wins);
});

test('local API matches the game and rejects secret fields, invalid clues and excess data', async t => {
  const server = http.createServer(serve);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const url = 'http://127.0.0.1:'+server.address().port+'/api/suggest';
  const post = data => fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const reply = await post({pattern:'__i____'});
  assert.equal(reply.status,200);
  const direct = Solver.create(require('../docs/words')).analyze('__i____','','tactical');
  assert.deepEqual(await reply.json(),direct);
  for (const data of [null,{pattern:'cat',missed:'a'},{pattern:'___',secret:'owl'},{pattern:'___',strategy:'bad'}]) {
    assert.equal((await post(data)).status,400);
  }
  assert.equal((await post({pattern:'_'.repeat(1024)})).status,413);
  assert.equal((await fetch(url)).status,405);
});
