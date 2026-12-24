import { useEffect, useRef, useState } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import { useGame } from "../../core/store";
import { msUntilDayAfter } from "../../core/time";
import { haptic } from "../../fx/haptics";
import { useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { claim, isDone, type Objective } from "../../modes/objectives";
import { Backdrop } from "../components/Backdrop";
import { Button } from "../components/Button";
import { Coins } from "../components/Coins";
import { TopBar } from "../components/TopBar";
import { ObjectiveRow, RewardView } from "../objectives/ObjectiveRow";
import { flyCoins } from "../pack/coinFlight";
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
  /** The pack each claim has just given, to be opened from its row. */
  const [packs, setPacks] = useState<Record<string, string>>({});
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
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
    if (pack) {
      setPacks((all) => ({ ...all, [o.id]: pack.id }));
      sound.play("sparkle");
      haptic("success");
    }
    const gained = after.coins - before.coins;
    if (gained === 0 || reduce) return;
    const flight = flyCoins(root.current!, [from], counter.current!);
    if (!flight) return;
    setHeld(gained);
    timer.current = window.setTimeout(() => setHeld(0), FIRST_COIN_MS);
  };

  const row = (o: Objective, order: number) => (
    <ObjectiveRow key={o.id} objective={o} order={order}>
      {o.claimed ? (
        packs[o.id] ? (
          <Button kind="secondary" onPress={() => go({ t: "push", s: { id: "pack", pendingId: packs[o.id]! } })}>Ouvrir</Button>
        ) : (
          <span className="obj-stamp display">Empoché</span>
        )
      ) : (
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
