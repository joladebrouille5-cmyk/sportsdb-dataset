import { animate, motion } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import { bestSlotFor, findSlot } from "../../club/replace";
import { placeCard } from "../../club/squad";
import { useGame } from "../../core/store";
import { RARITY_NAMES, STAT_LABELS, type Card } from "../../data/catalog";
import { forSale, quickSellValue, sellCard } from "../../economy/wallet";
import { spring, useReducedMotion } from "../../fx/motion";
import { Backdrop } from "../components/Backdrop";
import { Button } from "../components/Button";
import { CardView } from "../components/CardView";
import { ClubBadge } from "../components/ClubBadge";
import { Flag } from "../components/Flag";
import { TopBar } from "../components/TopBar";
import { afterSale, useSale } from "./sale";
import { SellSheet } from "./SellSheet";
import { useArrival } from "./squadArrival";
import "./card-detail.css";

const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** One player: his card to lean and turn over, his stats, and where he comes from. */
export function CardDetail({ cardId }: { cardId: string }) {
  const catalog = useGame((s) => s.catalog);
  const card = catalog?.byId.get(cardId);
  const owned = useGame((s) => s.save.owned[cardId]);
  // Once sold, the screen stays as it was while it goes away.
  const kept = useRef({ cardId, owned });
  if (owned || kept.current.cardId !== cardId) kept.current = { cardId, owned };
  const have = kept.current.owned;
  const go = useNav((s) => s.go);
  const reduce = useReducedMotion();
  const entered = useScreenEntered();
  const back = () => go({ t: "pop" });

  if (!catalog || !card) return <TopBar title="Carte" onBack={back} />;
  const club = catalog.clubs[card.club];
  const league = catalog.leagues[card.league];
  // His own club's stadium cannot be had: the catalogue's photos are not named. One per club, always the same.
  const photo = catalog.backdrops[Number(card.club) % catalog.backdrops.length]!;

  return (
    <Backdrop src={photo}>
      <div className="det" data-card-ready="">
        <TopBar title={`Carte ${RARITY_NAMES[card.rarity].toLowerCase()}`} onBack={back} />
        <div className="det-scroll">
          {/* It is put down on the table: comes up from below and settles. */}
          <motion.div
            className="det-card"
            // Not quite transparent while it waits: it is painted, its player on it, before it moves.
            initial={reduce ? false : { opacity: 0.001, y: 48, scale: 0.86 }}
            animate={entered ? { opacity: 1, y: 0, scale: 1 } : undefined}
            transition={spring.card}
          >
            <CardView card={card} size="l" tilt flippable />
          </motion.div>

          <p className="det-status label" data-owned={have ? true : undefined}>
            <span className="tick" aria-hidden="true" />
            {have ? `Dans ton club depuis le ${date.format(have.at)}` : "Pas encore dans ton club"}
          </p>

          {/* The team is football's so far. */}
          {have && card.sport === "foot" && <TeamButton card={card} />}
          {have && <Sell card={card} />}

          <Stats card={card} />

          <dl className="det-from">
            <From label="Club" emblem={<ClubBadge id={card.club} size={44} />} name={club?.name} />
            <From label="Nation" emblem={<Flag iso={card.nation} size={30} />} name={catalog.nations[card.nation]} />
            <From
              label="Championnat"
              emblem={league && <img className="det-league" src={league.logo} alt="" width={44} height={44} />}
              name={league?.name}
            />
          </dl>
        </div>
      </div>
    </Backdrop>
  );
}

/** Puts the player where the team gains the most, then shows the place; or only shows it. */
function TeamButton({ card }: { card: Card }) {
  const catalog = useGame((s) => s.catalog)!;
  const squad = useGame((s) => s.save.squads.foot);
  const at = findSlot(squad, card.id);
  const show = () => {
    const slot = at ?? bestSlotFor(squad, card, catalog);
    if (!at) {
      const next = placeCard(squad, card.id, slot);
      useGame.getState().update((s) => ({ ...s, squads: { ...s.squads, foot: next } }));
    }
    useArrival.setState({ slot });
    useNav.getState().go({ t: "tab", tab: "squad" });
  };
  return (
    <Button kind={at ? "secondary" : "primary"} className="det-team" onPress={show}>
      {at ? "Voir dans l’équipe" : "Mettre dans l’équipe"}
    </Button>
  );
}

const number = new Intl.NumberFormat("fr-FR");

/** « Vendre », which asks first. A card of the team is not for sale: one line says so instead. */
function Sell({ card }: { card: Card }) {
  const [asking, setAsking] = useState(false);
  const [sold, setSold] = useState(false);
  const state = useGame((s) => forSale(s.save, card.id));

  const sell = () => {
    const { save, catalog, update } = useGame.getState();
    if (sold || !catalog || sellCard(save, card.id, catalog) === save) return;
    setSold(true);
    setAsking(false);
    useSale.setState({ from: save.coins });
    update((s) => sellCard(s, card.id, catalog));
    const { stack, go } = useNav.getState();
    go(afterSale(stack));
  };

  if (state === "team") return <p className="det-kept">Retire-la de l’équipe pour pouvoir la vendre.</p>;
  if (state === "no" && !sold) return null;
  return (
    <>
      <Button kind="quiet" className="det-sell" onPress={() => !sold && setAsking(true)}>
        {`Vendre (+${number.format(quickSellValue(card))})`}
      </Button>
      <SellSheet card={card} open={asking} sold={sold} onSell={sell} onClose={() => setAsking(false)} />
    </>
  );
}

function From({ label, emblem, name }: { label: string; emblem: ReactNode; name: string | undefined }) {
  return (
    <div className="det-row">
      <span className="det-emblem">{emblem}</span>
      <dt className="label">{label}</dt>
      <dd className="display">{name}</dd>
    </div>
  );
}

/** The three stats as bars that fill, their figures running up with them. */
function Stats({ card }: { card: Card }) {
  return (
    <dl className="det-stats">
      {STAT_LABELS[card.sport].map((label, i) => (
        <Stat key={label} label={label} value={card.stats[i]!} delay={0.18 + i * 0.09} />
      ))}
    </dl>
  );
}

function Stat({ label, value, delay }: { label: string; value: number; delay: number }) {
  const figure = useRef<HTMLSpanElement>(null);
  const fill = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const entered = useScreenEntered();
  useEffect(() => {
    // Held here: stopping the count calls draw once more, after React has let go of the refs.
    const text = figure.current!;
    const bar = fill.current!;
    const draw = (v: number) => {
      text.textContent = String(Math.round(v));
      bar.style.transform = `scaleX(${v / 99})`;
    };
    if (reduce) {
      draw(value);
      return;
    }
    draw(0);
    if (!entered) return;
    const run = animate(0, value, { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1], onUpdate: draw });
    return () => run.stop();
  }, [value, delay, reduce, entered]);
  return (
    <div className="det-stat" style={{ "--value": value } as CSSProperties}>
      <dt className="label">{label}</dt>
      <dd>
        <span className="det-track" aria-hidden="true">
          <i ref={fill} />
        </span>
        <span ref={figure} className="det-figure display num" aria-hidden="true" />
        <span className="sr-only">{value} sur 99</span>
      </dd>
    </div>
  );
}
