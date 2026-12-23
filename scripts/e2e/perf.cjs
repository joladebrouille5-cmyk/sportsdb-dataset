// Frame rate of a scenario's list on a slow phone, and of its gestures when it names some (reported, not judged).
//
//   NODE_PATH=$(npm root -g):$PWD/node_modules node scripts/e2e/perf.cjs <scénario>
//
// Builds the app as released (into the system's temporary directory) and serves it, then opens the scenario's `perf`
// screen on the tall phone of harness.cjs with the processor slowed 4 times (CDP), once for each of its saves. It
// times the gestures the scenario names, then, when it names a list,
// scrolls the whole list, timing every frame with requestAnimationFrame, and fails (exit code 1) when more than 5 %
// of the frames exceed 20 ms. It then scrolls a stretch at reading speed, where cards are drawn on the way, and flings
// the list and says how much of it was still blank: both are reported, not judged.
const { spawn, spawnSync } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");
const { PHONES, freePort, openPage, settle, startServer, status } = require("./harness.cjs");
const SCENARIOS = require("./scenarios.cjs");

const PHONE = PHONES[1];
const SLOWDOWN = 4;
const SLOW_FRAME_MS = 20;
const SLOW_SHARE = 0.05;
/** A brisk swipe after swipe, and a hard fling, in CSS pixels per second. */
const CRUISE = 4000;
const FLING = 12000;
const FLING_DISTANCE = 30000;
/** Slow enough to read the cards as they go by: they are drawn while the list moves. */
const READING = 600;
const READING_DISTANCE = 6000;

/** The club of the saves measured: without one, the game opens on its founding. */
const CLUB = { name: "Racing Colmar" };

/**
 * Runs in the page: scrolls `list` at `speed` for `distance` pixels, by the clock as a finger would (a late frame
 * moves further). Returns the time of every frame, and at every frame how tall a part of the screen had no row.
 */
function scroll({ list, rows, content, speed, distance }) {
  return new Promise((resolve) => {
    const box = document.querySelector(list);
    const frames = [];
    const blanks = [];
    const end = Math.min(box.scrollHeight - box.clientHeight, box.scrollTop + distance);
    let last = null;
    let at = box.scrollTop;
    const frame = (now) => {
      if (last !== null) {
        frames.push(now - last);
        at = Math.min(end, at + (speed * (now - last)) / 1000);
        box.scrollTop = at;
        // What this frame paints: the rows mounted so far, at the new position.
        const view = box.getBoundingClientRect();
        const grid = box.querySelector(content).getBoundingClientRect();
        const top = Math.max(view.top, grid.top);
        const bottom = Math.min(view.bottom, grid.bottom);
        let covered = 0;
        for (const row of box.querySelectorAll(rows)) {
          const r = row.getBoundingClientRect();
          covered += Math.max(0, Math.min(bottom, r.bottom) - Math.max(top, r.top));
        }
        // The gap under each row is not a blank.
        const gaps = Math.ceil((bottom - top) / 180) * 10;
        blanks.push(Math.max(0, bottom - top - covered - gaps) / (bottom - top));
      }
      last = now;
      if (at < end) requestAnimationFrame(frame);
      else resolve({ frames, blanks, pixels: end });
    };
    requestAnimationFrame(frame);
  });
}

/**
 * Runs in the page: presses `selector` and times the frames of the second that follows. The first one is what answers
 * the finger. `moved` is the time until the frame that first shows something in another place (a card gone to
 * another slot, a sheet come up) is done.
 */
function press(selector) {
  return new Promise((resolve) => {
    const frames = [];
    // Read from the elements' attributes: nothing is laid out to look at it.
    const places = () =>
      [...document.querySelectorAll("[data-slot], .sheet")]
        .map((e) => `${e.dataset.flight}@${e.dataset.slot}${e.getAttribute("style") ?? ""}`)
        .join();
    requestAnimationFrame((start) => {
      let last = start;
      let seen = null;
      let moved = null;
      const before = places();
      document.querySelector(selector).click();
      const frame = (now) => {
        frames.push(now - last);
        last = now;
        if (seen !== null && moved === null) moved = now - start;
        if (seen === null && places() !== before) seen = now;
        if (now - start < 1200) requestAnimationFrame(frame);
        else resolve({ frames, moved });
      };
      requestAnimationFrame(frame);
    });
  });
}

const n = (x, digits = 1) => x.toFixed(digits).replace(".", ",");

function summary({ frames, blanks }) {
  const sorted = [...frames].sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const slow = frames.filter((f) => f > SLOW_FRAME_MS).length / frames.length;
  const blank = blanks.filter((b) => b > 0.01).length / blanks.length;
  return {
    slow,
    frames: `${frames.length} images, médiane ${n(q(0.5))} ms, 95ᵉ centile ${n(q(0.95))} ms, pire ${n(q(1))} ms, ` +
      `au-delà de ${SLOW_FRAME_MS} ms : ${n(slow * 100)} %`,
    blanks: `images avec un vide : ${n(blank * 100)} %, plus grand vide : ${n(Math.max(...blanks) * 100, 0)} % de l'écran`,
  };
}

/** The released app, built aside and served on a free port. */
async function serveBuild() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "fc-perf-"));
  const vite = path.resolve(__dirname, "../../node_modules/vite/bin/vite.js");
  const root = path.resolve(__dirname, "../..");
  const built = spawnSync(process.execPath, [vite, "build", "--outDir", out, "--emptyOutDir"], { cwd: root });
  if (built.status !== 0) throw new Error(`La construction a échoué :\n${built.stderr}`);
  const port = await freePort();
  const child = spawn(
    process.execPath,
    [vite, "preview", "--outDir", out, "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--bypass-lock"],
    { cwd: root, stdio: ["ignore", "ignore", "pipe"] },
  );
  let log = "";
  child.stderr.on("data", (d) => (log += d));
  process.once("exit", () => child.kill("SIGTERM"));
  const url = `http://127.0.0.1:${port}/`;
  const deadline = Date.now() + 60_000;
  while ((await status(url)) !== 200) {
    if (child.exitCode !== null || Date.now() > deadline) {
      child.kill("SIGTERM");
      throw new Error(`Le serveur ne répond pas sur ${url} :\n${log}`);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return {
    url,
    stop: async () => {
      child.kill("SIGTERM");
      fs.rmSync(out, { recursive: true, force: true });
    },
  };
}

async function main() {
  const name = process.argv[2];
  const perf = SCENARIOS[name]?.perf;
  if (!perf) {
    const names = Object.keys(SCENARIOS).filter((s) => SCENARIOS[s].perf);
    console.error(`Usage : node scripts/e2e/perf.cjs <${names.join("|")}>`);
    process.exit(2);
  }
  // --dev measures the development build instead, to compare.
  const server = process.argv.includes("--dev") ? await startServer() : await serveBuild();
  const browser = await chromium.launch();
  const failures = [];
  try {
    for (const [label, saved] of Object.entries(perf.saves())) {
      // The cards owned, or whole fields of a save when the screen needs more than them.
      const fields = perf.gestures ? saved : { owned: saved };
      const { context, page, problems } = await openPage(browser, PHONE);
      // The save as the app reads it on the web: a release has no hook to set one.
      await context.addInitScript((save) => localStorage.setItem("fc-save", save), JSON.stringify({ v: 1, club: CLUB, ...fields }));
      await page.goto(server.url);
      // A club that exists is taken to the game, on the collection: a scenario of another tab goes there by the bar.
      if (perf.tab) await page.locator(`.navbar-tab:nth-of-type(${perf.tab})`).click({ timeout: 30_000 });
      await page.waitForSelector(perf.ready ?? SCENARIOS[name].ready, { timeout: 30_000 });
      await settle(page, 1500);
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOWDOWN });
      console.log(`${name}, ${label} (processeur ralenti ${SLOWDOWN} fois, ${PHONE.width}×${PHONE.height}) :`);

      for (const [gesture, selector] of perf.gestures ?? []) {
        const { frames, moved } = await page.evaluate(press, selector);
        const slow = frames.filter((f) => f > SLOW_FRAME_MS).length;
        console.log(
          `  ${gesture} : réponse ${n(frames[0])} ms, en route ${moved === null ? "jamais" : `${n(moved)} ms`}, ${frames.length} images, pire ${n(Math.max(...frames))} ms, ` +
            `au-delà de ${SLOW_FRAME_MS} ms : ${slow}`,
        );
        await page.waitForTimeout(600);
      }
      // A screen with no list to scroll is timed on its gestures alone.
      if (!perf.list) {
        failures.push(...problems);
        await context.close();
        continue;
      }
      const where = { list: perf.list, content: perf.content, rows: perf.rows };
      const whole = await page.evaluate(scroll, { ...where, speed: CRUISE, distance: Infinity });
      const cruise = summary(whole);
      console.log(`  toute la liste (${Math.round(whole.pixels)} px à ${CRUISE} px/s) : ${cruise.frames}`);
      console.log(`    ${cruise.blanks}`);
      if (cruise.slow > SLOW_SHARE) failures.push(`${label} : ${n(cruise.slow * 100)} % d'images lentes`);

      // A short list is read and flung from its top.
      const jump = (top, length) =>
        page.evaluate(
          ({ list, top, length }) => {
            const box = document.querySelector(list);
            box.scrollTop = Math.max(0, Math.min(top, box.scrollHeight - box.clientHeight - length));
          },
          { list: perf.list, top, length },
        );
      await jump(10000, READING_DISTANCE);
      await page.waitForTimeout(1500);
      const reading = summary(await page.evaluate(scroll, { ...where, speed: READING, distance: READING_DISTANCE }));
      console.log(`  lecture (${READING} px/s) : ${reading.frames}`);
      await jump(20000, FLING_DISTANCE);
      await page.waitForTimeout(1000);
      const fling = summary(await page.evaluate(scroll, { ...where, speed: FLING, distance: FLING_DISTANCE }));
      console.log(`  grand élan (${FLING} px/s) : ${fling.frames}`);
      console.log(`    ${fling.blanks}`);
      failures.push(...problems);
      await context.close();
    }
  } finally {
    await browser.close();
    await server.stop();
  }
  for (const f of failures) console.log(`  ÉCHEC ${f}`);
  console.log(failures.length > 0 ? "Des contrôles ont échoué." : "Aucun échec.");
  process.exit(failures.length > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e.stack || String(e));
  process.exit(1);
});
