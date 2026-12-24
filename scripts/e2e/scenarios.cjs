// Scenarios of shots.cjs and video.cjs. Each one opens a screen of the development build, prepares a save through
// window.__fc and chains gestures; `shot(name)` marks a moment to look at: a capture for shots.cjs, a pause in the
// video for video.cjs. The gestures (scrollTo, tap, drag, hold, wait) come from harness.cjs.

/** The save as the app holds it, with some fields replaced. */
const { actions } = require("./harness.cjs");

async function setSave(page, fields) {
  await page.evaluate((f) => window.__fc.setSave({ ...window.__fc.getSave(), ...f }), fields);
}

/**
 * What a card shows while `during` runs, frame by frame and without repeats: « recto Kane », « verso Kane », or
 * « verso vide » for a side that is turned to the eye with nothing on it.
 */
async function sidesShown(page, selector, during) {
  await page.evaluate((selector) => {
    const seen = (window.__sides = []);
    const look = () => {
      if (window.__sides !== seen) return;
      const card = document.querySelector(selector);
      const facing = new DOMMatrix(getComputedStyle(card.querySelector(".card-turn")).transform).m11;
      const shown = [...card.querySelectorAll(".card-side")].flatMap((side, i) => {
        if (getComputedStyle(side).visibility !== "visible" || (i === 0 ? facing : -facing) <= 0) return [];
        return `${i === 0 ? "recto" : "verso"} ${side.querySelector(".card-name")?.textContent ?? "vide"}`;
      });
      const now = shown.join(" et ") || "rien";
      if (seen.at(-1) !== now) seen.push(now);
      requestAnimationFrame(look);
    };
    look();
  }, selector);
  await during();
  return page.evaluate(() => {
    const seen = window.__sides;
    window.__sides = null;
    return seen;
  });
}

/**
 * A club of 200 cards, the same at every run: players of each rarity taken at regular steps down the ratings, a few
 * of the very best among them. Mbappé is one, and the latest to have come in.
 */
function clubOf200() {
  const { cards } = require("../../public/data/foot.json");
  const of = (rarity) => cards.filter((c) => c.rarity === rarity).sort((a, b) => b.note - a.note || (a.id < b.id ? -1 : 1));
  const every = (list, count, from = 0) =>
    Array.from({ length: count }, (_, i) => list[from + Math.floor((i * (list.length - from)) / count)]);
  const elite = of(3);
  const picked = [
    ...[1, 3, 4, 7, 10].map((i) => elite[i]),
    ...every(elite, 3, 30),
    ...every(of(2), 46, 3),
    ...every(of(1), 76, 1),
    ...every(of(0), 70, 2),
  ];
  const owned = {};
  const base = Date.UTC(2026, 11, 1, 12);
  picked.forEach((c, i) => (owned[c.id] = { at: base + i * 3_600_000, seen: true }));
  owned["foot:34162098"] = { at: Date.UTC(2026, 11, 21, 12), seen: true };
  return owned;
}

/** Scrolls a list by hand, so to speak: at a steady speed, in pixels per second. */
async function glide(page, selector, distance, speed = 700) {
  await page.evaluate(
    ({ selector, distance, speed }) =>
      new Promise((resolve) => {
        const list = document.querySelector(selector);
        const from = list.scrollTop;
        const start = performance.now();
        const step = (now) => {
          const t = Math.min(1, (now - start) / ((Math.abs(distance) / speed) * 1000));
          list.scrollTop = from + distance * (0.5 - Math.cos(Math.PI * t) / 2);
          if (t < 1) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      }),
    { selector, distance, speed },
  );
}

/**
 * The team screen's club: the players of one club (the best ones first), a few from its league and a handful from
 * elsewhere, so that the collectif shows its three kinds of links. `xi` is laid out as the 4-3-3 lists its places.
 */
function teamClub() {
  const { cards, clubs } = require("../../public/data/foot.json");
  const best = (list) => [...list].sort((a, b) => b.note - a.note || (a.id < b.id ? -1 : 1));
  const real = Object.values(clubs).find((c) => c.name === "Real Madrid").id;
  const taken = new Set();
  const pick = (pos, from, skip = 0) => {
    const c = best(cards.filter((c) => c.pos === pos && !taken.has(c.id) && from(c)))[skip];
    taken.add(c.id);
    return c.id;
  };
  const home = (c) => c.club === real;
  const league = (c) => c.league === "4335" && c.club !== real;
  const france = (c) => c.nation === "fr" && c.club !== real;
  const any = () => true;
  const xi = [
    pick("G", home), pick("DD", home), pick("DC", home), pick("DC", france), pick("DG", france),
    pick("MC", home), pick("MDC", league), pick("MC", any, 6), pick("AD", any, 2), pick("BU", home), pick("AG", home),
  ];
  const bench = [pick("G", any, 12), pick("DC", any, 9), pick("MC", league), pick("BU", any, 3), pick("AG", any, 8)];
  const owned = {};
  const base = Date.UTC(2026, 11, 1, 12);
  [...xi, ...bench].forEach((id, i) => (owned[id] = { at: base + i * 3_600_000, seen: true }));
  return { owned, squad: { formation: "4-3-3", xi, bench } };
}

/** That team with the rest of a club of 200 cards behind it. */
function teamSave() {
  const team = teamClub();
  return { owned: { ...clubOf200(), ...team.owned }, squads: { foot: team.squad }, coins: 3200 };
}

/** Moves the collection's list: to a place in pixels, or to its end. */
async function roll(page, wait, to) {
  await page.evaluate((to) => {
    const list = document.querySelector(".col-scroll");
    list.scrollTo({ top: to === "end" ? list.scrollHeight : to, behavior: "instant" });
  }, to);
  await wait(900);
}

/** A club founded, for the screens that carry its name and crest. */
const clubOf = (name, crest = {}) => ({
  name,
  short: "COL",
  crest: { shape: "ecu", pattern: "rayures", c1: "#c8102e", c2: "#f7f5f0", c3: "#f7f5f0", mono: "RC", stars: 0, ...crest },
  founded: Date.UTC(2026, 11, 1),
});

/** The team screen's save with a club of its own: what the hub opens on. */
const hubSave = () => ({ ...teamSave(), club: clubOf("Racing Colmar") });

module.exports = {
  // The store and the openings of packs, in their own file.
  ...require("./scenarios-packs.cjs")({ setSave, clubOf, clubOf200, teamSave }),
  // The match, before, during and after.
  ...require("./scenarios-match.cjs")({ setSave, clubOf, teamSave }),
  // The season and its end.
  ...require("./scenarios-season.cjs")({ clubOf, teamSave }),
  // From a new player to a club with its team.
  ...require("./scenarios-first.cjs")(),
  ...require("./scenarios-settings.cjs")({ setSave, clubOf, teamSave }),
  // The objectives and the mercato.
  ...require("./scenarios-objectives.cjs")({ setSave, clubOf, teamSave }),

  // The home of the club. The video opens on its arrival (ten seconds), then goes through its states.
  hub: {
    // What perf.cjs times: the arrival on the hub from the collection, then its main button.
    perf: {
      tab: 4,
      ready: ".col-grid",
      saves: () => ({ "équipe complète": hubSave() }),
      gestures: [["arrivée sur le club", ".navbar-tab:nth-of-type(1)"], ["Jouer", ".hub-play"]],
    },
    // Opened next door, so that the film starts on the arrival.
    url: "?tab=collection",
    ready: "[data-collection-ready]",
    save: hubSave,
    async run({ page, shot, tap, wait }) {
      const onHub = () => page.waitForSelector('main[data-phase="there"] [data-hub-ready]');
      const comeToHub = async () => {
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "hub" }));
        await onHub();
      };
      /** Leaves the hub and comes back with another save: the screen arrives again, as after a day away. */
      const arrive = async (fields) => {
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "collection" }));
        await page.waitForSelector("[data-collection-ready]");
        if (fields) await setSave(page, fields);
        await comeToHub();
      };
      const play = () => page.locator(".hub-play").innerText();
      const team = teamSave();

      await comeToHub();
      await wait(9500);
      await shot("onze-complet");
      await tap('[data-sport="basket"]');
      await shot("bientot");
      await wait(2200);
      if ((await play()) !== "JOUER") throw new Error(`bouton : « ${await play()} » pour un onze complet`);
      await tap(".hub-play");
      await page.waitForSelector('main[data-phase="there"] .pre', { timeout: 15_000 });
      await wait(600);
      await shot("avant-match");

      // A season under way: its line under the name, the next opponent over the button.
      await page.evaluate(() => window.__fc.go({ t: "tab", tab: "hub" }));
      await onHub();
      await wait(1500);
      await shot("saison-en-cours");
      await setSave(page, { season: null });

      const holes = { ...team.squads.foot, xi: team.squads.foot.xi.map((id, i) => (i === 3 || i === 9 ? null : id)) };
      await arrive({ squads: { foot: holes } });
      await wait(1200);
      await shot("trous");
      await tap(".hub-play");
      await page.waitForSelector('[data-squad-ready] [data-slot="xi:3"]');
      await wait(300);
      await shot("vers-le-premier-trou");

      await arrive({
        squads: team.squads,
        club: clubOf("Union Saint-Nazaire Foot", {
          shape: "rond", pattern: "quartiers", c1: "#ffd100", c2: "#c8102e", c3: "#121212", mono: "USF", stars: 2,
        }),
      });
      await wait(1200);
      await shot("nom-long-blason-noir");

      // A marine rim, and a star without a large picture: the best of a team of bronze and silver.
      const { cards } = require("../../public/data/foot.json");
      const modest = cards.filter((c) => c.rarity === 1 && !c.imgHi).slice(0, 11);
      await arrive({
        owned: Object.fromEntries(modest.map((c, i) => [c.id, { at: i, seen: true }])),
        squads: { foot: { formation: "4-3-3", xi: modest.map((c) => c.id), bench: [null, null, null, null, null] } },
        club: clubOf("AS Vannes", { shape: "losange", pattern: "uni", c1: "#f7f5f0", c2: "#0b1f4d", c3: "#0b1f4d", mono: "AV" }),
      });
      await wait(1200);
      await shot("sans-grande-image");

      await arrive({
        owned: {},
        squads: { foot: { formation: "4-3-3", xi: Array(11).fill(null), bench: Array(5).fill(null) } },
        club: clubOf("FC Albi", { shape: "fanion", pattern: "chevron", c1: "#0b1f4d", c2: "#f7f5f0", c3: "#f7f5f0", mono: "FCA" }),
      });
      await wait(1200);
      await shot("sans-equipe");

      await arrive({ ...hubSave(), settings: { sfx: 0.8, ambience: 0.5, haptics: true, reduceMotion: true, speed: 1 } });
      await wait(600);
      await shot("mouvements-reduits");
    },
  },

  // The collection and the card detail, with a club of 200 cards.
  collection: {
    // What perf.cjs scrolls, and with which clubs: the usual one, and the heaviest there can be (every card drawn).
    perf: {
      // « Collection », fourth of the bar.
      tab: 4,
      list: ".col-scroll",
      content: ".col-grid",
      rows: ".col-cards",
      saves: () => {
        const { cards } = require("../../public/data/foot.json");
        return {
          "club de 200 cartes": clubOf200(),
          "toutes les cartes": Object.fromEntries(cards.map((c, i) => [c.id, { at: i, seen: true }])),
        };
      },
    },
    url: "?tab=collection",
    ready: "[data-collection-ready]",
    prepare: (page) => setSave(page, { owned: clubOf200(), coins: 3200 }),
    async run({ page, shot, tap, wait }) {
      await shot("haut");
      await roll(page, wait, 420);
      await shot("grille");
      await roll(page, wait, 0);

      // Filters: a league, then a position; the order; then the rarity tally alone.
      await tap('[data-chip="league"] .col-chip-open');
      await shot("feuille-championnat");
      await tap('[data-option="4328"]');
      await tap('[data-chip="pos"] .col-chip-open');
      await tap('[data-option="BU"]');
      await shot("filtre-avants-anglais");
      await tap('[data-chip="league"] .col-chip-clear');
      await tap('[data-chip="pos"] .col-chip-clear');
      await tap('[data-chip="club"] .col-chip-open');
      await shot("feuille-club");
      await tap(".sheet-close");
      await tap('[data-chip="nation"] .col-chip-open');
      await shot("feuille-nation");
      await tap(".sheet-close");
      await tap('.col-tally[data-rarity="3"]');
      await shot("filtre-elite");
      await tap('.col-tally[data-rarity="3"]');

      await tap('[data-owned="owned"]');
      await shot("mes-cartes");
      await tap('[data-owned="missing"]');
      await shot("manquants");
      await tap('[data-owned="all"]');

      // A search without its accent, then an empty one.
      await tap('[data-tool="search"]');
      await page.locator(".col-search input").fill("zzz");
      await wait(400);
      await shot("aucun-joueur");
      await page.locator(".col-search input").fill("mbappe");
      await wait(600);
      await shot("recherche");

      // Its card: leaning towards two corners, turned over, and the rest of the sheet.
      await tap(".col-cell");
      await wait(900);
      await shot("fiche-elite");
      const box = await page.locator(".det-card").boundingBox();
      const lean = async (x, y) => {
        await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 20 });
        await wait(700);
      };
      await lean(0.92, 0.12);
      await shot("fiche-inclinee-droite");
      await lean(0.08, 0.86);
      await shot("fiche-inclinee-gauche");
      await tap(".det-card .card");
      await wait(400);
      await shot("fiche-verso");
      await tap(".det-card .card");
      await page.evaluate(() => document.querySelector(".det-scroll").scrollTo({ top: 9999, behavior: "smooth" }));
      await wait(1200);
      await shot("fiche-bas");
      await tap(".topbar-back");

      await tap('[data-tool="search"], [aria-label="Fermer la recherche"]');

      // Back from a card, the list is where it was left.
      await roll(page, wait, 2400);
      await shot("milieu");
      await tap(".col-cell >> nth=13");
      await wait(900);
      await shot("fiche-a-trouver");
      await tap(".topbar-back");
      const top = await page.evaluate(() => document.querySelector(".col-scroll").scrollTop);
      if (Math.abs(top - 2400) > 2) throw new Error(`retour de la fiche : liste à ${top} px au lieu de 2400`);
      await shot("retour-au-meme-endroit");

      await roll(page, wait, "end");
      await shot("fin");
    },
  },

  // The team: an empty one filled in one touch, the five formations, the sheet « Remplacer », holes, a player out of
  // position, the way in from a card, and a club with no card at all.
  squad: {
    // What perf.cjs times: the gestures of the screen, then the sheet's list, with the usual club and with every
    // card there is.
    perf: {
      // « Équipe », second of the bar.
      tab: 2,
      list: ".sq-list",
      content: ".sq-list > div",
      rows: ".sq-row",
      saves: () => {
        const { cards } = require("../../public/data/foot.json");
        const team = teamSave();
        const all = Object.fromEntries(cards.map((c, i) => [c.id, { at: i, seen: true }]));
        return { "club de 200 cartes": team, "toutes les cartes": { ...team, owned: all } };
      },
      gestures: [
        ["passage en 5-3-2", '[data-formation="5-3-2"]'],
        ["retour en 4-3-3", '[data-formation="4-3-3"]'],
        ["Équipe auto", ".squad-auto"],
        // Last: the list scrolled afterwards is this sheet's.
        ["ouverture de la feuille", '.pitch [data-slot="xi:9"] .card'],
      ],
    },
    url: "?tab=squad",
    ready: "[data-squad-ready]",
    prepare: (page) => setSave(page, teamSave()),
    async run({ page, shot, tap, wait }) {
      const save = () => page.evaluate(() => window.__fc.getSave());
      const squad = async () => (await save()).squads.foot;
      const formation = async (f) => {
        await tap(`[data-formation="${f}"]`);
        await wait(500);
      };
      const scroll = async (to) => {
        await page.evaluate((to) => document.querySelector(".squad-scroll").scrollTo({ top: to, behavior: "instant" }), to);
        await wait(300);
      };
      await wait(600);
      await shot("onze");
      await scroll(9999);
      await shot("onze-bas");
      await scroll(0);
      for (const f of ["4-2-3-1", "5-3-2", "3-5-2", "4-4-2", "4-3-3"]) {
        await formation(f);
        await shot(`formation-${f}`);
      }
      await scroll(9999);
      await formation("5-3-2");
      await shot("formation-5-3-2-bas");
      await formation("4-3-3");
      await scroll(0);

      // Replacing the centre forward: the sheet, then the first candidate who is not in the team.
      await tap('.pitch [data-slot="xi:9"] .card');
      await shot("feuille");
      const out = page.locator(".sq-row:not([data-in])").first();
      const incoming = await out.getAttribute("data-candidate");
      await out.tap();
      await wait(900);
      if ((await squad()).xi[9] !== incoming) throw new Error("le remplaçant choisi n'est pas à la pointe");
      await shot("remplace");
      /** Scrolls the sheet's list to a candidate, mounted only when in sight, and takes him. */
      const take = async (id) => {
        for (let top = 0; (await page.locator(`.sq-row[data-candidate="${id}"]`).count()) === 0; top += 300) {
          await page.locator(".sq-list").evaluate((list, top) => (list.scrollTop = top), top);
          await wait(60);
        }
        await tap(`.sq-row[data-candidate="${id}"]`);
      };
      // A substitute for a starter: the two change places.
      const before = await squad();
      await tap('.pitch [data-slot="xi:8"] .card');
      await take(before.bench[4]);
      await wait(600);
      const after = await squad();
      if (after.xi[8] !== before.bench[4] || after.bench[4] !== before.xi[8]) throw new Error("échange avec le banc manqué");
      await shot("echange");

      // Two holes, and the sheet of one of them.
      for (const slot of [2, 10]) {
        await tap(`.pitch [data-slot="xi:${slot}"] .card`);
        await tap(".sq-current-actions .btn--quiet");
        await wait(500);
      }
      await shot("trous");
      await tap('.pitch [data-slot="xi:2"]');
      await shot("feuille-trou");
      await tap(".sheet-close");

      // The goalkeeper sent up front: out of position, the two of them.
      const keeper = (await squad()).xi[0];
      const now = await squad();
      const xi = [...now.xi];
      [xi[0], xi[9]] = [xi[9], keeper];
      await setSave(page, { squads: { foot: { ...now, xi } } });
      await wait(900);
      await shot("hors-poste");

      // The automatic team, then again: nothing left to change.
      await tap(".squad-auto");
      await wait(1200);
      await shot("auto");
      await tap(".squad-auto");
      await shot("auto-rien");
      await wait(2000);

      // The Android back button closes the sheet, not the screen.
      await tap('.pitch [data-slot="xi:5"] .card');
      await page.keyboard.press("Escape");
      await wait(600);
      if ((await page.locator(".sheet").count()) !== 0) throw new Error("la feuille est restée ouverte");

      // « Voir la fiche », then back to the team.
      await tap('.pitch [data-slot="xi:5"] .card');
      await tap(".sq-current-actions .btn--secondary");
      await wait(700);
      await shot("fiche-titulaire");
      await tap(".det-team");
      await wait(900);
      await shot("retour-de-la-fiche");

      // From the collection: a card that is not in the team goes in, and the team opens on it.
      const state = await save();
      const { cards } = require("../../public/data/foot.json");
      const inTeam = new Set([...state.squads.foot.xi, ...state.squads.foot.bench]);
      const newcomer = cards
        .filter((c) => c.pos === "DG" && state.owned[c.id] && !inTeam.has(c.id))
        .sort((a, b) => b.note - a.note)[0];
      await page.evaluate((id) => window.__fc.go({ t: "push", s: { id: "card", cardId: id } }), newcomer.id);
      await wait(900);
      await shot("fiche-a-placer");
      await tap(".det-team");
      await wait(900);
      await shot("arrivee");
      if (!(await squad()).xi.includes(newcomer.id)) throw new Error("la carte n'est pas entrée dans le onze");

      // A club without a card.
      await setSave(page, { owned: {}, squads: { foot: { formation: "4-3-3", xi: [], bench: [] } } });
      await wait(900);
      await shot("sans-carte");
      await tap(".squad-auto");
      await shot("sans-carte-auto");
      await tap('.pitch [data-slot="xi:0"]');
      await shot("sans-carte-feuille");
    },
  },

  // For video.cjs: a change of formation, a replacement, « Équipe auto ».
  equipe: {
    url: "?tab=squad",
    ready: "[data-squad-ready]",
    prepare: (page) => setSave(page, teamSave()),
    async run({ page, shot, tap, wait }) {
      // Comes in once more, the camera running.
      await page.evaluate(() => window.__fc.go({ t: "tab", tab: "collection" }));
      await page.waitForSelector("[data-collection-ready]");
      await wait(600);
      await page.evaluate(() => window.__fc.go({ t: "tab", tab: "squad" }));
      await page.waitForSelector("[data-squad-ready]");
      await wait(1600);
      for (const f of ["4-2-3-1", "5-3-2", "4-4-2", "4-3-3"]) {
        await tap(`[data-formation="${f}"]`);
        await wait(600);
      }
      await tap('.pitch [data-slot="xi:9"] .card');
      await wait(600);
      await tap(".sq-row:not([data-in])");
      await wait(1500);
      await tap('.pitch [data-slot="xi:8"] .card');
      await wait(400);
      const bench = await page.evaluate(() => window.__fc.getSave().squads.foot.bench[4]);
      const row = page.locator(`.sq-row[data-candidate="${bench}"]`);
      for (let top = 0; (await row.count()) === 0; top += 300) {
        await page.locator(".sq-list").evaluate((list, top) => list.scrollTo({ top, behavior: "smooth" }), top);
        await wait(250);
      }
      await tap(`.sq-row[data-candidate="${bench}"]`);
      await wait(1500);
      await tap(".squad-auto");
      await wait(2000);
      await shot("fin");
    },
  },

  // Going elsewhere while a screen is still coming in: what is on view, what is under it, and the bar. Every screen
  // of the game goes through this.
  navigation: {
    url: "?tab=collection",
    ready: "[data-collection-ready]",
    prepare: (page) => setSave(page, { owned: clubOf200(), coins: 3200, club: clubOf("Racing Colmar") }),
    async run({ page, shot, wait }) {
      /** The screens in the page, from the bottom up, and whether the bar of the tabs is in place. */
      const view = () =>
        page.evaluate(() => ({
          screens: [...document.querySelectorAll("main.screen")].map((m) => ({
            title: m.querySelector("h1")?.textContent ?? "",
            phase: m.dataset.phase,
          })),
          bar: (() => {
            const bar = document.querySelector(".shell-nav");
            return Boolean(bar && Math.abs(bar.getBoundingClientRect().bottom - window.innerHeight) < 2);
          })(),
        }));
      const names = (v) => v.screens.map((s) => (s.title.startsWith("Carte") ? "Carte" : s.title)).join(" + ");
      const expect = (v, screens, bar, when) => {
        if (names(v) !== screens || (bar !== null && v.bar !== bar)) {
          throw new Error(`${when} : « ${names(v)} », barre ${v.bar ? "là" : "absente"} (attendu « ${screens} »)`);
        }
      };
      const tab = (id) => page.evaluate((t) => window.__fc.go({ t: "tab", tab: t }), id);
      // Looked for at every frame: waitForSelector waits longer and longer between two looks, and an entrance is short.
      const seen = (selector) => page.waitForFunction((s) => document.querySelector(s) !== null, selector, { polling: "raf" });
      const entering = () => seen('main[data-phase="entering"]');
      const openCard = () => page.locator(".col-cell").nth(1).dispatchEvent("click");

      // Back while a card comes in, by its own button then by the phone's: it leaves as it came.
      for (const [delay, how] of [[100, "bouton"], [200, "téléphone"]]) {
        await openCard();
        await entering();
        await wait(delay);
        if (how === "bouton") await page.locator('main[data-phase="entering"] .topbar-back').dispatchEvent("click");
        else await page.evaluate(() => window.__fc.go({ t: "pop" }));
        const when = `retour (${how}) à ${delay} ms`;
        expect(await view(), "Collection + Carte", null, `${when}, tout de suite`);
        await wait(900);
        expect(await view(), "Collection", true, when);
        await shot(`retour-${delay}`);
      }

      // Back as soon as the card is in, while its figures are still running up.
      await openCard();
      await seen('main[data-phase="there"] .det-stats');
      await page.locator(".det-stats").locator("xpath=ancestor::main").locator(".topbar-back").dispatchEvent("click");
      await wait(900);
      expect(await view(), "Collection", true, "retour pendant que les notes défilent");

      // Two tabs in quick succession: the one that was coming in stays under the next.
      await tab("store");
      await entering();
      await wait(100);
      await tab("hub");
      const two = await view();
      if (!names(two).startsWith("Boutique")) throw new Error(`deux onglets : « ${names(two)} » au lieu de la boutique dessous`);
      await wait(900);
      // The hub is titled with the club's name.
      expect(await view(), "Racing Colmar", true, "deux onglets");

      // A tab then a card: the card is built over the tab, not over the screen left before it.
      await tab("collection");
      await entering();
      await openCard();
      expect(await view(), "Collection + Carte", null, "onglet puis carte, tout de suite");
      await wait(900);
      expect(await view(), "Carte", false, "onglet puis carte");
      await shot("onglet-puis-carte");

      // The tab pressed again while the bar is sinking out of the way of a card.
      await page.evaluate(() => window.__fc.go({ t: "pop" }));
      await wait(900);
      await openCard();
      await entering();
      await wait(100);
      await tab("collection");
      await wait(900);
      expect(await view(), "Collection", true, "onglet touché pendant que la barre descend");
      await shot("barre-revenue");
    },
  },

  // The boot screen and the founding of the club, as a new player sees them; then the game they open on.
  onboarding: {
    url: "",
    ready: "[data-boot]",
    async run({ page, shot, tap, wait }) {
      // Again from the start, the catalogue held back: the boot screen stays to be looked at.
      let release;
      const held = new Promise((resolve) => (release = resolve));
      await page.route("**/data/foot.json", async (route) => {
        await held;
        await route.continue();
      });
      await page.reload();
      await page.waitForSelector('[data-boot="playing"]');
      await wait(350);
      await shot("demarrage-trace");
      await wait(800);
      await shot("demarrage");
      await page.waitForSelector('[data-boot="done"]');
      await shot("demarrage-fini");
      release();
      await page.waitForSelector(".onb");
      await wait(1500);
      await shot("creation");

      const field = page.locator(".onb-field input");
      await field.fill("Real Madrid");
      await wait(500);
      await shot("nom-refuse");
      await field.fill("Union Saint-Nazaire Foot");
      await wait(500);
      await shot("nom-long");

      // A crest composed by hand: a round one in quarters, claret and sky.
      await field.fill("Étoile de Sète");
      await tap('[data-choice="rond"]');
      await tap('[data-panel="pattern"]');
      await tap('[data-choice="quartiers"]');
      await shot("motifs");
      await tap('[data-panel="colour"]');
      await tap('[data-color="#7a1431"]');
      await tap('[data-slot="c2"]');
      await tap('[data-color="#6cb4e4"]');
      await tap('[data-slot="c3"]');
      await tap('[data-color="#f7f5f0"]');
      await shot("compose");
      await tap('[data-die="crest"]');
      await tap('[data-die="name"]');
      await shot("hasard");
      await field.fill("Étoile de Sète");

      // The keyboard up on the phone leaves about half the height.
      const size = page.viewportSize();
      await page.setViewportSize({ width: size.width, height: Math.round(size.height * 0.55) });
      await field.focus();
      await wait(600);
      await shot("clavier");
      await page.setViewportSize(size);
      await wait(600);

      await page.locator(".onb-found").tap();
      await wait(650);
      await shot("tampon");
      await page.waitForSelector('main[data-phase="there"] .opening');
      await wait(1200);
      await shot("apres");
      const club = await page.evaluate(() => window.__fc.getSave().club);
      if (club?.name !== "Étoile de Sète" || club.short !== "ETO") {
        throw new Error(`club enregistré : ${JSON.stringify(club)}`);
      }

      // Closed before the pack was opened: no founding again, straight to the pack.
      await page.reload();
      await page.waitForSelector('main[data-phase="there"] .opening');
      await wait(900);
      await shot("retour");
    },
  },

  // For video.cjs: the two ways out of the boot screen, and the stamp. A new player, then one who comes back. The boot
  // screen is asked for again from inside the app: a reload would film the blank page of the browser.
  fondation: {
    url: "",
    ready: ".onb",
    async run({ page, shot, tap, wait }) {
      await page.evaluate(() => window.__fc.go({ t: "replace", s: { id: "boot" } }));
      await page.waitForSelector(".onb-field");
      await wait(1800);
      await tap('[data-die="name"]');
      await tap('[data-die="crest"]');
      await shot("creation");
      await page.locator(".onb-found").tap();
      await page.waitForSelector('main[data-phase="there"] .opening');
      await wait(1200);
      await shot("fondation-fin");
    },
  },
  reprise: {
    url: "?tab=collection",
    ready: "[data-collection-ready]",
    prepare: (page) =>
      setSave(page, {
        ...teamSave(),
        // A club that has played: before its first match the game reopens on the team.
        stats: { matches: 3, wins: 2, goals: 5 },
        club: {
          name: "Racing Colmar",
          short: "COL",
          crest: { shape: "ecu", pattern: "rayures", c1: "#c8102e", c2: "#f7f5f0", c3: "#f7f5f0", mono: "RC", stars: 0 },
          founded: Date.UTC(2026, 11, 1),
        },
      }),
    async run({ page, shot, wait }) {
      await page.evaluate(() => window.__fc.go({ t: "replace", s: { id: "boot" } }));
      await page.waitForSelector("[data-boot]");
      await page.waitForSelector("[data-hub-ready]");
      await wait(1500);
      await shot("reprise");
    },
  },

  // The review screen of the visual system: every base component in each of its states.
  kit: {
    url: "?kit",
    ready: "[data-kit-ready]",
    prepare: (page) => setSave(page, { coins: 12450 }),
    async run({ page, shot, scrollTo, tap, drag, hold, wait }) {
      await shot("haut");

      await scrollTo("#kit-boutons");
      await shot("boutons");
      await hold("#kit-boutons .btn--primary.btn--l", () => shot("bouton-enfonce"));

      // The Kit's own sheet, pulled down to close; then the one of the app's layers, closed by a tap above it.
      // Each next tap would land on a sheet left open and fail.
      await scrollTo("#kit-feuille");
      await tap("#kit-feuille .btn--secondary");
      await shot("feuille");
      await drag(".sheet-head", 0, 320);
      await tap("#kit-feuille .btn--quiet");
      await shot("feuille-globale");
      await tap(".sheet-scrim", { x: 180, y: 40 });

      await scrollTo("#kit-barre");
      await shot("barre-du-haut");

      await scrollTo("#kit-nav");
      await shot("navigation");
      await tap(".kit > .navbar .navbar-tab:nth-of-type(2)");
      await shot("navigation-equipe");
      await tap(".kit > .navbar .navbar-tab:nth-of-type(4)");

      await scrollTo("#kit-pieces");
      await tap("#kit-pieces .btn--secondary");
      await wait(200);
      await shot("pieces");

      await scrollTo("#kit-drapeaux");
      await shot("drapeaux");

      await scrollTo("#kit-blasons");
      await shot("blasons");

      await scrollTo("#kit-ecussons");
      await shot("ecussons");
      await scrollTo("#kit-ecussons .kit-specimen:nth-of-type(3)", 40);
      await shot("ecussons-tailles");

      await scrollTo("#kit-fonds");
      await tap("#kit-fonds .kit-row .btn:last-child");
      await shot("fonds");

      // The four materials, then the Élite leaning towards each of two corners, and turned over.
      const large = (n) => `#kit-cartes .card:nth-child(${n})`;
      for (const [i, name] of ["bronze", "argent", "or", "elite"].entries()) {
        await scrollTo(large(i + 1), 16);
        await shot(`carte-${name}`);
      }
      const box = await page.locator(large(4)).boundingBox();
      const lean = async (x, y) => {
        await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 20 });
        await wait(600);
      };
      await lean(0.9, 0.12);
      await shot("carte-inclinee-droite");
      await lean(0.1, 0.85);
      await shot("carte-inclinee-gauche");
      await tap(large(4));
      await shot("carte-dos");
      await tap(large(4));

      await scrollTo("#kit-grille");
      await shot("grille");
      await scrollTo("#kit-grille .kit-cards--m");
      await tap("#kit-grille .kit-cards--m .card:nth-child(2)");
      await tap("#kit-grille .kit-cards--m .card:nth-child(3)");
      await shot("cartes-moyennes");

      await scrollTo("#kit-minis");
      await shot("mini-cartes");

      // A turned card that receives another player shows his front at once, and so does the first one coming back.
      await scrollTo("#kit-suite");
      await tap("#kit-suite .card");
      for (const change of ["verso Kane, recto Aubameyang", "recto Aubameyang, recto Kane"]) {
        const sides = await sidesShown(page, "#kit-suite .card", () => tap("#kit-suite .btn"));
        if (sides.join(", ") !== change) throw new Error(`joueur suivant : vu « ${sides.join(", ")} », attendu « ${change} »`);
      }
      await shot("joueur-suivant");
    },
  },

  // Thirty seconds to show the end of the first stage, for video.cjs: the Kit's cards, the collection, one Élite.
  etape1: {
    url: "?kit",
    ready: "[data-kit-ready]",
    async prepare(page) {
      await setSave(page, { owned: clubOf200(), coins: 3200 });
      // The video opens on the cards: what is above them on the Kit is workshop material.
      await actions(page, { smooth: false }).scrollTo("#kit-cartes .card:nth-child(1)", 40);
    },
    async run({ page, shot, scrollTo, tap, wait }) {
      await wait(900);
      for (let n = 2; n <= 4; n++) {
        await scrollTo(`#kit-cartes .card:nth-child(${n})`, 40);
        await wait(300);
      }
      await page.evaluate(() => window.__fc.go({ t: "tab", tab: "collection" }));
      await page.waitForSelector("[data-collection-ready]");
      await wait(1800);
      await glide(page, ".col-scroll", 1500);
      await wait(900);
      await glide(page, ".col-scroll", -1500, 1400);
      await wait(600);
      await tap('.col-cell[data-card="foot:34162098"]');
      await wait(600);
      const box = await page.locator(".det-card").boundingBox();
      const lean = async (x, y) => {
        await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 30 });
        await wait(300);
      };
      await lean(0.92, 0.15);
      await lean(0.08, 0.3);
      await lean(0.2, 0.9);
      await lean(0.5, 0.5);
      await tap(".det-card .card");
      await shot("verso");
      await tap(".det-card .card");
      await glide(page, ".det-scroll", 400, 500);
      await wait(900);
    },
  },
};
