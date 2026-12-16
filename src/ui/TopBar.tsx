import { useApp } from "./store";

export function TopBar({ title, back = true }: { title?: string; back?: boolean }) {
  const { save, go, cat } = useApp();
  const owned = Object.keys(save.owned).length;
  return (
    <header className="topbar-app">
      {back ? (
        <button className="ghost" onClick={() => go("home")}>
          ‹ Accueil
        </button>
      ) : (
        <div className="logo">MULTI-SPORT <b>TCG</b></div>
      )}
      {title && <h1>{title}</h1>}
      <div className="wallet">
        <span title="Pièces">🪙 {save.coins}</span>
        <span title="Poussière">✨ {save.dust}</span>
        <span title="Collection" className="hide-sm">
          📚 {owned}/{cat.cards.length}
        </span>
      </div>
    </header>
  );
}
