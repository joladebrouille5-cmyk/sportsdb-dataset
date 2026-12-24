/** The ten divisions, the title at the top, where the club stands: what a season is played for. */
export function Ladder({ division }: { division: number }) {
  return (
    <ol className="ladder" aria-label={`Ton club est en Division ${division}`}>
      {Array.from({ length: 10 }, (_, i) => i + 1).map((d) => (
        <li key={d} data-here={d === division || undefined} style={{ animationDelay: `${(10 - d) * 45 + 200}ms` }}>
          <b className="display">{d}</b>
          <span className="display">{d === division ? "Ton club" : d === 1 ? "Le titre" : ""}</span>
        </li>
      ))}
    </ol>
  );
}
