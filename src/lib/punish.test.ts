import { describe, expect, it } from "vitest";
import { getCharacter, getPunishers } from "./data";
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

const p = (moveId: string, startup: number, damage = 20): Punisher => ({
  moveId, input: moveId, startup, damage, label: "",
});

const set: PunisherSet = {
  character: "Main",
  slug: "main",
  standing: [p("s10", 10), p("s12", 12), p("s13", 13), p("s15a", 15), p("s15b", 15)],
  crouching: [p("c11", 11), p("c15", 15)],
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
  it("picks the slowest punisher that still fits", () => {
    expect(bestPunishers(12, set.standing).map((x) => x.moveId)).toEqual(["s12"]);
    expect(bestPunishers(14, set.standing).map((x) => x.moveId)).toEqual(["s13"]);
    expect(bestPunishers(11, set.standing).map((x) => x.moveId)).toEqual(["s10"]);
  });
  it("returns every tie", () => {
    expect(bestPunishers(18, set.standing).map((x) => x.moveId)).toEqual(["s15a", "s15b"]);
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
    const r = grade(move({ block: { raw: "-12", value: -12 } }), "s15a", set);
    expect(r.correct).toBe(false);
    expect(r.explanation).toMatch(/Too slow/);
  });
  it("rejects a punisher that works but is not the best", () => {
    const r = grade(move({ block: { raw: "-15", value: -15 } }), "s10", set);
    expect(r.correct).toBe(false);
    expect(r.explanation).toMatch(/works, but/);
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
