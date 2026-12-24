// Captures of a scenario on two phone sizes, checked as they are taken.
//
//   NODE_PATH=$(npm root -g):$PWD/node_modules node scripts/e2e/shots.cjs <scénario|all>
//
// Starts its own Vite dev server, captures each `shot()` of the scenario on the two phones of harness.cjs (360×640,
// and 412×915 drawn under a status bar and a gesture bar), density 2, into SHOTS_DIR, and fails (exit code 1) when
// an element is hidden by a box that does not mean to hide it or goes off the screen, a text is cut without an
// intended ellipsis, a text is under 11 px, an image is shown at more than 1.25 times its size, or the console
// reports an error.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { OUT_DIR, PHONES, actions, openPage, openScenario, startServer } = require("./harness.cjs");
const SCENARIOS = require("./scenarios.cjs");

/* --- Page checks ----------------------------------------------------------------------------------------------
 * Each check runs in the page at every capture and returns its problems, in French. To add one, write a function
 * that uses the helpers of window.__shots (installed by pageHelpers) and list it in CHECKS.
 */

/** Installed in every page before its scripts run. */
function pageHelpers() {
  /** An element as a line of a report: tag, id, two classes, and the start of its text unless `withText` is false. */
  const describe = (el, withText = true) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
    const text = withText ? (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40) : "";
    return `<${el.tagName.toLowerCase()}${id}${cls.map((c) => `.${c}`).join("")}>${text ? ` « ${text} »` : ""}`;
  };
  /** Rendered, with a size, not transparent (an ancestor at opacity 0 hides it too). */
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    }
    return true;
  };
  /** Read by screen readers only (.sr-only and the like). */
  const visuallyHidden = (el) => {
    const cs = getComputedStyle(el);
    return cs.clipPath === "inset(50%)" || (cs.position === "absolute" && el.clientWidth <= 1);
  };
  /** Holds text of its own: a text node, or an inline element with text, directly inside it. */
  const holdsText = (el) => {
    if (el instanceof SVGElement) return false;
    for (const n of el.childNodes) {
      if (n.nodeType === Node.TEXT_NODE && n.textContent.trim()) return true;
      if (n.nodeType === Node.ELEMENT_NODE && getComputedStyle(n).display === "inline" && n.textContent.trim()) return true;
    }
    return false;
  };
  /** Whether a box hides what runs past its edges on the "x" or the "y" axis. */
  const clips = (box, axis) => {
    const cs = getComputedStyle(box);
    const overflow = axis === "x" ? cs.overflowX : cs.overflowY;
    return overflow !== "visible" || cs.clipPath !== "none" || /paint|strict|content/.test(cs.contain);
  };
  /**
   * Whether a box ends its text with an ellipsis on purpose (a name too long for its place). Never in a button or on
   * a card: a label or a player's name is always read whole.
   */
  const ellipsis = (box) => {
    const cs = getComputedStyle(box);
    return cs.textOverflow === "ellipsis" && cs.overflowX !== "visible" && !box.closest(".btn, .card");
  };
  /**
   * Whether a box that clips means to hide what runs past it on that axis: a box marked data-bleed (the band a photo
   * travels in, the window a digit rolls through), a scroll area in the direction it scrolls, sideways only when
   * marked data-scroll-x, or a line that ends with an ellipsis. Any other clipping box (the shell, a screen, a
   * backdrop, a frame) hides by accident.
   */
  const hidesOnPurpose = (box, axis) => {
    if (box.hasAttribute("data-bleed")) return true;
    const cs = getComputedStyle(box);
    if (axis === "y") return /auto|scroll/.test(cs.overflowY);
    return ellipsis(box) || (/auto|scroll/.test(cs.overflowX) && box.hasAttribute("data-scroll-x"));
  };
  window.__shots = { describe, shown, visuallyHidden, holdsText, clips, ellipsis, hidesOnPurpose };
}

/**
 * Nothing is hidden by accident: an element that runs past the nearest box clipping it on a side, or past the screen
 * when none does, fails unless that box hides it on purpose (data-bleed, or a scroll area; see hidesOnPurpose).
 * Neither the page nor any scroll area scrolls sideways, except one marked data-scroll-x.
 */
function overflowCheck() {
  const { describe, shown, clips, hidesOnPurpose } = window.__shots;
  const root = document.documentElement;
  const screen = { left: 0, top: 0, right: root.clientWidth, bottom: root.clientHeight };
  const out = [];
  if (root.scrollWidth > screen.right + 1) {
    out.push(`la page défile en largeur (${root.scrollWidth} px pour ${screen.right} px)`);
  }
  if (root.scrollHeight > screen.bottom + 1) {
    out.push(`la page défile en hauteur (${root.scrollHeight} px pour ${screen.bottom} px)`);
  }
  // Each side: its axis, its name in a report, and how far an element's box r goes past a box b on it.
  const sides = [
    ["x", "à gauche", (r, b) => b.left - r.left],
    ["x", "à droite", (r, b) => r.right - b.right],
    ["y", "en haut", (r, b) => b.top - r.top],
    ["y", "en bas", (r, b) => r.bottom - b.bottom],
  ];
  const reported = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (!shown(el)) continue;
    if (/auto|scroll/.test(getComputedStyle(el).overflowX) && !el.hasAttribute("data-scroll-x")) {
      if (el.scrollWidth > el.clientWidth + 1) {
        out.push(`${describe(el)} défile en largeur (${el.scrollWidth} px pour ${el.clientWidth} px)`);
      }
    }
    // One line for the outermost element only.
    if (reported.some((p) => p.contains(el))) continue;
    const r = el.getBoundingClientRect();
    for (const [axis, where, past] of sides) {
      // The nearest box that clips this side, else the screen itself.
      let box = el.parentElement;
      while (box && box !== root && !clips(box, axis)) box = box.parentElement;
      if (box === root) box = null;
      const px = past(r, box ? box.getBoundingClientRect() : screen);
      if (px <= 1 || (box && hidesOnPurpose(box, axis))) continue;
      reported.push(el);
      out.push(
        box
          ? `${describe(el)} est coupé ${where} par ${describe(box, false)} (${Math.round(px)} px cachés)`
          : `${describe(el)} sort de l'écran ${where} (${Math.round(px)} px)`,
      );
      break;
    }
  }
  return out;
}

/**
 * No text wider than its box, unless the box ends it with an ellipsis on purpose (a name too long for its place);
 * and no box of text wider than the box that holds it (a label running into its neighbour). A button's label and a
 * player's name on a card are never cut on purpose: an ellipsis there only keeps an unforeseen phone readable, and
 * fails here.
 */
function cutTextCheck() {
  const { describe, shown, visuallyHidden, holdsText, ellipsis } = window.__shots;
  const out = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (!holdsText(el) || !shown(el) || visuallyHidden(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "inline" || cs.display === "contents") continue;
    if (el.scrollWidth > el.clientWidth + 1 && !ellipsis(el)) {
      out.push(`${describe(el)} est coupé (${el.scrollWidth} px de texte pour ${el.clientWidth} px)`);
      continue;
    }
    if (cs.position === "absolute" || cs.position === "fixed") continue;
    let parent = el.parentElement;
    while (parent && getComputedStyle(parent).display === "contents") parent = parent.parentElement;
    if (!parent || parent === document.body) continue;
    const r = el.getBoundingClientRect();
    const p = parent.getBoundingClientRect();
    if (r.left < p.left - 1 || r.right > p.right + 1) {
      out.push(`${describe(el)} déborde de ${describe(parent)} (${Math.round(r.width)} px pour ${Math.round(p.width)} px)`);
    }
  }
  return out;
}

/** Text is at least 11 px (spec 15.2). */
function textSizeCheck() {
  const { describe, shown, visuallyHidden, holdsText } = window.__shots;
  const out = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (!holdsText(el) || !shown(el) || visuallyHidden(el)) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 11) out.push(`${describe(el)} est écrit en ${size} px (11 px au moins)`);
  }
  return out;
}

/**
 * No image is shown at more than 1.25 times its own pixels, counted in the pixels of the screen (spec 9.4): the size
 * that is drawn, which object-fit may make larger or smaller than the box, with the transforms of the moment. Drawings
 * (SVG) have no pixels to run out of.
 */
function imageScaleCheck() {
  const { shown } = window.__shots;
  const out = [];
  for (const img of document.images) {
    const url = img.currentSrc || img.src;
    if (!shown(img) || /\.svg([?#]|$)|^data:image\/svg/i.test(url)) continue;
    const name = `l'image ${decodeURIComponent(url).split("/").slice(-2).join("/")}`;
    const { naturalWidth, naturalHeight } = img;
    if (!img.complete || naturalWidth === 0) {
      if (img.loading !== "lazy") out.push(`${name} ne s'est pas chargée`);
      continue;
    }
    const cs = getComputedStyle(img);
    const r = img.getBoundingClientRect();
    const px = (v) => parseFloat(v) || 0;
    // The content box, enlarged or reduced by the transforms around it.
    const width = (img.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight)) * (r.width / img.offsetWidth);
    const height = (img.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom)) * (r.height / img.offsetHeight);
    const x = width / naturalWidth;
    const y = height / naturalHeight;
    const css = {
      contain: Math.min(x, y),
      cover: Math.max(x, y),
      none: Math.max(r.width / img.offsetWidth, r.height / img.offsetHeight),
      "scale-down": Math.min(x, y, 1),
    }[cs.objectFit];
    const scale = (css ?? Math.max(x, y)) * window.devicePixelRatio;
    if (scale > 1.25) {
      const f = (n) => n.toFixed(2).replace(".", ",");
      out.push(`${name} est affichée à ${f(scale)} fois sa taille (1,25 au plus ; ${naturalWidth}×${naturalHeight} px)`);
    }
  }
  return out;
}

const CHECKS = [overflowCheck, cutTextCheck, textSizeCheck, imageScaleCheck];

/* --- Run ------------------------------------------------------------------------------------------------------ */

async function capture(browser, url, name, phone) {
  const scenario = SCENARIOS[name];
  const size = `${phone.width}x${phone.height}`;
  // A scenario may ask for denser screens than the phones': what a picture's enlargement is counted in.
  const extra = scenario.density ? { deviceScaleFactor: scenario.density } : {};
  const { context, page, problems } = await openPage(browser, phone, extra);
  await page.addInitScript(pageHelpers);
  const files = [];
  try {
    await openScenario(page, url, scenario);
    let n = 0;
    const shot = async (label) => {
      const file = path.join(OUT_DIR, `${name}-${String(++n).padStart(2, "0")}-${label}-${size}.png`);
      await page.screenshot({ path: file });
      files.push(file);
      for (const check of CHECKS) {
        for (const p of await page.evaluate(check)) problems.push(`${path.basename(file)} : ${p}`);
      }
    };
    await scenario.run({ ...actions(page, { smooth: false }), smooth: false, shot });
  } catch (e) {
    // Playwright's first line says what failed; its call log follows, coloured.
    problems.push(`le scénario s'est interrompu : ${String(e.message).split("\n")[0]}`);
  } finally {
    await context.close();
  }
  return { files, problems: [...new Set(problems)] };
}

async function main() {
  const arg = process.argv[2];
  const names = arg === "all" ? Object.keys(SCENARIOS) : [arg];
  if (!arg || names.some((n) => !SCENARIOS[n])) {
    console.error(`Usage : node scripts/e2e/shots.cjs <${Object.keys(SCENARIOS).join("|")}|all>`);
    process.exit(2);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch();
  let failed = false;
  try {
    for (const name of names) {
      for (const phone of PHONES) {
        const { files, problems } = await capture(browser, server.url, name, phone);
        console.log(`${name} ${phone.width}×${phone.height} : ${files.length} captures`);
        for (const f of files) console.log(`  ${f}`);
        for (const p of problems) console.log(`  ÉCHEC ${p}`);
        failed ||= problems.length > 0 || files.length === 0;
      }
    }
  } finally {
    await browser.close();
    await server.stop();
  }
  console.log(failed ? "Des contrôles ont échoué." : "Aucun échec.");
  process.exit(failed ? 1 : 0);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e.stack || String(e));
    process.exit(1);
  });
}

module.exports = { CHECKS, pageHelpers };
