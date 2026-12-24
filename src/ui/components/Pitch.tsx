import { memo, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Chemistry, LinkKind } from "../../club/chemistry";
import { fit, FORMATIONS } from "../../club/formations";
import type { SlotRef, Squad } from "../../club/squad";
import type { Card, Catalog, FootPos } from "../../data/catalog";
import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";
import { usePressed } from "./Button";
import { MiniCard } from "./MiniCard";
import { turf } from "./turf";
import "./pitch.css";

/** The margins of the slots' coordinates inside the grass, in pixels: the same in pitch.css. */
const SIDE = 4;
const RUNOFF = 10;

export interface PitchProps {
  squad: Squad;
  cat: Catalog;
  chemistry: Chemistry;
  selected?: SlotRef;
  onSlot(ref: SlotRef): void;
}

/**
 * The football pitch from above, with the eleven on it: chalk, the links of the collectif running under the cards
 * from centre to centre, and under each card its share of the collectif. A card keeps its element from one place to
 * another, and is found by its `data-flight`.
 */
export function Pitch({ squad, cat, chemistry, selected, onSlot }: PitchProps) {
  const box = useRef<HTMLDivElement>(null);
  const grass = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const slots = FORMATIONS[squad.formation];

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () =>
      setSize((was) =>
        was.w === el.clientWidth && was.h === el.clientHeight ? was : { w: el.clientWidth, h: el.clientHeight },
      );
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useLayoutEffect(() => {
    const canvas = grass.current!;
    const { w, h } = size;
    if (!w || !h) return;
    const css = getComputedStyle(canvas);
    const token = (name: string) => css.getPropertyValue(name).trim();
    const image = turf(w, h, Math.min(2, window.devicePixelRatio || 1), {
      mown: token("--turf-1"), raised: token("--turf-2"), worn: token("--turf-worn"), blade: token("--turf-blade"),
      ink: token("--ink"), light: token("--gold-1"),
    });
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")?.drawImage(image, 0, 0);
  }, [size]);

  /** The centre of a slot, in pixels of the grass. */
  const centre = (i: number) => ({
    x: SIDE + ((size.w - 2 * SIDE) * slots[i]!.x) / 100,
    y: ((size.h - RUNOFF) * slots[i]!.y) / 100,
  });
  const players = squad.xi.map((id) => (id === null ? undefined : cat.byId.get(id)));
  const place = (i: number) => ({ "--x": slots[i]!.x / 100, "--y": slots[i]!.y / 100 }) as CSSProperties;
  const chosen = selected?.zone === "xi" ? selected.index : -1;

  return (
    <div ref={box} className="pitch">
      <canvas ref={grass} className="pitch-turf" aria-hidden="true" />
      {size.w > 0 && <Chalk w={size.w} h={size.h} />}
      {/* The beam of a floodlight that drifts over the grass while nothing else moves. */}
      <div className="pitch-beam" data-bleed="" aria-hidden="true">
        <i />
      </div>
      <svg className="pitch-links" width={size.w} height={size.h} aria-hidden="true">
        {size.w > 0 &&
          chemistry.links.map(({ a, b, kind }) => (
            // Keyed by everything it shows: a link that changes is drawn anew.
            <Thread
              key={`${squad.formation}:${a}-${b}:${squad.xi[a]}:${squad.xi[b]}:${kind}`}
              kind={kind}
              from={centre(a)}
              to={centre(b)}
            />
          ))}
      </svg>
      {chosen >= 0 && <span key={chosen} className="pitch-chosen" style={place(chosen)} aria-hidden="true" />}
      {players.map((card, i) =>
        card ? null : (
          <Empty key={`${squad.formation}:${i}`} pos={slots[i]!.pos} style={place(i)} index={i} onSlot={onSlot} />
        ),
      )}
      {players.map((card, i) =>
        card ? (
          <Player
            key={card.id}
            card={card}
            pos={slots[i]!.pos}
            share={chemistry.perSlot[i]!}
            x={slots[i]!.x}
            y={slots[i]!.y}
            index={i}
            onSlot={onSlot}
          />
        ) : null,
      )}
    </div>
  );
}

interface PlayerProps {
  card: Card;
  pos: FootPos;
  share: number;
  x: number;
  y: number;
  index: number;
  onSlot(ref: SlotRef): void;
}

const Player = memo(function Player({ card, pos, share, x, y, index, onSlot }: PlayerProps) {
  return (
    <div
      className="pitch-player"
      style={{ "--x": x / 100, "--y": y / 100 } as CSSProperties}
      data-slot={`xi:${index}`}
      data-flight={card.id}
    >
      <span className="pitch-shadow" aria-hidden="true" />
      <MiniCard card={card} pos={pos} fit={fit(card, pos)} onPress={() => onSlot({ zone: "xi", index })} />
      <span className="pitch-share" role="img" aria-label={`Collectif ${String(share).replace(".", ",")} sur 8`}>
        <i style={{ transform: `scaleX(${share / 8})` }} />
      </span>
    </div>
  );
});

function Empty({ pos, style, index, onSlot }: { pos: FootPos; style: CSSProperties; index: number; onSlot(ref: SlotRef): void }) {
  const pressed = usePressed();
  return (
    <button
      type="button"
      className="pitch-empty display"
      style={style}
      data-slot={`xi:${index}`}
      aria-label={`Poste libre : ${pos}`}
      onClick={() => {
        sound.play("tap");
        haptic("selection");
        onSlot({ zone: "xi", index });
      }}
      {...pressed}
    >
      <span>{pos}</span>
    </button>
  );
}

/** A link of the collectif: it runs from one centre to the other each time it is made. */
function Thread({ kind, from, to }: { kind: LinkKind; from: { x: number; y: number }; to: { x: number; y: number } }) {
  const ends = { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
  // A dashed line cannot be drawn by its dashes: it comes in instead.
  const length = kind === "aucun" ? undefined : 1;
  return (
    <g className="pitch-link" data-kind={kind}>
      <line className="pitch-link-bed" {...ends} pathLength={length} />
      <line className="pitch-link-thread" {...ends} pathLength={length} />
    </g>
  );
}

/** The chalk of the pitch, in pixels so that circles stay round. */
const Chalk = memo(function Chalk({ w, h }: { w: number; h: number }) {
  const left = 6;
  const right = w - 6;
  const top = 9;
  const bottom = h - 7;
  const mid = w / 2;
  const half = (top + bottom) / 2;
  const radius = w * 0.14;
  const spot = h * 0.105;
  const box = { w: w * 0.58, h: h * 0.155 };
  const small = { w: w * 0.27, h: h * 0.058 };
  const goal = w * 0.14;
  /** Where the arc of the penalty area leaves its front line, either side of the middle. */
  const chord = Math.sqrt(Math.max(0, radius ** 2 - (box.h - spot) ** 2));
  /** One end: the line it sits on, and which way the pitch runs from it. */
  const end = (y: number, s: 1 | -1) =>
    [
      `M${mid - box.w / 2} ${y}v${s * box.h}h${box.w}v${-s * box.h}`,
      `M${mid - small.w / 2} ${y}v${s * small.h}h${small.w}v${-s * small.h}`,
      `M${mid - chord} ${y + s * box.h}A${radius} ${radius} 0 0 ${s === 1 ? 0 : 1} ${mid + chord} ${y + s * box.h}`,
      `M${left + 8} ${y}A8 8 0 0 ${s === 1 ? 1 : 0} ${left} ${y + s * 8}`,
      `M${right - 8} ${y}A8 8 0 0 ${s === 1 ? 0 : 1} ${right} ${y + s * 8}`,
    ].join("");
  const lines =
    `M${left} ${top}H${right}V${bottom}H${left}Z M${left} ${half}H${right}` +
    `M${mid - radius} ${half}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0` +
    end(top, 1) +
    end(bottom, -1);
  return (
    <svg className="pitch-chalk" width={w} height={h} aria-hidden="true">
      {/* The nets behind the two goal lines. */}
      <path className="pitch-net" d={`M${mid - goal / 2} ${top}v-7h${goal}v7M${mid - goal / 2} ${bottom}v6h${goal}v-6`} />
      <path className="pitch-line" d={lines} />
      {/* The same lines again, broken: chalk is laid unevenly. */}
      <path className="pitch-line pitch-line--dust" d={lines} />
      {[top + spot, half, bottom - spot].map((y) => (
        <circle key={y} className="pitch-spot" cx={mid} cy={y} r="2.2" />
      ))}
    </svg>
  );
});
