import { forwardRef } from "react";
import { PACKS, type PackId } from "../../economy/packs";
import { Coins } from "../components/Coins";
import { PackView } from "../components/PackView";

/** What the season pays: the coins and the counter they go to, and the pack, which waits in the store. */
export const Rewards = forwardRef<HTMLDivElement, { coins: number; pack: PackId | null; balance: number }>(
  function Rewards({ coins, pack, balance }, counter) {
    return (
      <div className="end-rewards">
        <b className="end-gain display">+{coins.toLocaleString("fr-FR")}</b>
        {pack && (
          <div className="end-pack">
            <div className="end-pack-art"><PackView pack={pack} /></div>
            <p>
              <b className="display">{PACKS[pack].name}</b>
              <small>À ouvrir à la boutique</small>
            </p>
          </div>
        )}
        <div ref={counter} className="end-balance"><Coins value={balance} /></div>
      </div>
    );
  },
);
