import type { CSSProperties, ReactNode } from "react";
import { useNaturalLimit } from "../screens/naturalLimit";
import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";
import { usePressed } from "../components/Button";
import { CrestView } from "../components/CrestView";
import type { SideColours } from "./colours";
import type { Matchday } from "./matchday";
import "./poster.css";

/** The colours of the two clubs, for the stylesheets of a screen: to spread on what holds a `Poster`. */
export const posterColours = ([home, away]: [SideColours, SideColours]) =>
  ({
    "--home": home.main, "--home-ink": home.ink, "--home-trim": home.trim,
    "--away": away.main, "--away-ink": away.ink, "--away-trim": away.trim,
  }) as CSSProperties;

/**
 * The head of the screens before and after a match, for any sport: the two clubs in their colours, home on the left, the
 * stadium between them, and a plate for what the screen has to say. In a box of class `has-poster`.
 */
export function Poster({ day, onBack, children }: { day: Matchday; onBack?: () => void; children: ReactNode }) {
  const { setup, ground } = day;
  const limit = useNaturalLimit();
  return (
    <>
      <div className="poster-ground" data-flip={ground.flip || undefined} data-bleed="" style={limit.style} aria-hidden="true">
        <img src={ground.src} alt="" draggable={false} onLoad={limit.onLoad} />
      </div>
      <i className="poster-slab" data-side="0" aria-hidden="true" />
      <i className="poster-slab" data-side="1" aria-hidden="true" />
      <header className="poster-head">
        {[setup.home, setup.away].map((team, i) => (
          <div key={i} className="poster-club" data-side={i} aria-hidden="true">
            <CrestView crest={team.crest!} size={108} />
            <b className="display">{team.name}</b>
          </div>
        ))}
        <p className="poster-plate">{children}</p>
        {onBack && <Back onPress={onBack} />}
      </header>
    </>
  );
}

function Back({ onPress }: { onPress(): void }) {
  const pressed = usePressed();
  const back = () => {
    sound.play("back");
    haptic("selection");
    onPress();
  };
  return (
    <button type="button" className="poster-back" aria-label="Retour" onClick={back} {...pressed}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M14.5 4.5 7 12l7.5 7.5" /></svg>
    </button>
  );
}
