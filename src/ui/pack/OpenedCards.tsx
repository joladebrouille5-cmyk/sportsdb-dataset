import { memo } from "react";
import type { OpeningPlan } from "../../economy/opening";
import { CardView } from "../components/CardView";
import { CoinGlyph } from "../components/Coins";
import { MiniCard } from "../components/MiniCard";
import { packArt } from "../components/PackView";
import { CARD_RATIO, MINI_RATIO, type OpeningLayout } from "./layout";

const coins = new Intl.NumberFormat("fr-FR");

/** The same silver edge on every back: it says nothing of what is on the other side. */
function CardBack() {
  return (
    <div className="op-side" data-side="back" aria-hidden="true">
      <div className="card card--m" data-rarity={1}>
        <div className="card-face">
          <img className="op-back" src={packArt("back")} alt="" draggable={false} />
          <span className="card-frame" />
        </div>
      </div>
    </div>
  );
}

/**
 * The cards of the pack, which the timeline (timeline.ts) moves. Each one is there at the size of its place in the
 * summary, with its tag; those that come out of the pouch are there large as well, for the time they are looked at. An
 * Or or an Élite has its two sides: it comes with its back turned.
 */
export const OpenedCards = memo(function OpenedCards({ plan, layout }: { plan: OpeningPlan; layout: OpeningLayout }) {
  return (
    <>
      {plan.out.map((i) => {
        const { card } = plan.cards[i]!;
        const width = layout.showWidth;
        return (
          <div key={card.id} className="op-show" data-op="show" data-card={i} aria-hidden="true" style={{ width, height: width * CARD_RATIO }}>
            {card.rarity >= 2 && <CardBack />}
            <div className="op-side" data-side="front">
              <CardView card={card} size="l" />
            </div>
          </div>
        );
      })}
      {plan.cards.map(({ card, sale }, i) => {
        const hero = layout.hero && i === 0;
        const short = !hero && layout.mini;
        const width = hero ? layout.heroWidth : layout.cardWidth;
        const height = width * (short ? MINI_RATIO : CARD_RATIO);
        return (
          <div key={card.id} className="op-card" data-op="card" data-hero={hero || undefined} style={{ width, height }}>
            {hero && <CardBack />}
            <div className="op-side" data-side="front">
              {short ? <MiniCard card={card} /> : <CardView card={card} size={hero ? "l" : "m"} tilt={hero} />}
            </div>
            <p className="op-tag" data-side="tag" data-kind={sale === null ? "new" : "sale"}>
              {sale === null ? (
                "Nouveau"
              ) : (
                <>
                  <span className="sr-only">Déjà au club, vendu </span>+{coins.format(sale)}
                  <CoinGlyph />
                  <span className="sr-only"> pièces</span>
                </>
              )}
            </p>
          </div>
        );
      })}
    </>
  );
});
