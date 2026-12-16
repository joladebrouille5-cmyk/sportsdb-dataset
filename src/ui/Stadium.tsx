/** Camera flashes in the stands: [left %, top %, delay s], fixed so the crowd looks the same on every visit. */
const FLASHES: [number, number, number][] = [
  [8, 9, 0.4], [22, 5, 2.9], [37, 11, 1.6], [51, 4, 4.2], [64, 10, 0.9], [79, 6, 3.4], [91, 12, 2.1],
  [15, 15, 5.1], [44, 16, 3.8], [71, 15, 5.7], [30, 7, 6.3], [86, 3, 1.2],
];

export function Stadium() {
  return (
    <div className="stadium" aria-hidden>
      <div className="pitch" />
      <div className="beam b1" />
      <div className="beam b2" />
      <div className="beam b3" />
      <div className="lights">
        <i /> <i /> <i /> <i />
      </div>
      <div className="flashes">
        {FLASHES.map(([x, y, d], i) => (
          <i key={i} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s` }} />
        ))}
      </div>
      <div className="haze" />
    </div>
  );
}
