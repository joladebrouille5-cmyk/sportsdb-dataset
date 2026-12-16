import { useId } from "react";
import type { Sport } from "../game/types";

/** An id for the gradients of one SVG: unique per instance, so a hidden copy can never break the others. */
const useUid = () => useId().replace(/:/g, "");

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
  const gid = `crestG${useUid()}`;
  return (
    <svg viewBox="0 0 64 72" className="crest">
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#21345e" />
          <stop offset="1" stopColor="#0e1a36" />
        </linearGradient>
      </defs>
      <path d="M32 2l28 9v22c0 18-12 30-28 37C16 63 4 51 4 33V11z" fill={`url(#${gid})`} stroke="var(--crest-edge,#c9d2e3)" strokeWidth="3" />
      <path d="M12 46h40l-4 8H16z" fill="#c8102e" />
      <circle cx="32" cy="22" r="9" fill="#fff" />
      <path d="M32 16.5l4 2.9-1.5 4.6h-5l-1.5-4.6z" fill="#0e1a36" />
      <text x="32" y="40" textAnchor="middle" fontSize="7.6" fontWeight="900" fill="#fff" fontFamily="Big Shoulders Display, Arial Narrow, sans-serif" textLength="44" lengthAdjust="spacingAndGlyphs">MULTI-SPORTS</text>
      <text x="32" y="52" textAnchor="middle" fontSize="8" fontWeight="900" fill="#fff" fontFamily="Big Shoulders Display, Arial Narrow, sans-serif">LEAGUE</text>
    </svg>
  );
}

type IconName = "coin" | "dust" | "pack" | "deck" | "cards" | "play" | "shop" | "back" | "trophy" | "bolt" | "spark" | "lock" | "check" | "target" | "whistle" | "bracket";
export function Icon({ name, className = "icon" }: { name: IconName; className?: string }) {
  const gid = `coinG${useUid()}`;
  const p = { className, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "coin":
      return (
        <svg {...p} viewBox="0 0 24 24">
          <defs>
            <radialGradient id={gid} cx="35%" cy="30%" r="75%">
              <stop offset="0" stopColor="#fff4c2" />
              <stop offset=".5" stopColor="#f1c24a" />
              <stop offset="1" stopColor="#a8740f" />
            </radialGradient>
          </defs>
          <circle cx="12" cy="12" r="9.5" fill={`url(#${gid})`} stroke="#7a5208" strokeWidth="1.2" />
          <circle cx="12" cy="12" r="6.5" stroke="#8a5f0c" strokeWidth="1.1" />
          <path d="M12 8.3l1.1 2.3 2.5.3-1.8 1.7.5 2.5L12 13.9l-2.3 1.2.5-2.5-1.8-1.7 2.5-.3z" fill="#8a5f0c" stroke="none" />
        </svg>
      );
    case "dust":
      return (
        <svg {...p}>
          <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" fill="#c9b6ff" stroke="#8a6cff" strokeWidth="1.1" />
          <path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="#9ee8ff" stroke="none" />
          <circle cx="5" cy="18" r="1.3" fill="#ffd6f5" stroke="none" />
        </svg>
      );
    case "pack":
      return (
        <svg {...p}>
          <path d="M6 3h12l1 3v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6z" />
          <path d="M5 6h14M9.5 11.5L12 9l2.5 2.5L12 17z" />
        </svg>
      );
    case "deck":
      return (
        <svg {...p}>
          <path d="M12 2.8l7.5 2.6v6.2c0 4.6-3.1 8-7.5 9.6-4.4-1.6-7.5-5-7.5-9.6V5.4z" />
          <path d="M9 12l2.2 2.2L15.5 10" />
        </svg>
      );
    case "cards":
      return (
        <svg {...p}>
          <rect x="7.5" y="3" width="11" height="15" rx="1.8" transform="rotate(8 13 10.5)" />
          <rect x="4" y="5" width="11" height="15" rx="1.8" />
          <path d="M7.5 15.5h4" />
        </svg>
      );
    case "play":
      return (
        <svg {...p}>
          <path d="M4 20L14.5 9.5M14 4h6v6l-5.5 5.5M4 4l5 5M20 20l-5-5M3.5 16.5l4 4M16.5 3.5l4 4" />
        </svg>
      );
    case "shop":
      return (
        <svg {...p}>
          <path d="M4 9h16l-1.2 10.2a1.5 1.5 0 0 1-1.5 1.3H6.7a1.5 1.5 0 0 1-1.5-1.3z" />
          <path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2" />
        </svg>
      );
    case "back":
      return (
        <svg {...p}>
          <path d="M15 5l-7 7 7 7" />
        </svg>
      );
    case "trophy":
      return (
        <svg {...p}>
          <path d="M8 3h8v6a4 4 0 0 1-8 0zM8 5H4.5v1.5A3.5 3.5 0 0 0 8 10M16 5h3.5v1.5A3.5 3.5 0 0 1 16 10M12 13v4M8.5 21h7M9.5 17h5v4h-5z" />
        </svg>
      );
    case "bolt":
      return (
        <svg {...p}>
          <path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "spark":
      return (
        <svg {...p}>
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6" />
        </svg>
      );
    case "lock":
      return (
        <svg {...p}>
          <rect x="5" y="10.5" width="14" height="10" rx="2" />
          <path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7M12 14.5v2.5" />
        </svg>
      );
    case "check":
      return (
        <svg {...p} strokeWidth={2.6}>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      );
    case "target":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="1" fill="currentColor" />
        </svg>
      );
    case "whistle":
      return (
        <svg {...p}>
          <path d="M3 10.5h10.5a5 5 0 1 1-4.6 7H6.5A3.5 3.5 0 0 1 3 14z" />
          <path d="M13.5 10.5V7h-4M17.5 5l2-2M20 8.5h2" />
          <circle cx="13.5" cy="15.5" r="1.4" />
        </svg>
      );
    case "bracket":
      return (
        <svg {...p}>
          <path d="M3 5h5v6H3M3 13h5v6H3M8 8h4v8H8M12 12h5M17 9h4v6h-4z" />
        </svg>
      );
  }
}
