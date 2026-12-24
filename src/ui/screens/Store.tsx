import { useCallback, useEffect, useRef, useState } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import { useGame } from "../../core/store";
import type { Catalog } from "../../data/catalog";
import { buyPack, claimFreePack, packRng } from "../../economy/packs";
import { backInView, firstInView, freePackWait, packContents, packRates, shelfOf, type ShelfItem } from "../../economy/shelf";
import { haptic } from "../../fx/haptics";
import { useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { Backdrop } from "../components/Backdrop";
import { Button } from "../components/Button";
import { Coins } from "../components/Coins";
import { packArt } from "../components/PackView";
import { TopBar } from "../components/TopBar";
import { RatesSheet } from "../pack/RatesSheet";
import { Shelf } from "../pack/Shelf";
import { landPack, liftPack, packAirborne } from "../pack/travel";
import { Tabs } from "../components/Tabs";
import { Mercato } from "../store/Mercato";
import { clock, useNow } from "./now";
import "./store.css";

/** The night stadium shared with the opening (PackOpening.tsx): from one screen to the other only the light changes. */
export const PACK_BACKDROP = 7;
export const PACK_FLASHES = [2600, 7000] as const;

/** How long the button says what is missing. */
const SAID_MS = 2400;

/** The pack that has left for its opening, and the place it left: what the store comes back to (backInView). */
let cameFrom: { key: string; pendingId: string } | null = null;

const TABS = [["packs", "Packs"], ["mercato", "Mercato"]] as const;
/** The store opens on the side it was left on. */
let lastTab: (typeof TABS)[number][0] = "packs";

const figures = new Intl.NumberFormat("fr-FR");

/**
 * The store: the packs stand on the touchline, the one in the light can be opened, or bought and opened; beside them,
 * the players of the day's mercato.
 */
export function Store() {
  const catalog = useGame((s) => s.catalog);
  const photo = catalog?.backdrops[PACK_BACKDROP % catalog.backdrops.length];
  if (!catalog || !photo) return <TopBar title="Boutique" />;
  return (
    <Backdrop src={photo} still flashEvery={PACK_FLASHES}>
      <Touchline catalog={catalog} />
    </Backdrop>
  );
}

function Touchline({ catalog }: { catalog: Catalog }) {
  const [tab, setTab] = useState(lastTab);
  const choose = (next: typeof tab) => {
    lastTab = next;
    setTab(next);
  };
  const coins = useGame((s) => s.save.coins);
  const entered = useScreenEntered();
  return (
    <div className="store" data-arrived={entered || undefined} data-tab={tab}>
      <TopBar title="Boutique" right={<Coins value={coins} />} />
      <Tabs label="Boutique" tabs={TABS} current={tab} onChoose={choose} className="store-tabs" />
      {tab === "packs" ? <Packs catalog={catalog} /> : <Mercato catalog={catalog} />}
    </div>
  );
}

function Packs({ catalog }: { catalog: Catalog }) {
  const save = useGame((s) => s.save);
  const update = useGame((s) => s.update);
  const flush = useGame((s) => s.flush);
  const go = useNav((s) => s.go);
  const entered = useScreenEntered();
  const reduce = useReducedMotion();
  const [ticking, setTicking] = useState(false);
  const now = useNow(ticking);

  // Once a pack is on its way, the shelf stays as it was: what is bought must not push the others aside.
  const live = shelfOf(save, now);
  const [left, setLeft] = useState<ShelfItem[] | null>(null);
  const items = left ?? live;
  // The pack in the light is known by its key: one more on the shelf must not put another under the finger.
  const [inView, setInView] = useState(() => {
    const back = cameFrom;
    cameFrom = null;
    return live[back ? backInView(live, back) : firstInView(live, null)]!.key;
  });
  const at = firstInView(items, inView);
  const item = items[at]!;
  useEffect(() => setTicking(item.kind === "free" && !item.ready), [item]);

  const [rates, setRates] = useState(false);
  const [short, setShort] = useState<string | null>(null);
  useEffect(() => {
    if (!short) return;
    const timer = setTimeout(() => setShort(null), SAID_MS);
    return () => clearTimeout(timer);
  }, [short]);

  // The pack in the light, and its way back from an opening given up before it began.
  const pack = useRef<HTMLDivElement | null>(null);
  const packRef = useCallback((el: HTMLDivElement | null) => void (pack.current = el ?? pack.current), []);
  const [gone, setGone] = useState<string | null>(() => (packAirborne() ? item.key : null));
  const landing = useRef(gone !== null);
  useEffect(() => {
    if (!entered || !landing.current) return;
    landing.current = false;
    if (pack.current) landPack(pack.current, () => setGone(null));
    else setGone(null);
  }, [entered]);

  // Not a state: a second press in the same breath must find it closed.
  const leaving = useRef(false);
  const open = () => {
    if (leaving.current) return;
    let pendingId: string | null = item.kind === "waiting" ? item.pendingId : null;
    if (item.kind !== "waiting") {
      update((s) => {
        const next = item.kind === "free"
          ? claimFreePack(s, packRng(s), catalog, new Date())
          : buyPack(s, item.def.id, packRng(s), catalog, Date.now());
        if (next !== s) pendingId = next.pending[next.pending.length - 1]!.id;
        return next;
      });
      if (pendingId) void flush();
    }
    if (!pendingId) return;
    leaving.current = true;
    setLeft(items);
    cameFrom = { key: item.key, pendingId };
    if (!reduce && pack.current) {
      liftPack(pack.current);
      setGone(item.key);
    }
    go({ t: "push", s: { id: "pack", pendingId } });
  };

  const refuse = () => {
    if (item.kind === "sale") setShort(item.key);
  };

  /** The pack itself under the finger: opens what is already the player's, says what the others hold. */
  const pressPack = (pressed: ShelfItem) => {
    if (leaving.current) return;
    if (pressed.kind === "sale") {
      sound.play("tap");
      haptic("selection");
      setRates(true);
    } else if (pressed.kind === "free" && !pressed.ready) {
      sound.play("error");
      haptic("warning");
    } else {
      sound.play("confirm");
      haptic("medium");
      open();
    }
  };

  return (
    <>
      {/* The light comes from above the screen (data-bleed). */}
      <div className="store-sky" data-bleed="" aria-hidden="true">
        <img className="store-beam" src={packArt("beam")} alt="" draggable={false} />
      </div>
      <div className="store-scene">
        <Shelf items={items} index={at} onIndex={(i) => setInView(items[i]!.key)} onPress={pressPack} gone={gone} packRef={packRef} />
        <span className="store-dusk" aria-hidden="true" />
      </div>
      <div className="store-marks" aria-hidden="true">
        {items.map((i, n) => (
          <i key={i.key} data-on={n === at || undefined} />
        ))}
      </div>
      <section key={item.key} className="store-offer" aria-live="polite">
        <h2 className="store-name display">{item.def.name}</h2>
        <p className="store-holds">{packContents(item.def)}</p>
      </section>
      <div className="store-action">
        <Action item={item} now={now} freePackDay={save.economy.freePackDay} short={short === item.key} onOpen={open} onRefused={refuse} />
        <div className="store-rates">
          {packRates(item.def).length > 0 && (
            <Button kind="quiet" onPress={() => setRates(true)}>
              Voir les taux
            </Button>
          )}
        </div>
      </div>
      <RatesSheet def={item.def} pity={save.economy.pity} open={rates} onClose={() => setRates(false)} />
    </>
  );
}

interface ActionProps {
  item: ShelfItem;
  now: Date;
  freePackDay: string | null;
  short: boolean;
  onOpen: () => void;
  onRefused: () => void;
}

function Action({ item, now, freePackDay, short, onOpen, onRefused }: ActionProps) {
  if (item.kind === "free" && !item.ready) {
    const wait = freePackWait(freePackDay, now);
    return (
      <p className="store-wait">
        <span className="label">{"ms" in wait ? "Le prochain dans" : "Le prochain arrive le"}</span>
        <span className="store-clock display num">{"ms" in wait ? clock(wait.ms) : wait.date}</span>
      </p>
    );
  }
  if (item.kind !== "sale") {
    return (
      <Button kind="primary" size="l" className="store-button" onPress={onOpen}>
        Ouvrir
      </Button>
    );
  }
  const missing = item.missing > 0;
  return (
    <Button kind="primary" size="l" className="store-button" disabled={missing} onPress={onOpen} onRefused={onRefused}>
      {missing && short ? (
        `Il manque ${figures.format(item.missing)} pièces`
      ) : (
        <span className="store-price">
          <Coins value={item.def.price} />
        </span>
      )}
    </Button>
  );
}
