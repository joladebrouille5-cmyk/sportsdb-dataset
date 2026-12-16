import { useEffect, useState } from "react";
import type { Card as CardT } from "../../game/types";
import { POS_FR } from "./posfr";
import { Card } from "../Card";
import { Sparks } from "../Sparks";
import { SportIcon } from "../icons";
import { SPORT_NAMES } from "../../game/constants";

const SPECIAL: Record<string, string> = { "gb-eng": "Angleterre", "gb-sct": "Écosse", "gb-wls": "Pays de Galles", "gb-nir": "Irlande du Nord" };
let names: Intl.DisplayNames | null = null;
export function countryName(card: CardT) {
  if (!card.iso) return card.nat ?? "";
  if (SPECIAL[card.iso]) return SPECIAL[card.iso];
  try {
    names ??= new Intl.DisplayNames(["fr"], { type: "region" });
    return names.of(card.iso.toUpperCase()) ?? card.nat ?? "";
  } catch {
    return card.nat ?? "";
  }
}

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
  return (
    <div className={`walkout s${step} ${step === 4 ? "shake" : ""}`} style={{ ["--wc" as string]: COLOR[card.rarity] }} onClick={tap}>
      <div className="rays" />
      <div className="floor" />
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
            {SPORT_NAMES[card.sport]} · {POS_FR(card.pos)}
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
      {step < 4 && <div className="skip">Touche pour passer</div>}
    </div>
  );
}
