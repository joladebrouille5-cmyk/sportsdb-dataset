import type { Card } from "../game/types";
import { DUO, RIVAL, linksOf } from "../game/links";
import { useApp } from "./store";

/** Real duos and rivalries of a card, with who you own: "Duo avec Makhachev, +3 chacun sur le même terrain". */
export function Links({ c }: { c: Card }) {
  const { save } = useApp();
  const links = linksOf(c.id);
  if (!links.length) return null;
  return (
    <ul className="links">
      {links.map(({ link, other }) => {
        const name = link.a === other ? link.names[0] : link.names[1];
        const have = !!save.owned[other];
        return (
          <li key={`${link.kind}-${other}`} className={`lk-${link.kind}`}>
            <b>
              {link.kind === "duo" ? "Duo" : "Rivalité"} avec {name}
            </b>
            <span>
              {link.kind === "duo"
                ? `+${DUO} chacun s'ils jouent sur le même terrain.`
                : `+${RIVAL} à celui qui répond sur le terrain où l'autre est déjà.`}{" "}
              {link.why}.
            </span>
            <small className={have ? "have" : ""}>{have ? "Dans ta collection" : "Pas encore dans ta collection"}</small>
          </li>
        );
      })}
    </ul>
  );
}
