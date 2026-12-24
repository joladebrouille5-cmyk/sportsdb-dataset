import type { CSSProperties, ReactNode } from "react";
import type { Crest } from "../../club/crest";
import type { Card } from "../../data/catalog";
import { CrestView } from "../components/CrestView";
import { MiniCard } from "../components/MiniCard";
import type { SideColours } from "../match/colours";
import type { Ground } from "../match/grounds";
import "./next-match.css";

export interface NextMatchProps {
  /** Its round, and whether the player's club receives. */
  round: number;
  home: boolean;
  rival: { name: string; crest: Crest; note: number; star: Card | null };
  colours: SideColours;
  ground: Ground;
  /** The gold button under the picture. */
  children: ReactNode;
}

/** The match to come: the rival in its colours over the ground where it is played, its crest, its rating and its star. */
export function NextMatch({ round, home, rival, colours, ground, children }: NextMatchProps) {
  const style = { "--club": colours.main, "--club-ink": colours.ink, "--club-trim": colours.trim } as CSSProperties;
  return (
    <section className="next" style={style} aria-label={`Journée ${round} : ${rival.name}`}>
      <div className="next-picture">
        <div className="next-ground" data-flip={ground.flip || undefined} data-bleed="" aria-hidden="true">
          <img src={ground.src} alt="" draggable={false} />
        </div>
        <div className="next-slab" data-bleed="" aria-hidden="true">
          <i />
        </div>
        <div className="next-crest">
          <CrestView crest={rival.crest} size={76} />
        </div>
        <div className="next-words">
          <p className="next-where label">{home ? "À domicile" : "À l’extérieur"}</p>
          <h2 className="next-name display" data-long={rival.name.length > 15 || undefined}>{rival.name}</h2>
          <p className="next-note">
            <span className="label">Note</span>
            <b className="display note-gold">{rival.note}</b>
          </p>
        </div>
        {rival.star && (
          <div className="next-star">
            <div className="next-card">
              <MiniCard card={rival.star} />
            </div>
          </div>
        )}
      </div>
      <div className="next-play">{children}</div>
    </section>
  );
}
