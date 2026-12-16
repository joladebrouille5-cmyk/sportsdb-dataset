import { useId } from "react";
import type { Sport } from "../game/types";

/**
 * Background of one terrain column on the match screen: the opponent half at the top, the player's half at the
 * bottom, the terrain plate in the middle. Drawn in a 120 × 410 box stretched to the column (strokes keep their
 * width), so it stays sharp at every screen size and weighs nothing.
 */
export type VenueKind = Sport | "neutral" | "hidden";
/** `tid` = terrain id, for the few terrains drawn with a twist (rain, outdoor court, ring without ropes…). */
type P = { id: string; tid?: string };

const W = 120, H = 410, MID = H / 2;
const line = { fill: "none", stroke: "rgba(255,255,255,.62)", strokeWidth: 1.4, vectorEffect: "non-scaling-stroke" as const };

/** Both ends of a pitch/court: `draw(y0, dir)` gets the baseline and +1 (top, going down) or −1 (bottom, going up). */
const ends = (draw: (y0: number, dir: 1 | -1) => React.ReactNode) => (
  <>
    {draw(6, 1)}
    {draw(H - 6, -1)}
  </>
);

function Foot({ id, tid }: P) {
  const synth = tid === "synth";
  return (
    <>
      <defs>
        <pattern id={`${id}s`} width={W} height={synth ? 20 : 52} patternUnits="userSpaceOnUse">
          <rect width={W} height={synth ? 10 : 26} fill={synth ? "#36a04a" : "#2f7d3c"} />
          <rect y={synth ? 10 : 26} width={W} height={synth ? 10 : 26} fill={synth ? "#2f9443" : "#2a7036"} />
        </pattern>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}s)`} />
      <rect x="6" y="6" width={W - 12} height={H - 12} {...line} />
      <line x1="6" y1={MID} x2={W - 6} y2={MID} {...line} />
      <circle cx={W / 2} cy={MID} r="24" {...line} />
      {ends((y, d) => (
        <g key={y}>
          <rect x="24" y={d > 0 ? y : y - 48} width="72" height="48" {...line} />
          <rect x="42" y={d > 0 ? y : y - 18} width="36" height="18" {...line} />
          <circle cx={W / 2} cy={y + d * 36} r="1.8" fill="rgba(255,255,255,.7)" />
          <path d={`M44 ${y + d * 48} A 18 18 0 0 ${d > 0 ? 0 : 1} 76 ${y + d * 48}`} {...line} />
          <rect x="47" y={d > 0 ? y - 5 : y} width="26" height="5" fill="rgba(255,255,255,.28)" stroke="rgba(255,255,255,.7)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </>
  );
}

function Basket({ id, tid }: P) {
  const street = tid === "playground";
  return (
    <>
      <defs>
        {street ? (
          <pattern id={`${id}p`} width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill="#454b57" />
            <circle cx="3" cy="4" r=".8" fill="rgba(255,255,255,.12)" />
            <circle cx="10" cy="11" r=".7" fill="rgba(0,0,0,.25)" />
          </pattern>
        ) : (
          <pattern id={`${id}p`} width="18" height="96" patternUnits="userSpaceOnUse">
            <rect width="9" height="96" fill={tid === "parquet" ? "#d0924f" : "#c4874b"} />
            <rect x="9" width="9" height="96" fill={tid === "parquet" ? "#c48544" : "#b97b41"} />
            <path d="M0 0V96M9 0V96M0 40H9M9 78H18" stroke="rgba(70,35,10,.28)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          </pattern>
        )}
      </defs>
      <rect width={W} height={H} fill={`url(#${id}p)`} />
      <rect x="6" y="6" width={W - 12} height={H - 12} {...line} />
      <line x1="6" y1={MID} x2={W - 6} y2={MID} {...line} />
      <circle cx={W / 2} cy={MID} r="20" {...line} fill="rgba(25,70,150,.45)" />
      {ends((y, d) => (
        <g key={y}>
          <rect x="40" y={d > 0 ? y : y - 70} width="40" height="70" {...line} fill={d > 0 ? "rgba(150,35,45,.55)" : "rgba(25,70,150,.55)"} />
          <circle cx={W / 2} cy={y + d * 70} r="20" {...line} strokeDasharray="4 4" />
          <path d={`M14 ${y} V${y + d * 34} A 46 46 0 0 ${d > 0 ? 0 : 1} 106 ${y + d * 34} V${y}`} {...line} />
          <line x1="50" y1={y + d * 8} x2="70" y2={y + d * 8} stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <circle cx={W / 2} cy={y + d * 14} r="5" fill="none" stroke="#ff7a1a" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </>
  );
}

function Ring({ id, tid }: P) {
  const noRules = tid === "sansregles";
  const ropes = noRules
    ? [{ i: 11, c: "#7a1d24" }]
    : [
        { i: 9, c: "#e2333f" },
        { i: 13, c: "#f2f2f2" },
        { i: 17, c: "#2f6fe0" },
      ];
  return (
    <>
      <defs>
        <radialGradient id={`${id}m`} cx="50%" cy="50%" r="65%">
          <stop offset="0" stopColor={noRules ? "#5a2a2e" : tid === "pyro" ? "#3a5fd6" : "#2a64cc"} />
          <stop offset="1" stopColor={noRules ? "#21100f" : "#14336f"} />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="#0c1222" />
      <rect x="6" y="6" width={W - 12} height={H - 12} fill={`url(#${id}m)`} />
      <circle cx={W / 2} cy={MID} r="30" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="6" vectorEffect="non-scaling-stroke" />
      {ropes.map((r) => (
        <rect key={r.i} x={r.i} y={r.i} width={W - 2 * r.i} height={H - 2 * r.i} rx="2" fill="none" stroke={r.c} strokeWidth="1.8" vectorEffect="non-scaling-stroke" opacity=".9" />
      ))}
      {[
        [6, 6, "#c8272f"],
        [W - 18, 6, "#c8272f"],
        [6, H - 18, "#1f5ad0"],
        [W - 18, H - 18, "#1f5ad0"],
      ].map(([x, y, c]) => (
        <rect key={`${x}-${y}`} x={x as number} y={y as number} width="12" height="12" rx="3" fill={c as string} stroke="rgba(255,255,255,.6)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      ))}
    </>
  );
}

function Cage({ id, tid }: P) {
  const c = 22, i = 7;
  const oct = `${i + c},${i} ${W - i - c},${i} ${W - i},${i + c} ${W - i},${H - i - c} ${W - i - c},${H - i} ${i + c},${H - i} ${i},${H - i - c} ${i},${i + c}`;
  const posts = oct.split(" ").map((p) => p.split(",").map(Number));
  return (
    <>
      <defs>
        <pattern id={`${id}f`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0H7M0 0V7" stroke="rgba(190,200,215,.32)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </pattern>
        <radialGradient id={`${id}m`} cx="50%" cy="50%" r="60%">
          <stop offset="0" stopColor="#5a5f68" />
          <stop offset="1" stopColor="#2b2e34" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="#0b0c10" />
      <rect width={W} height={H} fill={`url(#${id}f)`} />
      <polygon points={oct} fill={`url(#${id}m)`} />
      <polygon points={oct} fill="none" stroke="#111" strokeWidth="5" vectorEffect="non-scaling-stroke" />
      <polygon points={oct} fill="none" stroke={tid === "titre" ? "#f0c64e" : "#c8272f"} strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      <circle cx={W / 2} cy={MID} r="30" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="5" vectorEffect="non-scaling-stroke" />
      <polygon points={`${i + c},${i} ${W - i - c},${i} ${W / 2},${i + 16}`} fill="rgba(200,39,47,.55)" />
      <polygon points={`${i + c},${H - i} ${W - i - c},${H - i} ${W / 2},${H - i - 16}`} fill="rgba(31,90,208,.55)" />
      {posts.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="3.2" fill="#15171c" stroke="rgba(255,255,255,.5)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      ))}
    </>
  );
}

function Neutral({ id }: P) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}n`} cx="50%" cy="50%" r="70%">
          <stop offset="0" stopColor="#463c80" />
          <stop offset="1" stopColor="#1c1838" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}n)`} />
      <rect x="6" y="6" width={W - 12} height={H - 12} rx="8" fill="none" stroke="rgba(200,190,255,.35)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      <line x1="6" y1={MID} x2={W - 6} y2={MID} stroke="rgba(200,190,255,.35)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      <circle cx={W / 2} cy={MID} r="24" fill="none" stroke="rgba(200,190,255,.35)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
    </>
  );
}

function Hidden({ id }: P) {
  return (
    <>
      <defs>
        <pattern id={`${id}h`} width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="16" fill="#1a2238" />
          <rect x="8" width="8" height="16" fill="#141b2e" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}h)`} />
    </>
  );
}

const DRAW: Record<VenueKind, (p: P) => React.ReactNode> = {
  foot: Foot,
  basket: Basket,
  mma: Cage,
  catch: Ring,
  neutral: Neutral,
  hidden: Hidden,
};

export function Venue({ kind, tid }: { kind: VenueKind; tid?: string }) {
  const id = useId().replace(/:/g, "");
  const Draw = DRAW[kind];
  return (
    <svg className={`venue v-${kind} ${tid ? `vt-${tid}` : ""}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}v`} cx="50%" cy="50%" r="75%">
          <stop offset=".45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".55" />
        </radialGradient>
      </defs>
      <Draw id={id} tid={tid} />
      <rect width={W} height={H} fill={`url(#${id}v)`} />
    </svg>
  );
}
