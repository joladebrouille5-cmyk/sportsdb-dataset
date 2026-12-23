// Shared by the capture scripts (shots.cjs, video.cjs): the app's Vite dev server on a free port, phone-like
// pages, and the gestures the scenarios chain.
const { spawn } = require("node:child_process");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../..");
/** Where captures and videos go: SHOTS_DIR, or a folder in the system's temporary directory. */
const OUT_DIR = path.resolve(process.env.SHOTS_DIR || path.join(os.tmpdir(), "fc-omnisport-shots"));

/**
 * The phones the scripts emulate, in CSS pixels: a small one without system bars in the way, and a tall one that
 * draws the app edge to edge under a 32 px status bar and a 24 px gesture bar, as Android 15 does.
 */
const PHONES = [
  { width: 360, height: 640 },
  { width: 412, height: 915, insets: { top: 32, bottom: 24 } },
];

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function status(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on("error", () => resolve(0));
    req.setTimeout(2000, () => {
      req.destroy();
      resolve(0);
    });
  });
}

function stopProcess(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
    setTimeout(() => child.kill("SIGKILL"), 3000).unref();
  });
}

/**
 * Starts Vite in development mode (so that window.__fc exists) on a free port of 127.0.0.1 and waits until it
 * answers. `stop()` ends this server only; it is also ended if the script is interrupted.
 */
async function startServer() {
  const port = await freePort();
  const child = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    { cwd: ROOT, env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" }, stdio: ["ignore", "pipe", "pipe"] },
  );
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const stop = () => stopProcess(child);
  const onSignal = () => void stop().then(() => process.exit(130));
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  // A script that dies of an error still takes its server down with it.
  process.once("exit", () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  });

  const url = `http://127.0.0.1:${port}/`;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Le serveur Vite s'est arrêté :\n${log}`);
    if ((await status(url)) === 200) return { url, stop };
    await new Promise((r) => setTimeout(r, 250));
  }
  await stop();
  throw new Error(`Le serveur Vite ne répond pas sur ${url} :\n${log}`);
}

/**
 * Runs in the page before its scripts: a phone's system bars, given to the app as a phone gives them, through the
 * --safe-* insets on <html> (src/ui/styles/tokens.css reads env(safe-area-inset-*) into the same properties).
 */
function setInsets(insets) {
  const apply = () => {
    const style = document.documentElement.style;
    for (const [side, px] of Object.entries(insets)) style.setProperty(`--safe-${side}`, `${px}px`);
  };
  if (document.documentElement) return apply();
  new MutationObserver((_, watch) => {
    if (!document.documentElement) return;
    watch.disconnect();
    apply();
  }).observe(document, { childList: true });
}

/**
 * A page on one of PHONES (touch, density 2, French). Console errors and uncaught exceptions are collected in
 * `problems`; `extra` is merged into the browser context options (video recording).
 */
async function openPage(browser, { width, height, insets }, extra = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "fr-FR",
    ...extra,
  });
  if (insets) await context.addInitScript(setInsets, insets);
  const page = await context.newPage();
  const problems = [];
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    // A failed load names its address only in the message's location.
    const where = /^Failed to load resource/.test(m.text()) && m.location().url ? ` (${m.location().url})` : "";
    problems.push(`erreur dans la console : ${m.text()}${where}`);
  });
  page.on("pageerror", (e) => problems.push(`exception : ${e.message}`));
  return { context, page, problems };
}

/** Waits for the fonts and the images on screen, then lets animations finish. */
async function settle(page, ms = 900) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : img.decode().catch(() => null))));
  });
  await page.waitForTimeout(ms);
}

/** Opens the scenario's screen once the app has its dev hooks and the screen says it is ready. */
async function openScenario(page, url, scenario) {
  // A save the screen opens with: in place before the app reads it, so that nothing changes on arrival.
  if (scenario.save) {
    await page.addInitScript((save) => localStorage.setItem("fc-save", save), JSON.stringify({ v: 1, ...scenario.save() }));
  }
  await page.goto(new URL(scenario.url, url).href, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fc !== undefined);
  if (scenario.ready) await page.waitForSelector(scenario.ready, { timeout: 30_000 });
  if (scenario.prepare) await scenario.prepare(page);
  await settle(page);
}

/**
 * The gestures a scenario uses. `smooth` (videos): scrolls glide and each gesture leaves time to be seen;
 * captures go straight to the result.
 */
function actions(page, { smooth }) {
  const pause = smooth ? 700 : 0;
  return {
    page,
    wait: (ms) => page.waitForTimeout(ms),
    settle: (ms) => settle(page, ms),
    /** Brings an element to the top of the scroll area that holds it (never scrolls the clipped shell). */
    async scrollTo(selector, offset = 8) {
      await page.evaluate(
        ({ selector, offset, smooth }) => {
          const el = document.querySelector(selector);
          if (!el) throw new Error(`Introuvable : ${selector}`);
          let box = el.parentElement;
          while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
          if (!box) return;
          const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - offset;
          box.scrollTo({ top, behavior: smooth ? "smooth" : "instant" });
        },
        { selector, offset, smooth },
      );
      await settle(page, smooth ? 900 : 300);
    },
    /** A tap at the element's centre, or at `position` (in CSS pixels from its top left corner). */
    async tap(selector, position) {
      await page.locator(selector).first().tap(position ? { position } : undefined);
      await settle(page, smooth ? pause + 500 : 900);
    },
    /** Drags an element by (dx, dy) CSS pixels, as a finger would: pressed at its centre, moved, released. */
    async drag(selector, dx, dy) {
      const box = await page.locator(selector).first().boundingBox();
      if (!box) throw new Error(`Introuvable : ${selector}`);
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: smooth ? 24 : 12 });
      await page.mouse.up();
      await settle(page, smooth ? pause + 500 : 900);
    },
    /** Keeps a finger (the mouse button) down on an element while `during` runs. */
    async hold(selector, during) {
      const box = await page.locator(selector).first().boundingBox();
      if (!box) throw new Error(`Introuvable : ${selector}`);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(200);
      await during();
      await page.mouse.up();
      await settle(page, smooth ? pause : 400);
    },
  };
}

module.exports = { OUT_DIR, PHONES, freePort, status, startServer, openPage, openScenario, settle, actions };
