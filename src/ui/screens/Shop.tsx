import { useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { buyPack } from "../../game/economy";
import { PACK_NAMES, PACK_PRICE, SPORT_NAMES } from "../../game/constants";
import type { PackKind, Sport } from "../../game/types";
import { PackArt } from "./PackArt";
import { Icon } from "../icons";
import { plural } from "../labels";

const DESC: Record<PackKind, string> = {
  standard: "5 cartes, dont au moins 1 Peu commun.",
  sport: "5 cartes du sport choisi, dont au moins 1 Peu commun.",
  elite: "5 cartes, dont au moins 1 Rare. Épiques et Mythiques 3 fois plus fréquentes.",
};

export function Shop() {
  const { save, setSave, go } = useApp();
  const [sport, setSport] = useState<Sport>("foot");
  const [msg, setMsg] = useState("");
  const buy = (k: PackKind) => {
    const s = buyPack(save, k, k === "sport" ? sport : undefined);
    if (!s) return setMsg("Pas assez de pièces. Gagne des duels !");
    setSave(s);
    setMsg(`${PACK_NAMES[k]} acheté !`);
  };
  return (
    <>
      <TopBar title="Boutique" />
      <main className="shop">
        {(["standard", "sport", "elite"] as PackKind[]).map((k) => (
          <div key={k} className={`shop-item panel ${k}`}>
            <PackArt kind={k} sport={k === "sport" ? sport : undefined} />
            <div className="shop-info">
              <h2>{PACK_NAMES[k]}</h2>
              <p>{DESC[k]}</p>
              {k === "sport" && (
                <div className="chips">
                  {(Object.keys(SPORT_NAMES) as Sport[]).map((s) => (
                    <button key={s} className={`chip sc-${s} ${s === sport ? "on" : ""}`} onClick={() => setSport(s)}>
                      {SPORT_NAMES[s]}
                    </button>
                  ))}
                </div>
              )}
              {save.coins >= PACK_PRICE[k] ? (
                <button className="primary" onClick={() => buy(k)}>
                  <Icon name="coin" /> {PACK_PRICE[k]}
                </button>
              ) : (
                <button className="short" aria-disabled="true" onClick={() => setMsg("Gagne des matchs pour gagner des pièces !")}>
                  <Icon name="coin" /> Il te manque {plural(PACK_PRICE[k] - save.coins, "pièce", "pièces")}
                </button>
              )}
            </div>
          </div>
        ))}
        {msg && <p className="toast">{msg}</p>}
        {save.unopened.length > 0 && (
          <button className="big glow" onClick={() => go("open")}>
            <Icon name="pack" /> Ouvrir mes packs ({plural(save.unopened.length, "pack", "packs")})
          </button>
        )}
        <p className="hint">Taux par carte : Commun 70 %, Peu commun 20 %, Rare 7,5 %, Épique 2 %, Mythique 0,5 %. Une Épique est garantie au 20ᵉ pack sans, une Mythique au 100ᵉ.</p>
      </main>
    </>
  );
}
