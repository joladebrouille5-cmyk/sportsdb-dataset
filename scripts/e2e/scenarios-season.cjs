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
  /** Notes, at every frame, how each of `selector` looks, placed from the box that holds them. */
  const watch = (page, selector) => page.evaluate((selector) => {
    const frames = (window.__frames = []);
    const tick = () => {
      const all = [...document.querySelectorAll(selector)];
      if (all.length) {
        const from = all[0].parentElement.getBoundingClientRect();
        frames.push(all.map((el, i) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          const key = el.querySelector(".table-name")?.textContent ?? el.dataset.kind ?? String(i);
          return { key, zone: el.classList.contains("table-zone"), o: Number(cs.opacity), x: r.left - from.left, y: r.top - from.top, delay: cs.animationDelay };
        }));
      }
      if (frames.length < 300 && window.__frames === frames) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, selector);
  /** What was wrong in the frames noted: a line gone again after it arrived, rows arriving together, a zone line moving. */
  const arrival = async (page, { moves = false } = {}) => {
    const frames = await page.evaluate(() => window.__frames);
    const wrong = new Set();
    const here = new Map();
    let delays = 0;
    for (const frame of frames) {
      delays = Math.max(delays, new Set(frame.map((l) => l.delay)).size);
      for (const line of frame) {
        const seen = here.get(line.key);
        if (seen && line.o < 0.99) wrong.add(`« ${line.key} » s'efface après être arrivée (opacité ${line.o.toFixed(2)})`);
        if (seen && line.zone && Math.abs(line.x - seen.x) + Math.abs(line.y - seen.y) > 1) wrong.add(`la ligne « ${line.key} » bouge`);
        if (!seen && line.o >= 0.99) here.set(line.key, line);
      }
    }
    if (delays < frames[0].length) wrong.add(`les lignes n'arrivent pas une à une (${delays} départs pour ${frames[0].length} lignes)`);
    const order = (frame) => [...frame].sort((a, b) => a.y - b.y).map((l) => l.key).join();
    if (moves && order(frames[0]) === order(frames.at(-1))) wrong.add("le classement n'a pas changé : rien n'est vérifié");
    if (wrong.size) throw new Error([...wrong].slice(0, 4).join(" ; "));
  };
  /** To the collection, and until the season screen has gone: what is watched next is the new one. */
  const leave = async (page) => {
    await page.evaluate(() => window.__fc.go({ t: "tab", tab: "collection" }));
    await page.waitForFunction(() => !document.querySelector(".season"), null, { timeout: 15_000 });
  };

  /** The season told and the staircase stand under the crest: as far from one side as from the other. */
  const centred = async (page) => {
    const wrong = await page.evaluate(() => [".end-record ol", ".end-stairs"].flatMap((selector) => {
      const box = document.querySelector(selector);
      if (!box) return [];
      const screen = box.closest(".end").getBoundingClientRect();
      const left = box.firstElementChild.getBoundingClientRect().left - screen.left;
      const right = screen.right - box.lastElementChild.getBoundingClientRect().right;
      return Math.abs(left - right) > 3 ? [`${selector} : ${Math.round(left)} px à gauche, ${Math.round(right)} à droite`] : [];
    }));
    if (wrong.length) throw new Error(wrong.join(" ; "));
  };

  /** The end of a season on screen, from the act to the review. */
  const ceremony = (options, extra = {}) => ({
    ...hub,
    save: () => (extra.crest ? { ...save(), club: clubOf("Racing Colmar", extra.crest) } : save()),
    async run({ page, shot, wait, smooth }) {
      await seed(page, { played: 10, ...options });
      // The photo is at its size from its first frame: it does not grow once it has loaded.
      await page.evaluate(() => {
        const heights = (window.__ground = new Set());
        const tick = () => {
          const img = document.querySelector(".end-ground img");
          if (img?.complete) heights.add(img.offsetHeight);
          if (window.__ground === heights) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.evaluate(() => window.__fc.go({ t: "push", s: { id: "seasonEnd" } }));
      await page.waitForSelector('main[data-phase="there"] .end', { timeout: 15_000 });
      if (!smooth) {
        await wait(1100);
        const heights = await page.evaluate(() => {
          const seen = [...window.__ground];
          window.__ground = null;
          return seen;
        });
        if (heights.length > 1) throw new Error(`la photo de la cérémonie change de taille (${heights.join(" puis ")} px)`);
        await centred(page);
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

  // The screens of a dense phone, three pixels a point: a photo has three times less room to grow.
  const dense = () => {
    const each = [
      { division: 10, rank: 1 }, { division: 6, rank: 3 }, { division: 8, rank: 6 }, { division: 1, rank: 1 },
    ];
    return {
      ...hub,
      save: () => save(),
      density: 3,
      async run({ page, shot, wait }) {
        for (const [i, options] of each.entries()) {
          await leave(page);
          await seed(page, { played: 10, number: i + 1, ...options });
          await page.evaluate(() => window.__fc.go({ t: "push", s: { id: "seasonEnd" } }));
          await page.waitForSelector('main[data-phase="there"] .end', { timeout: 15_000 });
          await wait(1500);
          await shot(`division-${options.division}`);
          await page.waitForSelector(".end[data-over]", { timeout: 15_000 });
          await wait(1800);
          await shot(`division-${options.division}-bilan`);
          await page.evaluate(() => window.__fc.go({ t: "pop" }));
        }
      },
    };
  };

  /** A season's last round over, then the whole ceremony and the next season: what video.cjs films. */
  const filmed = (division) => ({
    ...hub,
    save: () => save(),
    async run({ page, shot, wait }) {
      await seed(page, { played: 10, rank: 1, division });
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
  });

  return {
    "season-3x": dense(),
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
        const under = await page.evaluate(() => {
          const inset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--safe-top")) || 0;
          return inset - document.querySelector(".season-scroll").getBoundingClientRect().top;
        });
        if (under > 0.5) throw new Error(`le contenu défile sous la barre d'état (${under} px)`);
        // A round just played: the table arrives row by row, then the clubs change places.
        await leave(page);
        await watch(page, ".season-table li");
        await open(page, { played: 1, rank: 1, division: 7, number: 5 });
        await wait(3600);
        await arrival(page, { moves: true });
        // Once all is in, nothing of the next match is left out of sight.
        const unseen = await page.evaluate(() => [".next-slab", ".next-crest", ".next-words", ".next-star", ".next-play", ".rounds"]
          .filter((selector) => Number(getComputedStyle(document.querySelector(selector)).opacity) < 0.99));
        if (unseen.length) throw new Error(`restés invisibles : ${unseen.join(", ")}`);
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
        await watch(page, ".ladder li");
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "season" }));
        await wait(2200);
        const rungs = await page.evaluate(() => window.__frames);
        const seen = new Set();
        for (const frame of rungs) {
          for (const rung of frame) {
            if (rung.o >= 0.99) seen.add(rung.key);
            else if (seen.has(rung.key)) throw new Error("l'échelle clignote à l'arrivée");
          }
        }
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
        // « Voir le bilan » pressed before the ceremony comes of itself, then two quick taps where « Saison suivante »
        // is about to appear: the season stays open, and going back does not bring the ceremony up again.
        await page.evaluate(() => {
          window.__fc.go({ t: "tab", tab: "collection" });
          const s = window.__fc.getSave();
          window.__fc.setSave({ ...s, settings: { ...s.settings, reduceMotion: false } });
        });
        await open(page, { played: 10, rank: 2, number: 3 });
        await page.locator(".season-over .btn").tap();
        await page.waitForSelector('main[data-phase="there"] .end', { timeout: 15_000 });
        await wait(400);
        const at = await page.evaluate(() => {
          const r = document.querySelector(".end-go .btn").getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
        await page.touchscreen.tap(at.x, at.y);
        await wait(120);
        await page.touchscreen.tap(at.x, at.y);
        await wait(1500);
        if (!(await page.evaluate(() => window.__fc.getSave().season.done))) {
          throw new Error("un bouton encore invisible a clos la saison");
        }
        await page.evaluate(() => window.__fc.go({ t: "pop" }));
        await page.waitForSelector('main[data-phase="there"] .season-over', { timeout: 15_000 });
        await wait(3400);
        if (await page.locator(".end").count()) throw new Error("la cérémonie revient après « Voir le bilan »");
      },
    },
    "season-end": ceremony({ rank: 1, division: 10 }, { next: true }),
    // The two ends of the range of club colours: a pale one and a very dark one.
    "season-end-ivory": ceremony({ rank: 1, division: 6 }, { crest: { c1: "#f7f5f0", c2: "#0b1f4d", c3: "#0b1f4d" } }),
    "season-end-black": ceremony({ rank: 2, division: 3 }, { crest: { c1: "#121212", c2: "#ffd100", c3: "#f7f5f0" } }),
    "season-stay": ceremony({ rank: 3, division: 6 }, { stampAt: 1500 }),
    "season-down": ceremony({ rank: 6, division: 8 }),
    // The title is the longest: the second capture waits for the cup.
    "season-title": ceremony({ rank: 1, division: 1 }, { stampAt: 4700 }),
    "season-title-ivory": ceremony({ rank: 1, division: 1 }, { stampAt: 4700, crest: { c1: "#f7f5f0", c2: "#0b1f4d", c3: "#0b1f4d" } }),
    "season-title-black": ceremony({ rank: 1, division: 1 }, { stampAt: 4700, crest: { c1: "#121212", c2: "#ffd100", c3: "#f7f5f0" } }),
    promotion: filmed(10),
    title: filmed(1),
  };
};
