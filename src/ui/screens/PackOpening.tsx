import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered, useScreenLeft } from "../../app/Stage";
import { useGame } from "../../core/store";
import type { Catalog } from "../../data/catalog";
import { planOpening, type OpeningPlan } from "../../economy/opening";
import { PACKS, revealPack, type PendingPack } from "../../economy/packs";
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
import { layoutOf, type StageSize } from "../pack/layout";
import { OpenedCards } from "../pack/OpenedCards";
import { HALVES, RIMS, TEAR_BOX, TEAR_PATH } from "../pack/tear";
import { buildOpening, type OpeningElements } from "../pack/timeline";
import { landPack, liftPack, packAirborne } from "../pack/travel";
import { wayOut } from "../pack/wayOut";
import { PACK_BACKDROP, PACK_FLASHES } from "./Store";
import "./pack-opening.css";

/** How much faster a step goes once the player has touched the screen: until the next one. */
const HURRY = 5;
/** Buffer pixels per CSS pixel of the flakes, which cover the whole screen (useBurst). */
const FLAKE_DENSITY = 1.25;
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
  useLayoutEffect(() => {
    const el = root.current!;
    setStage({
      width: el.clientWidth,
      height: el.clientHeight,
      top: head.current!.offsetTop + head.current!.offsetHeight,
      bottom: foot.current!.offsetTop,
    });
  }, []);
  const layout = useMemo(() => stage && layoutOf(plan.cards.length, plan.hero, stage), [plan, stage]);

  const timeline = useRef<gsap.core.Timeline | null>(null);
  useLayoutEffect(() => {
    if (!stage || !layout) return;
    const el = root.current!;
    const tl = buildOpening(elementsOf(el, plan.hero), pack, catalog, {
      reduced,
      stage,
      burst,
      onStep: (label) => {
        el.dataset.step = label;
        tl.timeScale(1);
        if (label === "summary") turnTo("summary");
      },
    });
    timeline.current = tl;
    if (window.__fc) window.__fc.opening = tl;
    return () => {
      tl.kill();
      if (window.__fc?.opening === tl) delete window.__fc.opening;
    };
  }, [stage, layout, plan, pack, catalog, reduced, burst, turnTo]);

  // The pack touched in the store lands here; without one in the air, the pouch is simply there.
  const [landed, setLanded] = useState(() => !packAirborne());
  useEffect(() => {
    if (entered && !landed && pouch.current) landPack(pouch.current, () => setLanded(true));
  }, [entered, landed]);

  // The crowd is there from the moment the screen is, and goes with it.
  useEffect(() => {
    if (!entered || left) return;
    sound.ambience("stadium", 900);
    sound.swell(0.8, 900);
    return () => sound.ambience(null, 700);
  }, [entered, left]);
  useEffect(() => {
    if (left) timeline.current?.pause();
  }, [left]);

  /* The cards are given here, once, whatever the way out. */
  const given = useRef(false);
  const give = useCallback(() => {
    if (given.current) return;
    given.current = true;
    update((s) => revealPack(s, pack.id, catalog).save);
    void flush();
  }, [update, flush, pack, catalog]);
  const gone = useRef(false);
  const leave = useCallback(() => {
    if (gone.current) return;
    gone.current = true;
    go(wayOut(useNav.getState().stack.length));
  }, [go]);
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

  const press = () => {
    if (left) return;
    const tl = timeline.current;
    if (!tl) return;
    if (phaseNow.current === "idle") {
      if (!landed) return;
      turnTo("playing");
      tl.play();
    } else if (phaseNow.current === "playing") {
      haptic("selection");
      tl.timeScale(HURRY);
    }
  };
  const veil = useRef<HTMLDivElement>(null);
  const skipping = useRef(false);
  const skip = () => {
    const tl = timeline.current;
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
    if (!reduced && landed && pouch.current && useNav.getState().stack.length > 1) {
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
                <LightRays intensity={0.8} tint={tint} />
              </div>
              <div className="op-dark" data-op="dark" />
              <img className="op-floor" data-op="floor" src={packArt("floor")} alt="" draggable={false} />
              <img className="op-beam" data-op="beam" src={packArt("beam")} alt="" draggable={false} />
            </div>
          </Backdrop>
          <div className="op-pack" data-op="pack" data-away={!landed || undefined}>
            <div className="op-float">
              <div data-op="whole">
                <PackView ref={pouch} pack={pack.pack} live={landed && phase === "idle"} />
                <img className="op-seams" data-op="seams" src={packArt("seams")} alt="" draggable={false} />
                <svg className="op-tear" viewBox={TEAR_BOX} aria-hidden="true">
                  <path data-op="tear" d={TEAR_PATH} pathLength="1" />
                </svg>
              </div>
              {(["top", "foot"] as const).map((half) => (
                <div key={half} className="op-half" data-op={half} aria-hidden="true">
                  <img src={packArt(pack.pack)} alt="" draggable={false} style={{ clipPath: HALVES[half] }} />
                  <i style={{ clipPath: RIMS[half] }} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {plan.hero && <Clues card={plan.cards[0]!.card} />}

      <button type="button" className="op-touch" aria-label="Ouvrir le pack" disabled={over} onClick={press} />

      {layout && stage && (
        <div ref={list} className="op-cards" data-tall={tall || undefined}>
          <OpenedCards plan={plan} layout={layout} />
          {/* The height of the summary, when it is taller than the phone. */}
          <span className="op-height" style={{ height: stage.top + layout.contentHeight + stage.height - stage.bottom }} />
        </div>
      )}

      <canvas ref={canvasRef} className="op-flakes" aria-hidden="true" />
      <div className="op-glare" data-bleed="">
        <div className="op-flash" data-op="flash" />
      </div>
      <div ref={veil} className="op-veil" />

      <header ref={head} className="op-head">
        <button type="button" className="topbar-back op-give-up" aria-label="Retour" onClick={back} {...backPress}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M14.5 4.5 7 12l7.5 7.5" />
          </svg>
        </button>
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
      <p className="op-hint">Touche le pack pour l’ouvrir</p>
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
  const side = (box: HTMLElement, name: string) => box.querySelector<HTMLElement>(`[data-side="${name}"]`)!;
  return {
    scene: part("scene"), rays: part("rays"), dark: part("dark"), floor: part("floor"), beam: part("beam"),
    pack: part("pack"), whole: part("whole"), top: part("top"), foot: part("foot"),
    seams: part("seams"), tear: part<SVGElement>("tear"), flash: part("flash"),
    clues: hero ? { flag: part("flag"), badge: part("badge"), chalk: part<SVGElement>("chalk"), note: part("note") } : null,
    cards: [...root.querySelectorAll<HTMLElement>('[data-op="card"]')].map((box) => ({
      box, back: side(box, "back"), front: side(box, "front"), tag: side(box, "tag"),
    })),
  };
}
