import { useEffect, useRef, useState } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import { useGame } from "../../core/store";
import { msUntilDayAfter } from "../../core/time";
import { haptic } from "../../fx/haptics";
import { useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import type { PackId } from "../../economy/packs";
import { claim, isDone, type Objective } from "../../modes/objectives";
import { Backdrop } from "../components/Backdrop";
import { Button } from "../components/Button";
import { Coins } from "../components/Coins";
import { TopBar } from "../components/TopBar";
import { ObjectiveRow, RewardView } from "../objectives/ObjectiveRow";
import { flyCoins } from "../pack/coinFlight";
import { coinHold } from "../objectives/coinHold";
import { packArt } from "../components/PackView";
import { clock, useNow } from "./now";

/** The stadium behind the list. */
const BACKDROP = 3;
/** The counter turns as the first coins reach it. */
const FIRST_COIN_MS = 420;

/** The objectives of the day and of the week, and the rewards to take. */
export function Objectives() {
  const catalog = useGame((s) => s.catalog);
  const objectives = useGame((s) => s.save.objectives);
  const balance = useGame((s) => s.save.coins);
  const update = useGame((s) => s.update);
  const flush = useGame((s) => s.flush);
  const go = useNav((s) => s.go);
  const entered = useScreenEntered();
  const reduce = useReducedMotion();
  const now = useNow(true);
  const root = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  /** Coins taken and still in the air. */
  const [held, setHeld] = useState(0);
  /** The rewards taken while the screen is shown, stamped as they are: for a pack, the one to be opened. */
  const [taken, setTaken] = useState<Record<string, { pendingId: string; pack: PackId } | null>>({});
  const [inAir] = useState(() => coinHold(setHeld, FIRST_COIN_MS));
  useEffect(() => () => inAir.clear(), [inAir]);
  useEffect(() => {
    if (entered) sound.play("swap", { volume: 0.5 });
  }, [entered]);

  const back = () => go({ t: "pop" });
  const photo = catalog?.backdrops[BACKDROP % catalog.backdrops.length];
  if (!catalog || !photo) return <TopBar title="Objectifs" onBack={back} />;

  const take = (o: Objective, from: HTMLElement) => {
    const before = useGame.getState().save;
    update((s) => claim(s, o.id, catalog, Date.now()));
    const after = useGame.getState().save;
    if (after === before) return;
    void flush();
    const pack = after.pending.find((p) => !before.pending.includes(p));
    setTaken((all) => ({ ...all, [o.id]: pack ? { pendingId: pack.id, pack: pack.pack } : null }));
    if (pack) {
      sound.play("sparkle");
      haptic("success");
    }
    const gained = after.coins - before.coins;
    if (gained === 0 || reduce) return;
    if (flyCoins(root.current!, [from], counter.current!)) inAir.add(gained);
  };

  const claimed = (o: Objective) => {
    const won = taken[o.id];
    if (!won) return <span className="obj-stamp display" data-fresh={o.id in taken || undefined}>Empoché</span>;
    return (
      <span className="obj-won">
        <img className="obj-won-pack" src={packArt(won.pack)} alt="" draggable={false} />
        <span className="obj-won-open">
          <Button kind="secondary" onPress={() => go({ t: "push", s: { id: "pack", pendingId: won.pendingId } })}>Ouvrir</Button>
        </span>
      </span>
    );
  };

  const row = (o: Objective, order: number) => (
    <ObjectiveRow key={o.id} objective={o} order={order}>
      {o.claimed ? claimed(o) : (
        <>
          <RewardView reward={o.reward} />
          {isDone(o) && (
            <span className="obj-take" data-objective={o.id}>
              <Button kind="primary" sfx="coin" onPress={() => take(o, root.current!.querySelector(`[data-objective="${o.id}"]`)!)}>
                Empocher
              </Button>
            </span>
          )}
        </>
      )}
    </ObjectiveRow>
  );

  return (
    <Backdrop src={photo} still>
      <div ref={root} className="objectives" data-arrived={entered || undefined}>
        <TopBar title="Objectifs" onBack={back} right={<div ref={counter}><Coins value={balance - held} /></div>} />
        {objectives && (
          <div className="obj-scroll">
            <section aria-labelledby="obj-day">
              <header className="obj-head">
                <h2 id="obj-day" className="display"><span className="tick" aria-hidden="true" />Aujourd’hui</h2>
                <p className="obj-left">
                  <span className="label">Nouveaux dans</span>
                  <span className="obj-clock display num">{clock(msUntilDayAfter(objectives.day, now))}</span>
                </p>
              </header>
              <ul className="obj-list">{objectives.daily.map((o, i) => row(o, i))}</ul>
            </section>
            <section aria-labelledby="obj-week">
              <header className="obj-head">
                <h2 id="obj-week" className="display"><span className="tick" aria-hidden="true" />La semaine</h2>
                <p className="obj-left label">Jusqu’à dimanche soir</p>
              </header>
              <ul className="obj-list">{objectives.weekly.map((o, i) => row(o, objectives.daily.length + i))}</ul>
            </section>
          </div>
        )}
      </div>
    </Backdrop>
  );
}
