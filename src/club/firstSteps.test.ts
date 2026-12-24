import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exportSave, importSave, newSave, type Save } from "../core/save";
import { indexCatalog } from "../data/catalog";
import type { RawCatalog } from "../data/types";
import { buyPack, packRng, revealPack } from "../economy/packs";
import { wayOut } from "../ui/pack/wayOut";
import { firstScreen, firstStep, withWelcome } from "./firstSteps";
import { autoBuild, emptySquad, isComplete } from "./squad";
import { startNextSeason } from "../modes/season";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const NOW = 1_800_000_000_000;

const club = {
  name: "Racing Colmar", short: "COL", founded: NOW,
  crest: { shape: "ecu", pattern: "uni", c1: "#c8102e", c2: "#f7f5f0", c3: "#f7f5f0", mono: "RC", stars: 0 },
} as const;
const fresh = (createdAt = NOW): Save => newSave(createdAt);
const founded = (createdAt = NOW): Save => ({ ...fresh(createdAt), club });
/** The welcome pack opened: its cards are the club's. */
const opened = (createdAt = NOW): Save => {
  const s = withWelcome(founded(createdAt), cat, NOW);
  return revealPack(s, s.pending[0]!.id, cat).save;
};
const teamOf = (s: Save) => autoBuild(Object.keys(s.owned).map((id) => cat.byId.get(id)!), s.squads.foot.formation, cat);
const built = (s: Save): Save => ({ ...s, squads: { foot: teamOf(s) } });
const played = (s: Save): Save => ({ ...s, stats: { ...s.stats, matches: 1 } });
/** What the phone keeps when the app is closed, read again. */
const reopened = (s: Save): Save => importSave(exportSave(s));

describe("firstStep", () => {
  it("sans club : le fonder", () => {
    expect(firstStep(fresh())).toBe("club");
    expect(firstScreen(fresh())).toEqual({ id: "onboarding" });
  });

  it("un club sans aucune carte : le pack de bienvenue, même fondé avant lui", () => {
    expect(firstStep(founded())).toBe("pack");
  });

  it("pack donné mais pas ouvert : l'ouvrir", () => {
    const s = withWelcome(founded(), cat, NOW);
    expect(s.pending.map((p) => p.pack)).toEqual(["bienvenue"]);
    expect(firstStep(s)).toBe("pack");
    expect(firstScreen(s)).toEqual({ id: "pack", pendingId: s.pending[0]!.id });
  });

  it("des cartes et un onze jamais composé : l'équipe", () => {
    expect(firstStep(opened())).toBe("equipe");
    expect(firstScreen(opened())).toEqual({ id: "squad" });
  });

  it("le onze composé et aucun match joué : l'équipe, puis l'avant-match une fois la saison tirée", () => {
    const s = built(opened());
    expect(firstStep(s)).toBe("match");
    expect(firstScreen(s)).toEqual({ id: "squad" });
    const drawn = startNextSeason(s, cat, NOW);
    expect(firstStep(reopened(drawn))).toBe("match");
    expect(firstScreen(reopened(drawn))).toEqual({ id: "prematch" });
  });

  it("le premier match joué, l'équipe même incomplète ensuite : le jeu", () => {
    const s = played(built(opened()));
    expect(firstStep(s)).toBe("jeu");
    expect(firstScreen(s)).toEqual({ id: "hub" });
    const holes = { ...s.squads.foot, xi: s.squads.foot.xi.map((id, i) => (i < 3 ? null : id)) };
    expect(firstStep({ ...s, squads: { foot: holes } })).toBe("jeu");
    expect(firstStep({ ...s, squads: { foot: { ...emptySquad(), bench: s.squads.foot.bench } } })).toBe("jeu");
  });

  it("un joueur qui a déjà ouvert des packs et tout vendu ne reçoit pas un nouveau pack", () => {
    const s = { ...built(opened()), owned: {}, squads: { foot: emptySquad() } };
    expect(firstStep(s)).toBe("jeu");
  });
});

describe("le pack de bienvenue", () => {
  it("est donné une seule fois, quoi qu'on ferme et rouvre", () => {
    let s = withWelcome(founded(), cat, NOW);
    const id = s.pending[0]!.id;
    for (let i = 0; i < 3; i++) s = withWelcome(reopened(s), cat, NOW + i);
    expect(s.pending.map((p) => p.id)).toEqual([id]);
    s = revealPack(s, id, cat).save;
    expect(withWelcome(reopened(s), cat, NOW)).toEqual(reopened(s));
    expect(Object.keys(s.owned)).toHaveLength(16);
    expect(buyPack(s, "bienvenue", packRng(s), cat, NOW)).toBe(s);
  });

  it("n'est pas donné à un joueur sans club", () => {
    const s = fresh();
    expect(withWelcome(s, cat, NOW)).toBe(s);
  });

  it("fait un onze complet, le meilleur joueur sur le terrain (10 graines)", () => {
    for (let seed = 0; seed < 10; seed++) {
      const s = opened(NOW + seed * 977);
      const best = Object.keys(s.owned).map((id) => cat.byId.get(id)!).sort((a, b) => b.note - a.note)[0]!;
      const team = teamOf(s);
      expect(isComplete(team), `graine ${seed}`).toBe(true);
      expect(team.xi, `graine ${seed}`).toContain(best.id);
    }
  });
});

describe("la sortie d'un pack", () => {
  it("le pack de bienvenue mène à l'équipe, les autres là où on les a pris", () => {
    expect(wayOut(1, "bienvenue")).toEqual({ t: "tab", tab: "squad" });
    expect(wayOut(2, "bienvenue")).toEqual({ t: "tab", tab: "squad" });
    expect(wayOut(2, "classique")).toEqual({ t: "pop" });
    expect(wayOut(1, "classique")).toEqual({ t: "tab", tab: "store" });
  });
});
