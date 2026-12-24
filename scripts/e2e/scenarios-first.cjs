// The first launch: the founding, the stamp, the welcome pack, the first team, the hub. Added to the scenarios of
// scenarios.cjs. The captures also close the game and open it again at each step; the film goes through in one take.
module.exports = () => {
  const must = (ok, what) => {
    if (!ok) throw new Error(what);
  };
  const there = (page, selector) => page.waitForSelector(`main[data-phase="there"] ${selector}`, { timeout: 30_000 });
  /** What the phone holds, once written. */
  const stored = async (page) => {
    await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
    return page.evaluate(() => JSON.parse(localStorage.getItem("fc-save") ?? "null"));
  };
  const welcomeId = (save) => save.pending.map((p) => p.id).join();
  /** How many players stand on the pitch and on the bench, as they are seen. */
  const onView = (page) =>
    page.evaluate(() => ({
      pitch: [...document.querySelectorAll(".pitch-player")].filter((e) => Number(getComputedStyle(e).opacity) > 0.9).length,
      bench: document.querySelectorAll(".squad-sub").length,
    }));

  return {
    "premier-lancement": {
      url: "",
      ready: ".onb",
      async run({ page, shot, wait, smooth }) {
        const reopen = async (selector) => {
          await page.reload();
          await page.waitForFunction(() => window.__fc !== undefined);
          await there(page, selector);
          await wait(700);
        };
        if (!smooth) {
          // A save of the old game on the phone is left alone: the new one starts from the founding.
          await page.evaluate(() => localStorage.setItem("mstcg-save-v1", '{"coins":999,"collection":{"x":1}}'));
          await reopen(".onb");
          await shot("fondation-reprise");
        }
        await wait(smooth ? 1800 : 600);
        await page.locator('[data-die="crest"]').tap();
        await wait(smooth ? 1100 : 500);
        await shot("creation");

        await page.locator(".onb-found").tap();
        await wait(120);
        if (!smooth) await shot("tampon-levé");
        await wait(smooth ? 0 : 500);
        if (!smooth) await shot("tampon");
        await there(page, ".opening");
        await wait(1200);
        let save = await stored(page);
        const pack = welcomeId(save);
        must(save.pending.length === 1 && save.pending[0].pack === "bienvenue", `pack en attente : ${pack}`);
        must((await page.locator(".op-give-up").count()) === 0, "le pack de bienvenue offre de partir sans l'ouvrir");
        await shot("pack");

        if (!smooth) {
          await reopen(".opening");
          must(welcomeId(await stored(page)) === pack, "rouvert au pack : un autre pack");
          await shot("pack-reprise");
          await page.locator(".op-touch").click();
          await wait(3000);
          await reopen(".opening");
          must(welcomeId(await stored(page)) === pack, "rouvert pendant l'ouverture : un autre pack");
        }
        await wait(smooth ? 900 : 0);
        await page.locator(".op-touch").click();
        await page.waitForSelector('.opening[data-phase="summary"]', { timeout: 40_000 });
        await wait(smooth ? 2600 : 3400);
        await shot("resume");
        if (!smooth) {
          await reopen(".opening");
          save = await stored(page);
          must(welcomeId(save) === pack && Object.keys(save.owned).length === 0, "rouvert au résumé : cartes déjà données");
          await page.locator(".op-touch").click();
          await wait(200);
          await page.locator(".op-skip button").click();
          await page.waitForSelector('.opening[data-phase="summary"]', { timeout: 10_000 });
          await wait(1500);
        }

        await page.locator(".op-send").click();
        await there(page, ".squad");
        await wait(100);
        const empty = await onView(page);
        must(empty.pitch === 0, `à l'arrivée : ${empty.pitch} joueurs déjà sur le terrain`);
        await shot("terrain-vide");
        await wait(smooth ? 1100 : 1000);
        await shot("equipe-arrive");
        await wait(2600);
        const full = await onView(page);
        must(full.pitch === 11 && full.bench === 5, `équipe arrivée : ${JSON.stringify(full)}`);
        const out = await page.locator(".pitch-player .card-pos[data-out]").count();
        must(out === 0, `première équipe : ${out} joueurs hors de leur poste`);
        await shot("equipe");
        save = await stored(page);
        must(Object.keys(save.owned).length === 16, `${Object.keys(save.owned).length} cartes`);
        must(save.squads.foot.xi.every(Boolean), "onze incomplet");

        await page.locator(".navbar-tab:nth-of-type(1)").tap();
        await there(page, "[data-hub-ready]");
        await wait(smooth ? 3500 : 1800);
        must((await page.locator(".hub-play").innerText()) === "JOUER", "l'accueil n'offre pas de jouer");
        await shot("accueil");

        // The mercato opens on the team just composed: its first offer beats who holds the place.
        await page.locator(".navbar-tab", { hasText: "Boutique" }).tap();
        await there(page, ".store");
        await page.locator('.store-tabs [role="tab"]:nth-child(2)').tap();
        await page.waitForSelector(".offer");
        await wait(smooth ? 2000 : 900);
        const renfort = await page.evaluate(async () => {
          const { useGame } = await import("/src/core/store.ts");
          const { FORMATIONS, fit } = await import("/src/club/formations.ts");
          const { save, catalog } = useGame.getState();
          const { formation, xi } = save.squads.foot;
          const card = catalog.byId.get(save.mercato.offers[0].cardId);
          const holders = FORMATIONS[formation].flatMap((slot, i) => {
            if (slot.pos !== card.pos) return [];
            const held = catalog.byId.get(xi[i]);
            return [held.note * fit(held, slot.pos)];
          });
          return { pos: card.pos, note: card.note, held: Math.min(...holders) };
        });
        must(renfort.note > renfort.held, `renfort pas meilleur que le titulaire : ${JSON.stringify(renfort)}`);
        const label = await page.locator(".offer:nth-child(1) .offer-note").innerText();
        must(label.toUpperCase() === `RENFORT ${renfort.pos}`, `étiquette du renfort : « ${label} »`);
        await shot("mercato");
        await page.locator(".navbar-tab:nth-of-type(1)").tap();
        await there(page, "[data-hub-ready]");

        if (!smooth) {
          // No match played yet: the game reopens on the team, where the first one is offered.
          await reopen(".squad");
          must((await stored(page)).pending.length === 0, "rouvert avant le premier match : un pack revient");
          must((await page.locator(".squad-play").count()) === 1, "l'équipe n'offre pas le premier match");
          await shot("reprise-avant-match");
          await page.locator(".navbar-tab:nth-of-type(1)").tap();
          await there(page, "[data-hub-ready]");
          // Emptied by hand, the team stays empty: on the screen it was built on, and when the screen is come back to.
          const emptied = { formation: "4-3-3", xi: Array(11).fill(null), bench: Array(5).fill(null) };
          const team = () => page.locator(".navbar-tab:nth-of-type(2)").tap();
          const club = () => page.locator(".navbar-tab:nth-of-type(1)").tap();
          await team();
          await there(page, ".squad");
          await wait(400);
          const mine = await stored(page);
          await page.evaluate((s) => window.__fc.setSave(s), { ...mine, squads: { foot: emptied } });
          await wait(2500);
          must((await onView(page)).pitch === 0, "onze vidé à la main : il revient aussitôt");
          await club();
          await there(page, "[data-hub-ready]");
          await team();
          await there(page, ".squad");
          await wait(2500);
          must((await onView(page)).pitch === 0, "onze vidé à la main : il revient au retour sur l'équipe");
          // Closed on the way from the pack to the team: the pitch is still to be filled, and fills.
          const unbuilt = await stored(page);
          unbuilt.squads.foot = { formation: "4-3-3", xi: Array(11).fill(null), bench: Array(5).fill(null) };
          await page.evaluate((s) => window.__fc.setSave(s), unbuilt);
          await reopen(".squad");
          await wait(3200);
          must((await onView(page)).pitch === 11, "rouvert à l'équipe : le onze ne vient pas");
          await shot("equipe-reprise");
        }
      },
    },
  };
};
