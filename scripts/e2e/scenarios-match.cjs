// The scenarios of the match (before, during, after), added to those of scenarios.cjs, whose helpers they take.
module.exports = ({ setSave, clubOf, teamSave }) => {
  /**
   * A club of the first division whose first match, at home against SV Zutphen, has everything when the player leaves
   * each decision to its neutral option: a penalty scored by the visitor (12’) and one it misses (16’), an injury and its
   * decision (29’), then two goals (46’, 63’). Win 2-1.
   */
  const FOUNDED = Date.UTC(2026, 11, 1) + 200_000;
  const save = (createdAt = FOUNDED) => ({ ...teamSave(), club: clubOf("Racing Colmar"), createdAt, division: 1 });

  /** Draws the season as the pre-match does, with the game's own code, then opens a screen over the hub. */
  const open = async (page, id, ready, speed = 1) => {
    await page.evaluate(async (speed) => {
      const { startNextSeason } = await import("/src/modes/season.ts");
      const { useGame } = await import("/src/core/store.ts");
      const { save, catalog } = useGame.getState();
      const next = startNextSeason({ ...save, settings: { ...save.settings, speed } }, catalog, Date.now());
      window.__fc.setSave(next);
    }, speed);
    await page.evaluate((id) => window.__fc.go({ t: "push", s: { id } }), id);
    await page.waitForSelector(ready, { timeout: 15_000 });
  };
  const hub = { url: "?tab=hub", ready: ".hub" };

  /** Waits for a moment of the match, however long it takes to come. */
  const until = (page, selector, state = "attached") => page.waitForSelector(selector, { timeout: 90_000, state });

  return {
    prematch: {
      ...hub,
      save: () => save(),
      async run({ page, shot, tap, wait, smooth }) {
        await page.evaluate(() => window.__fc.go({ t: "push", s: { id: "prematch" } }));
        await page.waitForSelector('main[data-phase="there"] .pre', { timeout: 15_000 });
        if (!smooth) {
          await wait(700);
          await shot("affiche");
          await wait(1500);
          await shot("lignes");
        }
        await wait(smooth ? 5200 : 2200);
        await shot("tactique");
        await tap(".pre-tactic:nth-child(1)");
        await wait(smooth ? 900 : 300);
        await shot("pressing");
        await tap(".pre-tactic:nth-child(3)");
        await wait(smooth ? 900 : 300);
        await shot("contre");
        if (smooth) {
          await page.locator(".pre-go .btn").tap();
          await wait(5000);
        }
      },
    },
    match: {
      ...hub,
      save: () => save(),
      // What perf.cjs times: a minute of a match at double speed, with its goals and its decisions.
      perf: {
        dev: true,
        ready: ".hub",
        saves: () => ({ "Racing Colmar - SV Zutphen": save() }),
        watches: [{ label: "le match en direct, ×2", enter: (page) => open(page, "match", 'main[data-phase="there"] .live', 2), ms: 45_000 }],
      },
      async run({ page, shot, wait, smooth }) {
        if (smooth) {
          // From the tunnel to the table: the match at double speed, a choice at the first decision, the others left to
          // the clock.
          await open(page, "prematch", 'main[data-phase="there"] .pre', 2);
          await wait(6500);
          await page.locator(".pre-go .btn").tap();
          await until(page, ".decision");
          await wait(2600);
          await page.locator(".decision-option").first().tap();
          await until(page, 'main[data-phase="there"] .post');
          await until(page, ".ratings");
          await wait(3000);
          await page.locator(".post-go .btn").tap();
          await wait(4500);
          await page.locator(".post-go .btn").tap();
          await wait(1500);
          return;
        }
        await open(page, "match", 'main[data-phase="there"] .live', 2);
        await wait(1100);
        await shot("coup-d-envoi");
        await until(page, '.moment[data-kind="against"]');
        await wait(700);
        await shot("but-contre");
        await until(page, '.moment[data-kind="missed"]');
        await wait(380);
        await shot("penalty-manque");
        await until(page, ".decision");
        await wait(1300);
        await shot("decision-blessure");
        await page.locator(".decision-option").first().tap();
        await until(page, ".slate");
        await wait(900);
        await shot("mi-temps");
        await until(page, ".decision");
        await wait(1300);
        await shot("decision-pause");
        await page.locator(".decision-option").nth(1).tap();
        await until(page, '.moment[data-kind="for"]');
        await wait(1300);
        await shot("but-pour");
        await until(page, '.moment[data-kind="for"]', "detached");
        await wait(900);
        await shot("apres-le-but");
      },
    },
    postmatch: {
      ...hub,
      save: () => save(),
      async run({ page, shot, tap, wait, smooth }) {
        await open(page, "match", 'main[data-phase="there"] .live');
        await wait(1200);
        await tap(".live-controls .btn");
        await until(page, 'main[data-phase="there"] .post');
        await wait(2400);
        await shot("homme-du-match");
        await tap(".post-tab:nth-child(2)");
        await wait(1100);
        await shot("notes");
        await tap(".post-go .btn");
        await wait(smooth ? 6000 : 3800);
        await shot("classement");
        if (smooth) {
          await page.locator(".post-go .btn").tap();
          await wait(1500);
        }
      },
    },
  };
};
