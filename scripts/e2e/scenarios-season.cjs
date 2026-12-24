// The scenarios of the season (the tab, the end of season), added to those of scenarios.cjs, whose helpers they take.
module.exports = ({ clubOf, teamSave }) => {
  const save = (name = "Racing Colmar") => ({ ...teamSave(), club: clubOf(name), createdAt: Date.UTC(2026, 11, 1) + 200_000 });
  const hub = { url: "?tab=hub", ready: ".hub" };

  /**
   * Draws the season of a division with the game's own code and writes `played` rounds of results, so that the player's
   * club ends at `rank`: the club above in that order beats the one below, with a draw now and then unless the season is
   * over.
   */
  const seed = (page, { division = 10, played = 0, rank = 2, number = 1 } = {}) =>
    page.evaluate(async ({ division, played, rank, number }) => {
      const { newSeason, startNextSeason } = await import("/src/modes/season.ts");
      const { useGame } = await import("/src/core/store.ts");
      const { save, catalog } = useGame.getState();
      const drawn = startNextSeason({ ...save, season: null, division }, catalog, Date.now()).season;
      const season = number === 1 ? drawn : { ...newSeason(division, number, drawn.seed, catalog, drawn.userName) };
      const rivals = season.clubs.map((c) => c.id);
      const order = [...rivals.slice(0, rank - 1), "user", ...rivals.slice(rank - 1)];
      const done = played >= 10;
      const fixtures = season.fixtures.map((f) => {
        if (f.round > played) return f;
        const upper = order.indexOf(f.home) < order.indexOf(f.away);
        const goals = 1 + ((f.round + order.indexOf(f.home)) % 3);
        const draw = !done && (f.round + order.indexOf(f.home) + order.indexOf(f.away)) % 5 === 0;
        return { ...f, score: draw ? [1, 1] : upper ? [goals, goals - 1] : [goals - 1, goals] };
      });
      window.__fc.setSave({
        ...save, division, season: { ...season, fixtures, round: done ? 10 : played + 1, done },
      });
    }, { division, played, rank, number });
  const open = async (page, options, tab = "season") => {
    await seed(page, options);
    await page.evaluate((tab) => window.__fc.go({ t: "tab", tab }), tab);
    await page.waitForSelector('main[data-phase="there"] .season', { timeout: 15_000 });
  };
  const leave = (page) => page.evaluate(() => window.__fc.go({ t: "tab", tab: "collection" }));

  /** The end of a season on screen, from the act to the review. */
  const ceremony = (options, extra = {}) => ({
    ...hub,
    save: () => (extra.crest ? { ...save(), club: clubOf("Racing Colmar", extra.crest) } : save()),
    async run({ page, shot, wait, smooth }) {
      await seed(page, { played: 10, ...options });
      await page.evaluate(() => window.__fc.go({ t: "push", s: { id: "seasonEnd" } }));
      await page.waitForSelector('main[data-phase="there"] .end', { timeout: 15_000 });
      if (!smooth) {
        await wait(1100);
        await shot("moment");
        if (extra.stampAt !== 0) {
          await wait(extra.stampAt ?? 1100);
          await shot("suite");
        }
      }
      await page.waitForSelector(".end[data-over]", { timeout: 15_000 });
      await wait(1800);
      await shot("bilan");
      if (extra.next || smooth) {
        await page.locator(".end-go .btn").tap();
        await wait(smooth ? 900 : 800);
        await shot("encaisse");
        await page.waitForSelector('main[data-phase="there"] .season', { timeout: 15_000 });
        await wait(2200);
        await shot("saison-suivante");
      }
    },
  });

  return {
    season: {
      ...hub,
      save: () => save(),
      perf: {
        dev: true,
        ready: ".hub",
        saves: () => ({ "Racing Colmar": save() }),
        watches: [
          { label: "l'arrivée sur la saison", enter: (page) => open(page, { played: 5 }), ms: 4000 },
          {
            label: "la cérémonie de montée",
            enter: async (page) => {
              await seed(page, { played: 10, rank: 1 });
              await page.evaluate(() => window.__fc.go({ t: "push", s: { id: "seasonEnd" } }));
              await page.waitForSelector('main[data-phase="there"] .end', { timeout: 15_000 });
            },
            ms: 5000,
          },
        ],
      },
      async run({ page, shot, wait, smooth }) {
        await open(page, { played: 0 });
        await wait(2000);
        await shot("premiere-journee");
        await leave(page);
        await open(page, { played: 5, rank: 3, division: 7 });
        await wait(2600);
        await shot("milieu");
        await page.evaluate(() => document.querySelector(".season-scroll").scrollTo({ top: 9999 }));
        await wait(500);
        await shot("resultats");
        await leave(page);
        await open(page, { played: 9, rank: 5, division: 1 });
        await wait(2000);
        await shot("derniere-division-1");
        await leave(page);
        // A name of 24 letters, the longest a club can take.
        await page.evaluate(() => {
          const s = window.__fc.getSave();
          window.__fc.setSave({ ...s, club: { ...s.club, name: "Union Sportive Montmélia" } });
        });
        await open(page, { played: 9, rank: 1, division: 4 });
        await wait(2000);
        await shot("nom-long");
        // A starter missing: the season under way leads to the team.
        await leave(page);
        await page.evaluate(() => {
          const s = window.__fc.getSave();
          const xi = s.squads.foot.xi.map((id, i) => (i === 3 ? null : id));
          window.__fc.setSave({ ...s, squads: { foot: { ...s.squads.foot, xi } } });
        });
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "season" }));
        await wait(2000);
        await shot("trou");
        // No season yet, and no eleven.
        await leave(page);
        await page.evaluate(() => window.__fc.setSave({ ...window.__fc.getSave(), season: null, division: 10 }));
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "season" }));
        await wait(1600);
        await shot("sans-onze");
      },
    },
    "season-fin": {
      ...hub,
      save: () => save(),
      async run({ page, shot, wait, tap }) {
        await open(page, { played: 10, rank: 2 });
        await wait(1500);
        await shot("terminee");
        await page.waitForSelector('main[data-phase="there"] .end', { timeout: 15_000 });
        await page.evaluate(() => window.__fc.go({ t: "pop" }));
        await page.waitForSelector('main[data-phase="there"] .season-over', { timeout: 15_000 });
        await wait(3400);
        if (await page.locator(".end").count()) throw new Error("la cérémonie est revenue d'elle-même");
        await shot("retour");
        // With motion reduced, the end of a season is simply there.
        await page.evaluate(() => {
          const s = window.__fc.getSave();
          window.__fc.setSave({ ...s, settings: { ...s.settings, reduceMotion: true } });
        });
        await tap(".season-over .btn");
        await page.waitForSelector('main[data-phase="there"] .end[data-over]', { timeout: 15_000 });
        await wait(300);
        await shot("mouvements-reduits");
      },
    },
    "season-end": ceremony({ rank: 1, division: 10 }, { next: true }),
    // The two ends of the range of club colours: a pale one and a very dark one.
    "season-end-ivory": ceremony({ rank: 1, division: 6 }, { crest: { c1: "#f7f5f0", c2: "#0b1f4d", c3: "#0b1f4d" } }),
    "season-end-black": ceremony({ rank: 2, division: 3 }, { crest: { c1: "#121212", c2: "#ffd100", c3: "#f7f5f0" } }),
    "season-stay": ceremony({ rank: 3, division: 6 }, { stampAt: 1500 }),
    "season-down": ceremony({ rank: 6, division: 8 }),
    "season-title": ceremony({ rank: 1, division: 1 }),
    // What video.cjs films: the last round is over, the table, then the promotion and the next season.
    promotion: {
      ...hub,
      save: () => save(),
      async run({ page, shot, wait }) {
        await seed(page, { played: 10, rank: 1, division: 10 });
        await wait(700);
        await page.locator(".navbar-tab").last().tap();
        await page.waitForSelector('main[data-phase="there"] .end', { timeout: 20_000 });
        await page.waitForSelector(".end[data-over]", { timeout: 20_000 });
        await wait(3000);
        await shot("bilan");
        await page.locator(".end-go .btn").tap();
        await page.waitForSelector('main[data-phase="there"] .season', { timeout: 20_000 });
        await wait(3500);
        await shot("saison-suivante");
      },
    },
  };
};
