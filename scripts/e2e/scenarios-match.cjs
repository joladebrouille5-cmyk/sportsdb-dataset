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

  /** Notes the photo of the poster at every frame: how tall it is drawn, and whether the fold holds it. */
  const watchPoster = (page) => page.evaluate(() => {
    const frames = (window.__poster = []);
    const tick = () => {
      const img = document.querySelector(".poster-ground img");
      if (img?.complete) {
        const ground = img.parentElement;
        frames.push({ height: img.offsetHeight, folding: Boolean(ground.style.clipPath), dpr: window.devicePixelRatio, natural: img.naturalHeight });
      }
      if (window.__poster === frames) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  /** Once the intro is over: the photo never changed size, the head shows as much of it as it is tall, no more. */
  const heldPoster = async (page, name) => {
    await page.waitForFunction(() => window.__poster.some((f) => f.folding) && !window.__poster.at(-1).folding, null, { timeout: 30_000 });
    // The rest of the screen has come in too: until then nothing under it answers to a point of the screen.
    await page.waitForTimeout(3000);
    const seen = await page.evaluate(() => {
      const frames = window.__poster.splice(0);
      window.__poster = null;
      const img = document.querySelector(".poster-ground img");
      const box = img.getBoundingClientRect();
      const x = box.left < 0 ? window.innerWidth / 2 : box.left + box.width / 2;
      let bottom = 0;
      for (let y = 0; y < window.innerHeight; y++) if (document.elementsFromPoint(x, y + 0.5).includes(img)) bottom = y + 1;
      return { frames, bottom, head: document.querySelector(".poster-head").offsetHeight };
    });
    const wrong = [];
    const heights = [...new Set(seen.frames.map((f) => f.height))];
    if (heights.length > 1) wrong.push(`la photo change de taille (${heights.join(" puis ")} px)`);
    const ratio = Math.max(...seen.frames.map((f) => (f.height * f.dpr) / f.natural));
    if (ratio > 1.25) wrong.push(`agrandie ${ratio.toFixed(2)} fois`);
    if (Math.abs(seen.bottom - seen.head) > 1) wrong.push(`elle se voit jusqu'à ${seen.bottom} px pour une tête de ${seen.head} px`);
    if (wrong.length) throw new Error(`${name} : ${wrong.join(" ; ")}`);
  };
  /** The poster through its intro, before the match and after it, on a screen of `density` pixels a point. */
  const poster = (density) => ({
    ...hub,
    save: () => save(),
    density,
    async run({ page, shot, tap }) {
      const wrong = [];
      const check = (name) => heldPoster(page, name).catch((e) => wrong.push(e.message));
      await watchPoster(page);
      await open(page, "prematch", 'main[data-phase="there"] .pre');
      await check("avant-match");
      await shot("avant-match");
      await page.evaluate(() => window.__fc.go({ t: "pop" }));
      await page.waitForSelector(".pre", { state: "detached", timeout: 15_000 });
      await open(page, "match", 'main[data-phase="there"] .live');
      await page.waitForTimeout(1200);
      await watchPoster(page);
      await tap(".live-controls .btn");
      await check("après-match");
      await shot("apres-match");
      if (wrong.length) throw new Error(wrong.join(" | "));
    },
  });

  return {
    "poster-2x": poster(2),
    "poster-2625": poster(2.625),
    "poster-35": poster(3.5),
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
    // The same head on a dense phone: the photo keeps to its own pixels.
    "prematch-3x": {
      ...hub,
      save: () => save(),
      density: 3,
      async run({ page, shot, wait }) {
        await page.evaluate(() => window.__fc.go({ t: "push", s: { id: "prematch" } }));
        await page.waitForSelector('main[data-phase="there"] .pre', { timeout: 15_000 });
        await wait(3000);
        await shot("affiche");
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
    // « Résultat direct » pressed under the half-time board: nothing of the second half comes over the final one.
    "match-direct": {
      ...hub,
      save: () => save(),
      async run({ page, shot, wait }) {
        await open(page, "match", 'main[data-phase="there"] .live', 2);
        await until(page, ".decision");
        await page.locator(".decision-option").first().tap();
        await until(page, ".slate");
        await wait(500);
        await page.locator(".live-controls .btn").tap();
        // Later than the end of the half-time board, before the ratings come.
        await wait(1900);
        const seen = await page.evaluate(() => ({
          slates: [...document.querySelectorAll(".slate")].map((el) => el.textContent), feed: document.querySelector(".feed-text")?.textContent ?? null,
        }));
        if (seen.slates.length !== 1 || !/Terminé/i.test(seen.slates[0]) || seen.feed) {
          throw new Error(`« Terminé » n'est pas resté seul à l'écran : ${JSON.stringify(seen)}`);
        }
        await shot("termine");
        await until(page, 'main[data-phase="there"] .post');
      },
    },
    // An option pressed while the ring is all but empty: the one shown as taken is the one the match plays.
    "match-dernier-instant": {
      ...hub,
      save: () => save(),
      async run({ page, shot, wait }) {
        await page.evaluate(async () => {
          const { FootMatch } = await import("/src/match/sports/foot/sim.ts");
          const { next, decide } = FootMatch.prototype;
          let asked;
          window.__decided = [];
          FootMatch.prototype.next = function () {
            const batch = next.call(this);
            if (batch.at(-1)?.t === "decision") asked = batch.at(-1);
            return batch;
          };
          FootMatch.prototype.decide = function (id) {
            window.__decided.push(asked.options.find((o) => o.id === id).label);
            return decide.call(this, id);
          };
        });
        await open(page, "match", 'main[data-phase="there"] .live', 2);
        await until(page, ".decision");
        const pressed = await page.evaluate(() => new Promise((done) => {
          const ring = document.querySelector(".decision-ring circle:last-child");
          const look = () => {
            const spent = ring.getAttribute("stroke-dashoffset") / ring.getAttribute("stroke-dasharray");
            if (spent < 0.975) return requestAnimationFrame(look);
            const option = [...document.querySelectorAll(".decision-option")].find((el) => !el.querySelector(".decision-neutral"));
            option.click();
            done({ spent, label: option.querySelector(".display").textContent });
          };
          look();
        }));
        await wait(120);
        const shown = await page.locator('.decision-option[data-taken="true"] .decision-words .display').textContent();
        await shot("choix-pris");
        await wait(900);
        const [played] = await page.evaluate(() => window.__decided);
        if (shown !== pressed.label || played !== pressed.label) {
          throw new Error(`pressé « ${pressed.label} » à ${pressed.spent.toFixed(3)} de l'anneau, montré « ${shown} », joué « ${played} »`);
        }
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
        await tap('.post-tabs [role="tab"]:nth-child(2)');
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
