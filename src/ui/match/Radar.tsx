/**
 * The picture of a football match: the stand, the grass and the twenty-two seen from the main stand, with the camera on
 * the ball. It stages each batch of events (foot/script.ts), runs it (foot/director.ts) and draws it (foot/draw.ts), and
 * says when an event has been seen. Football's own: another sport brings its own picture, with the same handle.
 */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CREST_COLORS } from "../../club/crest";
import { makeRng } from "../../core/rng";
import { useReducedMotion } from "../../fx/motion";
import { apart } from "./colours";
import { Director, type Orders } from "./foot/director";
import { boardStrip, drawFlashes, drawMatch, key, type Flash, type Paint, type Scene } from "./foot/draw";
import { BOARDS, lens, project, turfMatrix } from "./foot/field";
import { drawFigure, drawShadows, lookOf, type Kit, type Look } from "./foot/figures";
import { grass, PPM } from "./foot/grass";
import type { Lineups, Told } from "./foot/script";
import { castOf, type Matchday } from "./matchday";
import "./radar.css";

export interface RadarHandle {
  /** Shows a batch of events; ends once it has been seen. */
  play(orders: Orders): Promise<void>;
  /** How fast time goes: 1, 2, or nearly 0 while the player decides. */
  pace(rate: number): void;
  /** Everybody back for a kick-off, at once. */
  line(): void;
}
export interface RadarProps {
  day: Matchday;
  /** What the boards of the ground say, beside the home club's name. */
  boards: string[];
  paused: boolean;
  /** An event has just been seen; answers how long the match waits for it, in milliseconds. */
  onCue(event: Told): number | void;
  /** A penalty has been given to a side, and the ball put on its spot; with the player who takes it, and the minute. */
  onSpot(side: 0 | 1, taker: string | null, min: number): void;
  /** The picture has cut back to the centre circle after a goal. */
  onCut(): void;
  /** At every picture: the minute of the match, with its fraction. */
  onMinute(minute: number): void;
}

/** Above this many pixels per CSS pixel, nobody sees the difference, and a modest phone does. */
const MAX_DPR = 2;
/** The largest a photo is shown, against its size. */
const MAX_SCALE = 1.25;
/** How much closer the stand comes when the camera goes in. */
const STAND_ZOOM = 0.16;

/** The hair and skin already read, by card. */
const looks = new Map<string, Promise<{ skin: string | null; hair: string | null }>>();
function readPhoto(id: string, src: string) {
  let look = looks.get(id);
  if (!look) {
    const photo = new Image();
    photo.src = src;
    look = photo.decode().then(() => lookOf(photo)).catch(() => ({ skin: null, hair: null }));
    looks.set(id, look);
  }
  return look;
}

export const Radar = forwardRef<RadarHandle, RadarProps>(function Radar(props, handle) {
  const { day, boards } = props;
  const still = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const pitch = useRef<HTMLCanvasElement>(null);
  const turf = useRef<HTMLDivElement>(null);
  const stand = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const latest = useRef(props);
  latest.current = props;

  const director = useMemo(() => {
    const { home, away, seed } = day.setup;
    const lineups: Lineups = [home.xi.map((c) => c.id), away.xi.map((c) => c.id)];
    return new Director({ lineups, formations: [home.squad.formation, away.squad.formation], rng: makeRng(seed).fork("image"), still });
    // The setting is read once: it does not change during a match.
  }, [day]);

  useImperativeHandle(handle, () => ({
    play: (orders) => director.play(orders),
    pace: (rate) => void (director.rate = rate),
    line: () => director.line(),
  }), [director]);

  useEffect(() => {
    director.onCue = (event) => latest.current.onCue(event);
    director.onSpot = (...of) => latest.current.onSpot(...of);
    director.onCut = () => latest.current.onCut();
  }, [director]);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize((was) => (was.w === el.clientWidth && was.h === el.clientHeight ? was : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // The grass, painted once and laid under the players.
  useLayoutEffect(() => {
    const css = getComputedStyle(box.current!);
    const token = (name: string) => css.getPropertyValue(name).trim();
    const canvas = grass({
      mown: token("--turf-1"), raised: token("--turf-2"), worn: token("--turf-worn"), blade: token("--turf-blade"),
      ink: token("--ink"), light: token("--gold-1"),
    });
    canvas.className = "radar-grass";
    turf.current!.replaceChildren(canvas);
  }, []);

  // The players, the boards and their colours, then the loop that shows them.
  useEffect(() => {
    if (!size.w || !size.h) return;
    const canvas = pitch.current!;
    const g = canvas.getContext("2d");
    if (!g) return;
    const css = getComputedStyle(canvas);
    const token = (name: string) => css.getPropertyValue(name).trim();
    const paint: Paint = {
      ink: token("--ink"), ivory: token("--ivory"), display: token("--font-display"), text: token("--font-text"), sides: day.colours,
    };
    const { scene, dress } = stage(day, boards, paint, token("--turf-2"), { skin: token("--figure-skin"), hair: token("--figure-hair") }, still);
    let gone = false;
    dress(() => gone);

    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    // Larger than the screen, so that it slides as the camera turns; never above its size once close.
    const photo = stand.current!;
    const natural = { w: photo.naturalWidth || 1280, h: photo.naturalHeight || 720 };
    const most = (natural.w * MAX_SCALE) / (window.devicePixelRatio || 1) / (1 + STAND_ZOOM * 0.7);
    const standW = Math.floor(Math.max(size.w * 1.02, Math.min(most, size.w * 1.9)));
    const standH = (standW * natural.h) / natural.w;
    photo.style.width = `${standW}px`;
    photo.style.height = `${standH}px`;
    // The photo's own grass stays out of the picture.
    photo.style.clipPath = `inset(0 0 ${((1 - day.ground.edge) * 100).toFixed(2)}% 0)`;
    photo.style.transformOrigin = `50% ${day.ground.edge * 100}%`;

    const grassEl = turf.current!.firstElementChild as HTMLElement;
    const flashes: Flash[] = [];
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const ms = now - last;
      last = now;
      if (latest.current.paused) return;
      director.step(ms);
      const { camera } = director;
      const l = lens({ width: size.w, height: size.h, ...camera });
      grassEl.style.transform = `matrix3d(${turfMatrix(l, PPM).join(",")})`;
      const top = project(l, camera.x, BOARDS.y, BOARDS.height).y + 1;
      const zoom = 1 + (camera.zoom - 1) * STAND_ZOOM;
      const x = -(standW - size.w) * (day.ground.flip ? 1 - camera.x / 105 : camera.x / 105);
      photo.style.transform = `translate3d(${x.toFixed(2)}px, ${(top - standH * day.ground.edge).toFixed(2)}px, 0) scale(${day.ground.flip ? -zoom : zoom}, ${zoom})`;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, size.w, size.h);
      if (!still) drawFlashes(g, flashes, { width: size.w, top, ms, busy: director.joy !== null }, paint);
      drawMatch(g, l, size.w, director, scene, paint);
      latest.current.onMinute(director.minute);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
    };
  }, [size, day, director]);

  return (
    <div ref={box} className="radar" data-bleed="" aria-hidden="true">
      <img ref={stand} className="radar-stand" src={day.ground.src} alt="" draggable={false} />
      <div ref={turf} className="radar-turf" />
      <canvas ref={pitch} className="radar-play" />
    </div>
  );
});

/** All that is drawn once for a match. `dress` gives the players the hair and skin of their photos, one by one. */
function stage(day: Matchday, words: string[], paint: Paint, turfColour: string, neutral: Look, still: boolean): { scene: Scene; dress(stopped: () => boolean): void } {
  const teams = [day.setup.home, day.setup.away] as const;
  const cast = castOf(day);
  const mains = day.colours.map((c) => c.main);
  const keepers = CREST_COLORS.filter((c) => mains.every((m) => apart(c, m)) && apart(c, turfColour));
  const kitOf = (side: 0 | 1, keeper: boolean): Kit =>
    keeper
      ? { colours: { main: keepers[side % keepers.length] ?? paint.ivory, trim: paint.ink }, pattern: "uni" }
      : { colours: day.colours[side], pattern: teams[side].crest!.pattern };
  const strips: Scene["strips"] = new Map();
  const names: Scene["names"] = new Map();
  const draw = (side: 0 | 1, id: string, keeper: boolean, look: Look) =>
    strips.set(key({ id, who: { side, slot: 0 } }), drawFigure(kitOf(side, keeper), look, paint, keeper));
  const players = ([0, 1] as const).flatMap((side) => {
    const { xi, bench } = teams[side];
    return [...xi, ...bench].map((card, i) => ({ side, card, keeper: card.pos === "G" && (i === 0 || i >= xi.length) }));
  });
  for (const { side, card, keeper } of players) {
    names.set(key({ id: card.id, who: { side, slot: 0 } }), cast.get(card.id)!.short);
    draw(side, card.id, keeper, neutral);
  }
  const [home] = day.colours;
  const panels = [
    { text: teams[0].name, back: home.main, ink: home.ink },
    ...words.map((text, i) => (i % 2 ? { text, back: paint.ivory, ink: paint.ink } : { text, back: paint.ink, ink: paint.ivory })),
  ];
  const us = day.side === "home" ? 0 : 1;
  const goal = boardStrip([{ text: "BUT", back: day.colours[us].main, ink: day.colours[us].ink }], paint);
  return {
    scene: { strips, names, shadows: drawShadows(paint.ink), boards: boardStrip(panels, paint), goal, us, still },
    dress(stopped) {
      void (async () => {
        for (const { side, card, keeper } of players) {
          const { skin, hair } = await readPhoto(card.id, card.img);
          if (stopped()) return;
          draw(side, card.id, keeper, { skin: skin ?? neutral.skin, hair: hair ?? neutral.hair });
        }
      })();
    },
  };
}
