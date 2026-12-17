// Captures of a scenario on two phone sizes, checked as they are taken.
//
//   NODE_PATH=$(npm root -g):$PWD/node_modules node scripts/e2e/shots.cjs <scénario|all>
//
// Starts its own Vite dev server, captures each `shot()` of the scenario at 360×640 and 412×915 (density 2) into
// SHOTS_DIR, and fails (exit code 1) when an element goes past the width of the screen, a text is cut without an
// intended ellipsis, a text is under 11 px, or the console reports an error.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { OUT_DIR, actions, openPage, openScenario, startServer } = require("./harness.cjs");
const SCENARIOS = require("./scenarios.cjs");

const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 412, height: 915 },
];

/* --- Page checks ----------------------------------------------------------------------------------------------
 * Each check runs in the page at every capture and returns its problems, in French. To add one, write a function
 * that uses the helpers of window.__shots (installed by pageHelpers) and list it in CHECKS.
 */

/** Installed in every page before its scripts run. */
function pageHelpers() {
  const describe = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
    const text = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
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
  /** The nearest ancestor that clips its content, if any. */
  const clipper = (el) => {
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX !== "visible" || cs.clipPath !== "none" || /paint|strict|content/.test(cs.contain)) return a;
    }
    return null;
  };
  window.__shots = { describe, shown, visuallyHidden, holdsText, clipper };
}

/**
 * Nothing reaches past the left or right edge of the screen, unless an ancestor on screen clips it; and no scroll
 * area scrolls sideways (a vertical list grows a horizontal scroll when its content is too wide), except one marked
 * data-scroll-x on purpose.
 */
function overflowCheck() {
  const { describe, shown, clipper } = window.__shots;
  const width = document.documentElement.clientWidth;
  const out = [];
  if (document.documentElement.scrollWidth > width + 1) {
    out.push(`la page défile en largeur (${document.documentElement.scrollWidth} px pour ${width} px)`);
  }
  const reported = new Set();
  for (const el of document.body.querySelectorAll("*")) {
    if (!shown(el)) continue;
    if (/auto|scroll/.test(getComputedStyle(el).overflowX) && !el.hasAttribute("data-scroll-x")) {
      if (el.scrollWidth > el.clientWidth + 1) {
        out.push(`${describe(el)} défile en largeur (${el.scrollWidth} px pour ${el.clientWidth} px)`);
      }
    }
    const r = el.getBoundingClientRect();
    if (r.left >= -1 && r.right <= width + 1) continue;
    const clip = clipper(el);
    if (clip) {
      const c = clip.getBoundingClientRect();
      if (c.left >= -1 && c.right <= width + 1) continue;
    }
    // One line for the outermost element only.
    if ([...reported].some((p) => p.contains(el))) continue;
    reported.add(el);
    out.push(`${describe(el)} dépasse l'écran (de ${Math.round(r.left)} à ${Math.round(r.right)} px sur ${width})`);
  }
  return out;
}

/**
 * No text wider than its box, unless the box ends it with an ellipsis on purpose; and no box of text wider than the
 * box that holds it (a label running into its neighbour).
 */
function cutTextCheck() {
  const { describe, shown, visuallyHidden, holdsText } = window.__shots;
  const out = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (!holdsText(el) || !shown(el) || visuallyHidden(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "inline" || cs.display === "contents") continue;
    if (el.scrollWidth > el.clientWidth + 1 && !(cs.textOverflow === "ellipsis" && cs.overflowX !== "visible")) {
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

const CHECKS = [overflowCheck, cutTextCheck, textSizeCheck];

/* --- Run ------------------------------------------------------------------------------------------------------ */

async function capture(browser, url, name, viewport) {
  const scenario = SCENARIOS[name];
  const size = `${viewport.width}x${viewport.height}`;
  const { context, page, problems } = await openPage(browser, viewport);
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
    await scenario.run({ ...actions(page, { smooth: false }), shot });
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
      for (const viewport of VIEWPORTS) {
        const { files, problems } = await capture(browser, server.url, name, viewport);
        console.log(`${name} ${viewport.width}×${viewport.height} : ${files.length} captures`);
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
