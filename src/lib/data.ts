import characters from "../../data/characters.json";
import generic from "../../data/frame-data/generic.json";
import { derivePunishers, toPunisher } from "./derive-punishers";
import type { CharacterData, CharacterSummary, Punisher, PunisherSet } from "./types";

// Data files are imported as modules rather than read from disk, so the bundler
// tracks them: editing a JSON file reloads it in dev, and pages can be prerendered.

const SLUG = /^[a-z0-9-]+$/;
const NOT_OPPONENTS = new Set(["generic"]); // shared system mechanics, not a character

/** Mains with a hand-made list in data/punishers/. Everyone else gets one derived from frame data. */
export const CURATED_MAINS = new Set(["kunimitsu"]);

export class NotFoundError extends Error {}

export async function listCharacters(): Promise<CharacterSummary[]> {
  return (characters as CharacterSummary[]).filter((c) => !NOT_OPPONENTS.has(c.slug));
}

export async function getCharacter(slug: string): Promise<CharacterData> {
  if (!SLUG.test(slug) || NOT_OPPONENTS.has(slug)) throw new NotFoundError(`Unknown character: ${slug}`);
  try {
    const mod = await import(`../../data/frame-data/${slug}.json`);
    return mod.default as CharacterData;
  } catch {
    throw new NotFoundError(`Unknown character: ${slug}`);
  }
}

interface PunisherFile {
  character: string;
  slug: string;
  standing: PunisherEntry[];
  crouching: PunisherEntry[];
}

interface PunisherEntry {
  moveId: string;
  label: string;
  /** Optional: real startup when punishing, if it differs from the motion-input estimate. */
  startup?: number;
}

/** A main's punishers: their curated list if there is one, otherwise derived from frame data. */
export async function getPunishers(slug: string): Promise<PunisherSet> {
  const data = await getCharacter(slug); // throws NotFoundError for unknown mains
  if (!CURATED_MAINS.has(slug)) return derivePunishers(data, generic as CharacterData);

  const file = (await import(`../../data/punishers/${slug}.json`)).default as PunisherFile;
  const byId = new Map(data.moves.map((m) => [m.id, m]));
  const resolve = (entries: PunisherEntry[]): Punisher[] =>
    entries.map(({ moveId, label, startup }) => {
      const move = byId.get(moveId);
      if (!move || move.startup === null) {
        throw new Error(`Punisher ${moveId} is missing from ${slug} frame data`);
      }
      const punisher = toPunisher(move, label);
      return startup ? { ...punisher, startup } : punisher;
    });

  return {
    character: file.character,
    slug: file.slug,
    source: "curated",
    standing: resolve(file.standing),
    crouching: resolve(file.crouching),
  };
}
