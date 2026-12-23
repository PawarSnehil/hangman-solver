'use strict';
const $ = id => document.getElementById(id);
const solver = Solver.create(WORDS);
const upper = text => text.toUpperCase();
const pct = n => (100*n).toFixed(1) + '%';
const number = n => n.toLocaleString('en-US');
const paths = {
  day: 'M3 6h18v15H3Zm0 5h18M8 3v5m8-5v5M8 16h.1M13 16h.1',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  land: 'M2 20 10 6l5 9 3-5 5 10ZM3 5h.1',
  edit: 'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4',
  shuffle: 'M3 6h3q3 0 5 4l2 4q2 4 5 4h3m-4-4 4 4-4 4M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-4-4 4 4-4 4',
  external: 'M6 18 18 6M7 6h11v11',
  keyboard: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  pad: 'M7 6h10q3 0 4 7l1 5q-1 4-6-2H8q-5 6-6 2l1-5q1-7 4-7Zm0 4v4m-2-2h4m6 1h.1m2-3h.1',
  grid: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
  bars: 'M4 20V9m8 11V4m8 16v-7',
  spark: 'M10 3Q10 11 2 12q8 1 8 9 1-8 8-9-7-1-8-9Zm9-1v6m-3-3h6m-2 12v4m-2-2h4',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-9 4v-5m0-4v.4',
  play: 'M6 4v16l13-8Z',
  pause: 'M8 5v14m8-14v14',
  undo: 'M4 10a8 8 0 1 1 1 7M4 4v6h6'
};
function icon(key) {
  return `<svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));

let game = round('cricket', 'i');
let lastRandom = '';
let view = 'play', policy = 'tactical', timer = null;
let best = null;
let mode = 'classic', race = null, tickTime = null;
const labels = {tactical:'Tactical', neural:'Neural', entropy:'Entropy', frequency:'Frequency'};
const manualHistory = [];
const placed = new Set();
let manualState = null;

function drawFigure(misses) {
  $('lives').textContent = (6-misses) + '/6 lives';
  $('meter').innerHTML = Array.from({length:6}, (_,i) =>
    '<svg width="18" height="16" viewBox="0 0 11 10" class="'+(i<6-misses?'':'spent')+'"><path fill="currentColor" d="M1 1h3v1h1v1h1V2h1V1h3v1h1v4h-1v1H9v1H8v1H7v1H4V9H3V8H2V7H1V6H0V2h1Z"/></svg>').join('');
  const {score,combo} = points(game);
  $('points').textContent = score.toString().padStart(4,'0');
  $('combo').textContent = combo>1 ? combo+'×' : '';
  $('sky').classList.toggle('saved',game.won);
  $('sky').setAttribute('aria-label', 'Hangman drawing, ' + misses + ' of 6 parts drawn');
  [...$('figure').children].forEach((part,i) => part.classList.toggle('drawn', i < misses));
}

function renderAdvice(state) {
  best = null;
  $('ranking').innerHTML = '';
  if (!state || !state.pattern.includes('_') || state.missed.length >= Solver.limit) {
    const finished = state && !state.pattern.includes('_');
    $('suggestion').innerHTML = '<div class="closed">' + icon(finished ? 'spark' : 'info') +
      '<h3>' + (!state ? 'Check your clues' : finished ? 'Word complete' : 'No guesses left') + '</h3><p>' +
      (view === 'play' ? 'Start a new word to try another round.' : 'Change your clues to keep exploring.') + '</p></div>';
    if (view === 'play') {
      const hits = game.turns.filter(turn => turn.hit).length;
      const misses = game.turns.length - hits;
      $('ranking').innerHTML = '<h3>Round summary</h3>' +
        [['Letters guessed',game.turns.length],['Hits',hits],['Misses',misses],
         ['Misses left',Solver.limit-misses]].map(([label,value]) =>
          '<div class="summary"><span>'+label+'</span><b>'+value+'</b></div>').join('');
    }
    return;
  }
  const report = solver.analyze(state.pattern, state.missed, policy);
  best = report.options[0];
  const exact = report.mode === 'exact';
  const letter = upper(best.letter);
  const matches = number(report.count) + (report.count === 1 ? ' matching word' : ' matching words');
  let description;
  if (report.mode === 'neural') {
    description = policy === 'tactical' ? 'No word fits. Using the network to predict the gaps.' :
      'The network uses eight nearby positions and all previous guesses.';
  } else if (!exact) description = 'No word fits. Estimating from neighboring letters.';
  else if (best.survivors !== undefined)
    description = `Optimal follow-up can solve ${best.survivors} of ${report.count} candidates.`;
  else if (policy === 'entropy') description = `${letter} produces ${best.outcomes} outcomes with ${best.bits.toFixed(2)} bits of information on average.`;
  else description = `${letter} appears in ${number(best.hits)} of ${matches}.`;
  const tag = exact ? matches : report.mode === 'neural' ? 'Neural estimate' : 'Context estimate';
  $('suggestion').innerHTML = `<div class="pick"><strong>${letter}</strong><div><b>Try ${letter} next</b>
    <span>${tag}</span></div></div><p>${description}</p>`;
  const options = report.options.slice(0,view === 'play' ? 3 : 5);
  $('ranking').innerHTML = `<div class="rank-labels"><span>Letter</span><span>${exact ? 'Hit rate' : 'Estimated hit rate'}</span><span>Bits</span></div>` +
    options.map(o => `<div class="rank"><b>${upper(o.letter)}</b>
      <div class="bar"><span style="width:${o.chance*100}%"></span></div>
      <span>${pct(o.chance)}</span><span>${exact ? o.bits.toFixed(2) : '—'}</span></div>`).join('');
}

const keys = {};
for (const line of ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']) {
  const row = document.createElement('div');
  for (const ch of line) {
    const key = document.createElement('button');
    key.textContent = upper(ch);
    key.addEventListener('click', () => play(ch, 'You'));
    keys[ch] = key;
    row.append(key);
  }
  $('keyboard').append(row);
}

function drawOpponent() {
  best = null;
  const rival = race?.rival;
  const known = rival?.state.pattern.replace(/_/g,'').length;
  const length = game.state.pattern.length;
  const summary = rival
    ? [['Rival progress',known+' / '+length],['Rival lives',6-rival.state.missed.length],['Rival guesses',rival.turns.length]]
    : [['Revealed',game.state.pattern.replace(/_/g,'').length+' / '+length],['Guesses',game.turns.length],['Misses',game.state.missed.length+' / 6']];
  $('suggestion').innerHTML = rival ?
    '<h3>Beat the tactical solver</h3><p>Both of you have the same word. Your first guess starts the duel. Your rival guesses every four seconds.</p>' :
    '<h3>One word for everyone</h3><p>Play without suggestions. A new word arrives at midnight UTC. You can replay this puzzle for practice.</p>';
  $('ranking').innerHTML = summary.map(([label,value]) =>
    '<div class="summary"><span>'+label+'</span><b>'+value+'</b></div>').join('');
}

function drawClock() {
  if (!race || game.finished()) return;
  const rival = race.rival;
  const found = rival.state.pattern.replace(/_/g,'').length;
  $('clock').style.width = (race.progress*100)+'%';
  $('raceStatus').textContent = rival.finished() ? 'Rival out of lives' :
    !game.turns.length ? 'First guess starts duel' :
    `Rival ${found}/${rival.state.pattern.length} · ${(race.remaining/1000).toFixed(1)}s`;
}

function advanceClock() {
  const now = performance.now();
  const paused = !race || race.rival.finished() || view !== 'play' || document.hidden ||
    document.querySelector('dialog[open]') || game.finished() || !game.turns.length;
  const elapsed = paused || tickTime === null ? 0 : now-tickTime;
  tickTime = paused ? null : now;
  if (elapsed > 0 && race.tick(elapsed)) drawGame();
  else if (elapsed > 0 && !race.rival.finished()) drawClock();
}
setInterval(advanceClock,100);

function drawGame() {
  const advice = mode === 'classic';
  $('sideTitle').textContent = advice ? 'Solver' : race ? 'Quick Draw' : 'Daily puzzle';
  $('strategies').hidden = !advice || game.finished();
  $('custom').hidden = !advice;
  $('new').hidden = mode === 'daily';
  $('again').textContent = mode === 'daily' ? 'Replay daily' : race ? 'Rematch' : 'Play again';
  $('race').hidden = !race || game.finished();
  drawClock();
  const {pattern, missed} = game.state;
  const left = Solver.limit - missed.length;
  const end = game.finished();
  $('starter').hidden = !game.free || end;
  $('starter').textContent = 'Free clue · ' + upper(game.free);
  drawFigure(missed.length);
  $('tiles').style.setProperty('--n',pattern.length);
  $('tiles').innerHTML = [...pattern].map(c =>
    c === '_' ? '<span class="gap"></span>' : '<span>' + upper(c) + '</span>').join('');
  $('tiles').setAttribute('aria-label', [...pattern].map(c => c === '_' ? 'blank' : upper(c)).join(' '));
  $('ending').hidden = !end;
  if (end) {
    $('result').textContent = game.won ? (race ? 'Duel won!' : 'Word solved!') : race?.rival.won ? 'Rival solved it first' : 'Out of lives';
    $('answer').textContent = 'The word was ' + upper(game.answer) + ' · ' + game.turns.length + (game.turns.length === 1 ? ' guess' : ' guesses');
  }
  for (const [letter, key] of Object.entries(keys)) {
    key.className = pattern.includes(letter) ? 'hit' : missed.includes(letter) ? 'miss' : '';
    key.disabled = end || !!key.className || !!timer;
    key.setAttribute('aria-label', upper(letter) + (key.className ? ' · ' + key.className : ''));
  }
  const last = game.turns[game.turns.length-1];
  $('feedback').className = last && !last.hit ? 'bad' : '';
  $('feedback').hidden = end;
  $('feedback').textContent = end ? (game.won ? 'Solved' : 'Round over') + ' in ' + game.turns.length + (game.turns.length === 1 ? ' guess · ' : ' guesses · ') + upper(game.answer)
    : last ? upper(last.letter) + (last.hit ? ' is in the word!' : ' missed. ' + left + (left === 1 ? ' miss left.' : ' misses left.'))
    : pattern.length + ' letters · ' + left + ' misses allowed';
  if (advice) renderAdvice(game.state);
  else drawOpponent();
  $('guess').textContent = best ? 'Guess ' + upper(best.letter) : 'Guess';
  $('keyboard').hidden = end;
  $('controls').hidden = end || !advice;
  document.querySelector('.help').hidden = end;
  $('guess').disabled = end || !!timer;
  $('auto').disabled = end;
  $('auto').innerHTML = timer ? icon('pause') + 'Pause' : icon('play') + 'Auto-play';
  $('log').innerHTML = game.turns.length ? [...game.turns].reverse().map((turn,i) =>
    `<div class="turn"><span>${game.turns.length-i}</span><b>${upper(turn.letter)}</b>
    <span class="${turn.hit ? 'good' : 'bad'}">${turn.hit ? 'Hit' : 'Miss'}</span>
    <code>${upper(turn.pattern)}</code><span>${turn.source}</span></div>`).join('') :
    '<p>Your guesses and the clues they reveal will appear here.</p>';
}

function stop() {
  clearInterval(timer);
  timer = null;
}
function play(letter, source) {
  if (race) advanceClock();
  if (!game.submit(letter, source)) return;
  if (race && game.turns.length === 1) tickTime = performance.now();
  Arcade.shoot(game.turns[game.turns.length-1],game.won);
  if (game.finished()) stop();
  drawGame();
}
function start(next) {
  stop();
  $('shots').replaceChildren();
  game = next;
  race = mode === 'duel' ? duel(game,solver) : null;
  tickTime = null;
  drawGame();
}
$('arena').onchange = () => {
  document.body.dataset.arena = $('arena').value;
  document.title = 'Hangman Solver · ' + $('arena').selectedOptions[0].textContent;
  $('arena').blur();
};
document.querySelectorAll('[data-mode]').forEach(btn => btn.onclick = () => {
  if (mode === btn.dataset.mode) return;
  mode = btn.dataset.mode;
  selectButtons('[data-mode]','mode',mode);
  newGame();
});
function newGame() {
  if (mode === 'daily') return start(round(dailyWord()));
  const pool = ROUNDS.filter(w => w !== game.answer && w !== lastRandom);
  lastRandom = pool[Math.floor(Math.random() * pool.length)];
  start(round(lastRandom));
}
$('new').onclick = $('again').onclick = newGame;
$('restart').onclick = () => start(game.restart());
$('guess').onclick = () => { if (best) play(best.letter,'Suggestion'); };
$('auto').onclick = () => {
  if (timer) stop();
  else timer = setInterval(() => { if (best) play(best.letter, 'Solver'); }, 1000);
  drawGame();
};
document.addEventListener('keydown', event => {
  if (view !== 'play' || timer || event.target.tagName === 'SELECT' || event.ctrlKey || event.metaKey || event.altKey ||
      event.repeat || document.querySelector('dialog[open]')) return;
  if (/^[a-z]$/i.test(event.key)) play(event.key.toLowerCase(),'You');
});
function openDialog(id) {
  tickTime = null;
  stop();
  if (view === 'play') drawGame();
  $(id).showModal();
}
$('custom').onclick = () => openDialog('wordDialog');
$('explain').onclick = () => openDialog('guide');
document.querySelectorAll('[data-close]').forEach(el => el.onclick = () => el.closest('dialog').close());
$('wordDialog').onclose = () => { $('secret').value = ''; };
$('wordForm').onsubmit = event => {
  event.preventDefault();
  const word = $('secret').value.toLowerCase();
  $('secret').value = '';
  $('wordDialog').close();
  start(round(word));
};

function drawPlacement() {
  const box = $('placeBox');
  box.hidden = !best || !manualState;
  if (box.hidden) return;
  const {pattern} = manualState;
  const letter = upper(best.letter);
  $('slots').style.setProperty('--n',pattern.length);
  $('slots').innerHTML = [...pattern].map((ch,i) => ch !== '_' ?
    '<span>'+upper(ch)+'</span>' :
    `<button data-index="${i}" aria-label="Position ${i+1}" aria-pressed="${placed.has(i)}">${placed.has(i) ? letter : '_'}</button>`
  ).join('');
  $('instructions').textContent = 'Select every position where ' + letter + ' appeared, then apply. If there were none, mark a miss.';
  $('apply').disabled = !placed.size;
  $('absent').disabled = !!placed.size;
  $('absent').textContent = letter + ' missed';
}

function refreshPattern() {
  placed.clear();
  $('error').textContent = '';
  try {
    manualState = Solver.clues($('mask').value, $('wrong').value);
  } catch (error) {
    manualState = null;
    $('error').textContent = error.message;
  }
  renderAdvice(manualState);
  drawPlacement();
  $('undo').disabled = !manualHistory.length;
}
function setClues(state) {
  $('mask').value = upper(state.pattern);
  $('wrong').value = upper([...state.missed].join(', '));
  refreshPattern();
}
$('mask').oninput = $('wrong').oninput = () => { manualHistory.length = 0; refreshPattern(); };
$('slots').onclick = event => {
  const key = event.target.closest('button');
  if (!key) return;
  const i = +key.dataset.index;
  if (placed.has(i)) placed.delete(i);
  else placed.add(i);
  key.setAttribute('aria-pressed',placed.has(i));
  key.textContent = placed.has(i) ? upper(best.letter) : '_';
  $('apply').disabled = !placed.size;
  $('absent').disabled = !!placed.size;
};
$('apply').onclick = () => {
  manualHistory.push(manualState);
  const pattern = [...manualState.pattern].map((c,i) => placed.has(i) ? best.letter : c).join('');
  setClues({...manualState, pattern});
};
$('absent').onclick = () => {
  manualHistory.push(manualState);
  setClues({...manualState, missed: manualState.missed + best.letter});
};
$('undo').onclick = () => { if (manualHistory.length) setClues(manualHistory.pop()); };
$('example').onclick = () => { manualHistory.length = 0; setClues(Solver.clues('__tt__','as')); };

function selectButtons(selector, property, value) {
  document.querySelectorAll(selector).forEach(btn =>
    btn.setAttribute('aria-pressed',btn.dataset[property] === value));
}
document.querySelectorAll('[data-policy]').forEach(btn => btn.onclick = () => {
  policy = btn.dataset.policy;
  selectButtons('[data-policy]','policy',policy);
  if (view === 'play') drawGame();
  else refreshPattern();
});

function showScores(run) {
  selectButtons('[data-run]','run',run);
  const rates = RESULTS[run];
  $('scores').innerHTML = Object.keys(labels).map(key => {
    const r = rates[key].all;
    return `<div class="card score ${key}"><h2>${labels[key]}</h2>
      <strong>${pct(r.wins/r.games)}</strong><span>win rate</span>
      <p>${number(r.wins)} wins · ${(r.misses/r.games).toFixed(2)} average misses</p></div>`;
  }).join('');
  $('testDesc').textContent = run === 'included' ?
    'Each answer is in the full dictionary of ' + number(RESULTS.size) + ' words.' :
    'The solver uses ' + number(RESULTS.train) + ' words. All test words are excluded from both the index and the context model.';
  const lengths = Object.keys(rates.frequency).filter(k => k !== 'all');
  $('lengths').innerHTML = lengths.map(len => {
    const stats = Object.keys(labels).map(key => {
      const r = rates[key][len];
      return `<div class="rate ${key}"><span>${labels[key]}</span><div><span style="width:${pct(r.wins/r.games)}"></span></div><b>${pct(r.wins/r.games)}</b></div>`;
    }).join('');
    return `<div class="length"><div><b>${len} letters</b><small>${rates.frequency[len].games} games</small></div><div>${stats}</div></div>`;
  }).join('');
  $('finding').textContent = run === 'included' ?
    'Tactical won 12 more games than frequency. Neural ignores dictionary matches, so adding the test words does not affect its score.' :
    'Neural won 48 more games than tactical. A plausible dictionary match can lead the tactical solver astray before it switches to neural predictions.';
}
document.querySelectorAll('[data-run]').forEach(btn => btn.onclick = () => showScores(btn.dataset.run));

const pages = {
  play:['Play Hangman','Solve the word before the sixth miss completes the figure.'],
  pattern:['Pattern solver','Get a suggestion for a word you’re solving elsewhere.'],
  benchmarks:['Strategy benchmarks','Four strategies, ' + number(RESULTS.test) + ' test words and six misses per game.']
};
function navigate() {
  tickTime = null;
  stop();
  const hash = location.hash.slice(1);
  view = Object.prototype.hasOwnProperty.call(pages, hash) ? hash : 'play';
  document.body.dataset.view = view;
  $('strategies').hidden = false;
  $('sideTitle').textContent = 'Solver';
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === '#' + view) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  $('heading').textContent = pages[view][0];
  $('intro').textContent = pages[view][1];
  $('workbench').hidden = view === 'benchmarks';
  $('evaluation').hidden = view !== 'benchmarks';
  $('manual').hidden = view !== 'pattern';
  for (const id of ['board','controls','history','roundActions']) $(id).hidden = view !== 'play';
  if (view === 'play') drawGame();
  if (view === 'pattern') refreshPattern();
  if (view === 'benchmarks') showScores('included');
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',navigate);
// Keep the controls next to the game on phones, including in keyboard tab order.
const stacked = matchMedia('(max-width: 815px)');
function placeControls() {
  const anchor = stacked.matches ? $('keyboard') : $('ranking');
  anchor.after($('controls'));
}
stacked.addEventListener('change', placeControls);
placeControls();
document.addEventListener('visibilitychange', () => {
  tickTime = null;
  if (document.hidden && timer) { stop(); drawGame(); }
});
navigate();
