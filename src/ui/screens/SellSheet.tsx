import type { Card } from "../../data/catalog";
import { quickSellValue } from "../../economy/wallet";
import { Button } from "../components/Button";
import { CardView } from "../components/CardView";
import { CoinGlyph } from "../components/Coins";
import { Sheet } from "../components/Sheet";

const number = new Intl.NumberFormat("fr-FR");

/** Asks before a card is sold: the card, what it brings in, and the two answers. */
export function SellSheet({ card, open, sold, onSell, onClose }: {
  card: Card;
  open: boolean;
  /** The sheet closes on the sale: its button has been heard already. */
  sold: boolean;
  onSell: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Vendre la carte" silentClose={sold}>
      <div className="sell">
        <div className="sell-card">
          <CardView card={card} size="m" />
        </div>
        <div className="sell-deal">
          <p className="sell-price display">
            +{number.format(quickSellValue(card))}
            <CoinGlyph />
            <span className="sr-only"> pièces</span>
          </p>
          <p className="sell-note">Elle quitte ton club. Tu pourras la retrouver dans un pack.</p>
        </div>
      </div>
      <div className="sell-answers">
        <Button kind="primary" size="l" sfx="coin" onPress={onSell}>
          Vendre
        </Button>
        <Button kind="quiet" onPress={onClose}>
          Garder
        </Button>
      </div>
    </Sheet>
  );
}
