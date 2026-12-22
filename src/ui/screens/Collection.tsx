import { useVirtualizer } from "@tanstack/react-virtual";
import { animate } from "motion/react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { create } from "zustand";
import { useLayers } from "../../app/Layers";
import { useNav } from "../../app/nav";
import { useScreenEntered, useScreenLeft } from "../../app/Stage";
import type { Save } from "../../core/save";
import { useGame } from "../../core/store";
import { RARITY_NAMES, type Card, type Catalog, type Rarity } from "../../data/catalog";
import { filterCards, POSITIONS, sortCards, type CardFilter, type CardSort } from "../../data/filters";
import { haptic } from "../../fx/haptics";
import { useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { Backdrop } from "../components/Backdrop";
import { Button, usePressed } from "../components/Button";
import { cardName, cardVars, CardView } from "../components/CardView";
import { ClubBadge } from "../components/ClubBadge";
import { Flag } from "../components/Flag";
import { closeOnBack } from "../components/Sheet";
import { TopBar } from "../components/TopBar";
import "./collection.css";

const COLUMNS = 3;
/** Gaps of the grid, in pixels: between two columns, and under each row. */
const COL_GAP = 8;
const ROW_GAP = 10;
/** Rows kept mounted beyond the screen on each side: a card takes a while to mount. */
const OVERSCAN = 3;
/** More rows than a phone ever mounts: their places in the list are given out in turn. */
const ROW_POOL = 16;

/** Past this speed, in pixels a second, the list only shows sketches: nobody reads a card going by that fast. */
const RUSHING = 1500;

const number = new Intl.NumberFormat("fr-FR");

/* --- Drawing the cards at the pace of the list ------------------------------------------------------------------
 * Drawing a card takes a slow phone more than a frame. A place mounted while the list moves shows a sketch of the
 * card first (a few boxes), and the sketches are drawn in full one per frame, as soon as the list is slow enough.
 */

const pace = { moving: false, rushing: false, y: 0, time: 0 };
/** The places still sketched, the oldest first. */
const sketches = new Set<() => void>();
let drawing = 0;

/** Draws one sketched place per frame while the list is not rushing. */
function draw(): void {
  if (drawing || pace.rushing || sketches.size === 0) return;
  drawing = requestAnimationFrame(() => {
    drawing = 0;
    const [next] = sketches;
    if (next && !pace.rushing) {
      sketches.delete(next);
      next();
    }
    draw();
  });
}

/** Reads the list's speed from where it is now. */
function follow(y: number): void {
  const now = performance.now();
  // A first move, or one after a rest, has no speed yet.
  const elapsed = now - pace.time;
  pace.rushing = elapsed < 200 && (Math.abs(y - pace.y) / Math.max(elapsed, 8)) * 1000 > RUSHING;
  pace.y = y;
  pace.time = now;
}

/* --- What the screen is showing: kept while a card is open, and from one visit to the next ---------------------- */

interface ViewState {
  filter: CardFilter;
  sort: CardSort;
  searching: boolean;
}

const useView = create<ViewState>(() => ({ filter: { owned: "all" }, sort: "note", searching: false }));
/** Where the list was left, in pixels. Not state: written at every scroll. */
let leftAt = 0;

const setFilter = (patch: Partial<CardFilter>) => useView.setState((v) => ({ filter: { ...v.filter, ...patch } }));

function showSearch(on: boolean): void {
  useView.setState({ searching: on });
  if (!on) setFilter({ q: undefined });
}

/** A light tick in the ear and the hand, for every choice of this screen. */
function tick(): void {
  sound.play("tap", { volume: 0.7 });
  haptic("selection");
}

/* --- Words ----------------------------------------------------------------------------------------------------- */

const OWNED: Array<{ id: CardFilter["owned"]; label: string }> = [
  { id: "all", label: "Tous" },
  { id: "owned", label: "Mes cartes" },
  { id: "missing", label: "Manquants" },
];

const SORTS: Array<{ id: CardSort; label: string; short: string }> = [
  { id: "note", label: "Meilleures notes", short: "Note" },
  { id: "recent", label: "Dernières arrivées", short: "Récent" },
  { id: "name", label: "Ordre alphabétique", short: "A–Z" },
  { id: "pos", label: "Du gardien à la pointe", short: "Poste" },
];

const POSITION_NAMES: Record<string, string> = {
  G: "Gardien", DD: "Défenseur droit", DC: "Défenseur central", DG: "Défenseur gauche", MDC: "Milieu défensif",
  MC: "Milieu central", MOC: "Meneur de jeu", AD: "Ailier droit", AG: "Ailier gauche", BU: "Avant-centre",
};

type PickerKind = "league" | "club" | "nation" | "pos" | "rarity" | "sort";

const KINDS: Array<{ id: Exclude<PickerKind, "sort">; label: string; title: string }> = [
  { id: "league", label: "Championnat", title: "Championnat" },
  { id: "club", label: "Club", title: "Club" },
  { id: "nation", label: "Nation", title: "Nation" },
  { id: "pos", label: "Poste", title: "Poste" },
  { id: "rarity", label: "Rareté", title: "Rareté" },
];

/** The value of a filter, as its chip says it. */
function valueName(kind: Exclude<PickerKind, "sort">, f: CardFilter, catalog: Catalog): string | undefined {
  if (kind === "league") return f.league && catalog.leagues[f.league]?.short;
  if (kind === "club") return f.club && catalog.clubs[f.club]?.name;
  if (kind === "nation") return f.nation && catalog.nations[f.nation];
  if (kind === "pos") return f.pos;
  return f.rarity === undefined ? undefined : RARITY_NAMES[f.rarity];
}

/* --- The screen ------------------------------------------------------------------------------------------------ */

/** Every player of the catalogue: the ones of the club as cards, the others as shapes to go and get. */
export function Collection() {
  const catalog = useGame((s) => s.catalog);
  const owned = useGame((s) => s.save.owned);
  // The stadium of the screen: the same at each visit.
  const photo = catalog?.backdrops[8 % catalog.backdrops.length];
  const count = useMemo(
    () => (catalog ? Object.keys(owned).filter((id) => catalog.byId.has(id)).length : 0),
    [catalog, owned],
  );

  // The card's screen is fetched before it is asked for: opening the first card would blink on an empty screen.
  useEffect(() => void import("./CardDetail"), []);

  const page = (
    <div className="col">
      <TopBar title="Collection" right={catalog && <Counter owned={count} total={catalog.cards.length} />} />
      {catalog ? <Album catalog={catalog} owned={owned} /> : <p className="col-wait label">Chargement</p>}
    </div>
  );
  return photo ? <Backdrop src={photo}>{page}</Backdrop> : page;
}

/** « 214 / 2 456 », the first figure running up to its value. */
function Counter({ owned, total }: { owned: number; total: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const write = (n: number) => (el.textContent = number.format(Math.round(n)));
    if (reduce) {
      write(owned);
      return;
    }
    const run = animate(0, owned, { duration: 0.7, ease: [0.22, 1, 0.36, 1], onUpdate: write });
    return () => run.stop();
  }, [owned, reduce]);
  return (
    <p className="col-count display" aria-label={`${owned} cartes sur ${total}`}>
      {/* Room for the final figure from the start, so that the line does not move while it runs. */}
      <span ref={ref} className="col-count-owned num" style={{ minWidth: `${number.format(owned).length}ch` }} />
      <span className="col-count-total num">{`\u202f/\u202f${number.format(total)}`}</span>
    </p>
  );
}

function Album({ catalog, owned }: { catalog: Catalog; owned: Save["owned"] }) {
  const filter = useView((v) => v.filter);
  const sort = useView((v) => v.sort);
  const sorted = useMemo(() => sortCards(catalog.cards, sort, owned), [catalog, sort, owned]);
  const cards = useMemo(() => filterCards(sorted, filter, owned), [sorted, filter, owned]);
  return (
    <>
      <Tools catalog={catalog} />
      <Grid catalog={catalog} owned={owned} cards={cards} view={`${sort}:${JSON.stringify(filter)}`} />
    </>
  );
}

/* --- Above the list: whose cards, search, order, filters ------------------------------------------------------- */

function Tools({ catalog }: { catalog: Catalog }) {
  const filter = useView((v) => v.filter);
  const sort = useView((v) => v.sort);
  const searching = useView((v) => v.searching);
  const openSheet = useLayers((s) => s.openSheet);
  const open = (kind: PickerKind, title: string) => {
    tick();
    openSheet(title, <Picker kind={kind} />);
  };

  const search = (on: boolean) => {
    tick();
    showSearch(on);
  };
  // The Android back button closes the search before it leaves the screen.
  // Not while a card is coming in over this screen: Retour then turns the card back.
  const entered = useScreenEntered();
  const gone = useScreenLeft();
  useEffect(() => {
    if (searching && entered && !gone) return closeOnBack(() => showSearch(false));
  }, [searching, entered, gone]);

  return (
    <div className="col-tools">
      {searching ? (
        <div className="col-row">
          <label className="col-search cut cut-line">
            <SearchIcon />
            <input
              type="search"
              value={filter.q ?? ""}
              placeholder="Nom du joueur"
              aria-label="Chercher un joueur"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              // Opened by a tap on the glass: the keyboard comes with it. Not on the way back from a card.
              autoFocus={!filter.q}
              onChange={(e) => setFilter({ q: e.target.value || undefined })}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
          </label>
          <Tool label="Fermer la recherche" onPress={() => search(false)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M6 6 18 18M18 6 6 18" />
            </svg>
          </Tool>
        </div>
      ) : (
        <div className="col-row">
          <div className="col-owned cut cut-line" role="group" aria-label="Cartes montrées">
            <span
              className="col-owned-mark"
              aria-hidden="true"
              style={{ transform: `translateX(${OWNED.findIndex((o) => o.id === filter.owned) * 100}%)` }}
            />
            {OWNED.map((o) => (
              <button
                key={o.id}
                type="button"
                data-owned={o.id}
                aria-pressed={filter.owned === o.id}
                onClick={() => {
                  tick();
                  setFilter({ owned: o.id });
                }}
              >
                {o.label}
              </button>
            ))}
          </div>
          <Tool label="Chercher un joueur" name="search" onPress={() => search(true)}>
            <SearchIcon />
          </Tool>
        </div>
      )}
      <div className="col-chips" data-scroll-x="">
        <Chip name="sort" onPress={() => open("sort", "Classement")}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M8 4v15m-4-4 4 4 4-4M16 20V5m-4 4 4-4 4 4" />
          </svg>
          {SORTS.find((s) => s.id === sort)!.short}
        </Chip>
        {KINDS.map((k) => {
          const value = valueName(k.id, filter, catalog);
          // Rarity is chosen on the tally: its chip is only there to say so, and to take it off, further down.
          if (k.id === "rarity" && value === undefined) return null;
          return (
            <Chip
              key={k.id}
              name={k.id}
              active={value !== undefined}
              onPress={() => open(k.id, k.title)}
              onClear={
                value === undefined
                  ? undefined
                  : () => {
                      tick();
                      setFilter({ [k.id]: undefined });
                    }
              }
              clearLabel={`Retirer le filtre ${k.label}`}
            >
              {value ?? k.label}
            </Chip>
          );
        })}
      </div>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm4.8 11.3L20 20" />
    </svg>
  );
}

function Tool({ label, name, onPress, children }: { label: string; name?: string; onPress: () => void; children: ReactNode }) {
  const pressed = usePressed();
  return (
    <button type="button" className="col-tool cut cut-line" aria-label={label} data-tool={name} onClick={onPress} {...pressed}>
      {children}
    </button>
  );
}

interface ChipProps {
  name: string;
  active?: boolean;
  onPress: () => void;
  onClear?: () => void;
  clearLabel?: string;
  children: ReactNode;
}

function Chip({ name, active = false, onPress, onClear, clearLabel, children }: ChipProps) {
  const pressed = usePressed();
  return (
    <span className="col-chip cut" data-active={active || undefined} data-chip={name}>
      <button type="button" className="col-chip-open" onClick={onPress} {...pressed}>
        {children}
      </button>
      {onClear && (
        <button type="button" className="col-chip-clear" aria-label={clearLabel} onClick={onClear}>
          <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
            <path d="M5 5 19 19M19 5 5 19" />
          </svg>
        </button>
      )}
    </span>
  );
}

/* --- The sheets of choices --------------------------------------------------------------------------------------- */

interface Option {
  key: string;
  label: string;
  lead?: ReactNode;
  /** Owned and total players behind this choice. */
  tally?: [number, number];
  selected: boolean;
  choose: () => void;
}

function Picker({ kind }: { kind: PickerKind }) {
  const catalog = useGame((s) => s.catalog)!;
  const owned = useGame((s) => s.save.owned);
  const filter = useView((v) => v.filter);
  const sort = useView((v) => v.sort);
  const close = useLayers((s) => s.closeSheet);

  const options = useMemo((): Option[] => {
    const tallies = new Map<string, [number, number]>();
    const of: Record<PickerKind, (c: Card) => string> = {
      league: (c) => c.league, club: (c) => c.club, nation: (c) => c.nation, pos: (c) => c.pos,
      rarity: (c) => String(c.rarity), sort: () => "",
    };
    for (const c of catalog.cards) {
      const key = of[kind](c);
      const t = tallies.get(key) ?? [0, 0];
      if (Object.hasOwn(owned, c.id)) t[0]++;
      t[1]++;
      tallies.set(key, t);
    }
    const pick = (patch: Partial<CardFilter>) => () => {
      tick();
      setFilter(patch);
      close();
    };
    const option = (key: string, label: string, selected: boolean, patch: Partial<CardFilter>, lead?: ReactNode) => ({
      key, label, selected, lead, tally: tallies.get(key), choose: pick(patch),
    });
    const byLabel = (a: Option, b: Option) => a.label.localeCompare(b.label, "fr");

    switch (kind) {
      case "sort":
        return SORTS.map((s) => ({
          key: s.id,
          label: s.label,
          selected: sort === s.id,
          choose: () => {
            tick();
            useView.setState({ sort: s.id });
            close();
          },
        }));
      case "league":
        return Object.values(catalog.leagues).map((l) =>
          option(l.id, l.name, filter.league === l.id, {
            league: l.id,
            // A club of another league would leave nothing to show.
            club: filter.club && catalog.clubs[filter.club]?.league === l.id ? filter.club : undefined,
          }, <img className="col-logo" src={l.logo} alt="" width={28} height={28} />),
        );
      case "club":
        return Object.values(catalog.clubs)
          .filter((c) => tallies.has(c.id) && (!filter.league || c.league === filter.league))
          .map((c) => option(c.id, c.name, filter.club === c.id, { club: c.id }, <ClubBadge id={c.id} size={28} />))
          .sort(byLabel);
      case "nation":
        return Object.entries(catalog.nations)
          .filter(([iso]) => tallies.has(iso))
          .map(([iso, name]) => option(iso, name, filter.nation === iso, { nation: iso }, <Flag iso={iso} size={18} />))
          .sort(byLabel);
      case "pos":
        return POSITIONS.map((p) =>
          option(p, POSITION_NAMES[p]!, filter.pos === p, { pos: p }, <span className="col-pos display">{p}</span>),
        );
      case "rarity":
        return ([3, 2, 1, 0] as Rarity[]).map((r) =>
          option(String(r), RARITY_NAMES[r], filter.rarity === r, { rarity: r }, <Swatch rarity={r} />),
        );
    }
  }, [kind, catalog, owned, filter, sort, close]);

  return (
    <ul className="col-options">
      {options.map((o) => (
        <li key={o.key}>
          <button type="button" aria-pressed={o.selected} data-option={o.key} onClick={o.choose}>
            {o.lead && <span className="col-options-lead">{o.lead}</span>}
            <span className="col-options-label">{o.label}</span>
            {o.tally && (
              <span className="col-options-tally num">
                <b>{number.format(o.tally[0])}</b>
                {`\u202f/\u202f${number.format(o.tally[1])}`}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

const MATERIALS = ["mat-bronze", "mat-silver", "mat-gold", "mat-obsidian"] as const;

/** A rarity as an object: a small card of its material. */
function Swatch({ rarity }: { rarity: Rarity }) {
  return <span className={`col-swatch ${MATERIALS[rarity]}`} data-rarity={rarity} aria-hidden="true" />;
}

/** The club's tally by rarity, at the head of the list. A tap shows that rarity alone. */
function Board({ catalog, owned }: { catalog: Catalog; owned: Save["owned"] }) {
  const rarity = useView((v) => v.filter.rarity);
  const tallies = useMemo(
    () =>
      ([3, 2, 1, 0] as Rarity[]).map((r) => {
        const cards = catalog.byRarity.get(r) ?? [];
        return { r, have: cards.filter((c) => Object.hasOwn(owned, c.id)).length, all: cards.length };
      }),
    [catalog, owned],
  );
  return (
    <div className="col-board" role="group" aria-label="Tes cartes par rareté">
      {tallies.map(({ r, have, all }) => (
        <button
          key={r}
          type="button"
          className="col-tally"
          data-rarity={r}
          data-dim={(rarity !== undefined && rarity !== r) || undefined}
          aria-pressed={rarity === r}
          onClick={() => {
            tick();
            setFilter({ rarity: rarity === r ? undefined : r });
          }}
        >
          <Swatch rarity={r} />
          <span className="col-tally-figures">
            <span className="col-tally-have display num">{number.format(have)}</span>
            <span className="col-tally-all num">{`/\u202f${number.format(all)}`}</span>
          </span>
          <span className="label">{RARITY_NAMES[r]}</span>
          <span className="col-tally-bar" aria-hidden="true">
            <i style={{ "--share": all ? have / all : 0 } as CSSProperties} />
          </span>
        </button>
      ))}
    </div>
  );
}

/* --- The list ------------------------------------------------------------------------------------------------------ */

interface GridProps {
  catalog: Catalog;
  owned: Save["owned"];
  cards: Card[];
  /** What is being shown: a new value sends the list back to its top. */
  view: string;
}

function Grid({ catalog, owned, cards, view }: GridProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  /** The grid's width, and where it starts in the scrolled content. */
  const [box, setBox] = useState({ width: 0, top: 0 });
  const rows = Math.ceil(cards.length / COLUMNS);
  const cardWidth = Math.max(0, (box.width - COL_GAP * (COLUMNS - 1)) / COLUMNS);
  const rowHeight = cardWidth * 1.46 + ROW_GAP;

  const virtual = useVirtualizer({
    count: box.width ? rows : 0,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    overscan: OVERSCAN,
    scrollMargin: box.top,
    initialOffset: () => leftAt,
  });

  // Where the grid is and how wide: after every render (another list, the tally leaving for a search) and when the
  // screen changes size.
  const measured = useRef(box);
  const measure = useCallback(() => {
    const el = grid.current;
    const was = measured.current;
    // Set only when it changes: a state set at each layout effect, even to its own value, would loop.
    if (el && (was.width !== el.clientWidth || was.top !== el.offsetTop)) {
      setBox((measured.current = { width: el.clientWidth, top: el.offsetTop }));
    }
  }, []);
  useLayoutEffect(measure);
  useEffect(() => {
    const watch = new ResizeObserver(measure);
    watch.observe(scroller.current!);
    return () => watch.disconnect();
  }, [measure]);

  useLayoutEffect(() => virtual.measure(), [virtual, rowHeight]);

  // Another list starts at its top; the same one, coming back from a card, where it was left.
  const shown = useRef<string | null>(null);
  const restored = useRef(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !box.width) return;
    if (!restored.current) {
      restored.current = true;
      el.scrollTop = leftAt;
    } else if (shown.current !== view) {
      el.scrollTop = leftAt = 0;
    }
    shown.current = view;
  }, [view, box.width]);

  // A list that replaces another slides in; the one the screen opens with is already there.
  const opened = useRef<string | null>(view);
  if (opened.current !== view) opened.current = null;

  // The light that crosses the cards rests while the list moves (collection.css): it costs frames.
  // Going back to where the list was left is not scrolling it: the cards are there at once, not sketched.
  const arriving = useRef<number | null>(leftAt);
  const moving = virtual.isScrolling && arriving.current === null;
  // Set while rendering: the places of this very render read it.
  pace.moving = moving;
  useEffect(() => {
    if (moving) return;
    pace.rushing = false;
    draw();
  }, [moving]);
  const searching = useView((v) => v.searching);

  return (
    <div
      ref={scroller}
      className="col-scroll"
      data-moving={moving || undefined}
      data-collection-ready={box.width > 0 || undefined}
      onScroll={(e) => {
        const y = e.currentTarget.scrollTop;
        if (restored.current) leftAt = y;
        if (arriving.current !== null && Math.abs(y - arriving.current) < 2) return;
        arriving.current = null;
        follow(y);
        draw();
      }}
    >
      {/* The search has the screen to itself: the tally would push its results under the keyboard. */}
      {!searching && <Board catalog={catalog} owned={owned} />}
      <p className="col-found label">
        {cards.length === 1 ? "1 joueur" : `${number.format(cards.length)} joueurs`}
      </p>
      {cards.length === 0 && <Empty />}
      {/* Keyed by what it shows. */}
      <div key={view} ref={grid} className="col-grid" data-changed={opened.current === null || undefined} style={{ height: virtual.getTotalSize(), "--u": `${cardWidth / 100}px` } as CSSProperties}>
        {virtual.getVirtualItems().map((row, _, mounted) => (
          <div
            // A row that leaves lends its boxes to the one that comes in: cheaper than building new ones.
            key={row.index % Math.max(ROW_POOL, mounted.length)}
            className="col-cards"
            style={{ transform: `translateY(${row.start - virtual.options.scrollMargin}px)` }}
          >
            {cards.slice(row.index * COLUMNS, (row.index + 1) * COLUMNS).map((card, column) => (
              <Cell key={column} card={card} owned={Object.hasOwn(owned, card.id)} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Nothing to show: says why, and gives the way out. */
function Empty() {
  const filter = useView((v) => v.filter);
  const narrowed = [filter.league, filter.club, filter.nation, filter.pos, filter.rarity].some((v) => v !== undefined);
  const q = filter.q?.trim();
  let text = "Aucun joueur ne réunit ces critères.";
  if (q) text = `Aucun joueur pour «\u00a0${q}\u00a0».`;
  else if (filter.owned === "owned" && !narrowed) text = "Ton club n’a pas encore de joueur. Repère ceux que tu veux.";
  else if (filter.owned === "owned") text = "Aucune de tes cartes ne réunit ces critères.";
  else if (filter.owned === "missing") text = "Il ne te manque personne ici.";
  return (
    <div className="col-empty">
      <p>{text}</p>
      <Button
        kind="secondary"
        onPress={() => {
          useView.setState({ filter: { owned: "all" }, searching: false });
        }}
      >
        Voir tous les joueurs
      </Button>
    </div>
  );
}

function preload(src: string): void {
  const img = new Image();
  // As the card asks for it (CardView), so that it is fetched once.
  img.crossOrigin = "anonymous";
  img.src = src;
  void img.decode().catch(() => {});
}

/** One place of the album: a card of the club, or the shape of a player still to get. */
const Cell = memo(function Cell({ card, owned }: { card: Card; owned: boolean }) {
  const pressed = usePressed();
  // Which card this place has drawn: it is given another one as the list moves.
  const [drawn, setDrawn] = useState(() => (pace.moving ? "" : card.id));
  if (!pace.moving && drawn !== card.id) setDrawn(card.id);
  const sketched = pace.moving && drawn !== card.id;
  /** Drawn after a sketch: it comes in with a short fade. */
  const filled = useRef("");
  if (sketched) filled.current = card.id;
  useEffect(() => {
    if (drawn === card.id) return;
    const fill = () => setDrawn(card.id);
    sketches.add(fill);
    draw();
    return () => void sketches.delete(fill);
  }, [drawn, card.id]);
  return (
    <button
      type="button"
      className="col-cell"
      data-card={card.id}
      data-owned={owned || undefined}
      data-filled={(filled.current === card.id && !sketched) || undefined}
      aria-label={`${card.name}, ${card.note}, ${RARITY_NAMES[card.rarity]}, ${owned ? "dans ton club" : "à trouver"}`}
      onClick={() => {
        tick();
        useNav.getState().go({ t: "push", s: { id: "card", cardId: card.id } });
      }}
      {...pressed}
      onPointerDown={(e) => {
        pressed.onPointerDown(e);
        // The large photo of the card starts to load as the finger lands.
        if (card.imgHi) preload(card.imgHi);
      }}
    >
      {sketched ? <Sketch card={card} owned={owned} /> : owned ? <CardView card={card} size="s" /> : <Missing card={card} />}
    </button>
  );
});

/** A card before it is drawn: its shape and material, the rating and the name. */
function Sketch({ card, owned }: { card: Card; owned: boolean }) {
  const { last, fontSize } = cardName(card, "s");
  return (
    <span className="ghost" data-rarity={card.rarity} data-solid={owned || undefined} aria-hidden="true">
      <span className="ghost-edge" />
      {!owned && <span className="ghost-face" />}
      <span className="ghost-note display">{card.note}</span>
      <span className="ghost-name display" style={{ fontSize: `max(11px, var(--u) * ${fontSize})` }}>
        {last}
      </span>
    </span>
  );
}

/** A player the club does not have: his shape, his rating and his name, on a bare plate edged with his rarity. */
function Missing({ card }: { card: Card }) {
  const { last, fontSize } = cardName(card, "s");
  const mask = `url("${card.img}")`;
  return (
    <span className="ghost" data-rarity={card.rarity} style={cardVars(card)} aria-hidden="true">
      <span className="ghost-edge" />
      <span className="ghost-face" />
      <span className="ghost-shape" style={{ WebkitMaskImage: mask, maskImage: mask }} />
      <span className="ghost-note display">{card.note}</span>
      <span className="ghost-pos display">{card.pos}</span>
      <span className="ghost-from">
        <ClubBadge id={card.club} size={48} />
        <Flag iso={card.nation} size={24} />
      </span>
      <span className="ghost-name display" style={{ fontSize: `max(11px, var(--u) * ${fontSize})` }}>
        {last}
      </span>
      <span className="ghost-rarity">{RARITY_NAMES[card.rarity]}</span>
    </span>
  );
}
