import { describe, expect, it } from "vitest";
import { getCharacter, getPunishers, listCharacters } from "./data";
import { buildLesson } from "./lesson";
import { bestPunishers, defenderStance, grade, isQuizzable, punishWindow } from "./punish";
import { NOT_PUNISHABLE, type Move, type Punisher, type PunisherSet } from "./types";

function move(overrides: Omit<Partial<Move>, "block"> & { block?: Partial<Move["block"]> } = {}): Move {
  const { block, ...rest } = overrides;
  return {
    id: "Opp-df+1",
    input: "df+1",
    name: null,
    parentId: null,
    hitLevels: "m",
    lastHit: "m",
    startup: 13,
    damage: 10,
    hit: "+5",
    counterHit: null,
    notes: [],
    wikiUrl: "https://wavu.wiki",
    ...rest,
    block: { raw: "-14", value: -14, crouch: false, ...block },
  };
}

const p = (moveId: string, startup: number, damage: number, launcher = false): Punisher => ({
  moveId, input: moveId, startup, listedStartup: startup, damage, label: "", launcher,
});

const set: PunisherSet = {
  character: "Main",
  slug: "main",
  source: "curated",
  standing: [p("s10", 10, 20), p("s12", 12, 28), p("s13", 13, 32), p("s14L", 14, 36, true), p("s15L", 15, 13, true)],
  crouching: [p("c11", 11, 15), p("c15", 15, 16, true)],
};

describe("punishWindow", () => {
  it("is the number of frames when -10 or worse", () => {
    expect(punishWindow(move({ block: { value: -10 } }))).toBe(10);
    expect(punishWindow(move({ block: { value: -17 } }))).toBe(17);
  });
  it("is null when the move is safe", () => {
    expect(punishWindow(move({ block: { value: -9 } }))).toBeNull();
    expect(punishWindow(move({ block: { value: 3 } }))).toBeNull();
  });
});

describe("defenderStance", () => {
  it("is crouching after blocking a low", () => {
    expect(defenderStance(move({ lastHit: "L" }))).toBe("crouching");
    expect(defenderStance(move({ lastHit: "l" }))).toBe("crouching");
  });
  it("is crouching when block is marked c", () => {
    expect(defenderStance(move({ block: { crouch: true } }))).toBe("crouching");
  });
  it("treats special lows and mids as standing", () => {
    expect(defenderStance(move({ lastHit: "sl" }))).toBe("standing");
    expect(defenderStance(move({ lastHit: "M" }))).toBe("standing");
  });
});

describe("isQuizzable", () => {
  it("skips throws, unblockables and unknown block values", () => {
    expect(isQuizzable(move({ lastHit: "t" }))).toBe(false);
    expect(isQuizzable(move({ lastHit: "m!" }))).toBe(false);
    expect(isQuizzable(move({ block: { value: null } }))).toBe(false);
    expect(isQuizzable(move())).toBe(true);
  });
});

describe("bestPunishers", () => {
  it("picks the most damaging punisher that fits", () => {
    expect(bestPunishers(12, set.standing).map((x) => x.moveId)).toEqual(["s12"]);
    expect(bestPunishers(13, set.standing).map((x) => x.moveId)).toEqual(["s13"]);
    expect(bestPunishers(11, set.standing).map((x) => x.moveId)).toEqual(["s10"]);
  });
  it("prefers launchers, and accepts every launcher that fits", () => {
    expect(bestPunishers(14, set.standing).map((x) => x.moveId)).toEqual(["s14L"]);
    expect(bestPunishers(18, set.standing).map((x) => x.moveId)).toEqual(["s14L", "s15L"]);
  });
  it("does not depend on list order", () => {
    const shuffled = [...set.standing].reverse();
    expect(bestPunishers(13, shuffled).map((x) => x.moveId)).toEqual(["s13"]);
  });
  it("returns nothing for safe moves or windows faster than every punisher", () => {
    expect(bestPunishers(null, set.standing)).toEqual([]);
    expect(bestPunishers(10, set.crouching)).toEqual([]);
  });
});

describe("grade", () => {
  it("accepts the best punish", () => {
    const r = grade(move({ block: { raw: "-13", value: -13 } }), "s13", set);
    expect(r.correct).toBe(true);
    expect(r.window).toBe(13);
  });
  it("rejects a punisher that is too slow", () => {
    const r = grade(move({ block: { raw: "-12", value: -12 } }), "s15L", set);
    expect(r.correct).toBe(false);
    expect(r.explanation).toMatch(/Too slow/);
  });
  it("rejects a punisher that works but is not the best", () => {
    const r = grade(move({ block: { raw: "-15", value: -15 } }), "s10", set);
    expect(r.correct).toBe(false);
    expect(r.explanation).toMatch(/works, but .*launches/);
  });
  it("expects 'not punishable' on safe moves", () => {
    expect(grade(move({ block: { raw: "-6", value: -6 } }), NOT_PUNISHABLE, set).correct).toBe(true);
    expect(grade(move({ block: { raw: "-6", value: -6 } }), "s10", set).correct).toBe(false);
  });
  it("rejects 'not punishable' on punishable moves", () => {
    expect(grade(move(), NOT_PUNISHABLE, set).correct).toBe(false);
  });
  it("uses crouching punishers after a low", () => {
    const r = grade(move({ lastHit: "L", block: { raw: "-15", value: -15 } }), "c15", set);
    expect(r.correct).toBe(true);
    expect(r.stance).toBe("crouching");
  });
});

describe("with real data", () => {
  it("resolves every Kunimitsu punisher from frame data", async () => {
    const kuni = await getPunishers("kunimitsu");
    expect(kuni.source).toBe("curated");
    expect(kuni.standing.length).toBeGreaterThan(0);
    expect(kuni.crouching.length).toBeGreaterThan(0);
    for (const list of [kuni.standing, kuni.crouching]) {
      const startups = list.map((x) => x.startup);
      expect(startups).toEqual([...startups].sort((a, b) => a - b)); // ordered fastest first
    }
  });

  it("punishes -14 with Kunimitsu's i14 launcher (f,n,df+2)", async () => {
    const kuni = await getPunishers("kunimitsu");
    const best = bestPunishers(14, kuni.standing).map((x) => x.moveId);
    expect(best).toEqual(["Kunimitsu-f,d,df+2"]);
    expect(bestPunishers(13, kuni.standing).map((x) => x.moveId)).toEqual(["Kunimitsu-f+2,3"]);
    // At -15 every launcher that fits counts, including f,n,df+2.
    expect(bestPunishers(15, kuni.standing).map((x) => x.moveId)).toEqual([
      "Kunimitsu-f,d,df+2", "Kunimitsu-df+2", "Kunimitsu-uf+3",
    ]);
  });

  it("keeps Kunimitsu's bufferable f,n,df+2 at i14", async () => {
    const kuni = await getPunishers("kunimitsu");
    const fndf2 = kuni.standing.find((p) => p.moveId === "Kunimitsu-f,d,df+2");
    expect(fndf2?.startup).toBe(14);
  });

  it("treats Kazuya's electric as an i13 punish, not i11", async () => {
    const kaz = await getPunishers("kazuya");
    const ewgf = kaz.standing.find((p) => p.input === "f,n,d,df+2");
    expect(ewgf?.startup).toBe(13);
    expect(ewgf?.listedStartup).toBe(11);
    // So an 11 or 12 frame window can't be punished with it.
    expect(bestPunishers(12, kaz.standing).some((p) => p.input === "f,n,d,df+2")).toBe(false);
  });

  it("uses Clive's df+2 as the 15f punish, not df+2,2,2", async () => {
    const clive = await getPunishers("clive");
    const inputs = clive.standing.map((p) => p.input);
    expect(inputs).toContain("df+2");
    expect(inputs).not.toContain("df+2,2,2");
  });

  it("derives a punisher list for every character", async () => {
    for (const c of await listCharacters()) {
      const set = await getPunishers(c.slug);
      expect(set.standing.length, `${c.slug} standing`).toBeGreaterThan(0);
      expect(set.crouching.length, `${c.slug} crouching`).toBeGreaterThan(0);
      for (const p of [...set.standing, ...set.crouching]) {
        expect(p.startup).toBeGreaterThanOrEqual(10);
        expect(p.startup).toBeLessThanOrEqual(15);
      }
    }
  });

  it("builds a full lesson with a mix of punishable and safe moves", async () => {
    const [kazuya, kuni] = await Promise.all([getCharacter("kazuya"), getPunishers("kunimitsu")]);
    const lesson = buildLesson(kazuya, kuni);
    expect(lesson.questions).toHaveLength(8);
    expect(new Set(lesson.questions.map((q) => q.moveId)).size).toBe(8);
    const moves = lesson.questions.map((q) => kazuya.moves.find((m) => m.id === q.moveId)!);
    expect(moves.filter((m) => punishWindow(m) === null)).toHaveLength(2);
  });

  it("rejects unknown or unsafe slugs", async () => {
    await expect(getCharacter("../package")).rejects.toThrow(/Unknown character/);
    await expect(getCharacter("generic")).rejects.toThrow(/Unknown character/);
  });
});
