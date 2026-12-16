import type { Card as CardT, StatIndex } from "../game/types";
import { effectiveStats } from "../game/cards";
import { RARITY_NAMES, RARITY_STARS, STAT_NAMES } from "../game/constants";
import { Crest, SportIcon } from "./icons";
import { useTilt } from "./tilt";
import { Sparks } from "./Sparks";
import { abilityText } from "../game/abilities";
import "./card.css";

const SPORTS = ["foot", "basket", "mma", "catch"] as const;
let TOTAL = 0;
export const setCardTotal = (n: number) => (TOTAL = n);
const nameScale = (n: string) => (n.length <= 9 ? 1 : n.length <= 12 ? 0.82 : n.length <= 15 ? 0.7 : n.length <= 19 ? 0.6 : 0.5);

export interface CardProps {
  card: CardT;
  size?: "xs" | "s" | "m" | "l" | "xl";
  faceDown?: boolean;
  owned?: boolean;
  highlightStat?: StatIndex;
  /** interactive 3D tilt (pointer); `showcase` adds gyroscope, idle sway and particles */
  tilt?: boolean;
  showcase?: boolean;
  onClick?: () => void;
  className?: string;
}

export function Card({ card, size = "m", faceDown, owned = true, highlightStat, tilt, showcase, onClick, className = "" }: CardProps) {
  const big = size === "m" || size === "l" || size === "xl";
  const ref = useTilt<HTMLDivElement>({ enabled: !!(tilt || showcase) && !faceDown, gyro: showcase, idle: showcase, max: showcase ? 14 : 18 });
  const eff = effectiveStats(card);
  const r = card.rarity;

  if (faceDown)
    return (
      <div className={`tcg size-${size} facedown ${className}`} onClick={onClick}>
        <div className="card3d">
          <div className="back">
            <div className="back-ring" />
            <Crest />
            <div className="back-title">MULTI-SPORT</div>
            <div className="back-sub">TRADING CARD GAME</div>
          </div>
        </div>
      </div>
    );

  return (
    <div ref={ref} className={`tcg size-${size} r${r} ${owned ? "" : "unowned"} ${tilt || showcase ? "live" : ""} ${className}`} onClick={onClick}>
      <div className="card3d">
        <div className="frame">
          <div className="frame-tex" />
          {r >= 2 && <div className={`ornament o${r}`} />}
          <div className="window">
            <div className="bg" style={card.bg ? { backgroundImage: `url(${card.bg})` } : undefined} data-sport={card.sport} />
            <div className="vignette" />
          </div>
          <div className="shine" />
          {r >= 3 && <div className="aura" />}
          {r === 3 && (
            <svg className="bolts" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d="M14 10 L22 24 L16 26 L26 44" />
              <path d="M86 14 L78 30 L84 32 L72 52" />
              <path d="M10 58 L20 68 L14 72 L24 88" />
              <path d="M90 56 L80 70 L86 73 L76 90" />
            </svg>
          )}
          <div className="athlete-wrap">
            <img className="athlete" src={card.img} alt={card.name} loading="lazy" draggable={false} />
          </div>
          {big && r >= 3 && owned && <Sparks kind={r === 4 ? "mythic" : "epic"} />}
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
          {r >= 2 && <div className="gem" />}
          <div className="nameband">
            <div className="name" style={{ ["--nf" as string]: nameScale(card.name) }}>
              {card.name}
            </div>
            <div className="sub">
              {card.iso && <img className="flag" src={`img/f/${card.iso}.svg`} alt="" />}
              {card.badge && <img className="club" src={card.badge} alt="" />}
              <span>{card.pos}</span>
            </div>
          </div>
          {big && card.ab && (
            <div className="ability">
              <b>{card.ab.name}</b> {abilityText(card)}
            </div>
          )}
          <div className="rtag">
            {RARITY_STARS[r] > 0 && <span className="stars">{"★".repeat(RARITY_STARS[r])}</span>}
            <span className="dot" />
            {RARITY_NAMES[r].toUpperCase()}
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
          <div className="glare" />
        </div>
      </div>
    </div>
  );
}
