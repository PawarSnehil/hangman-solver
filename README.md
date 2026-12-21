# Hangman Solver

[Play a round](https://pawarsnehil.github.io/hangman-solver/) · [Solve a pattern](https://pawarsnehil.github.io/hangman-solver/#pattern) · [Compare strategies](https://pawarsnehil.github.io/hangman-solver/#benchmarks)

Would you guess **E** or **T** in `__I____`? The opening board has 100 possible words. E appears in 77 of them. T appears in just 51, but it can produce 12 different results depending on where it lands, including a miss. The solver lets you switch strategies to see why they disagree.

- **Play** with the keyboard, take a suggestion, or let the solver play. Each miss draws one part of the figure. You get six misses. Choose a new word or set your own using 3–12 letters.
- **Pattern solver** follows a game you're playing elsewhere. Try `__TT__` with A and S ruled out. Mark E in positions 2 and 5. That leaves just two of the original 13 candidates.
- **Benchmarks** breaks down wins and misses by word length. Switch to the held-out words to see how much the solver depends on its dictionary.

## Run locally

Open [docs/index.html](docs/index.html) in a browser. The game, word list and typeface are bundled. Custom words stay in the browser. No dependencies, API keys or environment variables are required.

To serve the site over HTTP, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` and open [localhost](http://127.0.0.1:8000/).

## How the solver works

The game keeps the secret word separate from the [solver](docs/solver.js). The solver sees only the pattern and missed letters.

1. **Filter by position.** Each letter has a bit mask recording every position where it occurs in a word. A guess must match the entire mask. For example, `_E____` rules out LETTER because the second E would also be visible. A miss has mask zero.
2. **Intersect the matches.** Within each word length, the index maps each letter and mask to a bitset of matching word IDs. One bitwise AND checks 32 IDs at once. With N words of that length, G distinct clues and M survivors, filtering takes `O(G × ceil(N / 32) + M)` for a nonempty set of clues. Scoring scans the survivors once per remaining letter.
3. **Pick a letter.** Frequency maximizes the share of candidates containing the letter, counting each word once. Information gain groups candidates by the mask a guess would reveal and maximizes Shannon entropy, `−Σ p log₂ p`. Each candidate has equal weight. Ties favor the higher hit rate, then alphabetical order.
4. **Handle unfamiliar words.** When no word fits, both strategies estimate letters from the visible neighbors of each blank, including word boundaries. A small contribution from overall letter counts smooths sparse contexts. This estimate treats blanks as independent.

## What the benchmark shows

[benchmark.js](benchmark.js) draws about 20% of each word length using seed 42. Both strategies play the same 1,553 targets twice, once with all 7,772 words and once with the targets removed from both the index and the context counts. All 6,212 games start with a blank word and allow six misses. Only the opening interactive example gives a free clue.

| Target in dictionary | Strategy | Wins | Win rate | Mean misses |
| --- | --- | ---: | ---: | ---: |
| Yes | Frequency | 1,494 | 96.2% | 1.87 |
| Yes | Information gain | 1,482 | 95.4% | 1.86 |
| No | Frequency | 418 | 26.9% | 5.35 |
| No | Information gain | 439 | 28.3% | 5.31 |

Frequency won 12 more games with the full list. Information gain won 21 more on held-out words. Dictionary coverage had the bigger effect. A plausible but wrong candidate can cost several guesses before the fallback starts. I'd next test blending context scores into guesses while a few candidates still remain and repeat the comparison across several splits.

### Reproduce the results

From the repository root with Node.js 22 or 24, run

```sh
node --test
node benchmark.js
git diff --exit-code -- docs/results.js
```

The benchmark uses the browser's solver and rewrites [the displayed results](docs/results.js). An empty diff confirms the checked-in results match the run.

## Credits

The starting idea came from [damon1104's Hangman project](https://github.com/damon1104/Hangman). This implementation has its own JavaScript solver, game artwork and evaluation.

The vocabulary is adapted from EFF's Large Wordlist under CC BY 4.0. See [vocabulary notes](WORDS.md) for the changes. [Space Grotesk](https://github.com/google/fonts/tree/main/ofl/spacegrotesk) is bundled under the [SIL Open Font License](docs/OFL.txt).
