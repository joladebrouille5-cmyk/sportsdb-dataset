// The scenarios of the store and of the opening of a pack, added to those of scenarios.cjs, whose helpers they take.
module.exports = ({ setSave, clubOf, clubOf200 }) => {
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

  const LABELS = ["idle", "burst", "clues", "flag", "badge", "note", "reveal", "hush", "turn", "fan", "summary"];
  /** How long after its label a moment is looked at, in seconds: when what it brings is there. */
  const LOOK = { burst: 0.1, clues: 0.3, flag: 0.6, badge: 0.7, note: 0.75, reveal: 0.35, hush: 0.3, turn: 0.75, fan: 0.55, summary: 0.75 };

  /**
   * The opening of one pack: for the captures, one at each label, in still frames of the timeline; for the film, the
   * touch and then nothing but the pack, up to the club.
   */
  const opening = (pack) => ({
    url: "?tab=store",
    ready: ".store",
    save: () => ({ ...club(), economy: economy({ freePackDay: today() }), pending: [pack] }),
    async run({ page, shot, wait, smooth }) {
      await wait(smooth ? 900 : 300);
      await page.evaluate(() => document.querySelector(".store-button").click());
      await page.waitForSelector('main[data-phase="there"] .opening', { timeout: 10_000 });
      await wait(1100);
      if (smooth) {
        await wait(900);
        await page.locator(".op-touch").click();
        await page.waitForSelector('.opening[data-phase="summary"]', { timeout: 20_000 });
        await wait(2200);
        await page.locator(".op-send").click();
        await page.waitForSelector('main[data-phase="there"] .store', { timeout: 10_000 });
        await wait(1200);
        return;
      }
      await shot("idle");
      await page.locator(".op-touch").click();
      await wait(200);
      const labels = await page.evaluate(() => {
        window.__fc.opening.pause();
        return window.__fc.opening.labels;
      });
      let last = -1;
      for (const label of LABELS.slice(1)) {
        // A pack without clues has their labels at the time of its fan.
        if (labels[label] === undefined || (labels[label] === labels.fan && label !== "fan")) continue;
        const at = labels[label] + LOOK[label];
        if (at <= last) continue;
        last = at;
        await page.evaluate((at) => {
          // Frame by frame, as it plays: what is thrown and what is heard is part of it.
          window.__fc.opening.time(at, false);
        }, at);
        await wait(label === "burst" ? 90 : label === "summary" ? 800 : 160);
        await shot(label);
      }
      const end = await page.evaluate(() => window.__fc.opening.duration());
      await page.evaluate(() => void window.__fc.opening.progress(1, false));
      await wait(600);
      await shot("fin");
      console.log(`  ${pack.pack} : du toucher au résumé ${labels.summary.toFixed(2)} s, en place à ${end.toFixed(2)} s`);
    },
  });

  /** An Élite, an Or that is new, one already owned, two Argent. */
  const ELITE = waiting("w-elite", "elite", [
    ...pick(3, false, 4, 1), ...pick(2, false, 20, 1), ...pick(2, true, 6, 1), ...pick(1, true, 8, 1), ...pick(1, false, 30, 1),
  ]);
  const BRONZE = waiting("w-bronze", "gratuit", [...pick(1, false, 12, 1), ...pick(0, true, 9, 1), ...pick(0, false, 40, 1)]);
  const WELCOME = waiting("w-bienvenue", "bienvenue", [
    ...pick(2, false, 60, 1), ...pick(1, false, 40, 5), ...pick(0, false, 60, 10),
  ]);
  /** What perf.cjs times of an opening: from the touch to the summary. */
  const played = {
    label: "ouverture, du toucher au résumé",
    open: ".store-button",
    ready: 'main[data-phase="there"] .opening',
    press: ".op-touch",
    until: '.opening[data-phase="summary"]',
  };

  return {
    "pack-elite": opening(ELITE),
    "pack-bronze": opening(BRONZE),
    "pack-bienvenue": opening(WELCOME),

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
