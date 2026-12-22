// Scenarios of shots.cjs and video.cjs. Each one opens a screen of the development build, prepares a save through
// window.__fc and chains gestures; `shot(name)` marks a moment to look at: a capture for shots.cjs, a pause in the
// video for video.cjs. The gestures (scrollTo, tap, drag, hold, wait) come from harness.cjs.

/** The save as the app holds it, with some fields replaced. */
async function setSave(page, fields) {
  await page.evaluate((f) => window.__fc.setSave({ ...window.__fc.getSave(), ...f }), fields);
}

/**
 * What a card shows while `during` runs, frame by frame and without repeats: « recto Kane », « verso Kane », or
 * « verso vide » for a side that is turned to the eye with nothing on it.
 */
async function sidesShown(page, selector, during) {
  await page.evaluate((selector) => {
    const seen = (window.__sides = []);
    const look = () => {
      if (window.__sides !== seen) return;
      const card = document.querySelector(selector);
      const facing = new DOMMatrix(getComputedStyle(card.querySelector(".card-turn")).transform).m11;
      const shown = [...card.querySelectorAll(".card-side")].flatMap((side, i) => {
        if (getComputedStyle(side).visibility !== "visible" || (i === 0 ? facing : -facing) <= 0) return [];
        return `${i === 0 ? "recto" : "verso"} ${side.querySelector(".card-name")?.textContent ?? "vide"}`;
      });
      const now = shown.join(" et ") || "rien";
      if (seen.at(-1) !== now) seen.push(now);
      requestAnimationFrame(look);
    };
    look();
  }, selector);
  await during();
  return page.evaluate(() => {
    const seen = window.__sides;
    window.__sides = null;
    return seen;
  });
}

module.exports = {
  // The review screen of the visual system: every base component in each of its states.
  kit: {
    url: "?kit",
    ready: "[data-kit-ready]",
    prepare: (page) => setSave(page, { coins: 12450 }),
    async run({ page, shot, scrollTo, tap, drag, hold, wait }) {
      await shot("haut");

      await scrollTo("#kit-boutons");
      await shot("boutons");
      await hold("#kit-boutons .btn--primary.btn--l", () => shot("bouton-enfonce"));

      // The Kit's own sheet, pulled down to close; then the one of the app's layers, closed by a tap above it.
      // Each next tap would land on a sheet left open and fail.
      await scrollTo("#kit-feuille");
      await tap("#kit-feuille .btn--secondary");
      await shot("feuille");
      await drag(".sheet-head", 0, 320);
      await tap("#kit-feuille .btn--quiet");
      await shot("feuille-globale");
      await tap(".sheet-scrim", { x: 180, y: 40 });

      await scrollTo("#kit-barre");
      await shot("barre-du-haut");

      await scrollTo("#kit-nav");
      await shot("navigation");
      await tap(".kit > .navbar .navbar-tab:nth-of-type(2)");
      await shot("navigation-equipe");
      await tap(".kit > .navbar .navbar-tab:nth-of-type(4)");

      await scrollTo("#kit-pieces");
      await tap("#kit-pieces .btn--secondary");
      await wait(200);
      await shot("pieces");

      await scrollTo("#kit-drapeaux");
      await shot("drapeaux");

      await scrollTo("#kit-blasons");
      await shot("blasons");

      await scrollTo("#kit-fonds");
      await tap("#kit-fonds .kit-row .btn:last-child");
      await shot("fonds");

      // The four materials, then the Élite leaning towards each of two corners, and turned over.
      const large = (n) => `#kit-cartes .card:nth-child(${n})`;
      for (const [i, name] of ["bronze", "argent", "or", "elite"].entries()) {
        await scrollTo(large(i + 1), 16);
        await shot(`carte-${name}`);
      }
      const box = await page.locator(large(4)).boundingBox();
      const lean = async (x, y) => {
        await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 20 });
        await wait(600);
      };
      await lean(0.9, 0.12);
      await shot("carte-inclinee-droite");
      await lean(0.1, 0.85);
      await shot("carte-inclinee-gauche");
      await tap(large(4));
      await shot("carte-dos");
      await tap(large(4));

      await scrollTo("#kit-grille");
      await shot("grille");
      await scrollTo("#kit-grille .kit-cards--m");
      await tap("#kit-grille .kit-cards--m .card:nth-child(2)");
      await tap("#kit-grille .kit-cards--m .card:nth-child(3)");
      await shot("cartes-moyennes");

      await scrollTo("#kit-minis");
      await shot("mini-cartes");

      // A turned card that receives another player shows his front at once, and so does the first one coming back.
      await scrollTo("#kit-suite");
      await tap("#kit-suite .card");
      for (const change of ["verso Kane, recto Aubameyang", "recto Aubameyang, recto Kane"]) {
        const sides = await sidesShown(page, "#kit-suite .card", () => tap("#kit-suite .btn"));
        if (sides.join(", ") !== change) throw new Error(`joueur suivant : vu « ${sides.join(", ")} », attendu « ${change} »`);
      }
      await shot("joueur-suivant");
    },
  },
};
