import { useEffect, useState } from "react";
import type { Card as CardT } from "../../game/types";
import { POS_FR } from "./posfr";
import { Card } from "../Card";
import { countryName } from "../labels";
import { Sparks } from "../Sparks";
import { SportIcon } from "../icons";
import { SPORT_NAMES } from "../../game/constants";
import { useDismiss } from "../a11y";


const COLOR = ["#cdd6e8", "#2fb3bf", "#f3cd5c", "#b06bff", "#ff9be6"];
const STEP_MS = 1000;

/** FUT-style walkout: lights → nationality → sport & position → club → the card. Tap to skip. */
export function Walkout({ card, onDone }: { card: CardT; onDone: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step >= 4) return;
    const t = setTimeout(() => setStep(step + 1), step === 0 ? 900 : STEP_MS);
    return () => clearTimeout(t);
  }, [step]);
  const tap = () => (step < 4 ? setStep(4) : onDone());
  useDismiss(tap); // Escape / the Android back button skip the show, then close it
  return (
    <div className={`walkout s${step} ${step === 4 ? "shake" : ""}`} role="dialog" aria-modal="true" aria-label={`${card.name}, carte exceptionnelle`} style={{ ["--wc" as string]: COLOR[card.rarity] }} onClick={tap}>
      <div className="rays" />
      <div className="floor" />
      <div className="beam" />
      {step === 1 && (
        <div className="clue" key="nat">
          {card.iso ? <img className="flagbig" src={`img/f/${card.iso}.svg`} alt="" /> : null}
          <div className="label">{countryName(card)}</div>
        </div>
      )}
      {step === 2 && (
        <div className="clue" key="pos">
          <SportIcon sport={card.sport} />
          <div className="label">
            {POS_FR(card.pos)}
            <small>{SPORT_NAMES[card.sport]}</small>
          </div>
        </div>
      )}
      {step === 3 && (
        <div className="clue" key="club">
          {card.badge && <img className="clubbig" src={card.badge} alt="" />}
          <div className="label">{card.team}</div>
        </div>
      )}
      {step === 4 && (
        <>
          <Sparks kind={card.rarity === 4 ? "burst-mythic" : "burst-epic"} className="boom" />
          <div className="reveal-card">
            <Card card={card} size="xl" tilt showcase />
          </div>
          <button className="primary cta" onClick={onDone}>
            Continuer
          </button>
        </>
      )}
      {step < 4 && (
        <div className="wo-steps" aria-hidden="true">
          {[1, 2, 3].map((i) => (
            <i key={i} className={step >= i ? "on" : ""} />
          ))}
        </div>
      )}
      {step < 4 && <div className="skip">Touche pour passer</div>}
    </div>
  );
}
