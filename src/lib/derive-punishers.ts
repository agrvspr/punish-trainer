import type { CharacterData, Move, Punisher, PunisherSet, Stance } from "./types";

// Builds a punisher list for any main straight from frame data, for mains that
// don't have a hand-curated list in data/punishers/.

export const MIN_PUNISH = 10;
export const MAX_PUNISH = 15;

/** Rough worth of a launch (the combo it leads to) compared to raw damage. */
const LAUNCH_BONUS = 40;
const LAUNCH_ADVANTAGE = 25;

const ORDINAL_HIT = /(\d+)(?:st|nd|rd|th) hit/gi;

/** "+30a (+20)" on hit means the opponent is airborne with time to combo. */
export function isLauncher(move: Move): boolean {
  const m = (move.hit ?? "").match(/\+(\d+)a/);
  return !!m && Number(m[1]) >= LAUNCH_ADVANTAGE;
}

/**
 * Which stance a full move input (whole string) is usable from when punishing, or
 * null if it isn't a simple punish. Only plain lowercase inputs count, so anything
 * with a stance or Heat segment ("BT.", "H.1+2", "STB.2"), a held or dash input
 * (capitals, "f,f", "*"), a just-frame (":") or a "~" link is left out.
 */
export function punishStance(input: string): Stance | null {
  if (/^hFC\.[12]$/.test(input)) return "crouching"; // crouch jabs
  const plain = /^[a-z0-9+,]+$/;
  if (input.startsWith("ws")) return plain.test(input.slice(2)) ? "crouching" : null;
  if (plain.test(input) && !/(^|,)f,f|(^|,)b,b/.test(input)) return "standing";
  return null;
}

function hitCount(hitLevels: string) {
  return hitLevels.split(",").filter(Boolean).length;
}

/**
 * Every move (single hits and natural-combo strings) that could be a punisher,
 * with the stance it's used from.
 */
export function punishCandidates(data: CharacterData): { move: Move; stance: Stance }[] {
  const byId = new Map(data.moves.map((m) => [m.id, m]));
  const chain = (m: Move): Move[] => {
    const out = [m];
    let cur = m;
    while (cur.parentId && byId.has(cur.parentId)) {
      cur = byId.get(cur.parentId)!;
      out.unshift(cur);
    }
    return out;
  };

  // Whether every hit of a move's string connects from the first hit.
  const comboCache = new Map<string, boolean>();
  const combosFromStart = (m: Move): boolean => {
    if (comboCache.has(m.id)) return comboCache.get(m.id)!;
    const moves = chain(m);
    let ok: boolean;
    if (moves.length === 1) {
      ok = true;
    } else {
      // e.g. "Combo from 1st hit", "Combo from 2nd CH or 3rd hit with 5f delay"
      const fromHits = [...m.notes.join(" ").matchAll(ORDINAL_HIT)].map((x) => Number(x[1]));
      ok = fromHits.some((k) => {
        if (k === 1) return true;
        // The move in the string that lands hit k (hitLevels counts every hit so far).
        const at = moves.find((x) => hitCount(x.hitLevels) >= k);
        return !!at && at !== m && combosFromStart(at);
      });
    }
    comboCache.set(m.id, ok);
    return ok;
  };

  const out: { move: Move; stance: Stance }[] = [];
  for (const m of data.moves) {
    const stance = punishStance(m.input);
    if (!stance) continue;
    if (m.startup === null || m.startup < MIN_PUNISH || m.startup > MAX_PUNISH) continue;
    if (/t|!/.test(m.hitLevels)) continue; // throws and unblockables
    if (/heat burst/i.test(m.name ?? "")) continue; // once per round, not a real punish
    if (!combosFromStart(m)) continue;
    out.push({ move: m, stance });
  }
  return out;
}

export function score(move: Move): number {
  return move.damage + (isLauncher(move) ? LAUNCH_BONUS : 0);
}

function label(move: Move): string {
  if (isLauncher(move)) return "Launcher";
  const hits = move.hitLevels.split(",").filter(Boolean).length;
  return hits > 1 ? `Natural ${hits}-hit combo` : "Single hit";
}

/**
 * Picks the best punish at each frame (10f to 15f) and keeps a slower one only
 * when it beats everything faster, so "slowest that fits" is always the best.
 */
function bestPerFrame(candidates: Move[]): Punisher[] {
  const list: Punisher[] = [];
  let bestSoFar = -Infinity;
  for (let frame = MIN_PUNISH; frame <= MAX_PUNISH; frame++) {
    const atFrame = candidates
      .filter((m) => m.startup === frame)
      // Prefer higher score, then shorter strings (easier to land and read).
      .sort((a, b) => score(b) - score(a) || a.input.length - b.input.length);
    const best = atFrame[0];
    if (best && score(best) > bestSoFar) {
      bestSoFar = score(best);
      list.push({
        moveId: best.id,
        input: best.input,
        startup: frame,
        damage: best.damage,
        label: label(best),
        launcher: isLauncher(best),
      });
    }
  }
  return list;
}

/**
 * Derives a main's punishers. Generic moves (the 1,2 jab, crouch jab, ws4) fill in
 * when the character doesn't have their own version.
 */
export function derivePunishers(main: CharacterData, generic?: CharacterData): PunisherSet {
  const own = punishCandidates(main);
  const ownInputs = new Set(own.map((c) => c.move.input));
  const shared = generic ? punishCandidates(generic).filter((c) => !ownInputs.has(c.move.input)) : [];
  const all = [...own, ...shared];

  return {
    character: main.character,
    slug: main.slug,
    source: "auto",
    standing: bestPerFrame(all.filter((c) => c.stance === "standing").map((c) => c.move)),
    crouching: bestPerFrame(all.filter((c) => c.stance === "crouching").map((c) => c.move)),
  };
}
