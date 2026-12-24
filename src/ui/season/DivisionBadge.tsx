import "./division.css";

/** The badge of a division: a pennant-headed plate struck with its number. The same for every sport. */
export function DivisionBadge({ division, size = 52 }: { division: number; size?: number }) {
  return (
    <span className="division-badge" style={{ width: size, height: size * 1.12, fontSize: size * (division > 9 ? 0.56 : 0.68) }} aria-hidden="true">
      <b className="display">{division}</b>
    </span>
  );
}
