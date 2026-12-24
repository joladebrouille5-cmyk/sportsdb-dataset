// The scenarios of the store and of the opening of a pack, added to those of scenarios.cjs, whose helpers they take.
module.exports = ({ setSave, clubOf, clubOf200, teamSave }) => {
  const { cards } = require("../../public/data/foot.json");
  /** Today, as the save writes it (src/core/time.ts). */
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const club = () => ({ club: clubOf("Racing Colmar"), owned: clubOf200(), coins: 3200 });
  const economy = (fields = {}) => ({ pity: 3, freePackDay: null, opened: 6, ...fields });

  /** The cards of a rarity, the best first, the owned or the new ones. */
  const pick = (rarity, owned, from, count) => {
    const mine = clubOf200();
    return cards
      .filter((c) => c.rarity === rarity && Object.hasOwn(mine, c.id) === owned)
      .sort((a, b) => b.note - a.note || (a.id < b.id ? -1 : 1))
      .slice(from, from + count)
      .map((c) => c.id);
  };
  const waiting = (id, pack, ids) => {
    const of = (i) => cards.find((c) => c.id === i);
    const best = [...ids].sort((a, b) => of(b).rarity - of(a).rarity || of(b).note - of(a).note)[0];
    return { id, pack, cards: ids, best, at: Date.UTC(2026, 11, 22, 18) };
  };

  /** The clues and the end of an opening, and how long after its label each moment is looked at, in seconds. */
  const LOOK = { clues: 0.45, flag: 0.6, badge: 0.7, note: 0.75, reveal: 0.35, hush: 0.3, turn: 0.75, summary: 0.75 };

  /**
   * A finger on the top of the pack, from one share of its width to another, in `ms`: real pointer events, one a frame.
   * It stays down unless `lift`.
   */
  const cut = async (page, from, to, ms, { lift = true } = {}) => {
    const box = await page.locator('.op-pack[data-op="pack"]').boundingBox();
    const x = (share) => box.x + box.width * share;
    const y = box.y + box.height * 0.11;
    await page.mouse.move(x(from), y);
    await page.mouse.down();
    const start = Date.now();
    for (let t = 0; t < 1; ) {
      t = Math.min(1, (Date.now() - start) / ms);
      await page.mouse.move(x(from + (to - from) * t), y + Math.sin(t * 5) * 5);
      await page.waitForTimeout(8);
    }
    if (lift) await page.mouse.up();
  };

  /**
   * The opening of one pack: for the captures, one at each step, in still frames of the timeline; for the film, the
   * pack opened as `hand` does it, and then nothing but the pack, up to the club.
   */
  const opening = (pack, hand) => ({
    url: "?tab=store",
    ready: ".store",
    save: () => ({ ...club(), economy: economy({ freePackDay: today() }), pending: [pack] }),
    async run({ page, shot, wait, smooth }) {
      await wait(smooth ? 900 : 300);
      await page.evaluate(() => document.querySelector(".store-button").click());
      await page.waitForSelector('main[data-phase="there"] .opening', { timeout: 10_000 });
      await wait(1100);
      if (smooth) {
        await wait(1500);
        await hand(page, wait);
        await page.waitForSelector('.opening[data-phase="summary"]', { timeout: 25_000 });
        await wait(2400);
        await page.locator(".op-send").click();
        // The welcome pack goes to the team it makes, the others back to the store.
        const to = pack.pack === "bienvenue" ? ".squad" : ".store";
        await page.waitForSelector(`main[data-phase="there"] ${to}`, { timeout: 10_000 });
        await wait(1200);
        return;
      }
      await shot("idle");
      // A finger half-way, that stops there.
      await cut(page, 0.02, 0.5, 350, { lift: false });
      await wait(250);
      await shot("cut");
      await page.mouse.up();
      await wait(350);
      await shot("cut-lache");
      await page.locator(".op-touch").click();
      const { labels, beats } = await page.evaluate(() => {
        const tl = window.__fc.opening;
        tl.pause();
        return { labels: tl.labels, beats: Object.keys(tl.labels).filter((l) => l === "cards" || l.startsWith("card-")) };
      });
      // The strip flying off; each card as it rises and as it is looked at (of many, some); then the clues and the end.
      const many = beats.length > 6;
      const cards = beats.filter((_, k) => !many || [0, 6, 11, beats.length - 1].includes(k));
      const looks = [
        ["ruban", labels.cards - 0.38], ["ouvert", labels.cards - 0.02],
        ...cards.flatMap((l) => [[`${l}-monte`, labels[l] + 0.24], [`${l}-vue`, labels[l] + (many ? 0.36 : 0.74)]]),
        ...Object.keys(LOOK).filter((l) => labels[l] !== undefined && (l === "summary" || labels[l] < labels.summary)).map((l) => [l, labels[l] + LOOK[l]]),
      ];
      let last = -1;
      for (const [name, at] of looks) {
        if (at <= last) continue;
        last = at;
        // Frame by frame, as it plays: what is thrown and what is heard is part of it.
        await page.evaluate((at) => void window.__fc.opening.time(at, false), at);
        await wait(name === "ruban" ? 90 : name === "summary" ? 800 : 160);
        await shot(name);
      }
      const end = await page.evaluate(() => window.__fc.opening.duration());
      await page.evaluate(() => void window.__fc.opening.progress(1, false));
      await wait(600);
      await shot("fin");
      console.log(`  ${pack.pack} : du toucher au résumé ${labels.summary.toFixed(2)} s, en place à ${end.toFixed(2)} s`);
    },
  });
  /** A touch; one finger straight across; a finger that stops half-way, leaves, and comes back to finish. */
  const touch = (page) => page.locator(".op-touch").click();
  const across = (page) => cut(page, 0.03, 0.97, 900);
  const inTwo = async (page, wait) => {
    await cut(page, 0.02, 0.42, 800);
    await wait(700);
    await cut(page, 0.36, 0.95, 750);
  };

  /** An Élite, an Or that is new, one already owned, two Argent. */
  const ELITE = waiting("w-elite", "elite", [
    ...pick(3, false, 4, 1), ...pick(2, false, 20, 1), ...pick(2, true, 6, 1), ...pick(1, true, 8, 1), ...pick(1, false, 30, 1),
  ]);
  const BRONZE = waiting("w-bronze", "gratuit", [...pick(1, false, 12, 1), ...pick(0, true, 9, 1), ...pick(0, false, 40, 1)]);
  const WELCOME = waiting("w-bienvenue", "bienvenue", [
    ...pick(2, false, 60, 1), ...pick(1, false, 40, 5), ...pick(0, false, 60, 10),
  ]);
  /** What perf.cjs times of an opening: from the finger on the foil to the summary. */
  const played = {
    label: "ouverture, du doigt au résumé",
    open: ".store-button",
    ready: 'main[data-phase="there"] .opening',
    finger: { selector: ".op-pack", at: 0.11, from: 0.03, to: 0.95, ms: 1500 },
    until: '.opening[data-phase="summary"]',
  };

  /** What the proofs look at: the coins, the cards and the packs that wait, as they are written on the phone. */
  const stored = async (page) => {
    await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
    return page.evaluate(() => {
      const { coins, owned, pending, economy } = JSON.parse(localStorage.getItem("fc-save"));
      return { coins, cards: Object.keys(owned).sort(), pending: pending.map((p) => [p.id, ...p.cards]), opened: economy.opened };
    });
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const must = (ok, what) => {
    if (!ok) throw new Error(what);
  };
  /** The phone's back button, as App.tsx answers it. */
  const pressBack = (page) => page.evaluate(async () => {
    const nav = await import("/src/app/nav.ts");
    const sheet = await import("/src/ui/components/Sheet.tsx");
    const action = nav.backAction(nav.useNav.getState().stack, sheet.hasOpenSheet());
    if (action === "close-sheet") sheet.closeTopSheet();
    else if (action === "pop") nav.useNav.getState().go({ t: "pop" });
    return action;
  });

  return {
    "pack-elite": opening(ELITE, inTwo),
    "pack-bronze": opening(BRONZE, touch),
    "pack-bienvenue": opening(WELCOME, across),

    // Nothing is lost and nothing is won twice: the game closed and the back button at each step of an opening, two
    // presses in the same breath, two packs that hold the same card, a pack that is not there, midnight in the store.
    "pack-preuves": {
      url: "?tab=store",
      ready: ".store",
      save: () => ({ ...club(), economy: economy({ freePackDay: today() }), pending: [ELITE] }),
      async run({ page, shot, wait }) {
        const there = (selector) => page.waitForSelector(`main[data-phase="there"] ${selector}`, { timeout: 15_000 });
        const enter = async () => {
          await there(".store");
          await wait(200);
          await page.evaluate(() => document.querySelector(".store-button").click());
          await there(".opening");
          await wait(700);
        };
        /**
         * To a moment of the opening. The finger cuts half of the pack and stays there ("held") or lets go ("half");
         * otherwise a touch opens it, and it is taken just after `label`: for a card, the one before is still on its
         * way to the row. "sent" is the coins on their way to the counter.
         */
        const goTo = async (label) => {
          if (label === "idle") return;
          if (label === "held" || label === "half") return cut(page, 0.02, 0.5, 260, { lift: label === "half" });
          await page.locator(".op-touch").click();
          await page.evaluate((label) => {
            const t = window.__fc.opening;
            t.time((t.labels[label === "sent" ? "summary" : label] ?? 0) + 0.1, false);
          }, label);
          await wait(120);
          if (label === "sent") await page.evaluate(() => document.querySelector(".op-send").click());
        };
        const reload = async () => {
          await page.reload();
          await page.waitForFunction(() => window.__fc?.getSave().club);
          await page.evaluate(() => window.__fc.go({ t: "tab", tab: "store" }));
          await there(".store");
        };
        /** The store entered anew with another save. */
        const enterWith = async (save) => {
          await page.evaluate((s) => {
            window.__fc.setSave(s);
            window.__fc.go({ t: "tab", tab: "hub" });
          }, save);
          await there("[data-hub-ready]");
          await page.evaluate(() => window.__fc.go({ t: "tab", tab: "store" }));
          await there(".store");
        };
        const start = await stored(page);
        const steps = ["idle", "held", "half", "cut", "cards", "card-2", "card-3", "card-4", "clues", "flag", "badge", "note", "reveal", "hush", "turn"];

        for (const step of [...steps, "summary", "sent"]) {
          await enter();
          await goTo(step);
          await reload();
          await page.mouse.up();
          must(same(await stored(page), start), `jeu fermé à « ${step} » : le pack ou les cartes ont changé`);
        }
        console.log(`  jeu fermé à ${steps.length + 2} étapes : le pack attend avec les mêmes cartes, rien n'est donné`);

        for (const step of steps) {
          await enter();
          await goTo(step);
          await pressBack(page);
          await page.mouse.up();
          await there(".store");
          must(same(await stored(page), start), `retour à « ${step} » : le pack ou les cartes ont changé`);
        }
        console.log(`  bouton retour à ${steps.length} étapes : retour à la boutique, le pack attend`);

        // From the summary, « Envoyer au club » and the back button give the cards; pressed twice, they give them once.
        const SALE = 485;
        const given = (after, what) => {
          const news = after.cards.filter((id) => !start.cards.includes(id));
          must(news.length === 3 && news.every((id) => ELITE.cards.includes(id)), `${what} : ${news.length} nouvelles cartes`);
          must(after.coins === start.coins + SALE, `${what} : ${after.coins - start.coins} pièces au lieu de ${SALE}`);
          must(after.pending.length === 0, `${what} : le pack attend encore`);
          must(after.opened === start.opened + 1 || after.opened === start.opened, `${what} : ${after.opened} packs ouverts`);
        };
        const ways = {
          "une touche": (p) => p.evaluate(() => document.querySelector(".op-send").click()),
          "deux touches": (p) => p.evaluate(() => {
            document.querySelector(".op-send").click();
            document.querySelector(".op-send").click();
          }),
          "retour": pressBack,
          "touche puis retour": async (p) => {
            await p.evaluate(() => document.querySelector(".op-send").click());
            await pressBack(p);
          },
          "deux retours": async (p) => {
            await pressBack(p);
            await pressBack(p);
          },
          "autre onglet": (p) => p.evaluate(() => window.__fc.go({ t: "tab", tab: "hub" })),
        };
        const initial = await page.evaluate(() => window.__fc.getSave());
        for (const [what, leave] of Object.entries(ways)) {
          await enterWith(initial);
          await enter();
          await goTo("summary");
          await leave(page);
          await there(what === "autre onglet" ? "[data-hub-ready]" : ".store");
          given(await stored(page), what);
        }
        console.log(`  résumé quitté de ${Object.keys(ways).length} façons : 3 nouvelles cartes et +${SALE} pièces, une seule fois`);

        // In a hurry: each touch calls the next card, « Passer » the summary. Nothing is given before « Envoyer au club ».
        const summary = () => page.waitForSelector('.opening[data-phase="summary"]', { timeout: 15_000 });
        const hurry = {
          "touches à la suite": async () => {
            let touches = 0;
            const began = Date.now();
            while (!(await page.locator('.opening[data-phase="summary"]').count())) {
              await page.evaluate(() => document.querySelector(".op-touch")?.click());
              touches++;
              await wait(140);
              must(Date.now() - began < 15_000, "touches à la suite : le résumé ne vient pas");
            }
            console.log(`  ${touches} touches à la suite : résumé en ${((Date.now() - began) / 1000).toFixed(1)} s`);
          },
          "« Passer » dès la coupe": async () => {
            await page.locator(".op-touch").click();
            await wait(300);
            await page.locator(".op-skip").click();
            await summary();
          },
          "doigt relevé, repris, puis « Passer »": async () => {
            await cut(page, 0.02, 0.4, 200);
            await wait(200);
            must((await page.locator('.opening[data-phase="summary"]').count()) === 0, "coupe à moitié : le pack s'est ouvert");
            await cut(page, 0.4, 0.9, 200);
            await page.waitForSelector('.opening[data-step="cards"]', { timeout: 5_000 });
            await page.locator(".op-skip").click();
            await summary();
          },
        };
        for (const [what, open] of Object.entries(hurry)) {
          await enterWith(initial);
          await enter();
          await open();
          must(same(await stored(page), start), `${what} : des cartes données avant « Envoyer au club »`);
          await wait(500);
          await page.locator(".op-send").click();
          await there(".store");
          given(await stored(page), what);
        }
        console.log(`  ouverture pressée de ${Object.keys(hurry).length} façons : mêmes cartes, une seule fois`);

        // Two packs that hold the same new card: it is new in the first, a duplicate in the second.
        const TWIN = { ...ELITE, id: "w-jumeau" };
        await enterWith({ ...initial, pending: [...initial.pending, TWIN] });
        const tags = async () => {
          await enter();
          await goTo("summary");
          await wait(700);
          return page.evaluate(() => [...document.querySelectorAll(".op-tag")].map((t) => t.dataset.kind));
        };
        const first = await tags();
        must(first.filter((k) => k === "new").length === 3, `premier pack : ${first}`);
        await page.evaluate(() => document.querySelector(".op-send").click());
        const second = await tags();
        must(second.every((k) => k === "sale"), `second pack : ${second}`);
        await shot("tout-en-double");
        const between = await stored(page);
        await page.evaluate(() => document.querySelector(".op-send").click());
        await there(".store");
        const last = await stored(page);
        must(last.pending.length === 0 && same(last.cards, between.cards), "second pack : des cartes en trop");
        console.log(`  deux packs aux mêmes cartes : nouvelles puis toutes en double (+${last.coins - between.coins} pièces)`);

        // Bought twice in the same breath: one pack, one price.
        await enterWith({ ...initial, pending: [], coins: 5000 });
        await page.evaluate(() => document.querySelectorAll(".shelf-hit")[1].click());
        await wait(900);
        const before = await stored(page);
        await page.evaluate(() => {
          const buy = document.querySelector(".store-button");
          buy.click();
          buy.click();
        });
        await there(".opening");
        const bought = await stored(page);
        must(bought.pending.length === 1, `deux touches sur le prix : ${bought.pending.length} packs`);
        console.log(`  achat touché deux fois : 1 pack, ${bought.coins - before.coins} pièces`);
        await pressBack(page);
        await there(".store");
        must(same((await stored(page)).pending, bought.pending), "pack acheté puis quitté : il n'attend plus");
        await shot("pack-achete-attend");

        // A pack that is not there: back to the store.
        await page.evaluate(() => window.__fc.go({ t: "push", s: { id: "pack", pendingId: "nulle-part" } }));
        await there(".store");
        must((await page.locator(".opening").count()) === 0, "pack inconnu : l'ouverture est restée");

        // The free pack taken, five seconds before midnight, and midnight goes by under the eyes.
        await page.evaluate(() => {
          const real = Date.now.bind(Date);
          const midnight = new Date(real());
          midnight.setHours(24, 0, 0, 0);
          const shift = midnight.getTime() - real() - 5000;
          const Real = Date;
          window.Date = class extends Real {
            constructor(...a) {
              super(...(a.length ? a : [real() + shift]));
            }
            static now() {
              return real() + shift;
            }
          };
        });
        await enterWith({ ...initial, pending: [] });
        // The free pack is the first of the shelf when none waits.
        await page.evaluate(() => document.querySelectorAll(".shelf-hit")[0].click());
        await wait(700);
        await shot("avant-minuit");
        const taken = await page.locator(".store-wait").count();
        await page.waitForFunction(() => !document.querySelector(".store-wait"), undefined, { timeout: 12_000 });
        await wait(400);
        await shot("apres-minuit");
        must(taken === 1 && (await page.locator(".store-button").innerText()).toUpperCase() === "OUVRIR", "minuit : le pack du jour n'est pas revenu");
        console.log("  minuit passé dans la boutique : le pack du jour revient");
      },
    },

    // Selling from the card screen: a card of the team is kept, another goes, once, and its coins roll in the collection.
    vente: {
      url: "?tab=collection",
      ready: "[data-collection-ready]",
      save: () => ({ ...teamSave(), club: clubOf("Racing Colmar"), coins: 3200 }),
      async run({ page, shot, tap, wait, smooth }) {
        const read = () => page.evaluate(() => {
          const { coins, owned, squads } = window.__fc.getSave();
          return { coins, owned: Object.keys(owned), xi: squads.foot.xi.concat(squads.foot.bench).filter(Boolean) };
        });
        const before = await read();
        const open = async (cardId) => {
          await page.evaluate((cardId) => window.__fc.go({ t: "push", s: { id: "card", cardId } }), cardId);
          await page.waitForSelector('main[data-phase="there"] [data-card-ready]');
          await wait(1100);
        };
        await open(before.xi[0]);
        if (await page.locator(".det-sell").count()) throw new Error("une carte de l'équipe est à vendre");
        await shot("dans-l-equipe");
        await tap(".topbar-back");

        const free = before.owned.filter((id) => !before.xi.includes(id));
        const card = cards.filter((c) => free.includes(c.id)).sort((a, b) => b.note - a.note)[0];
        await open(card.id);
        await shot("a-vendre");
        await tap(".det-sell");
        await wait(400);
        await shot("confirmation");
        // Twice in the same breath: sold once.
        await page.evaluate(() => {
          const sell = document.querySelector(".sell-answers .btn--primary");
          sell.click();
          sell.click();
        });
        await page.waitForSelector('main[data-phase="there"] [data-collection-ready]');
        await wait(smooth ? 0 : 260);
        await shot("les-pieces-roulent");
        await wait(900);
        await shot("nouveau-solde");
        await wait(2400);
        await shot("retour-au-compte");
        const after = await read();
        const gain = after.coins - before.coins;
        if (after.owned.includes(card.id) || after.owned.length !== before.owned.length - 1) throw new Error("carte vendue encore au club");
        if (gain < 50 || gain > 2000) throw new Error(`vente : ${gain} pièces`);
        console.log(`  vendue une fois malgré deux touches : +${gain} pièces, ${before.owned.length} → ${after.owned.length} cartes`);
      },
    },

    // The touchline of the store, in each of its states.
    store: {
      // What perf.cjs times: the shelf under a finger, then the opening of each kind of pack.
      perf: {
        tab: 3,
        ready: ".store",
        saves: () => Object.fromEntries([["pack Élite", ELITE], ["pack de Bronze", BRONZE], ["pack de bienvenue", WELCOME]].map(
          ([label, pack]) => [label, { ...club(), economy: economy({ freePackDay: today() }), pending: [pack] }],
        )),
        swipes: [["rayon sous le doigt", { selector: ".shelf", by: 220, count: 6 }]],
        plays: [played],
      },
      url: "?tab=store",
      ready: ".store",
      save: () => ({ ...club(), economy: economy() }),
      async run({ page, shot, tap, wait }) {
        const show = async (n) => {
          await page.evaluate((n) => document.querySelectorAll(".shelf-hit")[n].click(), n);
          await wait(900);
        };
        await wait(600);
        await shot("pack-du-jour");
        await show(1);
        await shot("classique");
        await tap(".store-rates .btn");
        await shot("taux-classique");
        await page.locator(".sheet-close").click();
        await wait(500);
        await show(2);
        await shot("foot");
        await show(3);
        await page.evaluate(() => document.querySelector(".store-button").click());
        await wait(600);
        await shot("elite-trop-cher");
      },
    },
  };
};
