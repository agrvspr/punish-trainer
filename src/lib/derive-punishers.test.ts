import { describe, expect, it } from "vitest";
import { derivePunishers, effectiveStartup, isLauncher, punishCandidates, punishStance } from "./derive-punishers";
import type { CharacterData, Move } from "./types";

function mv(id: string, input: string, o: Partial<Move> = {}): Move {
  return {
    id: `Test-${id}`,
    input,
    name: null,
    parentId: null,
    hitLevels: "h",
    lastHit: "h",
    startup: 10,
    block: { raw: "-5", value: -5, crouch: false },
    damage: 10,
    hit: "+5",
    counterHit: null,
    notes: [],
    wikiUrl: "",
    ...o,
  };
}

const char = (moves: Move[]): CharacterData => ({ character: "Test", slug: "test", source: "", moves });

describe("punishStance", () => {
  it("accepts plain standing inputs, including motion inputs", () => {
    expect(punishStance("1,2")).toBe("standing");
    expect(punishStance("df+1,4")).toBe("standing");
    expect(punishStance("f,n,d,df+2")).toBe("standing");
  });
  it("accepts while-standing moves and crouch jabs", () => {
    expect(punishStance("ws1,2")).toBe("crouching");
    expect(punishStance("hFC.1")).toBe("crouching");
  });
  it("rejects stance, Heat, hold, dash and just-frame inputs", () => {
    for (const input of ["BT.1", "H.2+3", "f+2,H.1+2", "4,STB.2", "1,2,4*", "1,2:4", "2,2~3", "f,F+2", "f,f,F+3", "ws3,3,DF+3"]) {
      expect(punishStance(input), input).toBeNull();
    }
  });
});

describe("effectiveStartup", () => {
  it("adds the motion-input delay", () => {
    expect(effectiveStartup("f,n,d,df+2", 11)).toBe(13); // electric: i11 listed, i13 in practice
    expect(effectiveStartup("f,d,df+2", 14)).toBe(15);
    expect(effectiveStartup("f,n,b+2", 14)).toBe(15);
    expect(effectiveStartup("qcf+1", 13)).toBe(14);
  });
  it("adds no delay to bufferable motions", () => {
    expect(effectiveStartup("f,d,df+2", 14, ["Tornado", "Bufferable"])).toBe(14);
    expect(effectiveStartup("f,n,b+2", 14, ["Can be buffered"])).toBe(14);
    expect(effectiveStartup("db,n,f+2+4", 11, ["Cannot be buffered from crouch"])).toBe(12);
  });
  it("leaves normal inputs alone", () => {
    for (const input of ["1,2", "df+2", "f+2,3", "uf+4", "ws2,1", "f,b+2", "2,f+3", "hFC.1"]) {
      expect(effectiveStartup(input, 12), input).toBe(12);
    }
  });
});

describe("isLauncher", () => {
  it("needs a big airborne hit advantage", () => {
    expect(isLauncher(mv("a", "df+2", { hit: "+30a (+20)" }))).toBe(true);
    expect(isLauncher(mv("b", "f+2,3", { hit: "+20a (+11)" }))).toBe(false);
    expect(isLauncher(mv("c", "1", { hit: "+8" }))).toBe(false);
  });
});

describe("punishCandidates", () => {
  it("keeps strings only when they combo from the first hit", () => {
    const moves = [
      mv("1", "1", { hitLevels: "h" }),
      mv("1,2", "1,2", { parentId: "Test-1", hitLevels: "h,h", notes: ["Combo from 1st hit"] }),
      mv("2", "2", { startup: 12 }),
      mv("2,2", "2,2", { parentId: "Test-2", hitLevels: "h,m", startup: 12, notes: ["Combo from 1st CH"] }),
      mv("2,2,1", "2,2,1", { parentId: "Test-2,2", hitLevels: "h,m,m", startup: 12, notes: ["Combo from 2nd hit"] }),
    ];
    const inputs = punishCandidates(char(moves)).map((c) => c.move.input);
    expect(inputs).toContain("1,2");
    expect(inputs).not.toContain("2,2"); // only on counter hit
    expect(inputs).not.toContain("2,2,1"); // combos from the 2nd hit, but 2,2 doesn't combo
  });
  it("skips throws, slow moves and Heat Burst", () => {
    const moves = [
      mv("t", "1+3", { hitLevels: "t" }),
      mv("slow", "df+2", { startup: 16 }),
      mv("hb", "2+3", { startup: 13, name: "Heat Burst" }),
    ];
    expect(punishCandidates(char(moves))).toEqual([]);
  });
});

describe("launchers inside strings", () => {
  it("uses the launching hit, not the string that continues past it", () => {
    const moves = [
      mv("df+2", "df+2", { startup: 15, damage: 12, hit: "+30a" }),
      mv("df+2,2", "df+2,2", { parentId: "Test-df+2", hitLevels: "h,h", startup: 15, damage: 30, hit: "+40a", notes: ["Combo from 1st hit"] }),
    ];
    const inputs = punishCandidates(char(moves)).map((c) => c.move.input);
    expect(inputs).toEqual(["df+2"]);
  });
  it("keeps a slower launcher even if a faster one does more damage", () => {
    const moves = [
      mv("1", "1", { startup: 10, damage: 20 }),
      mv("df+1,2", "df+1,2", { startup: 14, damage: 38, hit: "+30a" }),
      mv("df+2", "df+2", { startup: 15, damage: 12, hit: "+30a" }),
      mv("big", "uf+4", { startup: 15, damage: 60 }), // more damage, but not a launcher
    ];
    expect(derivePunishers(char(moves)).standing.map((p) => p.input)).toEqual(["1", "df+1,2", "df+2"]);
  });
});

describe("derivePunishers", () => {
  it("buckets motion inputs by their real startup", () => {
    const moves = [
      mv("1", "1", { startup: 10, damage: 20 }),
      mv("ewgf", "f,n,d,df+2", { startup: 11, damage: 20, hit: "+39a" }),
    ];
    const ewgf = derivePunishers(char(moves)).standing.find((p) => p.input === "f,n,d,df+2")!;
    expect(ewgf.startup).toBe(13);
    expect(ewgf.listedStartup).toBe(11);
  });

  it("keeps a slower punish only if it beats everything faster", () => {
    const moves = [
      mv("1", "1", { startup: 10, damage: 20 }),
      mv("df+1", "df+1", { startup: 13, damage: 12 }), // slower and weaker: dropped
      mv("df+2", "df+2", { startup: 15, damage: 13, hit: "+30a" }), // launcher: kept
    ];
    const set = derivePunishers(char(moves));
    expect(set.source).toBe("auto");
    expect(set.standing.map((p) => p.input)).toEqual(["1", "df+2"]);
    expect(set.standing[1].launcher).toBe(true);
  });
  it("fills in generic moves the character doesn't have", () => {
    const generic = char([mv("g1", "hFC.1", { hitLevels: "sl", damage: 5 }), mv("g2", "1", { damage: 99 })]);
    const set = derivePunishers(char([mv("1", "1", { damage: 20 })]), generic);
    expect(set.crouching.map((p) => p.input)).toEqual(["hFC.1"]);
    expect(set.standing.map((p) => p.damage)).toEqual([20]); // own "1" wins over generic "1"
  });
});
