import characters from "../../data/characters.json";
import type { CharacterData, CharacterSummary, Punisher, PunisherSet } from "./types";

// Data files are imported as modules rather than read from disk, so the bundler
// tracks them: editing a JSON file reloads it in dev, and pages can be prerendered.

const SLUG = /^[a-z0-9-]+$/;
const NOT_OPPONENTS = new Set(["generic"]); // shared system mechanics, not a character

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

async function readPunisherFile(slug: string): Promise<PunisherFile> {
  const mod = await import(`../../data/punishers/${slug}.json`);
  return mod.default as PunisherFile;
}

interface PunisherFile {
  character: string;
  slug: string;
  standing: { moveId: string; label: string }[];
  crouching: { moveId: string; label: string }[];
}

/** Loads a main's punisher list and fills in frames and damage from frame data. */
export async function getPunishers(slug: string): Promise<PunisherSet> {
  if (!SLUG.test(slug)) throw new NotFoundError(`No punisher list for: ${slug}`);
  let file: PunisherFile;
  try {
    file = await readPunisherFile(slug);
  } catch {
    throw new NotFoundError(`No punisher list for: ${slug}`);
  }
  const data = await getCharacter(slug);
  const byId = new Map(data.moves.map((m) => [m.id, m]));

  const resolve = (entries: PunisherFile["standing"]): Punisher[] =>
    entries.map(({ moveId, label }) => {
      const move = byId.get(moveId);
      if (!move || move.startup === null) {
        throw new Error(`Punisher ${moveId} is missing from ${slug} frame data`);
      }
      return { moveId, input: move.input, startup: move.startup, damage: move.damage, label };
    });

  return {
    character: file.character,
    slug: file.slug,
    standing: resolve(file.standing),
    crouching: resolve(file.crouching),
  };
}

/** Mains that have a punisher list. */
export const AVAILABLE_MAINS = ["kunimitsu"];
