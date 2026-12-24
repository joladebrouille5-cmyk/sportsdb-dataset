import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeRng } from "../core/rng";
import { rollWelcome } from "../economy/packs";
import { indexCatalog } from "../data/catalog";
import type { Card, Catalog, FootPos, RawCatalog } from "../data/types";
import { chemistryFactor, squadChemistry } from "./chemistry";
import { FORMATION_IDS, FORMATIONS, type FormationId } from "./formations";
import {
  autoBuild, changeFormation, emptySquad, ensurePlayable, firstTeam, fit, inSquad, isComplete, placeCard, removeCard,
  squadNote, type Squad,
} from "./squad";

const card = (id: string, pos: FootPos, note: number, name = id): Card => ({
  id, pid: id, sport: "foot", name, short: name, pos, note, rarity: 0, stats: [1, 1, 1], nation: "fr",
  club: "c", league: "l", born: null, img: "", imgHi: null, facts: [],
});
const catalogOf = (cards: Card[]): Catalog =>
  indexCatalog({ version: "t", cards, clubs: {}, leagues: {}, nations: {}, backdrops: [] });

const full = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);

/** One card at each position of the 4-3-3, all rated `note`: ids p0 to p10. */
const eleven = (note = 80) => FORMATIONS["4-3-3"].map((s, i) => card(`p${i}`, s.pos, note));
/** Cards with nothing in common: no collectif to look for. */
const apart = (cards: Card[]) => cards.map((c) => ({ ...c, club: "", league: "", nation: "" }));
const xiOf = (cards: Card[], cat = catalogOf(cards)) => autoBuild(cards, "4-3-3", cat);
const ids = (s: Squad) => [...s.xi, ...s.bench].filter((id) => id !== null);
const posIn = (s: Squad, cat: Catalog) => s.xi.map((id) => (id === null ? null : cat.byId.get(id)!.pos));

describe("fit", () => {
  const at = (from: FootPos, to: FootPos) => fit(card("x", from, 70), to);

  it("vaut 1 au poste, 0,9 au poste voisin, 0,8 ailleurs", () => {
    expect(at("MC", "MC")).toBe(1);
    const near: [FootPos, FootPos][] = [
      ["DC", "DD"], ["DC", "DG"], ["DC", "MDC"], ["DD", "DG"], ["DD", "AD"], ["DG", "AG"], ["MDC", "MC"],
      ["MC", "MOC"], ["MOC", "BU"], ["MOC", "AG"], ["MOC", "AD"], ["AG", "AD"], ["AG", "BU"], ["AD", "BU"],
    ];
    for (const [a, b] of near) expect([at(a, b), at(b, a)], `${a}/${b}`).toEqual([0.9, 0.9]);
    for (const [a, b] of [["DD", "AG"], ["DC", "MC"], ["MDC", "MOC"], ["MC", "BU"], ["DG", "AD"]] as const) {
      expect([at(a, b), at(b, a)], `${a}/${b}`).toEqual([0.8, 0.8]);
    }
  });
  it("un gardien hors des cages, ou un joueur de champ dedans : 0,8", () => {
    for (const s of FORMATIONS["4-4-2"].slice(1)) {
      expect(at("G", s.pos)).toBe(0.8);
      expect(at(s.pos, "G")).toBe(0.8);
    }
  });
});

describe("autoBuild", () => {
  it("sur tout le catalogue : un gardien dans les cages, aucun trou, chacun à son poste, 16 joueurs", () => {
    for (const f of FORMATION_IDS) {
      const s = autoBuild(full.cards, f, full);
      expect(s.formation).toBe(f);
      expect(isComplete(s)).toBe(true);
      expect(posIn(s, full)).toEqual(FORMATIONS[f].map((slot) => slot.pos));
      expect(new Set(ids(s)).size).toBe(16);
      const bench = s.bench.map((id) => full.byId.get(id!)!.pos);
      expect(bench.filter((p) => p === "G")).toEqual(["G"]);
      expect(bench[0]).toBe("G");
    }
  });
  it("préfère un coéquipier à peine moins bon, pas un coéquipier bien plus faible", () => {
    const rest = eleven().filter((c) => c.pos !== "BU");
    const stranger = { ...card("stranger", "BU", 81), club: "x", league: "x", nation: "x" };
    expect(xiOf([...rest, stranger, card("mate", "BU", 80)]).xi[9]).toBe("mate");
    expect(xiOf([...rest, stranger, card("mate", "BU", 60)]).xi[9]).toBe("stranger");
  });
  it("échange deux titulaires quand le collectif y gagne", () => {
    // Two centre backs: each one next to the full back of their own club.
    const clubs = ["g", "x", "b", "a", "b", "m", "m", "m", "f", "f", "f"];
    const nations = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"];
    const cards = eleven().map((c, i) => ({ ...c, club: clubs[i]!, league: clubs[i]!, nation: nations[i]! }));
    cards[1] = { ...cards[1]!, club: "a", league: "a" };
    const s = xiOf(cards);
    // DD (p1, club a) wants DC p3 (club a) at slot 2; DG (p4, club b) wants DC p2 (club b) at slot 3.
    expect(s.xi.slice(1, 5)).toEqual(["p1", "p3", "p2", "p4"]);
  });
  it("ne fait jamais entrer un joueur de champ dans les cages, ni sortir le gardien, pour le collectif", () => {
    // So weak a goalkeeper that the 5 points protect nothing: in goal, a team mate would be worth 72, over 45.
    const keeper = { ...card("gk", "G", 50), club: "x", league: "x", nation: "x" };
    const cards = [...eleven().filter((c) => c.pos !== "G"), keeper, card("mate", "DC", 90)];
    expect(xiOf(cards).xi[0]).toBe("gk");
  });
  /** Note × fit of the player at a slot. */
  const worth = (cat: Catalog, f: FormationId, id: string, i: number) =>
    cat.byId.get(id)!.note * fit(cat.byId.get(id)!, FORMATIONS[f][i]!.pos);

  it("aucune place ne cède plus de 5 points de note au collectif", () => {
    const rng = makeRng(13);
    const collections = [full.cards, ...[20, 40, 200].map((n) => rng.shuffle(full.cards).slice(0, n))];
    for (const cards of collections) {
      for (const f of FORMATION_IDS) {
        // Without anything in common, the same cards give the best eleven by note alone.
        const plain = autoBuild(apart(cards), f, full);
        autoBuild(cards, f, full).xi.forEach((id, i) => {
          expect(worth(full, f, id!, i), `${cards.length} cartes, ${f}, créneau ${i}`)
            .toBeGreaterThanOrEqual(worth(full, f, plain.xi[i]!, i) - 5);
        });
      }
    }
  });
  it("sur tout le catalogue : aucun échange permis ne fait monter note × collectif", () => {
    const strength = (s: Squad) => squadNote(s, full) * chemistryFactor(squadChemistry(s, full).total);
    for (const f of FORMATION_IDS) {
      const s = autoBuild(full.cards, f, full);
      const plain = autoBuild(apart(full.cards), f, full);
      const floor = plain.xi.map((id, i) => worth(full, f, id!, i) - 5);
      const reached = strength(s);
      const keeper = (id: string) => full.byId.get(id)!.pos === "G";
      let top = 0;
      for (let i = 0; i < 11; i++) {
        for (const c of full.cards) {
          if (s.xi.includes(c.id) || keeper(c.id) !== (i === 0) || worth(full, f, c.id, i) < floor[i]!) continue;
          top = Math.max(top, strength({ ...s, xi: s.xi.map((id, k) => (k === i ? c.id : id)) }));
        }
        for (let j = i + 1; i > 0 && j < 11; j++) {
          if (worth(full, f, s.xi[j]!, i) < floor[i]! || worth(full, f, s.xi[i]!, j) < floor[j]!) continue;
          top = Math.max(top, strength(placeCard(s, s.xi[i]!, { zone: "xi", index: j })));
        }
      }
      expect(top, f).toBeLessThanOrEqual(reached);
    }
  }, 30_000);
  it("reste rapide sur tout le catalogue", () => {
    // A loose guard: the real figure is well below, and a slow machine must not break it.
    for (const f of FORMATION_IDS) {
      const start = performance.now();
      autoBuild(full.cards, f, full);
      expect(performance.now() - start, f).toBeLessThan(500);
    }
  });
  it("ne dépend pas de l'ordre des cartes", () => {
    expect(autoBuild([...full.cards].reverse(), "4-3-3", full)).toEqual(autoBuild(full.cards, "4-3-3", full));
  });
  it("trouve la meilleure répartition, là où un choix créneau par créneau se trompe", () => {
    // 90 at DC is the best card for MDC too (81), but leaves DC to a 60: swapping gives 90 + 79.
    const cards = [...eleven().filter((c) => c.pos !== "DC" && c.pos !== "MDC"),
      card("star", "DC", 90), card("dc", "DC", 80), card("mdc", "MDC", 79), card("weak", "DC", 60)];
    const cat = catalogOf(cards);
    const s = xiOf(cards, cat);
    const at = (pos: FootPos) => s.xi.filter((_, i) => FORMATIONS["4-3-3"][i]!.pos === pos).sort();
    expect(at("DC")).toEqual(["dc", "star"]);
    expect(at("MDC")).toEqual(["mdc"]);
  });
  it("à valeur égale, prend la meilleure note, puis le nom", () => {
    const rest = eleven(99).filter((c) => c.pos !== "BU");
    // 100 × 0,9 = 90 × 1, and nobody else would give up their place to either.
    expect(xiOf(apart([...rest, card("a", "BU", 90), card("b", "MOC", 100)])).xi[9]).toBe("b");
    expect(xiOf([...rest, card("1", "BU", 70, "Zoé"), card("2", "BU", 70, "Abel")]).xi[9]).toBe("2");
  });
  it("garde le seul gardien dans les cages, même faible à côté d'un joueur de champ libre", () => {
    const cards = [...eleven(90).filter((c) => c.pos !== "G"), card("gk", "G", 50), card("extra", "BU", 90)];
    expect(xiOf(cards).xi[0]).toBe("gk");
  });
  it("sans gardien, met un joueur de champ dans les cages", () => {
    const cards = [...eleven().filter((c) => c.pos !== "G"), card("extra", "DC", 60)];
    const s = xiOf(cards);
    expect(isComplete(s)).toBe(true);
    expect(s.bench).toEqual([null, null, null, null, null]);
  });
  it("sans carte, rend une équipe vide", () => {
    expect(autoBuild([], "3-5-2", full)).toEqual(emptySquad("3-5-2"));
  });
  it("avec moins de 11 cartes, les place toutes et laisse le reste vide", () => {
    const s = xiOf(eleven().slice(0, 4));
    expect(s.xi.slice(0, 4)).toEqual(["p0", "p1", "p2", "p3"]);
    expect(s.xi.slice(4)).toEqual(Array(7).fill(null));
  });
  it("avec 11 cartes tout juste, le banc reste vide", () => {
    const s = xiOf(eleven());
    expect(isComplete(s)).toBe(true);
    expect(s.bench).toEqual(Array(5).fill(null));
  });
  it("compose un banc : un gardien, puis défense, milieu, attaque et le meilleur restant", () => {
    const cards = [...eleven(90), card("g2", "G", 60), card("g3", "G", 59), card("d", "DG", 61),
      card("m", "MC", 62), card("a", "AG", 63), card("x", "BU", 80), card("y", "BU", 79)];
    expect(xiOf(cards).bench).toEqual(["g2", "d", "m", "x", "y"]);
  });
});

describe("placeCard", () => {
  const s: Squad = { formation: "4-3-3", xi: ["a", "b", null, null, null, null, null, null, null, null, null],
    bench: ["r", null, null, null, null] };

  it("échange un remplaçant et un titulaire", () => {
    const next = placeCard(s, "r", { zone: "xi", index: 1 });
    expect(next.xi[1]).toBe("r");
    expect(next.bench[0]).toBe("b");
    expect(s.xi[1]).toBe("b");
    expect(s.bench[0]).toBe("r");
  });
  it("échange deux titulaires", () => {
    expect(placeCard(s, "a", { zone: "xi", index: 1 }).xi.slice(0, 2)).toEqual(["b", "a"]);
  });
  it("monte un remplaçant sur une place vide", () => {
    const next = placeCard(s, "r", { zone: "xi", index: 2 });
    expect(next.xi[2]).toBe("r");
    expect(next.bench[0]).toBeNull();
  });
  it("une carte venue d'ailleurs prend la place, l'occupant sort de l'équipe", () => {
    const next = placeCard(s, "n", { zone: "xi", index: 0 });
    expect(next.xi[0]).toBe("n");
    expect(inSquad(next, "a")).toBe(false);
  });
  it("ne change rien pour une carte déjà à sa place, ni pour une place qui n'existe pas", () => {
    expect(placeCard(s, "a", { zone: "xi", index: 0 })).toBe(s);
    expect(placeCard(s, "a", { zone: "xi", index: 11 })).toBe(s);
    expect(placeCard(s, "a", { zone: "bench", index: -1 })).toBe(s);
  });
});

describe("changeFormation", () => {
  const start = autoBuild(full.cards, "4-3-3", full);

  it("garde les 11 mêmes joueurs et le banc", () => {
    for (const f of FORMATION_IDS) {
      const next = changeFormation(start, f, full);
      expect(next.formation).toBe(f);
      expect([...next.xi].sort()).toEqual([...start.xi].sort());
      expect(next.bench).toEqual(start.bench);
      expect(next.xi[0]).toBe(start.xi[0]);
    }
  });
  /** An eleven on the slots of a formation, each card at the slot's position: [note, …] in slot order. */
  const lineUp = (f: FormationId, notes: number[]) => {
    const players = FORMATIONS[f].map((slot, i) => card(`p${i}`, slot.pos, notes[i]!));
    const squad: Squad = { ...emptySquad(f), xi: players.map((c) => c.id) };
    return { squad, cat: catalogOf(players) };
  };
  /** Who plays away from their position after the change, as « MDC→BU ». */
  const moves = (from: FormationId, notes: number[], to: FormationId) => {
    const { squad, cat } = lineUp(from, notes);
    return changeFormation(squad, to, cat).xi.flatMap((id, i) => {
      const was = cat.byId.get(id!)!.pos;
      const is = FORMATIONS[to][i]!.pos;
      return was === is ? [] : [`${was}→${is}`];
    }).sort();
  };
  // The ratings of the catalogue's best elevens.
  const in433 = [94, 94, 93, 91, 92, 92, 96, 92, 96, 97, 95];
  const in442 = [94, 94, 93, 91, 92, 96, 92, 92, 95, 97, 97];
  const in532 = [94, 94, 93, 91, 89, 92, 92, 96, 92, 97, 97];

  it("4-3-3 → 4-4-2 : seul le milieu en trop change de poste, en attaque", () => {
    expect(moves("4-3-3", in433, "4-4-2")).toEqual(["MDC→BU"]);
  });
  it("4-3-3 → 3-5-2 : le latéral gauche monte d'un cran, l'ailier passe en pointe", () => {
    expect(moves("4-3-3", in433, "3-5-2")).toEqual(["AG→BU", "DD→DC", "DG→AG"]);
  });
  it("4-4-2 → 4-3-3 : seul un attaquant change de poste, au milieu", () => {
    expect(moves("4-4-2", in442, "4-3-3")).toEqual(["BU→MDC"]);
  });
  it("5-3-2 → 3-5-2 : les deux latéraux montent sur les côtés", () => {
    expect(moves("5-3-2", in532, "3-5-2")).toEqual(["DD→AD", "DG→AG"]);
  });
  it("d'une formation à l'autre : les 11 mêmes, le gardien aux cages", () => {
    for (const from of FORMATION_IDS) {
      const s = autoBuild(full.cards, from, full);
      for (const to of FORMATION_IDS.filter((f) => f !== from)) {
        const next = changeFormation(s, to, full);
        expect([...next.xi].sort(), `${from} → ${to}`).toEqual([...s.xi].sort());
        expect(next.xi[0], `${from} → ${to}`).toBe(s.xi[0]);
      }
    }
  });
  it("laisse chacun de son côté", () => {
    const next = changeFormation(start, "4-2-3-1", full);
    // Goalkeeper and back four: the same slots in both formations.
    expect(next.xi.slice(0, 5)).toEqual(start.xi.slice(0, 5));
    expect(changeFormation(next, "4-3-3", full).xi.slice(0, 5)).toEqual(start.xi.slice(0, 5));
  });
  it("rend la même équipe pour la même formation", () => {
    expect(changeFormation(start, "4-3-3", full)).toBe(start);
  });
  it("garde les trous et les joueurs d'une équipe incomplète", () => {
    const short = removeCard(removeCard(start, start.xi[0]!), start.xi[9]!);
    const next = changeFormation(short, "5-3-2", full);
    expect(next.xi.filter((id) => id !== null).sort()).toEqual(short.xi.filter((id) => id !== null).sort());
    expect(next.xi[0]).toBeNull();
  });
});

describe("removeCard et ensurePlayable", () => {
  const cards = [...eleven(), card("sub", "BU", 70), card("better", "BU", 75), card("worse", "BU", 65)];
  const cat = catalogOf(cards);
  const base = placeCard(xiOf(eleven(), cat), "sub", { zone: "bench", index: 0 });

  it("removeCard laisse un trou, comblé par la meilleure carte hors de l'équipe", () => {
    const holed = removeCard(base, "p9");
    expect(isComplete(holed)).toBe(false);
    expect(inSquad(holed, "p9")).toBe(false);
    const played = ensurePlayable(holed, cards.filter((c) => c.id !== "p9"), cat);
    expect(played.xi[9]).toBe("better");
    expect(played.bench[0]).toBe("sub");
    expect(isComplete(played)).toBe(true);
  });
  it("puise sur le banc quand il n'y a personne d'autre", () => {
    const owned = cards.filter((c) => !["p9", "better", "worse"].includes(c.id));
    const played = ensurePlayable(removeCard(base, "p9"), owned, cat);
    expect(played.xi[9]).toBe("sub");
    expect(played.bench[0]).toBeNull();
  });
  it("puise aussi sur le banc quand il ne reste qu'un gardien dehors", () => {
    const owned = [...cards.filter((c) => !["p9", "better", "worse"].includes(c.id)), card("g2", "G", 90)];
    const played = ensurePlayable(removeCard(base, "p9"), owned, catalogOf([...cards, card("g2", "G", 90)]));
    expect(played.xi[9]).toBe("sub");
    expect(played.bench[0]).toBeNull();
  });
  it("fait monter le gardien du banc plutôt que de mettre un joueur de champ dans les cages", () => {
    const owned = [...cards, card("g2", "G", 55)];
    const c = catalogOf(owned);
    const s = removeCard(placeCard(base, "g2", { zone: "bench", index: 1 }), "p0");
    const played = ensurePlayable(s, owned.filter((x) => x.id !== "p0"), c);
    expect(played.xi[0]).toBe("g2");
    expect(played.bench[1]).toBeNull();
  });
  it("retire les cartes que le joueur n'a pas, ou qui ont quitté le catalogue", () => {
    const s = placeCard(placeCard(base, "gone", { zone: "xi", index: 9 }), "p8", { zone: "bench", index: 3 });
    const owned = cards.filter((c) => c.id !== "p9" && c.id !== "p8" && c.id !== "sub");
    const played = ensurePlayable(s, owned, cat);
    for (const id of ["gone", "p8", "sub"]) expect(inSquad(played, id)).toBe(false);
    expect(isComplete(played)).toBe(true);
  });
  it("avec moins de 11 cartes possédées, remplit ce qu'il peut", () => {
    const played = ensurePlayable(emptySquad(), cards.slice(0, 3), cat);
    expect(played.xi.filter((id) => id !== null)).toHaveLength(3);
    expect(isComplete(played)).toBe(false);
  });
  it("rend la même équipe quand il n'y a rien à faire", () => {
    expect(ensurePlayable(base, cards, cat)).toBe(base);
    const empty = emptySquad();
    expect(ensurePlayable(empty, [], cat)).toBe(empty);
    expect(removeCard(base, "nobody")).toBe(base);
  });
});

describe("squadNote", () => {
  const cards = eleven(80);
  const cat = catalogOf(cards);
  const s = xiOf(cards, cat);

  it("11 cartes notées 80 à leur poste donnent 80", () => {
    expect(squadNote(s, cat)).toBe(80);
  });
  it("compte le hors poste", () => {
    // Two strikers' places swapped with the keeper: e = 64 twice. m = 77,09 ; Σ = 9 × 2,91.
    expect(squadNote(placeCard(s, "p0", { zone: "xi", index: 9 }), cat)).toBe(79);
  });
  it("compte 0 pour un trou ou une carte disparue, et 0 pour une équipe vide", () => {
    expect(squadNote(emptySquad(), cat)).toBe(0);
    const holed = removeCard(s, "p9");
    expect(squadNote(holed, cat)).toBeLessThan(80);
    expect(squadNote(placeCard(holed, "gone", { zone: "xi", index: 9 }), cat)).toBe(squadNote(holed, cat));
  });
  it("combler un trou ne fait jamais baisser la note", () => {
    const withWeak = catalogOf([...cards, card("weak", "BU", 1)]);
    let squad = emptySquad();
    for (let i = 0; i < 11; i++) {
      const before = squadNote(squad, withWeak);
      expect(squadNote(placeCard(squad, "weak", { zone: "xi", index: i }), withWeak)).toBeGreaterThanOrEqual(before);
      squad = placeCard(squad, `p${i}`, { zone: "xi", index: i });
    }
  });
  it("ignore le banc", () => {
    expect(squadNote(placeCard(s, "p1", { zone: "bench", index: 0 }), cat))
      .toBe(squadNote(removeCard(s, "p1"), cat));
  });
});

describe("firstTeam", () => {
  const slots = FORMATIONS["4-3-3"].map((s) => s.pos);
  const welcome = (seed: number) => rollWelcome(makeRng(seed), full).map((id) => full.byId.get(id)!);

  it("met chaque titulaire à son poste, onze complet (200 packs de bienvenue)", () => {
    for (let seed = 0; seed < 200; seed++) {
      const cards = welcome(seed);
      const team = firstTeam(cards, "4-3-3", full);
      expect(posIn(team, full), `graine ${seed}`).toEqual(slots);
      expect(new Set(ids(team)).size, `graine ${seed}`).toBe(16);
    }
  });

  it("garde le meilleur joueur à chaque poste quand rien d’autre ne les sépare", () => {
    const cards = apart([...eleven(70), card("striker", "BU", 80), card("winger", "DC", 90)]);
    const team = firstTeam(cards, "4-3-3", catalogOf(cards));
    expect(team.xi[9]).toBe("striker");
    expect(team.xi.slice(1, 5)).toContain("winger");
    expect(team.xi).not.toContain("p9");
  });

  it("préfère le poste naturel à une meilleure note hors poste", () => {
    // « Équipe auto » mettrait le défenseur de 70 à droite de l’attaque, devant l’ailier de 56.
    const cards = apart([...eleven(70).filter((c) => c.pos !== "AD"), card("ad", "AD", 55), card("dc", "DC", 70)]);
    const cat = catalogOf(cards);
    expect(posIn(autoBuild(cards, "4-3-3", cat), cat)[8]).toBe("DC");
    expect(firstTeam(cards, "4-3-3", cat).xi[8]).toBe("ad");
  });

  it("faute de joueurs à tous les postes, compose comme « Équipe auto », sans trou", () => {
    const cards = apart([...eleven(70).filter((c) => c.pos !== "AD"), card("dc", "DC", 70)]);
    const cat = catalogOf(cards);
    const team = firstTeam(cards, "4-3-3", cat);
    expect(team).toEqual(autoBuild(cards, "4-3-3", cat));
    expect(isComplete(team)).toBe(true);
  });
});
