// The end of the first launch with its coach marks, the settings, the save that cannot be read and the credits.
// Added to the scenarios of scenarios.cjs.
module.exports = ({ setSave, clubOf, teamSave }) => {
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
    settings: {
      url: "",
      ready: ".onb",
      async run({ page, shot, wait, smooth }) {
        await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
        await setSave(page, { ...teamSave(), club: clubOf("Racing Colmar") });
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "hub" }));
        await there(page, "[data-hub-ready]");
        await wait(smooth ? 2500 : 1500);
        await shot("accueil");
        await page.locator(".hub-settings").tap();
        await there(page, "[data-settings-ready]");
        await wait(1200);
        await shot("reglages");

        // Volumes: the meter follows the finger.
        const meter = async (n, share) => {
          const box = await page.locator(".set-meter").nth(n).boundingBox();
          await page.mouse.click(box.x + box.width * share, box.y + box.height / 2);
          await wait(smooth ? 1500 : 300);
        };
        await meter(0, 0.4);
        await meter(1, 0.6);
        let save = await stored(page);
        must(Math.abs(save.settings.ambience - 0.4) < 0.1 && Math.abs(save.settings.sfx - 0.6) < 0.1,
          `volumes : ${JSON.stringify(save.settings)}`);
        await page.locator('[role="switch"]').nth(0).tap();
        await page.locator(".set-speeds button").nth(1).tap();
        await wait(smooth ? 1500 : 500);
        save = await stored(page);
        must(save.settings.haptics === false && save.settings.speed === 2, `réglages : ${JSON.stringify(save.settings)}`);

        const reduced = () => page.evaluate(() => document.documentElement.hasAttribute("data-reduce-motion"));
        const still = page.locator('[role="switch"]').nth(1);
        await still.tap();
        await wait(300);
        must(await reduced(), "réduire les animations n'agit pas tout de suite");
        await still.tap();
        await wait(300);
        must(!(await reduced()), "les animations ne reviennent pas");
        // The phone's own setting, changed while the game runs.
        await page.emulateMedia({ reducedMotion: "reduce" });
        await wait(300);
        must(await reduced(), "le réglage du téléphone n'est pas suivi");
        must((await still.getAttribute("aria-checked")) === "true", "l'interrupteur ne le montre pas");
        await shot("animations-du-telephone");
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await wait(300);
        must(!(await reduced()), "le réglage du téléphone rendu, les animations restent coupées");

        // Export: the text is in the clipboard, and says so.
        const entry = (name) => page.locator(".set-entry", { hasText: name });
        await entry("Copier ma sauvegarde").tap();
        await page.waitForSelector(".layers-toast");
        await wait(smooth ? 1800 : 300);
        await shot("copiee");
        const mine = await page.evaluate(() => navigator.clipboard.readText());
        must(mine.length > 100, "presse-papiers vide");

        // Import: a damaged text is refused and changes nothing.
        const before = JSON.stringify(await stored(page));
        await entry("Importer").tap();
        await page.locator(".save-text").fill(mine.slice(0, -60));
        await page.locator(".sheet .btn", { hasText: "Vérifier" }).tap();
        await page.waitForSelector(".save-wrong");
        await wait(smooth ? 2000 : 500);
        await shot("import-refuse");
        must(JSON.stringify(await stored(page)) === before, "un texte refusé a changé la sauvegarde");
        // A whole text of another club: shown, then cancelled.
        const other = await page.evaluate(async () => {
          const { exportSave } = await import("/src/core/save.ts");
          const save = window.__fc.getSave();
          return exportSave({ ...save, coins: 777, division: 4, club: { ...save.club, name: "Olympique de Sète" } });
        });
        await page.locator(".save-text").fill(other);
        await page.locator(".sheet .btn", { hasText: "Vérifier" }).tap();
        await page.waitForSelector(".save-found");
        await wait(smooth ? 2500 : 500);
        await shot("import-contenu");
        await page.locator(".sheet .btn", { hasText: "Annuler" }).tap();
        await wait(600);
        must(JSON.stringify(await stored(page)) === before, "un import annulé a changé la sauvegarde");

        // Starting over, cancelled at each step.
        await entry("Recommencer").tap();
        await page.waitForSelector(".sheet");
        await wait(smooth ? 2000 : 600);
        await shot("recommencer");
        await page.locator(".sheet .btn", { hasText: "Garder mon club" }).tap();
        await wait(600);
        await entry("Recommencer").tap();
        await page.locator(".sheet .btn", { hasText: "Continuer" }).tap();
        await page.locator(".save-name").fill("Pas lui");
        const wipe = page.locator(".sheet .btn", { hasText: "Tout effacer" });
        must((await wipe.getAttribute("aria-disabled")) === "true", "effacer est offert sans le bon nom");
        await wipe.tap({ force: true });
        await wait(smooth ? 1500 : 500);
        await shot("recommencer-nom");
        must(JSON.stringify(await stored(page)) === before, "recommencer abandonné a changé la sauvegarde");
        await page.locator(".sheet-close").tap();
        await wait(600);

        // Import confirmed: the game restarts on the other club.
        await entry("Importer").tap();
        await page.locator(".save-text").fill(other);
        await page.locator(".sheet .btn", { hasText: "Vérifier" }).tap();
        await page.locator(".sheet .btn", { hasText: "Remplacer mon club" }).tap();
        // No match played in this save: the game reopens on the team.
        await there(page, ".squad");
        await wait(1500);
        save = await stored(page);
        must(save.club.name === "Olympique de Sète" && save.coins === 777, "l'import confirmé n'est pas en place");
        await shot("importee");

        // And over for good.
        await page.locator(".navbar-tab:nth-of-type(1)").tap();
        await there(page, "[data-hub-ready]");
        await page.locator(".hub-settings").tap();
        await there(page, "[data-settings-ready]");
        await entry("Recommencer").tap();
        await page.locator(".sheet .btn", { hasText: "Continuer" }).tap();
        await page.locator(".save-name").fill("olympique de sete");
        await wait(smooth ? 1500 : 400);
        await page.locator(".sheet .btn", { hasText: "Tout effacer" }).tap();
        await there(page, ".onb");
        await wait(1500);
        save = await stored(page);
        must(save.club === null && Object.keys(save.owned).length === 0, "le club n'est pas effacé");
        must(save.settings.speed === 2 && save.settings.haptics === false, "les réglages sont perdus");
        await shot("recommence");
      },
    },

    "sauvegarde-abimee": {
      url: "",
      ready: "[data-boot]",
      async run({ page, shot, wait, smooth }) {
        await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
        const broken = '{"v":1,"coins":12,"club":{"name":"Raci';
        // Planted as the next page loads: the one on view writes its own save as it goes.
        await page.addInitScript((text) => {
          if (sessionStorage.getItem("planted")) return;
          sessionStorage.setItem("planted", "1");
          localStorage.setItem("fc-save", text);
        }, broken);
        await page.reload();
        await there(page, ".onb");
        await page.waitForSelector(".sheet");
        await wait(smooth ? 2500 : 900);
        const cut = await page.locator(".sheet-title-text").evaluate((e) => e.scrollWidth > e.clientWidth + 1);
        must(!cut, "le titre de la feuille est coupé");
        await shot("annonce");
        const kept = () => page.evaluate(() => localStorage.getItem("fc-save-broken"));
        must((await kept()) === broken, "la sauvegarde abîmée n'est pas mise de côté");
        await page.locator(".sheet .btn", { hasText: "Copier" }).tap();
        await wait(800);
        const onTop = await page.locator(".layers-toast").evaluate((toast) => {
          toast.style.pointerEvents = "auto";
          toast.closest(".layers").style.pointerEvents = "auto";
          const r = toast.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          toast.style.pointerEvents = toast.closest(".layers").style.pointerEvents = "";
          return toast.contains(hit);
        });
        must(onTop, "le message de copie est caché par la feuille");
        await shot("annonce-copiee");
        must((await page.evaluate(() => navigator.clipboard.readText())) === broken, "copie de la sauvegarde abîmée");
        await page.locator(".sheet-close").tap();
        await wait(800);
        await page.reload();
        await there(page, ".onb");
        await wait(1500);
        must((await page.locator(".sheet").count()) === 0, "l'annonce revient");
        must((await kept()) === broken, "la copie a disparu");
        await page.evaluate((f) => window.__fc.setSave({ ...window.__fc.getSave(), ...f }), { ...teamSave(), club: clubOf("Racing Colmar") });
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "hub" }));
        await there(page, "[data-hub-ready]");
        await page.locator(".hub-settings").tap();
        await there(page, "[data-settings-ready]");
        await page.locator(".set-entry", { hasText: "abîmée" }).scrollIntoViewIfNeeded();
        await wait(1200);
        await shot("reglages");
      },
    },

    credits: {
      url: "",
      ready: ".onb",
      async run({ page, shot, wait, smooth, scrollTo }) {
        await setSave(page, { ...teamSave(), club: clubOf("Racing Colmar") });
        await page.evaluate(() => window.__fc.go({ t: "tab", tab: "hub" }));
        await there(page, "[data-hub-ready]");
        await page.locator(".hub-settings").tap();
        await there(page, "[data-settings-ready]");
        await page.locator(".set-entry", { hasText: "Crédits" }).tap();
        await there(page, "[data-credits-ready]");
        await wait(smooth ? 2500 : 1200);
        await shot("credits");
        // Every sound of the file is named, with its author.
        const said = await page.locator(".cred-scroll").innerText();
        for (const c of require("../../public/audio/credits.json")) {
          must(said.includes(c.title) && said.includes(c.author), `son absent des crédits : ${c.title}`);
        }
        await scrollTo(".cred-part:nth-of-type(3)");
        await wait(smooth ? 2000 : 300);
        await shot("polices");
        await scrollTo(".cred-owners", 300);
        await shot("fin");
        await page.locator(".topbar-back").last().tap();
        await there(page, "[data-settings-ready]");
      },
    },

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
