# Punish Trainer

A Duolingo-style trainer for Tekken 8 block punishes. Each lesson shows you 8 moves from one
opponent. You pick your main's best punish (10–15 frames) or "Not punishable", then see the real
block frames and why.

Every Tekken 8 character can be your main or your opponent. Pick a main at `/`, then an opponent
at `/play/<main>`, and the lesson runs at `/play/<main>/vs/<opponent>`.

## How it works

- **Frame data** comes from the [Wavu Wiki](https://wavu.wiki) (CC0) through its Cargo API.
  `npm run import-data` writes normalized JSON to `data/frame-data/` (strings are joined, damage
  is summed, and block ranges like `-17~-16` resolve to the guaranteed window).
- **Punisher lists** come from one of two places:
  - **Hand-picked** (★, currently Kunimitsu): `data/punishers/<main>.json` lists move IDs per
    stance (standing, and while-standing after blocking a low). Add the slug to `CURATED_MAINS`
    in `src/lib/data.ts`. Frames and damage are filled in from the frame data.
  - **Automatic** (everyone else, `src/lib/derive-punishers.ts`): plain-input moves and strings
    with 10–15f startup that the wiki marks as natural combos ("Combo from 1st hit"). Stance,
    Heat, hold and just-frame inputs and throws are skipped, and so are strings that continue
    past a hit that already launches (`df+2`, not `df+2,2,2`). Every frame with a launcher lists
    its best launcher. Before the first launcher, a slower move is only listed if it beats
    everything faster. Unbuffered motion inputs get their real startup (`f,n,d,df+2` is i13,
    not i11). Generic moves (1,2 jab, crouch jab, ws4) fill any gaps.
- **Grading** (`src/lib/punish.ts`): anything −10 or worse is punishable. If a launcher fits the
  window, every launcher that fits counts as correct. Otherwise the most damaging punisher that
  fits wins. Lows and `c` block values put you in the while-standing list.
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
4. ~~Every character as a main~~, hand-picked lists for more mains, a stats page
5. Move clips (asking Okizeme.gg about partnering)

Caveats: punishes assume you're in range. Some moves push you too far back for your fastest
punisher, so check pushback in practice mode.

Not affiliated with Bandai Namco.
