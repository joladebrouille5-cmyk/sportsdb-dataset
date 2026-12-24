// The scenarios of the objectives and of the mercato, added to those of scenarios.cjs, whose helpers they take.
module.exports = ({ setSave, clubOf, teamSave }) => {
  // The club of scenarios-match.cjs whose first match of the first division is won 2-1 on neutral choices.
  const save = (extra = {}) =>
    ({ ...teamSave(), club: clubOf("Racing Colmar"), createdAt: Date.UTC(2026, 11, 1) + 200_000, division: 1, ...extra });

  /**
   * Objectives of today with given progress, so that the screens show every state: `daily` and `weekly` list
   * [kind, target, param, progress, coins, pack, claimed].
   */
  const DAILY = [
    ["gagner", 1, null, 1, 150, null, false],
    ["buteur_nation", 1, "es", 0, 250, null, false],
    ["ouvrir_pack", 1, null, 1, 100, null, true],
  ];
  const WEEKLY = [
    ["gagner", 15, null, 15, 0, "sport", false],
    ["marquer", 30, null, 17, 0, "classique", false],
    ["clean_sheet", 4, null, 2, 900, null, false],
    ["collectif", 5, "30", 3, 600, null, false],
    ["tactique", 5, "contre", 1, 800, null, false],
  ];
  const state = (page, { daily = DAILY, weekly = WEEKLY } = {}) =>
    page.evaluate(async ({ daily, weekly }) => {
      const { labelOf } = await import("/src/modes/objectives.ts");
      const { dayKey, weekKey } = await import("/src/core/time.ts");
      const now = new Date();
      const make = (period) => ([kind, target, param, progress, coins, pack, claimed]) => ({
        id: `${period}:${kind}`, kind, target, param, progress, claimed, reward: { coins, pack }, label: labelOf(kind, target, param),
      });
      window.__fc.setSave({
        ...window.__fc.getSave(),
        objectives: {
          day: dayKey(now), week: weekKey(now), daily: daily.map(make(dayKey(now))), weekly: weekly.map(make(weekKey(now))),
        },
      });
    }, { daily, weekly });

  const onScreen = (page, selector) => page.waitForSelector(`main[data-phase="there"] ${selector}`, { timeout: 15_000 });
  const expect = async (page, what, read, wanted) => {
    const got = await page.evaluate(read);
    if (JSON.stringify(got) !== JSON.stringify(wanted)) throw new Error(`${what} : ${JSON.stringify(got)} au lieu de ${JSON.stringify(wanted)}`);
  };

  return {
    // The hub with its way to the objectives, without and with a reward waiting.
    "hub-objectifs": {
      url: "?tab=hub",
      ready: ".hub",
      save,
      async run({ page, shot, tap, wait }) {
        await state(page, { daily: DAILY.map((o) => [...o.slice(0, 3), 0, ...o.slice(4, 6), false]), weekly: WEEKLY.map((o) => [...o.slice(0, 3), 0, ...o.slice(4)]) });
        await wait(1200);
        await shot("accueil");
        await state(page);
        await wait(1200);
        await shot("a-toucher");
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "collection" }));
        await page.evaluate(() => window.__fc.setSave({ ...window.__fc.getSave(), season: null }));
        await page.evaluate(async () => {
          const { startNextSeason } = await import("/src/modes/season.ts");
          const { useGame } = await import("/src/core/store.ts");
          const { save, catalog } = useGame.getState();
          window.__fc.setSave(startNextSeason(save, catalog, Date.now()));
        });
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "hub" }));
        await onScreen(page, ".hub-next");
        await wait(1500);
        await shot("saison-en-cours");
        await tap(".hub-obj");
        await onScreen(page, ".objectives");
      },
    },

    // The list, a reward taken (the coins fly to the counter), a pack taken.
    objectifs: {
      url: "?tab=hub",
      ready: ".hub",
      save,
      async run({ page, shot, tap, wait, scrollTo, smooth }) {
        await state(page);
        await page.evaluate(() => window.__fc.go({ t: "push", s: { id: "objectives" } }));
        await onScreen(page, ".objectives");
        await wait(900);
        await shot("liste");
        const before = await page.evaluate(() => window.__fc.getSave().coins);
        await page.locator(".obj-take .btn").first().tap();
        await wait(smooth ? 250 : 300);
        await shot("pieces-en-vol");
        await wait(1500);
        await shot("touche");
        await expect(page, "pièces", `window.__fc.getSave().coins`, before + 150);
        // The week's pack.
        await scrollTo(".obj-head:has(#obj-week)", 0);
        await wait(smooth ? 800 : 200);
        await page.locator(".obj-take .btn").first().tap();
        await wait(150);
        await shot("pack-arrive");
        await wait(smooth ? 1800 : 900);
        await shot("semaine-pack");
        await expect(page, "packs en attente", `window.__fc.getSave().pending.map((p) => p.pack)`, ["sport"]);
        await scrollTo(".obj-list:last-of-type .obj:last-child", 0);
        await shot("fin-de-liste");
        await tap(".obj-side .btn--secondary");
        await page.waitForSelector('main[data-phase="there"] .opening, main[data-phase="there"] .pack-opening, main[data-phase="there"] [class*="open"]', { timeout: 15_000 });
      },
    },

    // The mercato: the six offers, one looked at without the coins, one signed.
    mercato: {
      url: "?tab=store",
      ready: ".store",
      save: () => save({ coins: 5000 }),
      async run({ page, shot, tap, wait }) {
        await tap('.store-tabs [role="tab"]:nth-child(2)');
        await page.waitForSelector(".offer");
        await wait(900);
        await shot("offres");
        await tap(".offer:nth-child(1) .offer-button");
        await wait(500);
        await shot("renfort");
        await page.evaluate(() => window.__fc.setSave({ ...window.__fc.getSave(), coins: 20 }));
        // A refusal: the button answers, though it says it cannot.
        await page.locator(".signing-go").tap({ force: true });
        await wait(700);
        await shot("sans-les-pieces");
        await page.evaluate(() => window.__fc.setSave({ ...window.__fc.getSave(), coins: 9000 }));
        await wait(600);
        await tap(".signing-go");
        await wait(1200);
        await shot("recrute");
        await expect(page, "offres prises", `window.__fc.getSave().mercato.offers.filter((o) => o.sold).length`, 1);
        await tap(".offer:nth-child(2) .offer-button");
        await wait(500);
        await shot("un-autre");
      },
    },

    // The free pack claimed for a later day than today's (a clock set back): the store gives the date.
    "boutique-horloge": {
      url: "?tab=store",
      ready: ".store",
      save: () => {
        const d = new Date(Date.now() + 5 * 86_400_000);
        return save({ economy: { pity: 0, opened: 1, freePackDay: d.toISOString().slice(0, 10) } });
      },
      async run({ page, shot, wait }) {
        // The pack of the day stands first on the shelf.
        await page.evaluate(() => document.querySelector(".shelf").scrollTo({ left: 0, behavior: "instant" }));
        await wait(900);
        await shot("prochain");
      },
    },

    // A match that finishes objectives, then the reward taken.
    "objectif-match": {
      url: "?tab=hub",
      ready: ".hub",
      save,
      async run({ page, shot, tap, wait }) {
        await page.evaluate(async () => {
          const { startNextSeason } = await import("/src/modes/season.ts");
          const { useGame } = await import("/src/core/store.ts");
          const { save, catalog } = useGame.getState();
          window.__fc.setSave(startNextSeason(save, catalog, Date.now()));
        });
        await state(page, {
          daily: [["gagner", 1, null, 0, 150, null, false], ["marquer", 3, null, 1, 150, null, false], ["ouvrir_pack", 1, null, 0, 100, null, false]],
          weekly: WEEKLY.map((o) => [...o.slice(0, 3), Math.min(o[3], o[1] - 1), ...o.slice(4)]),
        });
        await page.evaluate(() => window.__fc.go({ t: "push", s: { id: "prematch" } }));
        await onScreen(page, ".pre");
        await wait(7000);
        await tap(".pre-go .btn");
        await onScreen(page, ".live");
        await wait(2500);
        await tap(".live-controls .btn");
        await onScreen(page, ".post");
        await wait(2500);
        await tap('.post-tabs [role="tab"]:last-child');
        await wait(1600);
        await shot("apres-match");
        await tap(".post-go .btn");
        await wait(800);
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "hub" }));
        await onScreen(page, ".hub-obj-flag");
        await wait(1500);
        await shot("accueil");
        await tap(".hub-obj");
        await onScreen(page, ".objectives");
        await wait(1200);
        await shot("a-toucher");
        await page.locator(".obj-take .btn").first().tap();
        await wait(2200);
        await shot("touche");
      },
    },
  };
};
