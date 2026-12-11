export interface Move {
  id: string;
  input: string;
  name: string | null;
  parentId: string | null;
  hitLevels: string;
  lastHit: string | null;
  startup: number | null;
  block: { raw: string | null; value: number | null; crouch: boolean };
  damage: number;
  hit: string | null;
  counterHit: string | null;
  notes: string[];
  wikiUrl: string;
}

export interface CharacterData {
  character: string;
  slug: string;
  source: string;
  moves: Move[];
}

export interface CharacterSummary {
  slug: string;
  name: string;
  moveCount: number;
}

export type Stance = "standing" | "crouching";

/** One of your main's punishers, resolved against frame data. */
export interface Punisher {
  moveId: string;
  input: string;
  /** Real startup when punishing, including any motion-input delay. */
  startup: number;
  /** Startup as listed in frame data (counted from the button press). */
  listedStartup: number;
  damage: number;
  label: string;
  /** Launches for a full combo, so its own damage understates the reward. */
  launcher: boolean;
}

export interface PunisherSet {
  character: string;
  slug: string;
  /** "curated": hand-made list in data/punishers; "auto": derived from frame data. */
  source: "curated" | "auto";
  standing: Punisher[];
  crouching: Punisher[];
}

export const NOT_PUNISHABLE = "none";

export interface Question {
  moveId: string;
  input: string;
  name: string | null;
  hitLevels: string;
  stance: Stance;
  options: Punisher[];
}

export interface Lesson {
  opponent: { slug: string; name: string };
  main: { slug: string; name: string };
  questions: Question[];
}

export interface GradeResult {
  correct: boolean;
  moveId: string;
  input: string;
  blockRaw: string | null;
  /** Frames you have to punish with, or null if the move is safe. */
  window: number | null;
  stance: Stance;
  best: Punisher[];
  chosen: Punisher | null;
  explanation: string;
  wikiUrl: string;
}
