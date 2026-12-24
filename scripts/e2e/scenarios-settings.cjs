// The end of the first launch with its coach marks, the settings, the save that cannot be read and the credits.
// Added to the scenarios of scenarios.cjs.
module.exports = () => {
  const must = (ok, what) => {
    if (!ok) throw new Error(what);
  };
  const there = (page, selector) => page.waitForSelector(`main[data-phase="there"] ${selector}`, { timeout: 40_000 });
  /** What the phone holds, once written. */
  const stored = async (page) => {
    await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
    return page.evaluate(() => JSON.parse(localStorage.getItem("fc-save") ?? "null"));
  };
  /** The coach mark on view: its sentence, or null. Never two. */
  const mark = async (page) => {
    const all = await page.locator(".coach").allInnerTexts();
    must(all.length <= 1, `deux repères à la fois : ${all.join(" / ")}`);
    return all[0]?.trim() ?? null;
  };
  const awaitMark = async (page, start) => {
    await page.waitForSelector(".coach[data-placed]", { timeout: 20_000 });
    await page.waitForTimeout(500);
    const text = await mark(page);
    must(text.startsWith(start), `repère attendu « ${start} », vu « ${text} »`);
  };

  return {
    "first-run": {
      url: "",
      ready: ".onb",
      async run({ page, shot, wait, smooth }) {
        const began = Date.now();
        const reopen = async (selector) => {
          await page.reload();
          await page.waitForFunction(() => window.__fc !== undefined);
          await there(page, selector);
          await wait(700);
        };
        await wait(smooth ? 2500 : 800);
        await shot("fondation");
        await page.locator('[data-die="crest"]').tap();
        await wait(smooth ? 2000 : 600);
        await page.locator(".onb-found").tap();
        await there(page, ".opening");
        await wait(smooth ? 2000 : 1200);
        await shot("pack");
        await page.locator(".op-touch").click();
        await page.waitForSelector('.opening[data-phase="summary"]', { timeout: 40_000 });
        await wait(smooth ? 3500 : 3400);
        await shot("cartes");
        await page.locator(".op-send").click();
        await there(page, ".squad");

        await awaitMark(page, "Touche un joueur");
        await wait(smooth ? 2000 : 400);
        await shot("repere-remplacer");
        // The player pointed at answers the touch that closes the mark.
        const target = page.locator('.pitch-player[data-slot="xi:9"] .card');
        await target.tap();
        await page.waitForSelector(".sheet");
        must((await mark(page)) === null, "le repère reste par-dessus la feuille");
        await wait(smooth ? 2000 : 900);
        await shot("feuille");
        await page.locator(".sheet-close").tap();
        await awaitMark(page, "Même club");
        await wait(smooth ? 2500 : 400);
        await shot("repere-collectif");
        await page.locator(".squad-figure").first().tap();
        await wait(500);
        must((await mark(page)) === null, "un toucher ne ferme pas le repère");
        const seen = (await stored(page)).seen;
        must(seen.includes("repere:remplacer") && seen.includes("repere:collectif"), `vus : ${seen}`);
        if (!smooth) {
          await reopen(".squad");
          await wait(3000);
          must((await mark(page)) === null, "rouvert : un repère déjà vu revient");
          await shot("equipe-reprise");
        }

        await page.locator(".squad-play button").tap();
        await there(page, ".pre");
        await awaitMark(page, "Choisis ton plan");
        await wait(smooth ? 2000 : 300);
        await shot("repere-tactique");
        must((await stored(page)).season.division === 10, "première saison : pas en division 10");
        await page.locator(".pre-tactic").first().tap();
        await wait(smooth ? 1500 : 600);
        must((await mark(page)) === null, "choisir une tactique ne ferme pas le repère");
        await shot("tactique");
        if (!smooth) {
          await reopen(".pre");
          await wait(4500);
          must((await mark(page)) === null, "rouvert à l'avant-match : le repère revient");
          await shot("avant-match-reprise");
          await page.locator(".poster-back").tap();
          await there(page, ".squad");
          await page.locator(".squad-play button").tap();
          await there(page, ".pre");
          await wait(4000);
        }
        await page.locator(".pre-go button").tap();
        await there(page, ".live");
        console.log(`  coup d'envoi à ${((Date.now() - began) / 1000).toFixed(1)} s de la fondation`);
        await page.waitForSelector(".decision", { timeout: 90_000 });
        await awaitMark(page, "Le chrono");
        await shot("repere-decision");
        await wait(smooth ? 2000 : 0);
        await page.locator(".decision-option").first().tap();
        await wait(smooth ? 2500 : 700);
        must((await mark(page)) === null, "répondre ne ferme pas le repère");
        await page.waitForSelector(".decision", { state: "detached" });
        await page.waitForSelector(".decision", { timeout: 90_000 });
        await wait(1200);
        must((await mark(page)) === null, "le repère de la décision revient à la suivante");
        await shot("decision-suivante");
        must((await stored(page)).seen.length === 4, "quatre repères vus");
      },
    },
  };
};
