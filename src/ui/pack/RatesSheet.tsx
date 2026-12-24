import type { PackDef } from "../../economy/packs";
import { packContents, packRates, packWarranty } from "../../economy/shelf";
import { RARITY_NAMES } from "../../data/catalog";
import { Sheet } from "../components/Sheet";

const MATERIALS = ["mat-bronze", "mat-silver", "mat-gold", "mat-obsidian"] as const;

/** What a pack may hold: the chance of each card, then what is certain. `def` stays while the sheet closes. */
export function RatesSheet({ def, pity, open, onClose }: { def: PackDef; pity: number; open: boolean; onClose: () => void }) {
  const warranty = packWarranty(def, pity);
  return (
    <Sheet open={open} onClose={onClose} title={def.name}>
      <p className="rates-lead">{packContents(def)}. Chance de chaque carte :</p>
      <dl className="rates">
        {packRates(def).map(({ rarity, chance }) => (
          <div key={rarity} className="rates-row">
            <dt>
              <span className={`rates-swatch ${MATERIALS[rarity]}`} aria-hidden="true" />
              {RARITY_NAMES[rarity]}
            </dt>
            <dd className="num">{chance}</dd>
          </div>
        ))}
      </dl>
      {warranty.map((line) => (
        <p key={line} className="rates-sure">
          <span className="tick" aria-hidden="true" />
          {line}
        </p>
      ))}
    </Sheet>
  );
}
