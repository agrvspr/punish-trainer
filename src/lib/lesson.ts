import { defenderStance, isQuizzable, punishWindow } from "./punish";
import type { CharacterData, Lesson, PunisherSet, Question } from "./types";

export const LESSON_SIZE = 8;
const SAFE_QUESTIONS = 2;

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Picks a mix of punishable moves (spread across frame windows) and a couple of
 * safe ones (-1 to -9) so "Not punishable" is sometimes the answer.
 */
export function buildLesson(
  opponent: CharacterData,
  main: PunisherSet,
  size = LESSON_SIZE,
  random: () => number = Math.random,
): Lesson {
  const pool = opponent.moves.filter(isQuizzable);
  const punishable = pool.filter((m) => punishWindow(m) !== null);
  const safe = pool.filter((m) => {
    const v = m.block.value!;
    return v < 0 && v > -10;
  });

  // Group punishable moves by window so one lesson covers different punishes.
  const byWindow = new Map<number, typeof punishable>();
  for (const m of shuffle(punishable, random)) {
    const w = Math.min(punishWindow(m)!, 16); // -16 and worse all get your best launcher
    byWindow.set(w, [...(byWindow.get(w) ?? []), m]);
  }
  const buckets = shuffle([...byWindow.values()], random);
  const picked: typeof punishable = [];
  const wantPunishable = Math.min(size - Math.min(SAFE_QUESTIONS, safe.length), punishable.length);
  while (picked.length < wantPunishable) {
    for (const bucket of buckets) {
      const next = bucket.shift();
      if (next && picked.length < wantPunishable) picked.push(next);
    }
  }
  picked.push(...shuffle(safe, random).slice(0, size - picked.length));

  const questions: Question[] = shuffle(picked, random).map((m) => {
    const stance = defenderStance(m);
    return {
      moveId: m.id,
      input: m.input,
      name: m.name,
      hitLevels: m.hitLevels,
      stance,
      options: main[stance],
    };
  });

  return {
    opponent: { slug: opponent.slug, name: opponent.character },
    main: { slug: main.slug, name: main.character },
    questions,
  };
}
