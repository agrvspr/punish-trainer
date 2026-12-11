import type { CharacterData, Move, Punisher, PunisherSet, Stance } from "./types";

// Builds a punisher list for any main straight from frame data, for mains that
// don't have a hand-curated list in data/punishers/.

export const MIN_PUNISH = 10;
export const MAX_PUNISH = 15;

/** Rough worth of a launch (the combo it leads to) compared to raw damage. */
const LAUNCH_BONUS = 40;
const LAUNCH_ADVANTAGE = 25;

const ORDINAL_HIT = /(\d+)(?:st|nd|rd|th) hit/gi;

const DIRECTIONS = new Set(["f", "b", "d", "u", "n", "df", "db", "uf", "ub"]);
const MOTION_SHORTHAND: Record<string, string> = {
  qcf: "d,df,f", qcb: "d,db,b", hcf: "b,db,d,df,f", hcb: "f,df,d,db,b",
};

/** The wiki marks motions that can be entered during blockstun ("Bufferable", "Can be buffered"). */
export function isBufferable(notes: string[]): boolean {
  return notes.some((n) => /\bbufferable\b|\bcan be buffered\b/i.test(n));
}

/**
 * Startup when actually punishing. Frame data counts from the button press, but a
 * motion input needs its directions entered first: each direction before the button,
 * beyond the first, costs a frame. So f,n,d,df+2 listed at i11 comes out at i13 at best.
 * Bufferable motions can be entered during blockstun, so they keep their listed startup.
 */
export function effectiveStartup(input: string, listed: number, notes: string[] = []): number {
  if (isBufferable(notes)) return listed;
  const expanded = input.replace(/^(qcf|qcb|hcf|hcb)/, (m) => `${MOTION_SHORTHAND[m]},`).replace(/,\+/, "+");
  const tokens = expanded.split(",");
  let steps = 0;
  while (steps < tokens.length - 1 && DIRECTIONS.has(tokens[steps])) steps++;
  // The last direction is pressed together with the button, as in "df+2".
  const last = tokens[steps]?.split("+")[0] ?? "";
  if (steps > 0 && DIRECTIONS.has(last)) steps++;
  return listed + Math.max(0, steps - 2);
}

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
export interface Candidate {
  move: Move;
  stance: Stance;
  /** Real startup when punishing (see effectiveStartup). */
  startup: number;
}

export function punishCandidates(data: CharacterData): Candidate[] {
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

  const out: Candidate[] = [];
  for (const m of data.moves) {
    const stance = punishStance(m.input);
    if (!stance || m.startup === null) continue;
    const startup = effectiveStartup(m.input, m.startup, m.notes);
    if (startup < MIN_PUNISH || startup > MAX_PUNISH) continue;
    if (/t|!/.test(m.hitLevels)) continue; // throws and unblockables
    if (/heat burst/i.test(m.name ?? "")) continue; // once per round, not a real punish
    if (!combosFromStart(m)) continue;
    // If an earlier hit already launches (df+2 in df+2,2,2), finishing the string trades
    // the juggle combo for a few hits. The launching hit is the real punish, and it's a
    // candidate in its own right.
    if (chain(m).slice(0, -1).some(isLauncher)) continue;
    out.push({ move: m, stance, startup });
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
function bestPerFrame(candidates: Candidate[]): Punisher[] {
  const list: Punisher[] = [];
  let bestSoFar = -Infinity;
  let haveLauncher = false;
  for (let frame = MIN_PUNISH; frame <= MAX_PUNISH; frame++) {
    const atFrame = candidates
      .filter((c) => c.startup === frame)
      .map((c) => c.move)
      // Prefer higher score, then shorter strings (easier to land and read).
      .sort((a, b) => score(b) - score(a) || a.input.length - b.input.length);
    // Launchers all lead to a full combo, so each frame keeps its best launcher. Once
    // there is one, slower non-launchers are never the right answer, so they're dropped.
    const best = haveLauncher ? atFrame.find(isLauncher) : atFrame[0];
    if (!best) continue;
    if (isLauncher(best) || score(best) > bestSoFar) {
      bestSoFar = Math.max(bestSoFar, score(best));
      haveLauncher ||= isLauncher(best);
      list.push(toPunisher(best, label(best)));
    }
  }
  return list;
}

/** A punisher entry for a move, using its real (motion-adjusted) startup. */
export function toPunisher(move: Move, label: string): Punisher {
  const listed = move.startup!;
  return {
    moveId: move.id,
    input: move.input,
    startup: effectiveStartup(move.input, listed, move.notes),
    listedStartup: listed,
    damage: move.damage,
    label,
    launcher: isLauncher(move),
  };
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
    standing: bestPerFrame(all.filter((c) => c.stance === "standing")),
    crouching: bestPerFrame(all.filter((c) => c.stance === "crouching")),
  };
}
