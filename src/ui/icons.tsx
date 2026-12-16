import type { Sport } from "../game/types";

export function SportIcon({ sport, className }: { sport: Sport; className?: string }) {
  const p = { className, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (sport) {
    case "foot":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 7.2l3.6 2.6-1.4 4.2H9.8L8.4 9.8z" fill="currentColor" />
          <path d="M12 7.2V2.6M15.6 9.8l4.3-1.4M14.2 14l2.7 3.8M9.8 14l-2.7 3.8M8.4 9.8L4.1 8.4" />
        </svg>
      );
    case "basket":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M2.5 12h19M12 2.5v19M5.2 5.2c3 2.6 3 11 0 13.6M18.8 5.2c-3 2.6-3 11 0 13.6" />
        </svg>
      );
    case "mma":
      return (
        <svg {...p}>
          <path d="M7 10V7.5A3.5 3.5 0 0 1 10.5 4h4A3.5 3.5 0 0 1 18 7.5V13a5 5 0 0 1-5 5h-1.5A4.5 4.5 0 0 1 7 13.5z" />
          <path d="M7 11.5H5.6A1.6 1.6 0 0 0 4 13.1v.4A2.5 2.5 0 0 0 6.5 16H7M10 8.5h5M9 18v2.5h6.5V18" />
        </svg>
      );
    case "catch":
      return (
        <svg {...p}>
          <path d="M2.5 9.5h3l1.5-1.5h10l1.5 1.5h3v5h-3L17 16H7l-1.5-1.5h-3z" />
          <circle cx="12" cy="12" r="2.8" fill="currentColor" />
        </svg>
      );
  }
}

export function Crest() {
  return (
    <svg viewBox="0 0 64 72" className="crest">
      <defs>
        <linearGradient id="crestG" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#21345e" />
          <stop offset="1" stopColor="#0e1a36" />
        </linearGradient>
      </defs>
      <path d="M32 2l28 9v22c0 18-12 30-28 37C16 63 4 51 4 33V11z" fill="url(#crestG)" stroke="var(--crest-edge,#c9d2e3)" strokeWidth="3" />
      <path d="M12 46h40l-4 8H16z" fill="#c8102e" />
      <circle cx="32" cy="22" r="9" fill="#fff" />
      <path d="M32 16.5l4 2.9-1.5 4.6h-5l-1.5-4.6z" fill="#0e1a36" />
      <text x="32" y="40" textAnchor="middle" fontSize="7.6" fontWeight="900" fill="#fff" fontFamily="Inter, Arial, sans-serif" textLength="44" lengthAdjust="spacingAndGlyphs">MULTI-SPORTS</text>
      <text x="32" y="52" textAnchor="middle" fontSize="8" fontWeight="900" fill="#fff" fontFamily="Inter, Arial, sans-serif">LEAGUE</text>
    </svg>
  );
}
