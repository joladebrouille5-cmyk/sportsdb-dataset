import type { Card as CardT, StatKey } from "../game/types";
import { STAT_NAMES } from "../game/constants";
import { asButton } from "./a11y";
import { Crest } from "./icons";
import { useTilt } from "./tilt";
import { Sparks } from "./Sparks";
import { countryName, posAbbr } from "./labels";
import "./card.css";

/** Card v2 (DESIGN-V2.md « Carte (visuel) »): full-bleed photo, frame colour = rarity, nothing else. */

/** Name size for long names: the band keeps one line without ellipsis down to ~22 characters. */
const nameScale = (n: string) => (n.length <= 12 ? 1 : n.length <= 15 ? 0.86 : n.length <= 18 ? 0.74 : n.length <= 22 ? 0.64 : 0.56);
/** Ability line on big cards: one line, type shrinks for long texts (≥ 70 %). */
const abScale = (a: { name: string; text: string }) => Math.max(0.7, Math.min(1, 31 / (a.name.length + 1 + a.text.length)));
/** Bar fill: notes and stats live in 40-99. */
const fill = (v: number) => `${Math.max(6, Math.min(100, ((v - 40) / 59) * 100)).toFixed(0)}%`;

export interface CardProps {
  card: CardT;
  /** xs: deck grids · s: collection, pack opening · m: home hero · l: detail sheet · xl: walkout */
  size?: "xs" | "s" | "m" | "l" | "xl";
  /** Hand card: photo, note, position, cost and name only. */
  compact?: boolean;
  faceDown?: boolean;
  owned?: boolean;
  highlightStat?: StatKey;
  /** interactive 3D tilt (pointer); `showcase` adds gyroscope, idle sway and particles */
  tilt?: boolean;
  showcase?: boolean;
  onClick?: () => void;
  className?: string;
}

/** A tappable card is a button for the keyboard and screen readers too; otherwise it is a labelled picture. */
function pressable(onClick?: () => void, label?: string) {
  if (onClick) return asButton(onClick, label);
  return label ? { role: "img" as const, "aria-label": label } : {};
}

export function Card({ card, size = "m", compact, faceDown, owned = true, highlightStat, tilt, showcase, onClick, className = "" }: CardProps) {
  const ref = useTilt<HTMLDivElement>({ enabled: !!(tilt || showcase) && !faceDown, gyro: showcase, idle: showcase, max: showcase ? 14 : 18 });
  const r = card.rarity;

  if (faceDown)
    return (
      <div className={`tcg size-${size} facedown ${className}`} {...pressable(onClick, onClick ? "Carte face cachée" : undefined)}>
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

  const country = countryName(card);
  // "club · pays": shrinks on big cards; on small ones a long line keeps the club and lets the flag tell the country
  const subLen = card.team.length + (country ? country.length + 3 : 0);
  const small = size === "s" || size === "xs";
  const showCountry = !!country && (!small || subLen <= 26 || !card.iso);
  return (
    <div
      ref={ref}
      className={`tcg size-${size} r${r} ${compact ? "compact" : ""} ${owned ? "" : "unowned"} ${tilt || showcase ? "live" : ""} ${className}`}
      {...pressable(onClick, `${card.name}, note ${card.note}, coût ${card.cost}${owned ? "" : ", non possédée"}`)}
    >
      <div className="card3d">
        <div className="frame">
          <div className="frame-tex" />
          <div className="window">
            <div className="bg" style={card.bg ? { backgroundImage: `url(${card.bg})` } : undefined} data-sport={card.sport} />
            <img className="athlete" src={card.img} alt="" loading="lazy" draggable={false} />
            <div className="shade" />
          </div>
          <div className="shine" />
          {showcase && r >= 3 && owned && <Sparks kind={r === 4 ? "mythic" : "epic"} />}

          <div className="corner">
            <b className="note">{card.note}</b>
            <span className="pos">{posAbbr(card)}</span>
          </div>
          <div className="cost" title="Coût en énergie">
            <span className="bolt" aria-hidden>⚡</span>
            <b>{card.cost}</b>
          </div>

          <div className="info">
            <div className="name" style={{ ["--nf" as string]: nameScale(card.name) }}>
              {card.name}
            </div>
            <div className="sub" style={{ ["--sf" as string]: small ? 1 : Math.max(0.66, Math.min(1, 27 / subLen)) }}>
              {card.iso && <img className="flag" src={`img/f/${card.iso}.svg`} alt="" />}
              <span>
                {card.team}
                {showCountry && ` · ${country}`}
              </span>
            </div>
            {card.ability && (
              <div className="ab" style={{ ["--af" as string]: abScale(card.ability) }}>
                <b>{card.ability.name}</b> {card.ability.text}
              </div>
            )}
            <div className="stats">
              {STAT_NAMES.map((k) => (
                <div key={k} className={`st ${highlightStat === k ? "hl" : ""}`}>
                  <span className="k">{k}</span>
                  <b>{card.stats[k]}</b>
                  <i>
                    <i style={{ width: fill(card.stats[k]) }} />
                  </i>
                </div>
              ))}
            </div>
          </div>
          <div className="glare" />
        </div>
      </div>
    </div>
  );
}
