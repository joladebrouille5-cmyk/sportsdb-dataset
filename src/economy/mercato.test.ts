import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { firstTeam } from "../club/squad";
import { FORMATIONS, fit } from "../club/formations";
import { makeRng } from "../core/rng";
import { migrate, newSave, type Save } from "../core/save";
import { indexCatalog } from "../data/catalog";
import type { RawCatalog } from "../data/types";
import { buyOffer, dailyMercato, offerState, reinforces, renewMercato, weakestSlot } from "./mercato";
import { PACKS, rollPack } from "./packs";
import { quickSellValue } from "./wallet";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const crest = { shape: "rond", pattern: "uni", c1: "#c8102e", c2: "#f7f5f0", c3: "#f7f5f0", mono: "RA", stars: 0 } as const;
const ids = rollPack(PACKS.bienvenue, makeRng(3), cat, 0).cards;
const save: Save = {
  ...newSave(5), coins: 20_000, club: { name: "Racing Albi", short: "ALB", crest, founded: 5 },
  owned: Object.fromEntries(ids.map((id) => [id, { at: 1, seen: true }])),
  squads: { foot: firstTeam(ids.map((id) => cat.byId.get(id)!), "4-3-3", cat) },
};
const card = (id: string) => cat.byId.get(id)!;

describe("le mercato du jour", () => {
  it("est le même pour le même jour et la même sauvegarde, un autre le lendemain", () => {
    expect(dailyMercato("2027-01-06", cat, save)).toEqual(dailyMercato("2027-01-06", cat, save));
    expect(dailyMercato("2027-01-07", cat, save).offers).not.toEqual(dailyMercato("2027-01-06", cat, save).offers);
  });

  it("propose 6 joueurs différents, aucun du club, au triple de leur prix de revente", () => {
    for (let d = 1; d <= 28; d++) {
      const { offers } = dailyMercato(`2027-02-${String(d).padStart(2, "0")}`, cat, save);
      expect(new Set(offers.map((o) => o.cardId)).size).toBe(6);
      for (const o of offers) {
        expect(save.owned[o.cardId]).toBeUndefined();
        expect(o.price).toBe(3 * quickSellValue(card(o.cardId)));
        expect(o.sold).toBe(false);
        expect(card(o.cardId).rarity).toBeGreaterThan(0);
      }
      const rest = offers.slice(1).map((o) => card(o.cardId).rarity).sort();
      expect([rest.slice(0, 2), rest.slice(2, 4)]).toEqual([[1, 1], [2, 2]]);
      expect(rest[4]).toBeGreaterThanOrEqual(2);
    }
  });

  it("met d'abord un renfort au poste le plus faible du onze", () => {
    const weak = weakestSlot(save.squads.foot, cat);
    const held = card(save.squads.foot.xi[weak]!);
    const slot = FORMATIONS[save.squads.foot.formation][weak]!;
    for (let d = 1; d <= 9; d++) {
      const first = card(dailyMercato(`2027-03-0${d}`, cat, save).offers[0]!.cardId);
      expect(first.pos).toBe(slot.pos);
      expect(first.note).toBeGreaterThan(held.note * fit(held, slot.pos));
    }
  });

  it("offre un Élite un jour sur cinq environ, en plus du renfort", () => {
    let elite = 0;
    for (let i = 0; i < 1000; i++) {
      const { offers } = dailyMercato(`j${i}`, cat, save);
      elite += offers.some((o) => card(o.cardId).rarity === 3) ? 1 : 0;
    }
    expect(elite / 1000).toBeGreaterThan(0.15);
    expect(elite / 1000).toBeLessThan(0.25);
  });
});

describe("renouveler et recruter", () => {
  const at = (d: number) => new Date(2027, 0, d, 9);
  const open = renewMercato(save, cat, at(6));

  it("garde les offres du jour et ne recule pas avec l'horloge", () => {
    expect(open.mercato!.day).toBe("2027-01-06");
    expect(renewMercato(open, cat, at(6))).toBe(open);
    expect(renewMercato(open, cat, at(4))).toBe(open);
    expect(renewMercato(open, cat, at(7)).mercato!.day).toBe("2027-01-07");
    const fresh = newSave(5);
    expect(renewMercato(fresh, cat, at(6))).toBe(fresh);
  });

  it("recrute : les pièces partent, la carte arrive, l'offre est prise", () => {
    const { cardId, price } = open.mercato!.offers[1]!;
    const next = buyOffer(open, 1, cat, 50);
    expect(next.coins).toBe(open.coins - price);
    expect(next.owned[cardId]).toEqual({ at: 50, seen: false });
    expect(next.mercato!.offers[1]!.sold).toBe(true);
    expect(buyOffer(next, 1, cat, 51)).toBe(next);
  });

  it("ne change rien sans les pièces, pour une carte déjà au club ou une offre inconnue", () => {
    const poor = { ...open, coins: 0 };
    expect(buyOffer(poor, 0, cat, 1)).toBe(poor);
    const had = { ...open, owned: { ...open.owned, [open.mercato!.offers[0]!.cardId]: { at: 1, seen: true } } };
    expect(buyOffer(had, 0, cat, 1)).toBe(had);
    expect(buyOffer(open, 9, cat, 1)).toBe(open);
  });

  it("attend que l'équipe ait été composée : sans onze, pas de renfort à comparer", () => {
    const unbuilt: Save = { ...save, squads: newSave(5).squads };
    expect(renewMercato(unbuilt, cat, at(6))).toBe(unbuilt);
    const built = renewMercato(save, cat, at(6));
    const first = card(built.mercato!.offers[0]!.cardId);
    expect(reinforces(built.squads.foot, first, cat)).toBe(first.pos);
  });

  it("tient pour prise une carte qui attend dans un pack pas ouvert", () => {
    const { cardId } = open.mercato!.offers[1]!;
    const waiting = { ...open, pending: [{ id: "gratuit-1", pack: "gratuit" as const, cards: [cardId], best: cardId, at: 3 }] };
    expect(offerState(waiting, waiting.mercato!.offers[1]!)).toBe("reserve");
    expect(buyOffer(waiting, 1, cat, 1)).toBe(waiting);
  });

  it("se relit, et un mercato abîmé est retiré seul", () => {
    expect(migrate(JSON.parse(JSON.stringify(open))).mercato).toEqual(open.mercato);
    for (const mercato of [3, { day: "x", offers: [] }, { day: "2027-01-06", offers: [{ cardId: 1 }] }]) {
      const s = migrate({ ...open, mercato });
      expect([s.mercato, s.coins]).toEqual([null, open.coins]);
    }
  });
});

describe("un renfort pour le onze tel qu'il est", () => {
  const squad = save.squads.foot;
  const weak = weakestSlot(squad, cat);
  const { pos } = FORMATIONS[squad.formation][weak]!;
  const best = cat.byPos.get(pos)!.reduce((a, b) => (b.note > a.note ? b : a));
  const worst = cat.byPos.get(pos)!.reduce((a, b) => (b.note < a.note ? b : a));

  it("vaut mieux que le moins bon titulaire de son poste", () => {
    expect(reinforces(squad, best, cat)).toBe(pos);
    expect(reinforces(squad, worst, cat)).toBeNull();
  });

  it("ne l'est plus une fois le onze renforcé", () => {
    const xi = squad.xi.map((id, i) => (FORMATIONS[squad.formation][i]!.pos === pos ? best.id : id));
    expect(reinforces({ ...squad, xi }, best, cat)).toBeNull();
  });

  it("n'en est pas un pour un poste que la tactique n'aligne pas, ni pour une équipe jamais composée", () => {
    const missing = cat.cards.find((c) => !FORMATIONS[squad.formation].some((s) => s.pos === c.pos))!;
    expect(reinforces(squad, missing, cat)).toBeNull();
    expect(reinforces(newSave(5).squads.foot, best, cat)).toBeNull();
  });
});
