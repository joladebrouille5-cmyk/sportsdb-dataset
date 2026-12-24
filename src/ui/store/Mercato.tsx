import { useState, type CSSProperties } from "react";
import { useScreenEntered } from "../../app/Stage";
import { FORMATIONS } from "../../club/formations";
import type { Squad } from "../../club/squad";
import { useGame } from "../../core/store";
import { msUntilDayAfter } from "../../core/time";
import type { Card, Catalog, FootPos } from "../../data/catalog";
import { buyOffer, offerState, reinforces, type MercatoOffer } from "../../economy/mercato";
import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";
import { Button, usePressed } from "../components/Button";
import { CardView } from "../components/CardView";
import { CoinGlyph, Coins } from "../components/Coins";
import { Sheet } from "../components/Sheet";
import { clock, useNow } from "../screens/now";
import "./mercato.css";

const figures = new Intl.NumberFormat("fr-FR");

/** The six players of the day, to be signed at their price. */
export function Mercato({ catalog }: { catalog: Catalog }) {
  const save = useGame((s) => s.save);
  const update = useGame((s) => s.update);
  const flush = useGame((s) => s.flush);
  const entered = useScreenEntered();
  const now = useNow(true);
  const [chosen, setChosen] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [signed, setSigned] = useState(false);
  const { mercato } = save;
  if (!mercato) return <p className="mercato-none">Le mercato ouvre dès que ton équipe est composée.</p>;

  const look = (index: number) => {
    sound.play("tap");
    haptic("light");
    setChosen(index);
    setSigned(false);
    setOpen(true);
  };
  const sign = () => {
    const before = useGame.getState().save;
    update((s) => buyOffer(s, chosen!, catalog, Date.now()));
    if (useGame.getState().save === before) return;
    void flush();
    setSigned(true);
    setOpen(false);
    sound.play("reveal_impact", { volume: 0.7 });
    haptic("heavy");
  };

  const offer = chosen === null ? undefined : mercato.offers[chosen];
  const card = offer && catalog.byId.get(offer.cardId);
  // The first offer was drawn for the weakest place: said so only while it still strengthens the eleven.
  const first = catalog.byId.get(mercato.offers[0]?.cardId ?? "");
  const renfort = first && offerState(save, mercato.offers[0]!) === "libre" ? reinforces(save.squads.foot, first, catalog) : null;

  return (
    <div className="mercato" data-arrived={entered || undefined}>
      <header className="mercato-head">
        <h2 className="display"><span className="tick" aria-hidden="true" />Transferts du jour</h2>
        <p className="mercato-left">
          <span className="label">Clôture dans</span>
          <span className="display num">{clock(msUntilDayAfter(mercato.day, now))}</span>
        </p>
      </header>
      <ul className="mercato-list">
        {mercato.offers.map((o, i) => {
          const player = catalog.byId.get(o.cardId);
          if (!player) return null;
          return (
            <Offer
              key={o.cardId} card={player} offer={o} order={i} state={offerState(save, o)}
              note={i === 0 && renfort ? `Renfort ${renfort}` : null} onPress={() => look(i)}
            />
          );
        })}
      </ul>
      {card && offer && (
        <Sheet open={open} onClose={() => setOpen(false)} title={card.short} silentClose={signed}>
          <div className="signing">
            <div className="signing-card">
              <CardView card={card} size="m" />
            </div>
            <div className="signing-deal">
              <p className="signing-place">{placeOf(card, save.squads.foot, catalog)}</p>
              <p className="signing-wallet">
                <span className="label">Ta caisse</span>
                <Coins value={save.coins} />
              </p>
            </div>
          </div>
          <Signing offer={offer} state={offerState(save, offer)} coins={save.coins} onSign={sign} />
        </Sheet>
      )}
    </div>
  );
}

const POS_NAMES: Record<FootPos, string> = {
  G: "gardien", DD: "latéral droit", DC: "défenseur central", DG: "latéral gauche", MDC: "milieu défensif",
  MC: "milieu central", MOC: "meneur de jeu", AD: "ailier droit", AG: "ailier gauche", BU: "avant-centre",
};

/** Where he would stand: ahead of the weakest man at his position, or behind him. */
function placeOf(card: Card, squad: Squad, catalog: Catalog): string {
  const holders = FORMATIONS[squad.formation].flatMap((slot, i) =>
    slot.pos === card.pos ? [catalog.byId.get(squad.xi[i] ?? "")] : []);
  if (holders.length === 0) return `Ta tactique n’aligne pas de ${POS_NAMES[card.pos]}.`;
  const weakest = holders.reduce((a, b) => ((b?.note ?? 0) < (a?.note ?? 0) ? b : a));
  if (!weakest) return `Personne au poste de ${POS_NAMES[card.pos]}.`;
  if (weakest.id === card.id) return `Titulaire au poste de ${POS_NAMES[card.pos]}.`;
  return card.note > weakest.note
    ? `Mieux noté que ${weakest.short} (${weakest.note}), ton ${POS_NAMES[card.pos]}.`
    : `${weakest.short} (${weakest.note}) garde sa place de ${POS_NAMES[card.pos]}.`;
}

interface OfferProps {
  card: Card;
  offer: MercatoOffer;
  state: ReturnType<typeof offerState>;
  order: number;
  note: string | null;
  onPress: () => void;
}

const STAMPS = { recrute: "Recruté", au_club: "Au club", reserve: "Réservé" } as const;

function Offer({ card, offer, state, order, note, onPress }: OfferProps) {
  const pressed = usePressed();
  return (
    <li className="offer" style={{ "--order": order } as CSSProperties} data-taken={state !== "libre" || undefined}>
      <span className="offer-note display">{note}</span>
      <button
        type="button" className="offer-button" onClick={onPress} {...pressed}
        aria-label={`${card.name}, ${card.pos}, note ${card.note}, ${state === "libre" ? `${offer.price} pièces` : STAMPS[state]}`}
      >
        <span className="offer-card" aria-hidden="true">
          <CardView card={card} size="s" />
          {state !== "libre" && <span className="offer-stamp display">{STAMPS[state]}</span>}
        </span>
        <span className="offer-price display num" aria-hidden="true">
          {state === "libre" ? (
            <>
              {figures.format(offer.price)}
              <CoinGlyph />
            </>
          ) : "—"}
        </span>
      </button>
    </li>
  );
}

function Signing({ offer, state, coins, onSign }: { offer: MercatoOffer; state: OfferProps["state"]; coins: number; onSign: () => void }) {
  const [short, setShort] = useState(false);
  if (state !== "libre") return <p className="signing-done display">{STAMPS[state]}</p>;
  const missing = offer.price - coins;
  return (
    <Button kind="primary" size="l" sfx="coin" className="signing-go" disabled={missing > 0} onPress={onSign} onRefused={() => setShort(true)}>
      {missing > 0 && short ? (
        `Il manque ${figures.format(missing)} pièces`
      ) : (
        <span className="signing-price">
          Recruter
          <Coins value={offer.price} />
        </span>
      )}
    </Button>
  );
}
