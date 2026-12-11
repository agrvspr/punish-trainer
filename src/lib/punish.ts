import {
  NOT_PUNISHABLE,
  type GradeResult,
  type Move,
  type Punisher,
  type PunisherSet,
  type Stance,
} from "./types";

/** In Tekken 8, anything -10 or worse on block is guaranteed punishable. */
export const PUNISH_THRESHOLD = -10;

/**
 * Blocking a low (or a move marked "c" on block) leaves you crouching,
 * so you punish with while-standing moves instead of standing ones.
 */
export function defenderStance(move: Move): Stance {
  const last = move.lastHit ?? "";
  const isLow = /^l/i.test(last); // "l" and "L", but not special lows ("sl")
  return move.block.crouch || isLow ? "crouching" : "standing";
}

/** Frames available to punish, or null when the move is safe on block. */
export function punishWindow(move: Move): number | null {
  const v = move.block.value;
  if (v === null || v > PUNISH_THRESHOLD) return null;
  return -v;
}

/** A move can be a question if it's blockable and has a single, known block value. */
export function isQuizzable(move: Move): boolean {
  const last = move.lastHit ?? "";
  if (move.block.value === null || !last) return false;
  if (/t|!/.test(last)) return false; // throws and unblockables
  return true;
}

/**
 * The best punishers for a frame window. If any launcher fits, every launcher that
 * fits counts (each leads to a full combo); otherwise the most damaging punish wins.
 */
export function bestPunishers(window: number | null, list: Punisher[]): Punisher[] {
  if (window === null) return [];
  const fitting = list.filter((p) => p.startup <= window);
  const launchers = fitting.filter((p) => p.launcher);
  if (launchers.length) return launchers;
  if (!fitting.length) return [];
  const most = Math.max(...fitting.map((p) => p.damage));
  return fitting.filter((p) => p.damage === most);
}

const describe = (p: Punisher) => `${p.input} (i${p.startup}, ${p.launcher ? "launcher" : `${p.damage} dmg`})`;
const list = (ps: Punisher[]) => ps.map(describe).join(" or ");

export function grade(move: Move, choice: string, punishers: PunisherSet): GradeResult {
  const stance = defenderStance(move);
  const options = punishers[stance];
  const window = punishWindow(move);
  const best = bestPunishers(window, options);
  const chosen = options.find((p) => p.moveId === choice) ?? null;
  const frames = move.block.raw ?? String(move.block.value);
  const where = stance === "crouching" ? " You're crouching after blocking it." : "";

  let correct: boolean;
  let explanation: string;

  if (!best.length) {
    correct = choice === NOT_PUNISHABLE;
    if (window === null) {
      explanation = correct
        ? `Right, ${move.input} is only ${frames} on block. Safe, so no guaranteed punish.`
        : `${move.input} is only ${frames} on block, so it's safe. Your ${chosen?.input ?? "attack"} would get beaten or blocked.`;
    } else {
      explanation = `${move.input} is ${frames}, but none of your listed punishers are fast enough.`;
    }
  } else if (choice === NOT_PUNISHABLE) {
    correct = false;
    explanation = `It's ${frames} on block, so punish it! Best: ${list(best)}.${where}`;
  } else if (chosen && best.some((b) => b.moveId === chosen.moveId)) {
    correct = true;
    explanation = `${move.input} is ${frames} on block, so ${describe(chosen)} is guaranteed.${where}`;
  } else if (chosen && window !== null && chosen.startup > window) {
    correct = false;
    explanation = `Too slow: ${chosen.input} is i${chosen.startup}, but you only have ${window} frames (${frames}). Best: ${list(best)}.${where}`;
  } else {
    correct = false;
    const why = best[0].launcher ? "launches for a full combo" : "does more";
    explanation = `${chosen?.input ?? "That"} works, but ${list(best)} fits the ${window}-frame window and ${why}.${where}`;
  }

  return {
    correct,
    moveId: move.id,
    input: move.input,
    blockRaw: move.block.raw,
    window,
    stance,
    best,
    chosen,
    explanation,
    wikiUrl: move.wikiUrl,
  };
}
