// The launcher icon and the splash emblem of the Android app, drawn from one SVG of the FC Omnisport crest and
// rendered by Chromium into android/app/src/main/res/. Run it again after changing the drawing:
//
//   NODE_PATH=$(npm root -g):$PWD/node_modules node scripts/icons.cjs
//
// Also writes a contact sheet (icone.png) in SHOTS_DIR, or the system's temporary directory: the icon at 48, 72 and
// 192 px in the launchers' masks, its single-colour form, and the splash screen.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const RES = path.resolve(__dirname, "../android/app/src/main/res");
const OUT = path.resolve(process.env.SHOTS_DIR || path.join(os.tmpdir(), "fc-omnisport-shots"));
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

/* --- The crest, on a field of 100 × 100 --------------------------------------------------------------------- */

const INK = "#06120F";
const IVORY = "#F4EFE4";
const TURF = "#12573a";

/** The game's shield (CrestView's « ecu »), and its inside, inside the gold rim. */
const SHIELD = "M7 4H93V45C93 71 75 87 50 97C25 87 7 71 7 45Z";
const INSIDE = `translate(50 50) scale(0.85) translate(-50 -50)`;
/** The centre of the shield, and how far its farthest corner is from it: what the masks are measured with. */
const CENTRE = { x: 50, y: 50.5 };
const REACH = Math.hypot(50 - 7, CENTRE.y - 4);

/** Condensed capitals with their corners cut on the bias, drawn as shapes: no font is needed to render them. */
const F = (x, y, w, h, t) =>
  `M${x + t / 2} ${y}H${x + w}L${x + w - t * 0.45} ${y + t}H${x + t}V${y + h * 0.42}H${x + w * 0.9}` +
  `L${x + w * 0.9 - t * 0.45} ${y + h * 0.42 + t}H${x + t}V${y + h}H${x}V${y + t / 2}Z`;
const C = (x, y, w, h, t) => {
  const c = t * 0.75;
  return (
    `M${x + c} ${y}H${x + w - c}L${x + w} ${y + c}V${y + h * 0.34}H${x + w - t}V${y + t}H${x + t}V${y + h - t}` +
    `H${x + w - t}V${y + h * 0.66}H${x + w}V${y + h - c}L${x + w - c} ${y + h}H${x + c}L${x} ${y + h - c}V${y + c}Z`
  );
};
const LETTERS = F(21, 17, 27, 40, 11) + C(52, 17, 27, 40, 11);
/** The band on the bias of the game's crest, and the ink field above the turf it crosses. */
const BAND = "M0 92L100 46V64L0 110Z";
const CHIEF = "M0 0H100V46L0 68Z";

/** Brushed gold, as the game's buttons: light from above, fine streaks across. */
const DEFS = `<defs>
  <linearGradient id="gold" x1="0.2" y1="0" x2="0.5" y2="1">
    <stop offset="0" stop-color="#FFF3CF"/><stop offset="0.44" stop-color="#E9C46A"/><stop offset="1" stop-color="#B8862F"/>
  </linearGradient>
  <filter id="brushed" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.008 0.55" numOctaves="2" seed="4"/>
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer result="streaks"><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>
    <feBlend in="streaks" in2="SourceGraphic" mode="soft-light"/>
    <feComposite in2="SourceGraphic" operator="in"/>
  </filter>
  <clipPath id="inside"><path d="${SHIELD}" transform="${INSIDE}"/></clipPath>
</defs>`;
const gold = (d) => `<g filter="url(#brushed)"><path d="${d}" fill="url(#gold)"/></g>`;

const EMBLEM = `${gold(SHIELD)}<g clip-path="url(#inside)">
  <rect width="100" height="100" fill="${TURF}"/><path d="${BAND}" fill="${IVORY}"/><path d="${CHIEF}" fill="${INK}"/>
</g>${gold(LETTERS)}`;

/** One colour, for themed icons: the rim, the letters and the band, told apart by their shapes alone. */
const oneColour = (colour) => `<defs>
  <mask id="rim" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
    <path d="${SHIELD}" fill="#fff"/><path d="${SHIELD}" fill="#000" transform="${INSIDE}"/>
  </mask>
  <clipPath id="inner"><path d="${SHIELD}" transform="${INSIDE}"/></clipPath>
</defs>
<g fill="${colour}"><rect width="100" height="100" mask="url(#rim)"/><path d="${LETTERS}"/>
<g clip-path="url(#inner)"><path d="${BAND}"/></g></g>`;

/** The drawing centred in a square of `side` units, its farthest corner `reach` units from the middle. */
const framed = (body, px, side, reach, under = "") => {
  const k = reach / REACH;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${side} ${side}">${under}` +
    `<g transform="translate(${side / 2} ${side / 2}) scale(${k}) translate(${-CENTRE.x} ${-CENTRE.y})">${body}</g></svg>`
  );
};

/* --- The resources ------------------------------------------------------------------------------------------ */

const emblem = `${DEFS}${EMBLEM}`;
/** Adaptive layers are 108 dp; a launcher shows 72, and keeps the 66 dp circle whatever its mask. */
const foreground = (px) => framed(emblem, px, 108, 31.5);
const monochrome = (px, colour = "#fff") => framed(oneColour(colour), px, 108, 31.5);
/** Android before 8 draws the icon as it is: an ink plate of 48 dp with a 2 dp margin. */
const legacy = (px, round) =>
  framed(emblem, px, 48, 19, round
    ? `<circle cx="24" cy="24" r="22" fill="${INK}"/>`
    : `<rect x="3" y="3" width="42" height="42" rx="8" fill="${INK}"/>`);
/** The system splash shows the 192 dp circle of a 288 dp drawing, on the ink of the theme. */
const splash = (px) => framed(emblem, px, 288, 80);

/** Every picture, as [folder, name, side in dp, drawing]. */
const PICTURES = [
  ["mipmap", "ic_launcher_foreground", 108, foreground],
  ["mipmap", "ic_launcher_monochrome", 108, monochrome],
  ["mipmap", "ic_launcher", 48, (px) => legacy(px, false)],
  ["mipmap", "ic_launcher_round", 48, (px) => legacy(px, true)],
  ["drawable", "splash_icon", 288, splash],
];

async function draw(page, svg, px) {
  await page.setViewportSize({ width: px, height: px });
  await page.setContent(`<body style="margin:0;line-height:0">${svg}</body>`);
  return page.screenshot({ omitBackground: true });
}

/* --- The contact sheet -------------------------------------------------------------------------------------- */

const uri = (png) => `data:image/png;base64,${png.toString("base64")}`;
const MASKS = { ronde: "50%", "carré arrondi": "30%", carrée: "6%" };

/** What a launcher does: the two layers, their middle 72 dp of 108 in the mask. */
function sheet({ fore, mono, launch }) {
  const masked = (png, size, radius, back) =>
    `<div style="width:${size}px;height:${size}px;border-radius:${radius};background:${back};overflow:hidden;position:relative">` +
    `<img src="${uri(png)}" style="position:absolute;width:150%;height:150%;left:-25%;top:-25%"></div>`;
  const row = (label, cells) =>
    `<div style="display:flex;align-items:center;gap:28px"><b style="width:130px">${label}</b>${cells.join("")}</div>`;
  const sizes = (png, radius, back) => [192, 72, 48].map((s) => masked(png, s, radius, back));
  return `<body style="margin:0;width:760px;background:#8b9096;font:15px sans-serif;padding:24px;display:flex;flex-direction:column;gap:24px">
    ${Object.entries(MASKS).map(([name, radius]) => row(name, sizes(fore, radius, INK))).join("")}
    ${row("monochrome clair", sizes(mono.dark, "50%", "#d9e6da"))}
    ${row("monochrome sombre", sizes(mono.light, "50%", "#1f3327"))}
    ${row("démarrage", [`<div style="width:288px;height:512px;background:${INK};display:flex;align-items:center;justify-content:center"><img src="${uri(launch)}" style="width:230px"></div>`])}
  </body>`;
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [folder, name, dp, svg] of PICTURES) {
    for (const [density, scale] of Object.entries(DENSITIES)) {
      const dir = path.join(RES, `${folder}-${density}`);
      fs.mkdirSync(dir, { recursive: true });
      const px = Math.round(dp * scale);
      fs.writeFileSync(path.join(dir, `${name}.png`), await draw(page, svg(px), px));
    }
  }
  const fore = await draw(page, foreground(432), 432);
  const launch = await draw(page, splash(576), 576);
  const mono = {
    light: await draw(page, monochrome(432), 432),
    dark: await draw(page, monochrome(432, "#10261a"), 432),
  };
  fs.mkdirSync(OUT, { recursive: true });
  await page.setViewportSize({ width: 808, height: 600 });
  await page.setContent(sheet({ fore, mono, launch }));
  const file = path.join(OUT, "icone.png");
  await page.screenshot({ path: file, fullPage: true });
  console.log(file);
  await browser.close();
}

main().catch((e) => {
  console.error(e.stack || String(e));
  process.exit(1);
});
