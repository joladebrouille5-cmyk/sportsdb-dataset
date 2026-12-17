import { useGame } from "../../core/store";
import "./components.css";

/**
 * A club's crest, `size` px square, from the catalog. The files are 160 px: at most 100 px on a screen of
 * density 2, so they are never shown above 1.25 times their size (spec 9.4).
 */
export function ClubBadge({ id, size }: { id: string; size: number }) {
  const club = useGame((s) => s.catalog?.clubs[id]);
  if (!club) return <span className="badge badge--none" style={{ width: size, height: size }} aria-hidden="true" />;
  return (
    <img
      className="badge"
      src={club.badge}
      alt={club.name}
      width={size}
      height={size}
      decoding="async"
      draggable={false}
    />
  );
}
