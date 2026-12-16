import { useApp } from "./store";
import { Crest, Icon } from "./icons";
import { Count } from "./motion";
import { dismissTop } from "./a11y";

export function TopBar({ title, back = true }: { title?: string; back?: boolean }) {
  const { save, go, cat } = useApp();
  const owned = Object.keys(save.owned).length;
  return (
    <header className="topbar-app">
      {back ? (
        <button className="iconbtn" onClick={() => dismissTop() || go("home")} aria-label="Accueil">
          <Icon name="back" />
        </button>
      ) : (
        <div className="logo">
          <Crest />
          <span>
            MULTI-SPORT <b>TCG</b>
          </span>
        </div>
      )}
      {title && <h1>{title}</h1>}
      <div className="wallet">
        <span className="chip-stat" title="Pièces">
          <Icon name="coin" /> <Count value={save.coins} ms={700} />
        </span>
        <span className="chip-stat" title="Poussière">
          <Icon name="dust" /> <Count value={save.dust} ms={700} />
        </span>
        <span className="chip-stat hide-sm" title="Collection">
          <Icon name="cards" /> {owned}/{cat.cards.length}
        </span>
      </div>
    </header>
  );
}
