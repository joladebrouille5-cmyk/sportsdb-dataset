import { useGame } from "../../core/store";
import "./components.css";

/*
 * The 4:3 flags of flag-icons, one file each, fetched only when shown (no-inline keeps them out of the script).
 * Keys look like "../../../node_modules/flag-icons/flags/4x3/fr.svg".
 */
const FILES = import.meta.glob<string>("../../../node_modules/flag-icons/flags/4x3/*.svg", {
  query: "?url&no-inline",
  import: "default",
  eager: true,
});
const URLS = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]));

/** The drawing of a nation's flag, or undefined for a code without one. */
export const flagUrl = (iso: string): string | undefined => URLS.get(iso);

/** A nation's flag, `size` px high, named in French for screen readers. `iso` is a catalog nation code ("fr", "gb-eng"). */
export function Flag({ iso, size }: { iso: string; size: number }) {
  const name = useGame((s) => s.catalog?.nations[iso]);
  const url = flagUrl(iso);
  const width = Math.round((size * 4) / 3);
  if (!url) return <span className="flag flag--none" style={{ width, height: size }} aria-hidden="true" />;
  return (
    <span className="flag" style={{ width, height: size }}>
      <img src={url} alt={name ?? iso.toUpperCase()} width={width} height={size} draggable={false} />
    </span>
  );
}
