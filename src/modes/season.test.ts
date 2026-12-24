import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { squadChemistry } from "../club/chemistry";
import { shortName } from "../club/crest";
import { exportSave, importSave, migrate, newSave, type Save } from "../core/save";
import { indexCatalog } from "../data/catalog";
import type { RawCatalog } from "../data/types";
import {
  DIVISION_NOTE, matchSeed, newSeason, rivalSheet, seasonOutcome, standings, startNextSeason, teamSheet, userFixture,
  type SeasonState,
} from "./season";
import { TOWNS } from "./towns";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const DIVISIONS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const season = newSeason(10, 1, 1, cat);
const ids = (s: SeasonState) => ["user", ...s.clubs.map((c) => c.id)];

describe("le calendrier", () => {
  it("chaque club rencontre chacun des autres deux fois, une fois à domicile", () => {
    expect(season.fixtures).toHaveLength(30);
    for (const a of ids(season)) {
      for (const b of ids(season)) {
        if (a !== b) expect(season.fixtures.filter((f) => f.home === a && f.away === b)).toHaveLength(1);
      }
    }
  });

  it("10 journées, où chacun joue une fois et une seule", () => {
    for (let round = 1; round <= 10; round++) {
      const played = season.fixtures.filter((f) => f.round === round).flatMap((f) => [f.home, f.away]);
      expect(played.sort()).toEqual(ids(season).sort());
    }
  });

  it("le retour inverse l'aller, et on alterne à peu près domicile et extérieur", () => {
    for (const f of season.fixtures.filter((f) => f.round <= 5)) {
      expect(season.fixtures).toContainEqual({ round: f.round + 5, home: f.away, away: f.home, score: null });
    }
    for (const id of ids(season)) {
      const where = Array.from({ length: 10 }, (_, r) => (season.fixtures.some((f) => f.round === r + 1 && f.home === id) ? "D" : "E")).join("");
      expect(where).not.toMatch(/DDDD|EEEE/);
    }
  });

  it("commence à la première journée, sans score", () => {
    expect([season.number, season.division, season.round, season.done]).toEqual([1, 10, 1, false]);
    expect(season.fixtures.every((f) => f.score === null)).toBe(true);
    const next = userFixture(season)!;
    expect(next.round).toBe(1);
    expect([next.home, next.away]).toContain("user");
  });
});

describe("les rivaux", () => {
  it.each(DIVISIONS)("division %i : niveau, collectif, aucune carte en double, villes différentes", (division) => {
    for (const seed of [1, 2, 3, 4]) {
      const s = newSeason(division, 1, seed, cat);
      expect(s.clubs).toHaveLength(5);
      const target = DIVISION_NOTE[division]!;
      const mean = s.clubs.reduce((sum, c) => sum + c.note, 0) / 5;
      expect(Math.abs(mean - target)).toBeLessThanOrEqual(2);
      const offsets = [-3, -1, 0, 1, 3];
      s.clubs.map((c) => c.note).sort((a, b) => a - b).forEach((note, i) => {
        expect(Math.abs(note - target - offsets[i]!)).toBeLessThanOrEqual(2);
      });
      const cards: string[] = [];
      for (const club of s.clubs) {
        const chem = squadChemistry(club.squad, cat).total;
        expect(chem, `${club.name} ${seed}`).toBeGreaterThanOrEqual(30);
        expect(chem, `${club.name} ${seed}`).toBeLessThanOrEqual(80);
        expect(new Set(club.squad.xi.map((id) => cat.byId.get(id!)!.club)).size).toBeGreaterThanOrEqual(5);
        cards.push(...[...club.squad.xi, ...club.squad.bench].map((id) => id!));
      }
      expect(new Set(cards).size).toBe(80);
      expect(new Set(s.clubs.map((c) => c.id)).size).toBe(5);
      expect(new Set(s.clubs.map((c) => c.short)).size).toBe(5);
      expect(new Set(s.clubs.map((c) => c.crest.c1)).size).toBe(5);
    }
  });

  it("la même graine redonne la même saison", () => {
    expect(newSeason(5, 2, 9, cat)).toEqual(newSeason(5, 2, 9, cat));
    expect(newSeason(5, 2, 10, cat).clubs).not.toEqual(newSeason(5, 2, 9, cat).clubs);
  });

  it("aucun rival ne prend la ville ni le code du club du joueur", () => {
    const taken = newSeason(10, 1, 1, cat).clubs[0]!;
    const town = TOWNS.find((t) => taken.name.includes(t.name))!;
    const again = newSeason(10, 1, 1, cat, `Olympique ${town.name}`);
    expect(again.clubs.some((c) => c.name.includes(town.name))).toBe(false);
    expect(again.clubs.some((c) => c.short === shortName(town.name))).toBe(false);
  });

  it("pèse moins de 60 Ko dans la sauvegarde", () => {
    expect(JSON.stringify(newSeason(1, 1, 1, cat)).length).toBeLessThan(60_000);
  });
});

describe("la feuille de match", () => {
  const rival = season.clubs[0]!;

  it("résout les cartes, compte le collectif et garde l'habitude du rival", () => {
    const sheet = teamSheet(rival, rival.squad, cat);
    expect(sheet.xi.map((c) => c.id)).toEqual(rival.squad.xi);
    expect(sheet.bench.map((c) => c.id)).toEqual(rival.squad.bench);
    expect(sheet.chem).toEqual(squadChemistry(rival.squad, cat));
    expect([sheet.name, sheet.short, sheet.crest, sheet.style]).toEqual([rival.name, rival.short, rival.crest, rival.style]);
  });

  it("le club du joueur n'a pas d'habitude, et pas de match avec un trou", () => {
    const club = { name: "Racing Albi", short: "ALB", crest: rival.crest, founded: 0 };
    expect(teamSheet(club, rival.squad, cat).style).toBeNull();
    const holed = { ...rival.squad, xi: [null, ...rival.squad.xi.slice(1)] };
    expect(() => teamSheet(club, holed, cat)).toThrow();
  });

  it("un rival dont une carte a quitté le catalogue joue quand même à 11, au même niveau", () => {
    const xi = [...rival.squad.xi];
    xi[4] = "foot:partie";
    const sheet = teamSheet(rival, { ...rival.squad, xi }, cat);
    expect(sheet.xi).toHaveLength(11);
    expect(sheet.xi[0]!.pos).toBe("G");
    expect(Math.abs(sheet.xi[4]!.note - rival.note)).toBeLessThanOrEqual(5);
    expect(sheet.xi.filter((_, i) => i !== 4).map((c) => c.id)).toEqual(rival.squad.xi.filter((_, i) => i !== 4));
  });

  it("le remplaçant d'une carte partie n'est la carte d'aucun autre rival, ni d'un autre remplaçant", () => {
    // Every rival has lost its fifth starter, and would take the same stand-in were it alone.
    const holed = {
      ...season,
      clubs: season.clubs.map((c, k) => ({ ...c, note: rival.note, squad: { ...c.squad, xi: c.squad.xi.map((id, i) => (i === 4 ? `foot:partie-${k}` : id)) } })),
    };
    const cards = holed.clubs.flatMap((c) => {
      const sheet = rivalSheet(holed, c.id, cat);
      expect(sheet.xi).toHaveLength(11);
      return [...sheet.xi, ...sheet.bench].map((card) => card.id);
    });
    expect(new Set(cards).size).toBe(cards.length);
  });

  it("la graine d'un match vient de la saison, de la journée et des deux clubs", () => {
    const f = userFixture(season)!;
    expect(matchSeed(season, f)).toBe(matchSeed({ ...season }, { ...f }));
    expect(matchSeed(season, { ...f, round: 2 })).not.toBe(matchSeed(season, f));
    expect(matchSeed(season, { ...f, home: f.away, away: f.home })).not.toBe(matchSeed(season, f));
    expect(matchSeed({ ...season, seed: 2 }, f)).not.toBe(matchSeed(season, f));
  });
});

/** The season with these results, home then away; the other matches stay unplayed. */
function played(results: [home: string, away: string, gh: number, ga: number][]): SeasonState {
  return {
    ...season,
    fixtures: season.fixtures.map((f) => {
      const r = results.find(([h, a]) => h === f.home && a === f.away);
      return r ? { ...f, score: [r[2], r[3]] } : f;
    }),
  };
}

describe("le classement", () => {
  const [a, b, c, d, e] = season.clubs.map((x) => x.id) as [string, string, string, string, string];

  it("compte les points, les buts et la forme dans l'ordre des journées", () => {
    const home = season.fixtures.find((f) => f.home === "user")!;
    const back = season.fixtures.find((f) => f.away === "user" && f.home === home.away)!;
    const s = played([["user", home.away, 3, 1], [back.home, "user", 2, 2]]);
    const row = standings(s).find((r) => r.club === "user")!;
    const form = home.round < back.round ? ["V", "N"] : ["N", "V"];
    expect(row).toEqual({ club: "user", p: 2, w: 1, d: 1, l: 0, gf: 5, ga: 3, pts: 4, form });
  });

  it("points, puis différence, puis buts marqués, puis nom", () => {
    // a: 3 pts +2; b: 3 pts +1 with 3 goals; c: 3 pts +1 with 1 goal; then the losers: e -1, user -1 without a goal, d -2.
    const s = played([[a, d, 2, 0], [b, e, 3, 2], [c, "user", 1, 0]]);
    expect(standings(s).map((r) => r.club).slice(0, 3)).toEqual([a, b, c]);
    expect(standings(s).map((r) => r.club).slice(3)).toEqual([e, "user", d]);
    const names = season.clubs.map((x) => x.name).sort((x, y) => x.localeCompare(y, "fr"));
    const named = standings({ ...season, userName: "Zzz" }).map((r) => season.clubs.find((x) => x.id === r.club)?.name ?? "Zzz");
    expect(named).toEqual([...names, "Zzz"]);
  });
});

/** A finished season of this division in which the player ends at this rank. */
function ranked(division: number, rank: number): SeasonState {
  const rivals = season.clubs.map((c) => c.id);
  const order = [...rivals.slice(0, rank - 1), "user", ...rivals.slice(rank - 1)];
  return {
    ...season, division, round: 10, done: true,
    // The club higher in the order always wins.
    fixtures: season.fixtures.map((f) => ({
      ...f, score: order.indexOf(f.home) < order.indexOf(f.away) ? [1, 0] : [0, 1],
    })),
  };
}

describe("la fin de saison", () => {
  it("deux montées, deux descentes, et rien au-delà des Divisions 1 et 10", () => {
    const moves = (division: number) => [1, 2, 3, 4, 5, 6].map((rank) => seasonOutcome(ranked(division, rank)).move);
    expect(moves(5)).toEqual([1, 1, 0, 0, -1, -1]);
    expect(moves(1)).toEqual([0, 0, 0, 0, -1, -1]);
    expect(moves(10)).toEqual([1, 1, 0, 0, 0, 0]);
  });

  it("récompense le rang, d'autant plus que la division est haute", () => {
    const at = (division: number) => [1, 2, 3, 4, 5, 6].map((rank) => seasonOutcome(ranked(division, rank)));
    expect(at(10).map((o) => o.rank)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(at(10).map((o) => o.coins)).toEqual([3000, 2000, 1000, 1000, 500, 500]);
    expect(at(1).map((o) => o.coins)).toEqual([5700, 3800, 1900, 1900, 950, 950]);
    expect(at(10).map((o) => o.pack)).toEqual(["elite", "sport", null, null, null, null]);
  });
});

describe("la saison suivante", () => {
  const club = { name: "Racing Albi", short: "ALB", crest: season.clubs[0]!.crest, founded: 5 };
  const fresh: Save = { ...newSave(5), club };

  it("la première saison se joue en Division 10, sans rien donner", () => {
    const s = startNextSeason(fresh, cat, 100);
    expect([s.division, s.season!.number, s.season!.division, s.season!.userName]).toEqual([10, 1, 10, "Racing Albi"]);
    expect([s.coins, s.pending]).toEqual([fresh.coins, []]);
    expect(startNextSeason(fresh, cat, 999)).toEqual(s);
  });

  it("une saison en cours ne change pas", () => {
    const s = startNextSeason(fresh, cat, 100);
    expect(startNextSeason(s, cat, 200)).toBe(s);
  });

  it("paie, offre le pack, fait monter et tire cinq nouveaux rivaux, une seule fois", () => {
    const over: Save = { ...fresh, season: ranked(10, 1) };
    const s = startNextSeason(over, cat, 200);
    expect([s.division, s.season!.number, s.season!.division, s.season!.done]).toEqual([9, 2, 9, false]);
    expect(s.coins).toBe(fresh.coins + 3000);
    expect(s.pending.map((p) => [p.pack, p.at])).toEqual([["elite", 200]]);
    expect(s.economy.opened).toBe(1);
    expect(s.season!.clubs.map((c) => c.id)).not.toEqual(over.season!.clubs.map((c) => c.id));
    expect(startNextSeason(s, cat, 300)).toBe(s);
  });

  it("fait descendre", () => {
    const s = startNextSeason({ ...fresh, division: 4, season: ranked(4, 6) }, cat, 200);
    expect([s.division, s.season!.division]).toEqual([5, 5]);
    expect(s.pending).toEqual([]);
  });
});

describe("la saison dans la sauvegarde", () => {
  const s = startNextSeason({ ...newSave(5), club: { name: "Racing Albi", short: "ALB", crest: season.clubs[0]!.crest, founded: 5 } }, cat, 9);

  it("une sauvegarde neuve est en Division 10, sans saison", () => {
    expect([newSave(0).division, newSave(0).season]).toEqual([10, null]);
  });

  it("survit à l'aller-retour, matchs joués compris", () => {
    const fixtures = s.season!.fixtures.map((f, i) => (i < 3 ? { ...f, score: [i, 1] as [number, number] } : f));
    const save = { ...s, season: { ...s.season!, fixtures, round: 2 } };
    expect(importSave(exportSave(save))).toEqual(save);
  });

  it("une saison abîmée est abandonnée sans rien emporter d'autre", () => {
    const good = s.season!;
    const broken = [
      3, {}, { ...good, clubs: good.clubs.slice(1) }, { ...good, clubs: [...good.clubs.slice(1), good.clubs[1]] },
      { ...good, fixtures: good.fixtures.slice(1) }, { ...good, round: 11 }, { ...good, seed: "x" },
      { ...good, fixtures: [{ ...good.fixtures[0]!, home: "ghost" }, ...good.fixtures.slice(1)] },
      { ...good, fixtures: [{ ...good.fixtures[0]!, score: [1, -1] }, ...good.fixtures.slice(1)] },
    ];
    for (const season of broken) {
      const repaired = migrate({ ...s, coins: 77, division: 6, season });
      expect([repaired.season, repaired.division, repaired.coins]).toEqual([null, 6, 77]);
    }
  });

  it("sans un match du joueur et un seul à chaque journée, la saison est abandonnée", () => {
    const good = s.season!;
    const second = userFixture({ ...good, round: 2 })!;
    const fixtures = good.fixtures.map((f) => (f.round === 2 && f.home === second.home ? { ...f, round: 1 } : f));
    expect(migrate({ ...s, season: { ...good, fixtures } }).season).toBeNull();
  });

  it("la journée à jouer et la fin se lisent aux scores, quoi qu'en dise la sauvegarde", () => {
    const good = s.season!;
    const until = (round: number) => good.fixtures.map((f) => (f.round <= round ? { ...f, score: [1, 0] as [number, number] } : f));
    const at = (round: number, done: boolean, played: number) => {
      const { season } = migrate({ ...s, season: { ...good, round, done, fixtures: until(played) } });
      return [season!.round, season!.done];
    };
    expect(at(1, false, 3)).toEqual([4, false]);
    expect(at(7, true, 3)).toEqual([4, false]);
    expect(at(2, false, 10)).toEqual([10, true]);
  });

  it("répare la division, à partir de la saison s'il y en a une", () => {
    expect(migrate({ ...newSave(5), division: "x" }).division).toBe(10);
    expect(migrate({ ...newSave(5), division: 0 }).division).toBe(1);
    expect(migrate({ ...s, division: undefined, season: { ...s.season!, division: 4 } }).division).toBe(4);
  });
});
