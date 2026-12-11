// Imports Tekken 8 frame data from the Wavu Wiki (https://wavu.wiki, CC0 / public domain)
// and writes normalized JSON to data/frame-data/<slug>.json plus data/characters.json.
//
// Usage: npm run import-data            (all characters)
//        npm run import-data -- Kazuya  (one or more characters)

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const API = "https://wavu.wiki/w/api.php";
const USER_AGENT = "punish-trainer/0.1 (frame data importer)";
const FIELDS = [
  "id", "name", "input", "parent", "target", "damage",
  "startup", "block", "hit", "ch", "crush", "notes",
];
const OUT_DIR = path.join(process.cwd(), "data");

type RawMove = Record<string, string | null>;

async function cargoQuery(params: Record<string, string>): Promise<RawMove[]> {
  const rows: RawMove[] = [];
  for (let offset = 0; ; offset += 500) {
    const url = new URL(API);
    const query = {
      action: "cargoquery", format: "json", tables: "Move", limit: "500",
      offset: String(offset), ...params,
    };
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const body = await res.json();
    if (body.error) throw new Error(`Wavu API error: ${body.error.info}`);
    const page: RawMove[] = body.cargoquery.map((r: { title: RawMove }) => r.title);
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

async function listCharacters(): Promise<string[]> {
  const rows = await cargoQuery({ fields: "Move._pageName=page", group_by: "Move._pageName" });
  return rows
    .map((r) => r.page ?? "")
    .filter((p) => p.endsWith(" movelist"))
    .map((p) => p.replace(/ movelist$/, ""))
    .sort();
}

// ---- normalization helpers ----

const decode = (s: string) =>
  s.replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&") // some fields are double-encoded ("&amp;#58;"), so do this first
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/​/g, "");

const stripWikitext = (s: string) =>
  decode(s)
    .replace(/<[^>]+>/g, " ")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\{\{[^}]*\}\}/g, " ")
    .replace(/\s*\*\s*/g, "\n")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

const sumInts = (s: string | null) => {
  const nums = (s ?? "").match(/\d+/g);
  return nums ? nums.reduce((a, n) => a + Number(n), 0) : 0;
};

/** "-14" -> -14, "-14c" -> -14 crouching, "-17~-16" -> -16 (the guaranteed window). */
function parseBlock(raw: string | null) {
  if (!raw) return { raw: null, value: null, crouch: false };
  const cleaned = decode(raw).trim();
  const nums = (cleaned.match(/[+-]?\d+/g) ?? []).map(Number);
  return {
    raw: cleaned,
    value: nums.length ? Math.max(...nums) : null,
    crouch: /\dc\b/.test(cleaned),
  };
}

function firstStartup(raw: string | null): number | null {
  const m = (raw ?? "").match(/i(\d+)/);
  return m ? Number(m[1]) : null;
}

function lastHitLevel(target: string | null): string | null {
  const parts = decode(target ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : null;
}

function normalize(character: string, raw: RawMove[]) {
  const byId = new Map(raw.map((r) => [r.id as string, r]));
  const chain = (r: RawMove): RawMove[] => {
    const out = [r];
    let cur = r;
    while (cur.parent && byId.has(cur.parent)) {
      cur = byId.get(cur.parent)!;
      out.unshift(cur);
    }
    return out;
  };

  return raw.map((r) => {
    const moves = chain(r);
    const root = moves[0];
    const input = decode(moves.map((m) => m.input ?? "").join(""));
    return {
      id: decode(r.id as string),
      input,
      name: r.name ? decode(r.name).replace(/\[\[|\]\]/g, "") : null,
      parentId: r.parent ? decode(r.parent) : null,
      hitLevels: decode(moves.map((m) => m.target ?? "").join("")).replace(/^,/, ""),
      lastHit: lastHitLevel(r.target),
      startup: firstStartup(root.startup),
      block: parseBlock(r.block),
      damage: moves.reduce((total, m) => total + sumInts(m.damage), 0),
      hit: r.hit ? decode(r.hit) : null,
      counterHit: r.ch ? decode(r.ch) : null,
      notes: r.notes ? stripWikitext(r.notes) : [],
      wikiUrl: `https://wavu.wiki/t/${encodeURIComponent(character.replace(/ /g, "_"))}_movelist#${encodeURIComponent(decode(r.id as string))}`,
    };
  });
}

const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function main() {
  const requested = process.argv.slice(2);
  const characters = requested.length ? requested : await listCharacters();
  await mkdir(path.join(OUT_DIR, "frame-data"), { recursive: true });

  const index: { slug: string; name: string; moveCount: number }[] = [];
  for (const name of characters) {
    const raw = await cargoQuery({
      fields: FIELDS.map((f) => `Move.${f}=${f}`).join(","),
      // Cargo's API rejects double quotes in where clauses, so use single quotes.
      where: `Move._pageName='${name.replace(/'/g, "''")} movelist'`,
    });
    const moves = normalize(name, raw);
    const slug = slugify(name);
    await writeFile(
      path.join(OUT_DIR, "frame-data", `${slug}.json`),
      JSON.stringify({ character: name, slug, source: "https://wavu.wiki (CC0)", moves }, null, 1) + "\n",
    );
    index.push({ slug, name, moveCount: moves.length });
    console.log(`${name}: ${moves.length} moves`);
    await new Promise((r) => setTimeout(r, 300)); // be polite to the wiki
  }

  if (!requested.length) {
    await writeFile(path.join(OUT_DIR, "characters.json"), JSON.stringify(index, null, 1) + "\n");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
