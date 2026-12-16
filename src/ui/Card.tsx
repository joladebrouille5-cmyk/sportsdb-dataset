import { useRef } from "react";
import type { Card as CardT, StatIndex } from "../game/types";
import { effectiveStats } from "../game/cards";
import { RARITY_NAMES, RARITY_STARS, SPORT_SHORT, STAT_NAMES } from "../game/constants";
import { Crest, SportIcon } from "./icons";
import "./card.css";

const SPORTS = ["foot", "basket", "mma", "catch"] as const;
let TOTAL = 0;
const nameScale = (n: string) => (n.length <= 9 ? 1 : n.length <= 12 ? 0.8 : n.length <= 15 ? 0.68 : n.length <= 19 ? 0.58 : 0.5);
export const setCardTotal = (n: number) => (TOTAL = n);

interface Props {
  card: CardT;
  size?: "xs" | "s" | "m" | "l";
  faceDown?: boolean;
  owned?: boolean;
  highlightStat?: StatIndex;
  tilt?: boolean;
  onClick?: () => void;
  className?: string;
}

export function Card({ card, size = "m", faceDown, owned = true, highlightStat, tilt, onClick, className = "" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const eff = effectiveStats(card);
  const interactive = tilt || card.rarity === 4;

  const onMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || !interactive) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
    if (tilt) {
      el.style.setProperty("--rx", `${(0.5 - y) * 14}deg`);
      el.style.setProperty("--ry", `${(x - 0.5) * 14}deg`);
    }
  };
  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  if (faceDown)
    return (
      <div className={`tcg size-${size} facedown r${card.rarity} ${className}`} onClick={onClick}>
        <div className="back">
          <Crest />
          <div className="back-title">MULTI-SPORT TCG</div>
        </div>
      </div>
    );

  return (
    <div
      ref={ref}
      className={`tcg size-${size} r${card.rarity} ${owned ? "" : "unowned"} ${tilt ? "tilt" : ""} ${className}`}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={onClick}
    >
      <div className="frame">
        <div className="window">
          <div className="bg" style={card.bg ? { backgroundImage: `url(${card.bg})` } : undefined} data-sport={card.sport} />
          {card.rarity >= 3 && <div className="aura" />}
          <img className="athlete" src={card.img} alt={card.name} loading="lazy" draggable={false} />
          {card.rarity === 3 && (
            <svg className="bolts" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d="M18 8 L26 22 L20 24 L30 42" />
              <path d="M84 14 L76 30 L82 32 L70 52" />
              <path d="M12 60 L22 70 L16 74 L26 90" />
              <path d="M90 58 L80 72 L86 75 L76 92" />
            </svg>
          )}
          {card.rarity >= 2 && <div className="sparkles" />}
          <div className="topbar">
            <Crest />
            <div className="sports">
              {SPORTS.map((s) => (
                <SportIcon key={s} sport={s} className={s === card.sport ? "on" : ""} />
              ))}
            </div>
          </div>
          <div className="cost">
            <span>{card.cost}</span>
          </div>
          {card.rarity >= 2 && <div className="gem" />}
        </div>
        <div className="nameband">
          <div className="name" style={{ ["--nf" as string]: nameScale(card.name) }}>
            {card.name}
          </div>
          <div className="sub">
            {SPORT_SHORT[card.sport]} • {card.pos}
          </div>
        </div>
        <div className="rtag">
          {RARITY_STARS[card.rarity] > 0 && <span className="stars">{"★".repeat(RARITY_STARS[card.rarity])}</span>}
          <span className="dot" />
          {RARITY_NAMES[card.rarity].toUpperCase()}
        </div>
        <div className="statbar">
          {STAT_NAMES.map((n, i) => (
            <div key={n} className={`stat ${eff[i] !== card.stats[i] ? "boosted" : ""} ${highlightStat === i ? "hl" : ""}`}>
              <span className="k">{n}</span>
              <b>{eff[i]}</b>
            </div>
          ))}
        </div>
        <div className="foot">
          <span>
            #{String(card.id).padStart(3, "0")}/{TOTAL || "—"}
          </span>
          <span>MULTI-SPORT TCG</span>
        </div>
        {card.rarity === 4 && <div className="holo" />}
        {card.rarity >= 1 && <div className="sheen" />}
      </div>
    </div>
  );
}
