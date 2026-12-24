import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered, useScreenLeft } from "../../app/Stage";
import { useGame } from "../../core/store";
import type { Catalog } from "../../data/catalog";
import { planOpening, type OpeningPlan } from "../../economy/opening";
import { PACKS, type PendingPack } from "../../economy/packs";
import { openPack } from "../../modes/objectives";
import { haptic } from "../../fx/haptics";
import { LightRays } from "../../fx/LightRays";
import { useReducedMotion } from "../../fx/motion";
import { useBurst } from "../../fx/Particles";
import { sound } from "../../fx/sound";
import { Backdrop } from "../components/Backdrop";
import { Button, usePressed } from "../components/Button";
import { Coins } from "../components/Coins";
import { packArt, PackView } from "../components/PackView";
import { closeOnBack } from "../components/Sheet";
import { Clues } from "../pack/Clues";
import { flyCoins } from "../pack/coinFlight";
import { follow, OPEN_AT, timeOf, type Cut } from "../pack/foil";
import { layoutOf, type StageSize } from "../pack/layout";
import { OpenedCards } from "../pack/OpenedCards";
import { GRAB } from "../pack/rhythm";
import { buildOpening, type Opening as Played, type OpeningElements, type Sides } from "../pack/timeline";
import { landPack, liftPack, packAirborne } from "../pack/travel";
import { wayOut } from "../pack/wayOut";
import { PACK_BACKDROP, PACK_FLASHES } from "./Store";
import "./pack-opening.css";

/** How much faster a step goes once the player has touched the screen: until the next one. */
const HURRY = 5;
/** The cut catches up with the finger: time constant in milliseconds, short enough to feel under it. */
const CATCH_UP = 34;
/** Buffer pixels per CSS pixel of the flakes, which cover the whole screen (useBurst). */
const FLAKE_DENSITY = 1.25;
/** The few flakes that the blade throws live a short time around the cut, on a canvas of their own: the whole screen
 *  painted again at every frame would cost more than the cut itself. */
const CHIPS = { density: 1, life: 0.4 };
const CHIPS_BOX = { over: 130, under: 270 };
/** Cards taller than the phone: the list goes to its last row and back once they are in place, and stays that long there. */
const LOOK_AFTER_MS = 1100;
const LOOK_MS = 1000;
/** « Passer »: the lights go out, and come back on the summary. */
const OUT_MS = 160;
/** When the counter starts to turn once the duplicates' coins have left, and how long it is looked at after the last. */
const FIRST_COIN_MS = 420;
const COUNTED_MS = 620;

/** The opening of a pack that waits in the save. Its cards are given at its end; until then it can be opened again. */
export function PackOpening({ pendingId }: { pendingId: string }) {
  // The pack as it was found: once its cards are given it is no longer in the save, and is still on the screen.
  const [found] = useState(() => {
    const { save, catalog } = useGame.getState();
    const pack = save.pending.find((p) => p.id === pendingId);
    const plan = pack && catalog && planOpening(pack, save.owned, catalog);
    return plan?.cards.length ? { pack: pack!, plan, catalog: catalog! } : null;
  });
  const go = useNav((s) => s.go);
  useEffect(() => {
    if (!found) go({ t: "tab", tab: "store" });
  }, [found, go]);
  return found && <Opening {...found} />;
}

type Phase = "idle" | "playing" | "summary" | "sent";

function Opening({ pack, plan, catalog }: { pack: PendingPack; plan: OpeningPlan; catalog: Catalog }) {
  const root = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLElement>(null);
  const foot = useRef<HTMLElement>(null);
  const pouch = useRef<HTMLDivElement>(null);
  const go = useNav((s) => s.go);
  const update = useGame((s) => s.update);
  const flush = useGame((s) => s.flush);
  const coins = useGame((s) => s.save.coins);
  const entered = useScreenEntered();
  const left = useScreenLeft();
  const reduced = useReducedMotion();
  const { canvasRef, burst } = useBurst({ density: FLAKE_DENSITY });
  const chips = useBurst(CHIPS);
  const throwChips = chips.burst;
  const [tint] = useState(() => getComputedStyle(document.documentElement).getPropertyValue("--sport").trim());
  const photo = catalog.backdrops[PACK_BACKDROP % catalog.backdrops.length]!;

  const [phase, setPhase] = useState<Phase>("idle");
  const phaseNow = useRef<Phase>("idle");
  const turnTo = useCallback((p: Phase) => {
    phaseNow.current = p;
    setPhase(p);
  }, []);

  // The room for the cards, between the head and the foot of this phone.
  const [stage, setStage] = useState<StageSize | null>(null);
  const waiting = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current!;
    const box = getComputedStyle(waiting.current!);
    setStage({
      width: el.clientWidth,
      height: el.clientHeight,
      top: head.current!.offsetTop + head.current!.offsetHeight,
      bottom: foot.current!.offsetTop,
      floor: el.clientHeight - parseFloat(getComputedStyle(foot.current!).paddingBottom),
      pack: { width: parseFloat(box.width), top: waiting.current!.offsetTop },
    });
  }, []);
  // From above the pack, or the top of a small phone, to its middle.
  const chipsTop = stage ? Math.max(0, stage.pack.top - CHIPS_BOX.over) : 0;
  const chipsHeight = stage ? stage.pack.top + CHIPS_BOX.under - chipsTop : 0;
  const layout = useMemo(() => stage && layoutOf(plan.cards.length, plan.hero, stage), [plan, stage]);

  const played = useRef<Played | null>(null);
  useLayoutEffect(() => {
    if (!stage || !layout) return;
    const el = root.current!;
    const opening = buildOpening(elementsOf(el, plan.hero), pack, catalog, {
      reduced,
      stage,
      burst,
      chip: (x, y, o) => throwChips(x, y - chipsTop, o),
      onStep: (label) => {
        el.dataset.step = label;
        tl.timeScale(1);
        if (label === "summary") turnTo("summary");
      },
    });
    const tl = opening.timeline;
    // All is in place: nothing needs a layer of its own any more (pack-opening.css).
    tl.eventCallback("onComplete", () => void (el.dataset.still = ""));
    played.current = opening;
    if (window.__fc) window.__fc.opening = tl;
    return () => {
      tl.kill();
      delete el.dataset.still;
      if (window.__fc?.opening === tl) delete window.__fc.opening;
    };
  }, [stage, layout, plan, pack, catalog, reduced, burst, throwChips, chipsTop, turnTo]);

  // The pack touched in the store lands here; without one in the air, the pouch is simply there.
  const [landed, setLanded] = useState(() => !packAirborne());
  useEffect(() => {
    if (entered && !landed && pouch.current) landPack(pouch.current, () => setLanded(true));
  }, [entered, landed]);
  useEffect(() => {
    if (landed) played.current?.warm();
  }, [landed]);

  // The crowd is there from the moment the screen is, and goes with it.
  useEffect(() => {
    if (!entered || left) return;
    sound.ambience("stadium", 900);
    sound.swell(0.8, 900);
    return () => sound.ambience(null, 700);
  }, [entered, left]);
  useEffect(() => {
    if (left) played.current?.timeline.pause();
  }, [left]);

  /* The cards are given here, once, whatever the way out. */
  const given = useRef(false);
  const give = useCallback(() => {
    if (given.current) return;
    given.current = true;
    update((s) => openPack(s, pack.id, catalog, new Date()));
    void flush();
  }, [update, flush, pack, catalog]);
  const gone = useRef(false);
  const leave = useCallback(() => {
    if (gone.current) return;
    gone.current = true;
    go(wayOut(useNav.getState().stack.length, pack.pack));
  }, [go, pack]);
  const sending = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const send = useCallback(() => {
    // Pressed again while the coins fly: no need to wait for them.
    if (sending.current) {
      give();
      return leave();
    }
    sending.current = true;
    turnTo("sent");
    if (plan.coins === 0) {
      give();
      return leave();
    }
    const el = root.current!;
    const tags = [...el.querySelectorAll<HTMLElement>('.op-tag[data-kind="sale"]')];
    const flight = reduced ? 0 : flyCoins(el, tags, el.querySelector<HTMLElement>(".op-coins")!);
    // The counter turns as the first coins reach it, and is seen to stop.
    timers.current.push(setTimeout(give, flight && FIRST_COIN_MS), setTimeout(leave, flight + COUNTED_MS));
  }, [give, leave, plan, reduced, turnTo]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      // Taken off the summary some other way: the cards have been seen, they are the player's.
      if (phaseNow.current === "summary" || phaseNow.current === "sent") give();
    },
    [give],
  );
  // The phone's back button on the summary sends the cards to the club, like the button.
  const over = phase === "summary" || phase === "sent";
  useEffect(() => (over ? closeOnBack(send) : undefined), [over, send]);

  // Cards that do not all fit: the list shows once that it goes on, unless a finger has found out before.
  const list = useRef<HTMLDivElement>(null);
  const tall = !!stage && !!layout && stage.top + layout.contentHeight > stage.bottom + 1;
  useEffect(() => {
    const el = list.current;
    if (phase !== "summary" || !tall || reduced || !el) return;
    const go = (top: number) => el.scrollTo({ top, behavior: "smooth" });
    const looks = [setTimeout(go, LOOK_AFTER_MS, el.scrollHeight), setTimeout(go, LOOK_AFTER_MS + LOOK_MS, 0)];
    const stop = () => looks.forEach(clearTimeout);
    el.addEventListener("pointerdown", stop, { once: true });
    return () => {
      stop();
      el.removeEventListener("pointerdown", stop);
    };
  }, [phase, tall, reduced]);

  /* The pack is taken in hand: it stops floating and lies flat, whatever its lean was, for the foil to be cut. */
  const [held, setHeld] = useState(false);
  const holding = useRef(false);
  const hold = () => {
    if (holding.current) return;
    holding.current = true;
    setHeld(true);
    const el = root.current!;
    for (const node of el.querySelectorAll<HTMLElement>(".pack-lean, .pack-turn, .pack-glint")) {
      const { transform, opacity } = getComputedStyle(node);
      const flat = node.classList.contains("pack-glint") ? { opacity: 0 } : { transform: "none" };
      node.animate([{ transform, opacity }, { transform, opacity, ...flat }], { duration: GRAB * 900, easing: "ease-out" });
    }
    const floats = [...el.querySelectorAll<HTMLElement>(".op-float")];
    const { transform } = getComputedStyle(floats[0]!);
    for (const node of floats) node.style.cssText = `animation: none; transform: ${transform}`;
  };

  /* The finger cuts: it leads the timeline along the cut, and lets it go on by itself once it is far enough. */
  const finger = useRef<{ x: number; y: number; since: number } | null>(null);
  const cutting = useRef<{ cut: Cut; frame: number; at: number }>({ cut: { p: 0, dir: 0 }, frame: 0, at: 0 });
  const dragged = useRef(false);
  const chase = (now: number) => {
    const c = cutting.current;
    const { timeline: tl, foil } = played.current!;
    const dt = Math.min(50, now - c.at);
    c.at = now;
    const gap = c.cut.p - foil.p;
    const p = foil.p + gap * (1 - Math.exp(-dt / CATCH_UP));
    if (phaseNow.current !== "idle") c.frame = 0;
    else if (p >= OPEN_AT) {
      c.frame = 0;
      turnTo("playing");
      tl.play();
    } else {
      tl.time(GRAB + timeOf(p), false);
      c.frame = gap > 0.002 ? requestAnimationFrame(chase) : 0;
    }
  };
  useEffect(() => () => cancelAnimationFrame(cutting.current.frame), []);
  const onDown = (e: PointerEvent) => {
    dragged.current = false;
    if (left || !landed || phaseNow.current !== "idle") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { x: e.clientX, y: e.clientY, since: e.timeStamp };
  };
  const onMove = (e: PointerEvent) => {
    const from = finger.current;
    const opening = played.current;
    if (!from || !stage || !opening || phaseNow.current !== "idle") return;
    const c = cutting.current;
    const next = follow(c.cut, from, { x: e.clientX, y: e.clientY }, { left: (stage.width - stage.pack.width) / 2, width: stage.pack.width });
    if (!next) return;
    if (!dragged.current) {
      dragged.current = true;
      root.current!.dataset.cutting = "";
      if (!holding.current) {
        hold();
        // It has to lie flat first: the blade waits for it, and catches up.
        c.at = performance.now() + GRAB * 1000;
      }
    }
    if (next.dir !== 0) opening.foil.dir = next.dir;
    c.cut = next;
    if (c.frame) return;
    const start = (now: number) => {
      if (now < c.at) c.frame = requestAnimationFrame(start);
      else {
        c.at = now - 16;
        chase(now);
      }
    };
    c.frame = requestAnimationFrame(start);
  };
  const onUp = () => {
    finger.current = null;
    delete root.current!.dataset.cutting;
  };

  const press = () => {
    // The end of a cut is not a touch.
    if (left || dragged.current) return;
    const tl = played.current?.timeline;
    if (!tl) return;
    if (phaseNow.current === "idle") {
      if (!landed) return;
      hold();
      turnTo("playing");
      tl.play();
    } else if (phaseNow.current === "playing") {
      sound.play("tap", { volume: 0.4 });
      haptic("selection");
      tl.timeScale(HURRY);
    }
  };
  const veil = useRef<HTMLDivElement>(null);
  const skipping = useRef(false);
  const skip = () => {
    const tl = played.current?.timeline;
    if (!tl || skipping.current || phaseNow.current !== "playing") return;
    skipping.current = true;
    veil.current!.dataset.on = "";
    setTimeout(() => {
      delete veil.current?.dataset.on;
      if (gone.current || tl.time() >= tl.labels.summary!) return;
      sound.swell(0.6, 300);
      tl.timeScale(1).seek("summary").play();
    }, reduced ? 0 : OUT_MS);
  };
  /** Given up before it began: the pack goes back to its shelf. */
  const back = () => {
    if (gone.current) return;
    // One that has been cut is not whole any more: it does not fly.
    if (!reduced && landed && !holding.current && pouch.current && useNav.getState().stack.length > 1) {
      liftPack(pouch.current);
      setLanded(false);
    }
    sound.play("back");
    haptic("selection");
    leave();
  };
  const backPress = usePressed();

  return (
    <div ref={root} className="opening" data-step="idle" data-phase={phase} data-entered={entered || undefined}>
      <h1 className="sr-only">{PACKS[pack.pack].name}</h1>
      {/* The turf and the light go past the edges of the screen, and a shock shakes it all (data-bleed). */}
      <div className="op-frame" data-bleed="">
        <div className="op-scene" data-op="scene">
          <Backdrop src={photo} still flashEvery={PACK_FLASHES}>
            <div className="op-light" data-bleed="">
              <div className="op-rays" data-op="rays">
                <LightRays intensity={0.8} tint={tint} fade={0.45} />
              </div>
              <div className="op-dark" data-op="dark" />
              <img className="op-floor" data-op="floor" src={packArt("floor")} alt="" draggable={false} />
              <img className="op-beam" data-op="beam" src={packArt("beam")} alt="" draggable={false} />
            </div>
          </Backdrop>
        </div>
      </div>

      {plan.hero && <Clues card={plan.cards[0]!.card} />}

      <button
        type="button"
        className="op-touch"
        aria-label="Découper le pack"
        disabled={over}
        onClick={press}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />

      <div ref={list} className="op-cards" data-tall={tall || undefined} data-bleed={over ? undefined : ""}>
        {/* The pouch in two: what is behind the cards that come out of it, and its front foil. */}
        <div ref={waiting} className="op-pack" data-op="pack" data-away={!landed || undefined}>
          <div className="op-float" data-op="float">
            <img className="op-mouth" data-op="mouth" src={packArt("mouth")} alt="" draggable={false} />
            <img className="op-glow" data-op="slit" src={packArt("glow")} alt="" draggable={false} />
            <img className="op-glow" data-op="silver" src={packArt("glow-argent")} alt="" draggable={false} />
            <img className="op-glow" data-op="gold" src={packArt("glow-or")} alt="" draggable={false} />
            <div data-op="whole">
              <PackView ref={pouch} pack={pack.pack} live={landed && !held} />
              <span className="op-guide" data-bleed="" aria-hidden="true">
                <i />
              </span>
            </div>
          </div>
        </div>
        {layout && <OpenedCards plan={plan} layout={layout} />}
        <div className="op-pack op-pack--front" data-op="front" aria-hidden="true">
          <div className="op-float" data-op="float">
            <div className="op-body" data-bleed="">
              <img data-op="foil" src={packArt(pack.pack)} alt="" draggable={false} />
            </div>
            <canvas className="op-lip" data-op="lip" />
            <div className="op-hold" data-op="hold" data-bleed="">
              <div data-op="held" data-bleed="">
                <img src={packArt(pack.pack)} alt="" draggable={false} />
              </div>
            </div>
            <div className="op-strip" data-op="strip">
              <canvas data-op="curl" />
              <i className="op-blade" data-op="blade" />
            </div>
            <img className="op-inside" data-op="inside" src={packArt("inside")} alt="" />
          </div>
        </div>
        {/* The height of the summary, when it is taller than the phone. */}
        {layout && stage && <span className="op-height" style={{ height: stage.top + layout.contentHeight + stage.height - stage.bottom }} />}
      </div>

      <canvas ref={canvasRef} className="op-flakes" aria-hidden="true" />
      <canvas ref={chips.canvasRef} className="op-chips" style={{ top: chipsTop, height: chipsHeight }} aria-hidden="true" />
      <div className="op-glare" data-bleed="">
        <div className="op-flash" data-op="flash" />
      </div>
      <div ref={veil} className="op-veil" />

      <header ref={head} className="op-head">
        {/* The first pack of a club has nowhere to be left for: it is opened. */}
        {pack.pack !== "bienvenue" && (
          <button type="button" className="topbar-back op-give-up" aria-label="Retour" onClick={back} {...backPress}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d="M14.5 4.5 7 12l7.5 7.5" />
            </svg>
          </button>
        )}
        <p className="op-title display">{PACKS[pack.pack].name}</p>
        <div className="op-coins">
          <Coins value={coins} />
        </div>
        <div className="op-skip">
          <Button kind="quiet" onPress={skip}>
            Passer
          </Button>
        </div>
      </header>
      <p className="op-hint">Découpe le haut du pack</p>
      <footer ref={foot} className="op-foot">
        <Button kind="primary" size="l" className="op-send" onPress={send}>
          Envoyer au club
        </Button>
      </footer>
    </div>
  );
}

/** The parts the timeline moves, by their data-op. */
function elementsOf(root: HTMLElement, hero: boolean): OpeningElements {
  const part = <T extends Element = HTMLElement>(name: string) => root.querySelector<T>(`[data-op="${name}"]`)!;
  const side = (box: HTMLElement, name: string) => box.querySelector<HTMLElement>(`[data-side="${name}"]`);
  const sides = (box: HTMLElement): Sides => ({ box, back: side(box, "back"), front: side(box, "front")! });
  const all = (name: string) => [...root.querySelectorAll<HTMLElement>(`[data-op="${name}"]`)];
  return {
    scene: part("scene"), rays: part("rays"), dark: part("dark"), floor: part("floor"), beam: part("beam"),
    pack: part("pack"), front: part("front"), floats: all("float"), whole: part("whole"),
    foil: {
      hold: part("hold"), held: part("held"), strip: part("strip"), curl: part<HTMLCanvasElement>("curl"), blade: part("blade"),
      lip: part<HTMLCanvasElement>("lip"), mouth: part("mouth"), slit: part("slit"),
      front: part<HTMLImageElement>("foil"), inside: part<HTMLImageElement>("inside"),
    },
    glows: { silver: part("silver"), gold: part("gold") }, flash: part("flash"),
    clues: hero ? { flag: part("flag"), badge: part("badge"), chalk: part<SVGElement>("chalk"), note: part("note") } : null,
    cards: all("card").map((box) => ({ ...sides(box), tag: side(box, "tag")! })),
    shows: new Map(all("show").map((box) => [Number(box.dataset.card), sides(box)])),
  };
}
