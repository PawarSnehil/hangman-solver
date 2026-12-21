'use strict';
const $ = id => document.getElementById(id);
const solver = Solver.create(WORDS);
const upper = text => text.toUpperCase();
const pct = n => (100*n).toFixed(1) + '%';
const number = n => n.toLocaleString('en-US');
const paths = {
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
let view = 'play', policy = 'entropy', timer = null;
let best = null;
const manualHistory = [];
const placed = new Set();
let manualState = null;

function drawFigure(misses) {
  $('lives').innerHTML = 'Misses <b>' + misses + ' / 6</b>';
  $('meter').innerHTML = Array.from({length:6}, (_,i) =>
    '<span class="' + (i < misses ? 'spent' : '') + '"></span>').join('');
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
  const description = !exact
    ? 'No dictionary matches. Both strategies use nearby letters to estimate the next guess.'
    : policy === 'entropy'
      ? `${letter} gives ${best.outcomes} possible ${best.outcomes === 1 ? 'outcome' : 'outcomes'} and ${best.bits.toFixed(2)} bits of information on average.`
      : `${letter} appears in ${number(best.hits)} of ${number(report.count)} matching ${report.count === 1 ? 'word' : 'words'}. Each word counts once.`;
  $('suggestion').innerHTML = `<div class="pick"><strong>${letter}</strong><div><b>Try ${letter} next</b>
    <span>${exact ? matches : 'Context estimate'}</span></div></div><p>${description}</p>`;
  const options = report.options.slice(0,5);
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

function drawGame() {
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
    $('result').textContent = game.won ? 'Word solved!' : 'Round over';
    $('answer').textContent = 'The word was ' + upper(game.answer) + ' · ' + game.turns.length + (game.turns.length === 1 ? ' guess' : ' guesses');
  }
  for (const [letter, key] of Object.entries(keys)) {
    key.className = pattern.includes(letter) ? 'hit' : missed.includes(letter) ? 'miss' : '';
    key.disabled = end || !!key.className || !!timer;
    key.setAttribute('aria-label', upper(letter) + (key.className ? ' · ' + key.className : ''));
  }
  const last = game.turns.at(-1);
  $('feedback').className = last && !last.hit ? 'bad' : '';
  $('feedback').hidden = end;
  $('feedback').textContent = end ? (game.won ? 'Solved' : 'Round over') + ' in ' + game.turns.length + (game.turns.length === 1 ? ' guess · ' : ' guesses · ') + upper(game.answer)
    : last ? upper(last.letter) + (last.hit ? ' is in the word!' : ' missed. ' + left + (left === 1 ? ' miss left.' : ' misses left.'))
    : pattern.length + ' letters · ' + left + ' misses allowed';
  renderAdvice(game.state);
  $('guess').textContent = best ? 'Guess ' + upper(best.letter) : 'Guess';
  $('keyboard').hidden = end;
  $('controls').hidden = end;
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
  if (!game.submit(letter, source)) return;
  if (game.finished()) stop();
  drawGame();
}
function start(next) {
  stop();
  game = next;
  drawGame();
}
function newGame() {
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
  if (view !== 'play' || timer || event.ctrlKey || event.metaKey || event.altKey ||
      event.repeat || document.querySelector('dialog[open]')) return;
  if (/^[a-z]$/i.test(event.key)) play(event.key.toLowerCase(),'You');
});
function openDialog(id) {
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
  const labels = {frequency:'Frequency', entropy:'Information gain'};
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
      return `<div class="rate ${key}" aria-label="${labels[key]}"><div><span style="width:${pct(r.wins/r.games)}"></span></div><b>${pct(r.wins/r.games)}</b></div>`;
    }).join('');
    return `<div class="length"><div><b>${len} letters</b><small>${rates.frequency[len].games} games</small></div><div>${stats}</div></div>`;
  }).join('');
  $('finding').textContent = run === 'included' ?
    'Frequency wins slightly more games. A letter that reveals more information can still cost a miss.' :
    'Most hidden words eventually leave no exact matches. In those games both strategies fall back to neighboring letters.';
}
document.querySelectorAll('[data-run]').forEach(btn => btn.onclick = () => showScores(btn.dataset.run));

const pages = {
  play:['Play Hangman','Solve the word before the sixth miss completes the figure.'],
  pattern:['Pattern solver','Get a suggestion for a word you’re solving elsewhere.'],
  benchmarks:['Strategy benchmarks','Two strategies, ' + number(RESULTS.test) + ' test words and six misses per game.']
};
function navigate() {
  stop();
  const hash = location.hash.slice(1);
  view = Object.hasOwn(pages, hash) ? hash : 'play';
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
  if (document.hidden && timer) { stop(); drawGame(); }
});
navigate();
