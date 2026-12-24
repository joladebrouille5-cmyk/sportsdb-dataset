import { useEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "../../fx/motion";
import "./components.css";

/** Largest enlargement of a photo on screen, in device pixels (spec 9.4). */
const MAX_SCALE = 1.25;
/** The travelling pushes in by this much at its closest: the size limit leaves room for it. */
const PUSH_IN = 1.04;
/** The catalog's stadium photos are 1 280 × 720; replaced by the real size once the photo has loaded. */
const CATALOG_SIZE = { w: 1280, h: 720 };

/** Milliseconds between two camera flashes, at least and at most. */
const FLASH_EVERY: readonly [number, number] = [1600, 5200];

export interface BackdropProps {
  src: string;
  children?: ReactNode;
  /** The camera holds still: only the flashes live. */
  still?: boolean;
  flashEvery?: readonly [number, number];
}

/**
 * The scene behind a screen: a stadium photo from `catalog.backdrops` across the top of the screen, graded like a
 * film (desaturated, blacks crushed, an ink cast, a slight depth blur, fixed grain) and fading into the ink.
 * At rest the camera travels slowly and flashes go off in the stands; with reduced motion it is a still.
 *
 * The photo band covers at most 55 % of the height, and less when that would enlarge the photo more than 1.25
 * times on this screen's pixels; the blur hides the softness that is left. The photo also spans at least 108 % of
 * the band's width, which only sets its size in a short, wide frame (the Kit's): on a phone screen the height does.
 * `children` is the screen on top.
 */
export function Backdrop({ src, children, still = false, flashEvery = FLASH_EVERY }: BackdropProps) {
  const reduce = useReducedMotion();
  const [size, setSize] = useState(CATALOG_SIZE);
  const [loaded, setLoaded] = useState<string | null>(null);
  // Rounded down to the pixel: at the end of the push-in the photo stays just under the limit, not on it.
  const bandMax = Math.floor((size.h * MAX_SCALE) / (window.devicePixelRatio || 1) / PUSH_IN);

  return (
    <div className="backdrop">
      {/* The photo is wider than the band and travels: the band hides its edges on purpose (data-bleed). */}
      <div className="backdrop-band" data-bleed="" style={{ maxHeight: `${bandMax}px` }} aria-hidden="true">
        <div className="backdrop-travel" data-still={still || undefined} style={{ aspectRatio: `${size.w} / ${size.h}` }}>
          {/* A new photo fades in from the ink once it has loaded. */}
          <img
            key={src}
            className="backdrop-photo"
            src={src}
            alt=""
            data-loaded={loaded === src || undefined}
            onLoad={(e) => {
              const img = e.currentTarget;
              setSize({ w: img.naturalWidth, h: img.naturalHeight });
              setLoaded(src);
            }}
            draggable={false}
          />
          {!reduce && <Flashes every={flashEvery} />}
        </div>
        <div className="backdrop-grain" />
      </div>
      <div className="backdrop-content">{children}</div>
    </div>
  );
}

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

const FLASH: Keyframe[] = [
  { opacity: 0, transform: "scale(0.5)" },
  { opacity: 1, transform: "scale(1)", offset: 0.12 },
  { opacity: 0, transform: "scale(1.15)" },
];

/**
 * Camera flashes in the stands: one every few seconds, at random seats of the upper half of
 * the photo, sometimes after a pre-flash, sometimes two or three phones at once. Drawn on the photo, so they travel
 * with it.
 */
function Flashes({ every: [min, max] }: { every: readonly [number, number] }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout>;
    const flash = (x: number, y: number, delay: number, strength: number) => {
      const dot = document.createElement("i");
      dot.className = "backdrop-flash";
      dot.style.left = `${x}%`;
      dot.style.top = `${y}%`;
      dot.style.setProperty("--strength", String(strength));
      el.appendChild(dot);
      dot.animate(FLASH, { duration: 260, delay, easing: "ease-out" }).onfinish = () => dot.remove();
    };
    const next = () => {
      timer = setTimeout(() => {
        // Only while the screen is seen: the timer keeps going in the background, the flashes do not.
        if (!document.hidden) {
          const x = rand(18, 82);
          const y = rand(8, 46);
          const roll = Math.random();
          if (roll < 0.25) {
            // The pre-flash of a camera, then the flash itself.
            flash(x, y, 0, 0.45);
            flash(x, y, rand(90, 140), 1);
          } else if (roll < 0.37) {
            for (let i = 0; i < 3; i++) flash(rand(18, 82), rand(8, 46), rand(0, 380), rand(0.6, 1));
          } else {
            flash(x, y, 0, rand(0.65, 1));
          }
        }
        next();
      }, rand(min, max));
    };
    next();
    return () => {
      clearTimeout(timer);
      el.replaceChildren();
    };
  }, [min, max]);
  return <div ref={host} className="backdrop-flashes" />;
}
