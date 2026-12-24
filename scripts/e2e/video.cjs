// Video of a scenario on the tall phone of harness.cjs (412×915, density 2, under its system bars), to watch the
// motion.
//
//   NODE_PATH=$(npm root -g):$PWD/node_modules node scripts/e2e/video.cjs <scénario>
//
// Starts its own Vite dev server and plays the scenario with gliding scrolls and a pause at each shot(). The page is
// filmed through Chrome's screencast, which gives every frame the page paints (a screenshot loop manages half the
// frame rate), in the phone's own pixels, 824×1830: the screencast only does so when the whole browser is at
// density 2, not only the emulated page. The system's ffmpeg encodes it into SHOTS_DIR/<scénario>-412x915.mp4
// (H.264, 30 images/s, high quality).
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { OUT_DIR, PHONES, actions, openPage, openScenario, startServer } = require("./harness.cjs");
const SCENARIOS = require("./scenarios.cjs");

const PHONE = PHONES[1];
const FPS = 30;
/** How long each shot() of the scenario is held on screen. */
const SHOT_PAUSE = 1200;

/** Films the page until the returned function is called; frames are laid on a steady 30 images/s clock. */
async function film(page, file) {
  const ffmpeg = spawn(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
      "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0:color=0x06120F",
      "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file],
    { stdio: ["pipe", "ignore", "pipe"] },
  );
  let log = "";
  ffmpeg.stderr.on("data", (d) => (log += d));
  ffmpeg.stdin.on("error", () => {}); // ffmpeg gone: its exit code tells why
  const done = new Promise((resolve, reject) => {
    ffmpeg.on("error", reject);
    ffmpeg.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg s'est arrêté (${code}) :\n${log}`))));
  });
  done.catch(() => {}); // reported when the film stops

  // Chrome sends an image when the page changes; the last one is repeated until the clock reaches the next.
  const cdp = await page.context().newCDPSession(page);
  let last = null;
  let start = null;
  let written = 0;
  const writeUntil = (seconds) => {
    for (const target = Math.round(seconds * FPS); written < target; written++) ffmpeg.stdin.write(last);
  };
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    start ??= metadata.timestamp;
    if (last) writeUntil(metadata.timestamp - start);
    last = Buffer.from(data, "base64");
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95 });
  const began = Date.now();

  return async () => {
    await cdp.send("Page.stopScreencast");
    if (last) writeUntil((Date.now() - began) / 1000 + 0.5);
    ffmpeg.stdin.end();
    await done;
    return written / FPS;
  };
}

async function main() {
  const name = process.argv[2];
  if (!name || !SCENARIOS[name]) {
    console.error(`Usage : node scripts/e2e/video.cjs <${Object.keys(SCENARIOS).join("|")}>`);
    process.exit(2);
  }
  if (spawnSync("ffmpeg", ["-version"]).error) {
    console.error("ffmpeg est introuvable : il encode la vidéo (paquet ffmpeg du système).");
    process.exit(2);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const file = path.join(OUT_DIR, `${name}-${PHONE.width}x${PHONE.height}.mp4`);
  const server = await startServer();
  const browser = await chromium.launch({ args: ["--force-device-scale-factor=2"] });
  let problems = [];
  try {
    const opened = await openPage(browser, PHONE);
    problems = opened.problems;
    const { page } = opened;
    await openScenario(page, server.url, SCENARIOS[name]);
    const stop = await film(page, file);
    try {
      const gestures = actions(page, { smooth: true });
      await SCENARIOS[name].run({ ...gestures, smooth: true, shot: () => gestures.wait(SHOT_PAUSE) });
    } catch (e) {
      problems.push(`le scénario s'est interrompu : ${String(e.message).split("\n")[0]}`);
    }
    const seconds = await stop();
    console.log(`${file} (${seconds.toFixed(1)} s)`);
    await opened.context.close();
  } finally {
    await browser.close();
    await server.stop();
  }
  for (const p of new Set(problems)) console.log(`  ÉCHEC ${p}`);
  process.exit(problems.length > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e.stack || String(e));
  process.exit(1);
});
