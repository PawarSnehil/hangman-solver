# Hangman Solver

[Play a round](https://pawarsnehil.github.io/hangman-solver/) · [Solve a pattern](https://pawarsnehil.github.io/hangman-solver/#pattern) · [Compare strategies](https://pawarsnehil.github.io/hangman-solver/#benchmarks)

[![High Noon game and solver](preview.png)](https://pawarsnehil.github.io/hangman-solver/)

Would you guess **E** or **T** in `__I____`? The opening board has 100 possible words. E appears in 77 of them. T appears in just 51, but it can produce 12 different results depending on where it lands, including a miss. The solver lets you switch strategies to see why they disagree.

- **Classic** starts in High Noon. Shoot letter targets, build a streak and cut the rope by solving the word. Switch to Neon City without losing progress. Hits award 10 points times the streak (up to 5×), with 25 points per unused life on a win. Sound is optional.
- **Quick Draw** pits you against the tactical solver on the same word. Its first four-second countdown starts on your first guess. It pauses when you leave the board. Each side has its own clues and miss budget. If your rival runs out of lives, you still have to finish the puzzle.
- **Daily** picks the same word for everyone each UTC day. Replays are allowed. Daily and Quick Draw hide solver hints.
- **In Classic**, play with the keyboard, take a suggestion, or let the solver play. Each miss draws one part of the figure. You get six misses. Choose a new word or set your own using 3–12 letters.
- **Pattern solver** follows a game you're playing elsewhere. Try `__TT__` with A and S ruled out. Mark E in positions 2 and 5. That leaves just two of the original 13 candidates.
- **Benchmarks** breaks down wins and misses by word length. Switch to the held-out words to see how much the solver depends on its dictionary.

## Run locally

Open [docs/index.html](docs/index.html) in a browser. The game, word list and typeface are bundled. Custom words stay in the browser. No dependencies, API keys or environment variables are required.

To serve the site over HTTP, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` and open [localhost](http://127.0.0.1:8000/).

### Optional local backend

Run `node server.js` with Node.js 22 or 24 for an independent JSON endpoint at `http://127.0.0.1:8070/api/suggest`. POST the following example with `Content-Type: application/json`.

```json
{"pattern":"__i____","missed":"","strategy":"tactical"}
```

The response lists the match count, scoring mode and ranked options. Only public clues are accepted. GitHub Pages runs the very same solver locally in each visitor’s browser, so playing never needs a server or GPU.

## How the solver works

The game keeps the secret word separate from the [solver](docs/solver.js). The solver sees only the pattern and missed letters.

1. **Filter by position.** Each letter has a bit mask recording every position where it occurs in a word. A guess must match the entire mask. For example, `_E____` rules out LETTER because the second E would also be visible. A miss has mask zero.
2. **Intersect the matches.** Within each word length, the index maps each letter and mask to a bitset of matching word IDs. One bitwise AND checks 32 IDs at once. With N words of that length, G distinct clues and M survivors, filtering takes `O(G × ceil(N / 32) + M)` for a nonempty set of clues. Scoring scans the survivors once per remaining letter.
3. **Pick a letter.** Frequency maximizes the share of candidates containing the letter, counting each word once. Information gain groups candidates by the mask a guess would reveal and maximizes Shannon entropy, `−Σ p log₂ p`. Each candidate has equal weight. Ties favor the higher hit rate, then alphabetical order.
4. **Handle unfamiliar words.** When no word fits, frequency and entropy estimate letters from the visible neighbors of each blank, including word boundaries. A small contribution from overall letter counts smooths sparse contexts. This estimate treats blanks as independent.

### Tactical search and neural predictions

**Tactical** uses hit probability plus a fraction of a guess's information gain. The fraction declines from 0.19 with six lives to zero on the last life. With at most ten candidates, it switches to a memoized search. Each possible reveal splits the remaining candidates into subsets. Only a miss consumes a life. Under equal word weights the best move maximizes the number of answers that can still be solved, with the original heuristic breaking ties. With no exact match, tactical calls the neural model.

**Neural** uses a small masked-letter network even when the dictionary has matches. Each gap has eight surrounding characters and 26 guessed-letter flags. Two hidden layers of 128 and 96 units predict the missing character. The solver masks guessed letters and combines gap probabilities by multiplying the chances of absence. Repeated letters make that independence assumption imperfect. The displayed percentages are estimates.

## What the benchmark shows

[benchmark.js](benchmark.js) draws about 20% of each word length using seed 42. All four strategies play the same 1,553 targets twice, once with all 7,772 words and once with the targets removed from both the index and the context counts. All 12,424 games start with a blank word and allow six misses. Only the opening interactive example gives a free clue.

| Target in dictionary | Strategy | Wins | Win rate | Mean misses |
| --- | --- | ---: | ---: | ---: |
| Yes | Tactical | 1,506 | 97.0% | 1.84 |
| Yes | Neural | 677 | 43.6% | 4.86 |
| Yes | Frequency | 1,494 | 96.2% | 1.87 |
| Yes | Information gain | 1,482 | 95.4% | 1.86 |
| No | Tactical | 629 | 40.5% | 4.97 |
| No | Neural | 677 | 43.6% | 4.86 |
| No | Frequency | 418 | 26.9% | 5.35 |
| No | Information gain | 439 | 28.3% | 5.31 |

Tactical won 12 more games than frequency when every target was present. On held-out words, neural won 48 more games than tactical. A misleading match can waste guesses before tactical switches to neural. The network always uses the same weights trained on the other 6,219 words, so the two neural rows agree. This is one seeded split. A next experiment would mix the signals earlier and repeat the comparison across splits.

### Reproduce the results

From the repository root with Node.js 22 or 24, run

```sh
node --test
node benchmark.js
git diff --exit-code -- docs/results.js
```

The benchmark uses the browser's solver and rewrites [the displayed results](docs/results.js). An empty diff confirms the checked-in results match the run.

### Retrain the optional model

[train.py](train.py) calls the same Node.js splitter, masks random letters in the training vocabulary and trains for 4,400 batches of 1,024 examples with PyTorch. Run `python train.py` with PyTorch installed, then regenerate the benchmark. CUDA is used if available, with a CPU fallback. The checked-in [weights](docs/network.js) were exported from PyTorch 2.7.1 to six decimal places. Retraining can vary by hardware. Replaying the benchmark with the saved weights is deterministic.

## Credits

The starting idea came from [damon1104's Hangman project](https://github.com/damon1104/Hangman). This implementation has its own JavaScript solver, game artwork and evaluation.

The vocabulary is adapted from EFF's Large Wordlist under CC BY 4.0. See [vocabulary notes](WORDS.md) for the changes. [Space Grotesk](https://github.com/google/fonts/tree/main/ofl/spacegrotesk) is bundled under the [SIL Open Font License](docs/OFL.txt). [Rye](https://github.com/google/fonts/tree/main/ofl/rye) is included with [its font license](docs/Rye-OFL.txt).
