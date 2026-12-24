import { motion, useAnimationControls } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import {
  cleanClubName, CLUB_SUGGESTIONS, contrast, CREST_COLOR_NAMES, CREST_COLORS, CREST_PATTERNS, CREST_SHAPES,
  MONO_CONTRAST, monogram, paint, randomCrest, shortName, validateClubName, type Crest, type CrestPattern,
  type CrestShape,
} from "../../club/crest";
import { firstScreen, withWelcome } from "../../club/firstSteps";
import { makeRng } from "../../core/rng";
import { useGame } from "../../core/store";
import type { Catalog } from "../../data/catalog";
import { haptic } from "../../fx/haptics";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { useBurst } from "../../fx/Particles";
import { sound } from "../../fx/sound";
import { Backdrop } from "../components/Backdrop";
import { Button, usePressed } from "../components/Button";
import { CrestSheen, crestOutline, CrestView } from "../components/CrestView";
import { TopBar } from "../components/TopBar";
import "./onboarding.css";

/** From the press on « Fonder le club » to the impact of the stamp, and from there to the first pack, in milliseconds. */
const IMPACT_MS = 420;
const AFTER_MS = 1300;

const PANELS = [
  { id: "shape", label: "Forme" },
  { id: "pattern", label: "Motif" },
  { id: "colour", label: "Couleurs" },
] as const;
type Panel = (typeof PANELS)[number]["id"];

const SLOTS = [
  { id: "c1", label: "Fond" },
  { id: "c2", label: "Motif" },
  { id: "c3", label: "Lettres" },
] as const;
type Slot = (typeof SLOTS)[number]["id"];

const SHAPE_NAMES: Record<CrestShape, string> = {
  ecu: "Écu", rond: "Rond", bouclier: "Bouclier", losange: "Losange", hexa: "Hexagone", fanion: "Fanion",
};
const PATTERN_NAMES: Record<CrestPattern, string> = {
  uni: "Uni", bande: "Bande", tierce: "Tiercé", chevron: "Chevron", rayures: "Rayures", quartiers: "Quartiers",
};

/** A light tick in the ear and the hand, for every choice of this screen. */
function tick(): void {
  sound.play("tap", { volume: 0.7 });
  haptic("selection");
}

/** Where the club is founded: its name, and its crest, alive at the top while it is composed. */
export function Onboarding() {
  const catalog = useGame((s) => s.catalog);
  return catalog ? <Founding catalog={catalog} /> : null;
}

function Founding({ catalog }: { catalog: Catalog }) {
  const [rng] = useState(() => makeRng(Date.now()));
  const [name, setName] = useState(() => rng.pick(CLUB_SUGGESTIONS));
  const [design, setDesign] = useState(() => randomCrest(rng, ""));
  const [panel, setPanel] = useState<Panel>("shape");
  const [founding, setFounding] = useState(false);
  const entered = useScreenEntered();
  const reduce = useReducedMotion();

  const clean = cleanClubName(name);
  const error = validateClubName(name, catalog);
  const crest: Crest = { ...design, mono: monogram(clean) };

  const stamp = useStamp(crest);
  const page = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drop = useCentring(founding, page, stage);

  useEffect(() => {
    if (entered) sound.play("swap", { volume: 0.7 });
  }, [entered]);

  const found = () => {
    if (founding || error) return;
    setFounding(true);
    (document.activeElement as HTMLElement | null)?.blur();
    const now = Date.now();
    const game = useGame.getState();
    const club = { name: clean, short: shortName(clean), crest, founded: now };
    // The club and its first cards at once, written at once: the app may be closed during the stamp.
    game.update((s) => withWelcome({ ...s, club }, catalog, now));
    void game.flush();
    stamp.strike(() => useNav.getState().go({ t: "replace", s: firstScreen(useGame.getState().save) }));
  };

  /** Comes in from below once the screen is on view, each part after the one above it. */
  const arrive = (delay: number) => ({
    initial: { opacity: 0, y: 24 },
    animate: entered ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 },
    transition: { ...spring.card, delay: reduce ? 0 : delay },
  });
  /** Out of the way of the stamp: the head of the screen. */
  const step = { animate: { opacity: founding ? 0 : 1 }, transition: { duration: reduce ? 0 : dur.base } };

  const backdrop = catalog.backdrops[6 % catalog.backdrops.length]!;

  return (
    <Backdrop src={backdrop}>
      <motion.div ref={page} className="onb" data-founding={founding || undefined} data-struck={stamp.struck || undefined} animate={stamp.shake}>
        {/* First, so that the flakes fly out from behind the crest and never hide it. */}
        <canvas ref={stamp.canvasRef} className="onb-burst" aria-hidden="true" />
        <motion.div {...step}>
          <TopBar title="Fonde ton club" />
          <NameField
            name={name}
            error={error}
            disabled={founding}
            onName={setName}
            onSuggest={() => setName(rng.pick(CLUB_SUGGESTIONS.filter((s) => s !== name)))}
          />
        </motion.div>

        {/* The crest takes the middle of the screen as the editor leaves it. */}
        <motion.div
          ref={stage}
          className="onb-stage"
          {...arrive(0.05)}
          {...(founding && {
            animate: { opacity: 1, y: drop },
            transition: { duration: reduce ? 0 : IMPACT_MS / 1000, ease: "easeInOut" },
          })}
        >
          <Showcase
            crest={crest}
            name={clean}
            stamp={stamp}
            founding={founding}
            onDraw={() => setDesign(randomCrest(rng, ""))}
          />
        </motion.div>

        <motion.div {...arrive(0.12)}>
          <motion.div
            className="onb-editor mat-ink grain cut-top"
            animate={founding ? { y: "110%", opacity: 0 } : { y: 0, opacity: 1 }}
            transition={{ duration: reduce ? 0 : dur.base, ease: "easeIn" }}
          >
            <div className="onb-tabs" role="tablist" aria-label="Le blason">
              {PANELS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={panel === p.id}
                  data-panel={p.id}
                  onClick={() => {
                    tick();
                    setPanel(p.id);
                  }}
                >
                  {p.label}
                  {panel === p.id && <motion.span layoutId="onb-tab" className="onb-tab-mark" transition={spring.ui} />}
                </button>
              ))}
            </div>
            {/* Keyed: the choices of another panel slide in. */}
            <div className="onb-panel" key={panel}>
              {panel === "shape" && (
                <Choices
                  values={CREST_SHAPES}
                  current={design.shape}
                  names={SHAPE_NAMES}
                  crestOf={(shape) => ({ ...crest, shape })}
                  onChoose={(shape) => setDesign((d) => ({ ...d, shape }))}
                />
              )}
              {panel === "pattern" && (
                <Choices
                  values={CREST_PATTERNS}
                  current={design.pattern}
                  names={PATTERN_NAMES}
                  crestOf={(pattern) => ({ ...crest, pattern })}
                  onChoose={(pattern) => setDesign((d) => ({ ...d, pattern }))}
                />
              )}
              {panel === "colour" && <Colours crest={design} onPaint={(slot, c) => setDesign((d) => paint(d, slot, c))} />}
            </div>
            <Button kind="primary" size="l" className="onb-found" disabled={error !== null} onPress={found}>
              Fonder le club
            </Button>
          </motion.div>
        </motion.div>
      </motion.div>
    </Backdrop>
  );
}

/**
 * How far down the stage has to go to stand in the middle of the screen. Measured again as the screen changes size:
 * the phone's keyboard may still be leaving.
 */
function useCentring(on: boolean, page: RefObject<HTMLDivElement>, stage: RefObject<HTMLDivElement>): number {
  const [drop, setDrop] = useState(0);
  useLayoutEffect(() => {
    if (!on) return;
    const screen = page.current!;
    const el = stage.current!;
    const measure = () => setDrop(screen.clientHeight / 2 - (el.offsetTop - screen.scrollTop + el.offsetHeight / 2));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(screen);
    watch.observe(el);
    return () => watch.disconnect();
  }, [on, page, stage]);
  return drop;
}

/* --- The name -------------------------------------------------------------------------------------------------- */

interface NameFieldProps {
  name: string;
  error: string | null;
  disabled: boolean;
  onName: (name: string) => void;
  onSuggest: () => void;
}

function NameField({ name, error, disabled, onName, onSuggest }: NameFieldProps) {
  return (
    <div className="onb-name">
      {/* The die of the name is part of its field. */}
      <div className="onb-field cut cut-line" data-wrong={error !== null || undefined}>
        <label>
          <span className="label">Nom du club</span>
          <input
            type="text"
            value={name}
            disabled={disabled}
            maxLength={40}
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="words"
            spellCheck={false}
            aria-invalid={error !== null}
            aria-describedby="onb-error"
            onPointerDown={tick}
            onChange={(e) => onName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        </label>
        <Die label="Un autre nom" name="name" disabled={disabled} onPress={onSuggest} />
      </div>
      <p id="onb-error" className="onb-error" role="status">
        {/* Keyed by what it says: a new message comes in again. */}
        {error && <span key={error}>{error}</span>}
      </p>
    </div>
  );
}

/**
 * A die that draws at random, and says what it draws: « Aa » beside it for a name, the die cut as a shield for a
 * crest. It tumbles as it is pressed.
 */
function Die({ label, name, disabled, onPress }: { label: string; name: "name" | "crest"; disabled: boolean; onPress: () => void }) {
  const face = useRef<SVGSVGElement>(null);
  const reduce = useReducedMotion();
  const pressed = usePressed();
  return (
    <button
      type="button"
      className={name === "crest" ? "onb-die onb-die--crest cut cut-line" : "onb-die onb-die--name"}
      data-die={name}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        sound.play("swap");
        haptic("light");
        if (!reduce) {
          face.current?.animate([{ transform: "rotate(-180deg) scale(0.7)" }, { transform: "rotate(0) scale(1)" }], {
            duration: 420,
            easing: "cubic-bezier(0.2, 1.4, 0.4, 1)",
          });
        }
        onPress();
      }}
      {...pressed}
    >
      {name === "name" && (
        <span className="onb-die-letters display" aria-hidden="true">
          Aa
        </span>
      )}
      <svg ref={face} viewBox="0 0 24 24" aria-hidden="true">
        {name === "name" ? (
          <>
            <path d="M6.5 3H21V17.5L17.5 21H3V6.5Z" />
            <path className="onb-die-pips" d="M7.5 7.5h.01M16.5 7.5h.01M12 12h.01M7.5 16.5h.01M16.5 16.5h.01" />
          </>
        ) : (
          <>
            <path d="M3 2H21V11C21 17 16.5 20.5 12 22.5C7.5 20.5 3 17 3 11Z" />
            <path className="onb-die-pips" d="M8 7h.01M16 7h.01M12 11h.01M8 15h.01M16 15h.01" />
          </>
        )}
      </svg>
    </button>
  );
}

/* --- The crest on show ------------------------------------------------------------------------------------------ */

/** The strike of the stamp: what moves, and the flakes it throws. */
function useStamp(crest: Crest) {
  const mark = useAnimationControls();
  const shake = useAnimationControls();
  const { canvasRef, burst } = useBurst();
  const reduce = useReducedMotion();
  const [struck, setStruck] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const strike = (then: () => void) => {
    const later = (ms: number, run: () => void) => timers.current.push(setTimeout(run, ms));
    const impact = () => {
      sound.play("reveal_impact");
      haptic("heavy");
      setStruck(true);
      const box = host.current?.getBoundingClientRect();
      const canvas = canvasRef.current?.getBoundingClientRect();
      if (box && canvas) {
        burst(box.x + box.width / 2 - canvas.x, box.y + box.height / 2 - canvas.y, {
          count: 110,
          colors: [crest.c1, crest.c2, crest.c3],
          power: 0.8,
        });
      }
      if (!reduce) void shake.start({ y: [0, 9, -5, 3, 0], transition: { duration: 0.32 } });
      later(reduce ? AFTER_MS / 2 : AFTER_MS, then);
    };
    if (reduce) {
      impact();
      return;
    }
    // Lifted off the page, then brought down flat.
    void mark.start({
      scale: [1, 1.34, 1.34, 0.93, 1],
      rotate: [0, -9, -9, 0, 0],
      y: [0, -18, -18, 2, 0],
      transition: { duration: 0.56, times: [0, 0.4, 0.6, 0.75, 1], ease: "easeInOut" },
    });
    later(IMPACT_MS, impact);
  };

  return { strike, mark, shake, struck, host, canvasRef };
}

interface ShowcaseProps {
  crest: Crest;
  name: string;
  stamp: ReturnType<typeof useStamp>;
  founding: boolean;
  onDraw: () => void;
}

/** The crest as large as the room allows, the club's name under it, and what a scoreboard will call it. */
function Showcase({ crest, name, stamp, founding, onDraw }: ShowcaseProps) {
  const room = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(160);
  const reduce = useReducedMotion();
  const pop = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = room.current!;
    const measure = () => setSize(Math.round(Math.max(96, Math.min(220, el.clientHeight - 8, el.clientWidth * 0.6))));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // Every change of the crest gives it a knock.
  const look = `${crest.shape}${crest.pattern}${crest.c1}${crest.c2}${crest.c3}`;
  const seen = useRef(look);
  useEffect(() => {
    if (seen.current === look) return;
    seen.current = look;
    if (!reduce) {
      pop.current?.animate(
        [{ transform: "scale(0.9)" }, { transform: "scale(1.05)", offset: 0.55 }, { transform: "scale(1)" }],
        { duration: 300, easing: "ease-out" },
      );
    }
  }, [look, reduce]);

  return (
    <>
      <div ref={room} className="onb-room">
        <motion.div ref={stamp.host} className="onb-mark" animate={stamp.mark} style={{ width: size, height: size }}>
          {/* The print left by the stamp: the outline, going out from under the crest. */}
          {stamp.struck && !reduce && (
            <motion.svg
              className="onb-print"
              viewBox="0 0 100 100"
              aria-hidden="true"
              initial={{ scale: 1, opacity: 0.9 }}
              animate={{ scale: 1.45, opacity: 0 }}
              transition={{ duration: dur.slow, ease: "easeOut" }}
            >
              <path d={crestOutline(crest.shape)} />
            </motion.svg>
          )}
          <div className="onb-float">
            <div ref={pop} className="onb-pop">
              <CrestView crest={crest} size={size} label="Ton blason" />
              <CrestSheen shape={crest.shape} size={size} />
            </div>
          </div>
        </motion.div>
        {/* The die of the crest hangs on its corner, and leaves before the stamp. */}
        <div className="onb-draw" style={{ "--crest": `${size}px` } as CSSProperties}>
          <Die label="Blason au hasard" name="crest" disabled={founding} onPress={onDraw} />
        </div>
      </div>
      <FittedName name={name} />
      <p className="onb-code">
        <span className="label">{founding ? "Fondé en" : "Au score"}</span>
        <span key={founding ? "year" : shortName(name)} className="onb-code-value display num">
          {founding ? new Date().getFullYear() : name ? shortName(name) : "···"}
        </span>
      </p>
    </>
  );
}

/** The name on one line, as large as it fits. */
function FittedName({ name }: { name: string }) {
  const line = useRef<HTMLParagraphElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const box = line.current!;
      const span = text.current!;
      box.style.removeProperty("--fit");
      const over = span.offsetWidth / box.clientWidth;
      if (over > 1) box.style.setProperty("--fit", String(0.98 / over));
    };
    fit();
    // Again once the display face has come: its letters are not as wide as the fallback's.
    void document.fonts.ready.then(() => text.current && fit());
    const watch = new ResizeObserver(fit);
    watch.observe(line.current!);
    return () => watch.disconnect();
  }, [name]);
  return (
    <p ref={line} className="onb-title display">
      <span ref={text}>{name}</span>
    </p>
  );
}

/* --- The choices ------------------------------------------------------------------------------------------------ */

interface ChoicesProps<T extends string> {
  values: readonly T[];
  current: T;
  names: Record<T, string>;
  crestOf: (value: T) => Crest;
  onChoose: (value: T) => void;
}

/** Shapes or patterns, each drawn as the crest would become. */
function Choices<T extends string>({ values, current, names, crestOf, onChoose }: ChoicesProps<T>) {
  return (
    <div className="onb-choices">
      {values.map((v, i) => (
        <Choice key={v} id={v} label={names[v]} selected={v === current} order={i} onPress={() => onChoose(v)}>
          <CrestView crest={crestOf(v)} size={48} />
        </Choice>
      ))}
    </div>
  );
}

interface ChoiceProps {
  id: string;
  label: string;
  selected: boolean;
  order: number;
  onPress: () => void;
  children: ReactNode;
}

function Choice({ id, label, selected, order, onPress, children }: ChoiceProps) {
  const pressed = usePressed();
  return (
    <button
      type="button"
      className="onb-choice cut"
      data-choice={id}
      aria-label={label}
      aria-pressed={selected}
      style={{ "--order": order } as CSSProperties}
      onClick={() => {
        tick();
        onPress();
      }}
      {...pressed}
    >
      {children}
    </button>
  );
}

/** One of the crest's three colours at a time, from the 14 jerseys. */
function Colours({ crest, onPaint }: { crest: Crest; onPaint: (slot: Slot, color: string) => void }) {
  const [slot, setSlot] = useState<Slot>("c1");
  return (
    <div className="onb-colours">
      <div className="onb-slots" role="group" aria-label="Ce que tu colores">
        {SLOTS.map((s) => (
          <button
            key={s.id}
            type="button"
            className="onb-slot cut cut-line"
            data-slot={s.id}
            aria-pressed={slot === s.id}
            onClick={() => {
              tick();
              setSlot(s.id);
            }}
          >
            <i style={{ background: crest[s.id] }} aria-hidden="true" />
            {s.label}
          </button>
        ))}
      </div>
      <div className="onb-swatches">
        {CREST_COLORS.map((color, i) => {
          // Letters that would be lost on the field are not to be had.
          const refused = slot === "c3" && contrast(color, crest.c1) < MONO_CONTRAST;
          return (
            <button
              key={color}
              type="button"
              className="onb-swatch"
              data-color={color}
              aria-label={CREST_COLOR_NAMES[i]}
              aria-pressed={crest[slot] === color}
              aria-disabled={refused || undefined}
              style={{ "--colour": color, "--order": i } as CSSProperties}
              onClick={() => {
                if (refused) {
                  sound.play("error");
                  haptic("warning");
                  return;
                }
                tick();
                onPaint(slot, color);
              }}
            >
              <i aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
