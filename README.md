# Punish Trainer

A Duolingo-style trainer for Tekken 8 block punishes. Each lesson shows you 8 moves from one
opponent. You pick your main's best punish (10–15 frames) or "Not punishable", then see the real
block frames and why.

Right now the only main is **Kunimitsu**, and every Tekken 8 character is available as an opponent.

## How it works

- **Frame data** comes from the [Wavu Wiki](https://wavu.wiki) (CC0) through its Cargo API.
  `npm run import-data` writes normalized JSON to `data/frame-data/` (strings are joined, damage
  is summed, and block ranges like `-17~-16` resolve to the guaranteed window).
- **Punisher lists** live in `data/punishers/<main>.json`. Each one is a short, hand-curated list
  of move IDs per stance (standing, and while-standing after blocking a low). Frames and damage
  are filled in from the frame data, so the list never goes stale.
- **Grading** (`src/lib/punish.ts`): anything −10 or worse is punishable. The best punish is the
  slowest punisher that still fits the window, and ties all count. Lows and `c` block values put
  you in the crouching list.
- **The API keeps answers on the server**, so block frames stay hidden until you answer:
  - `GET /api/characters`
  - `GET /api/lesson?opponent=kazuya&main=kunimitsu` returns 8 questions without frame data
  - `POST /api/answer { opponent, main, moveId, choice }` returns the grade, the frames and an explanation

Wrong answers come back at the end of the lesson. You have 3 hearts.
Keyboard: `1`–`6` choose an option, `Enter` checks or continues.

## Development

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # punish logic + data sanity tests
npm run import-data  # refresh frame data (or: npm run import-data -- Kazuya)
```

## Roadmap

1. ~~Frame data import + a quiz with no accounts~~
2. Accounts, saved progress and spaced-repetition review
3. XP, streaks and units per opponent
4. More mains, a stats page
5. Move clips (asking Okizeme.gg about partnering)

Caveats: punishes assume you're in range. Some moves push you too far back for your fastest
punisher, so check pushback in practice mode.

Not affiliated with Bandai Namco.
