import { useState, type CSSProperties, type ReactNode } from "react";
import { useLayers } from "../../app/Layers";
import type { TabId } from "../../app/nav";
import { CREST_PATTERNS, CREST_SHAPES, type Crest } from "../../club/crest";
import { useGame } from "../../core/store";
import { RARITY_NAMES, STAT_LABELS, type Catalog } from "../../data/catalog";
import { Backdrop } from "../components/Backdrop";
import { Button } from "../components/Button";
import { CardView } from "../components/CardView";
import { ClubBadge } from "../components/ClubBadge";
import { CrestView } from "../components/CrestView";
import { Coins } from "../components/Coins";
import { Flag } from "../components/Flag";
import { MiniCard } from "../components/MiniCard";
import { NavBar } from "../components/NavBar";
import { Sheet } from "../components/Sheet";
import { TopBar } from "../components/TopBar";
import "./kit.css";

/*
 * Review screen of the visual system, opened by ?kit in development: every base component in each of its states,
 * with the game's real content.
 */

const TABS: TabId[] = ["hub", "squad", "store", "collection", "season"];
const SPORTS = [
  ["Foot", "--foot"], ["Basket", "--basket"], ["Tennis", "--tennis"], ["Cyclisme", "--cyclisme"],
  ["F1", "--f1"], ["Combat", "--combat"], ["Catch", "--catch"],
] as const;
const NATIONS = ["fr", "gb-eng", "br", "ma", "sn", "jp"];
const FLAG_SIZES = [12, 16, 24, 36];
// Arsenal, Real Madrid, Bayern Munich, Inter Milan, Paris Saint-Germain, Lens, Juventus, Borussia Dortmund.
const CLUBS = ["133604", "133738", "133664", "133681", "133714", "133822", "133676", "133650"];
const BADGE_SIZES = [24, 32, 48, 64];

/** One player per material: Alex Freeman, Ransford-Yeboah Königsdörffer (the longest name), Aubameyang, Kane. */
const LARGE = ["foot:34196608", "foot:34194308", "foot:34154871", "foot:34146220"];
/**
 * A goalkeeper (Courtois), the longest names (Nicolussi Caviglia, Alexander-Arnold, Maitland-Niles), a portrait that
 * leans (Hudson-Odoi), a white crest (Grabara) and the four materials side by side.
 */
const SMALL = [
  "foot:34145514", "foot:34175829", "foot:34161593", "foot:34145444", "foot:34170137", "foot:34173679",
  "foot:34196608", "foot:34194308", "foot:34154871",
];
const MEDIUM = ["foot:34196608", "foot:34175829", "foot:34154871", "foot:34145514"];
/** Two players shown in turn by the same card. */
const PAGED = ["foot:34146220", "foot:34154871"];

/** The packs as the spec prices them (spec 8). */
const PACKS = {
  classique: { title: "Pack Classique", price: 1000, content: "5 cartes, dont au moins 1 Or." },
  elite: { title: "Pack Élite", price: 7500, content: "5 cartes, dont au moins 1 Élite." },
};

/** One crest per shape and pattern, in the colours clubs wear. */
const KIT_CRESTS: Crest[] = (
  [
    ["ecu", "rayures", "#c8102e", "#f7f5f0", "#f7f5f0", "FCO"],
    ["rond", "quartiers", "#0b1f4d", "#6cb4e4", "#f7f5f0", "RA"],
    ["bouclier", "tierce", "#7a1431", "#6cb4e4", "#ffd100", "ASV"],
    ["losange", "chevron", "#ffd100", "#121212", "#121212", "USM"],
    ["hexa", "bande", "#0b4f30", "#f7f5f0", "#f7f5f0", "SN"],
    ["fanion", "uni", "#f26a1b", "#121212", "#121212", "MWM"],
  ] as const
).map(([shape, pattern, c1, c2, c3, mono]) => ({ shape, pattern, c1, c2, c3, mono, stars: 0 }));

const noop = () => {};

export function Kit() {
  const catalog = useGame((s) => s.catalog);
  return catalog ? <KitScreen catalog={catalog} /> : null;
}

function KitScreen({ catalog }: { catalog: Catalog }) {
  const coins = useGame((s) => s.save.coins);
  const openSheet = useLayers((s) => s.openSheet);
  const closeSheet = useLayers((s) => s.closeSheet);
  const [photo, setPhoto] = useState(0);
  const [tab, setTab] = useState<TabId>("collection");
  const [sheet, setSheet] = useState(false);
  const [wallet, setWallet] = useState(2650);
  const [paged, setPaged] = useState(0);
  const backdrops = catalog.backdrops;
  const star = catalog.byRarity.get(3)?.[0] ?? catalog.cards[0]!;
  const card = (id: string) => catalog.byId.get(id)!;

  return (
    <Backdrop src={backdrops[photo]!}>
      <div className="kit" data-kit-ready="">
        <TopBar title="Kit" right={<Coins value={coins} />} />
        <div className="kit-scroll">
          <Section id="kit-typo" title="Typo et matières">
            <div className="kit-star">
              <div className="kit-star-note">
                <span className="display fs-72 note-gold">{star.note}</span>
                <span className="display fs-24">{star.pos}</span>
              </div>
              <div className="kit-star-id">
                <p className="display display-line fs-48 kit-star-name">{star.short}</p>
                <p className="kit-star-from">
                  <Flag iso={star.nation} size={12} />
                  <ClubBadge id={star.club} size={24} />
                  <span className="muted">{catalog.clubs[star.club]?.name}</span>
                </p>
                <p className="label">{RARITY_NAMES[star.rarity]}</p>
              </div>
            </div>
            <dl className="kit-stats">
              {STAT_LABELS.foot.map((label, i) => (
                <div key={label}>
                  <dt className="label">{label}</dt>
                  <dd className="display fs-32">{star.stats[i]}</dd>
                </div>
              ))}
            </dl>
            <div className="kit-materials">
              <div className="kit-swatch mat-gold cut">Or brossé</div>
              <div className="kit-swatch mat-glass cut cut-line">Verre fumé</div>
              <div className="kit-swatch mat-ink grain cut cut-line">Encre</div>
            </div>
            <ul className="kit-sports">
              {SPORTS.map(([name, colour]) => (
                <li key={name} style={{ "--sport": `var(${colour})` } as CSSProperties}>
                  <span className="tick" aria-hidden="true" />
                  {name}
                </li>
              ))}
            </ul>
          </Section>

          <Section id="kit-boutons" title="Boutons">
            <Specimen label="Principal">
              <Button kind="primary" size="l" onPress={noop}>Ouvrir le pack</Button>
              <Button kind="primary" onPress={noop}>Jouer la journée 4</Button>
            </Specimen>
            <Specimen label="Secondaire">
              <Button kind="secondary" size="l" onPress={noop}>Équipe auto</Button>
              <Button kind="secondary" onPress={noop}>Voir les taux</Button>
            </Specimen>
            <Specimen label="Discret">
              <Button kind="quiet" size="l" onPress={noop}>Plus tard</Button>
              <Button kind="quiet" onPress={noop}>Passer</Button>
            </Specimen>
            <Specimen label="Refusé">
              <Button kind="primary" size="l" disabled onPress={noop}>Pack Élite</Button>
              <Button kind="secondary" disabled onPress={noop}>Vendre</Button>
              <Button kind="quiet" disabled onPress={noop}>Passer</Button>
            </Specimen>
            <Specimen label="Appuyé">
              <Button kind="primary" className="is-pressed" onPress={noop}>Ouvrir le pack</Button>
              <Button kind="secondary" className="is-pressed" onPress={noop}>Équipe auto</Button>
              <Button kind="quiet" className="is-pressed" onPress={noop}>Plus tard</Button>
            </Specimen>
          </Section>

          <Section id="kit-feuille" title="Feuille">
            <Specimen>
              <Button kind="secondary" onPress={() => setSheet(true)}>{PACKS.classique.title}</Button>
              <Button
                kind="quiet"
                onPress={() =>
                  openSheet(PACKS.elite.title, <PackOffer pack={PACKS.elite} coins={coins} onDone={closeSheet} />)
                }
              >
                {PACKS.elite.title}
              </Button>
            </Specimen>
          </Section>

          <Section id="kit-barre" title="Barre du haut">
            <div className="kit-frame kit-frame--bar cut cut-line">
              <Backdrop src={backdrops[2]!}>
                <TopBar title="Équipe" />
              </Backdrop>
            </div>
            <div className="kit-frame kit-frame--bar cut cut-line">
              <Backdrop src={backdrops[4]!}>
                <TopBar title="Boutique" onBack={noop} />
              </Backdrop>
            </div>
            <div className="kit-frame kit-frame--bar cut cut-line">
              <Backdrop src={backdrops[7]!}>
                <TopBar title={catalog.clubs["133714"]?.name ?? "Paris Saint-Germain"} onBack={noop} right={<Coins value={coins} />} />
              </Backdrop>
            </div>
          </Section>

          <Section id="kit-nav" title="Barre de navigation">
            {TABS.map((t) => (
              <div
                key={t}
                className="kit-navbar"
                ref={(el) => {
                  // Specimens only: the working bar is the one at the bottom of the screen.
                  if (el) el.inert = true;
                }}
              >
                <NavBar current={t} />
              </div>
            ))}
          </Section>

          <Section id="kit-pieces" title="Pièces">
            <p className="kit-wallet">
              <Coins value={wallet} />
            </p>
            <Specimen>
              <Button kind="secondary" sfx="coin" onPress={() => setWallet((w) => w + 350)}>Victoire, +350</Button>
              <Button kind="quiet" disabled={wallet < 1000} onPress={() => setWallet((w) => w - 1000)}>
                {"Pack Classique, −1\u202f000"}
              </Button>
            </Specimen>
          </Section>

          <Section id="kit-drapeaux" title="Drapeaux">
            <ul className="kit-flags">
              {NATIONS.map((iso) => (
                <li key={iso}>
                  <span className="kit-flags-name">{catalog.nations[iso]}</span>
                  {FLAG_SIZES.map((s) => (
                    <Flag key={s} iso={iso} size={s} />
                  ))}
                </li>
              ))}
            </ul>
          </Section>

          <Section id="kit-blasons" title="Blasons">
            <div className="kit-badge-sizes">
              {BADGE_SIZES.map((s) => (
                <ClubBadge key={s} id={CLUBS[0]!} size={s} />
              ))}
            </div>
            <ul className="kit-badges">
              {CLUBS.map((id) => (
                <li key={id}>
                  <ClubBadge id={id} size={48} />
                  <span>{catalog.clubs[id]?.name}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="kit-ecussons" title="Écussons de club">
            <Specimen label="Les 6 formes">
              {CREST_SHAPES.map((shape, i) => (
                <CrestView key={shape} crest={{ ...KIT_CRESTS[i]!, shape }} size={48} />
              ))}
            </Specimen>
            <Specimen label="Les 6 motifs">
              {CREST_PATTERNS.map((pattern) => (
                <CrestView key={pattern} crest={{ ...KIT_CRESTS[0]!, pattern }} size={48} />
              ))}
            </Specimen>
            <Specimen label="Sur 20 px">
              {KIT_CRESTS.map((c, i) => (
                <CrestView key={i} crest={c} size={20} />
              ))}
            </Specimen>
            <Specimen label="Sur 120 px">
              {KIT_CRESTS.map((c, i) => (
                <CrestView key={i} crest={c} size={120} />
              ))}
              <CrestView crest={{ ...KIT_CRESTS[1]!, stars: 3 }} size={120} />
              <CrestView crest={{ ...KIT_CRESTS[3]!, pattern: "uni" }} size={120} />
            </Specimen>
          </Section>

          <Section id="kit-fonds" title="Fonds">
            <div className="kit-frames">
              <div className="kit-frame kit-frame--screen cut cut-line">
                <Backdrop src={backdrops[6]!}>
                  <div className="kit-frame-screen">
                    <TopBar title="Club" />
                    <Button kind="primary" onPress={noop}>Jouer</Button>
                  </div>
                </Backdrop>
              </div>
              <div className="kit-frame kit-frame--screen cut cut-line">
                <Backdrop src={backdrops[11]!}>
                  <div className="kit-frame-screen">
                    <TopBar title="Saison" />
                    <Button kind="secondary" onPress={noop}>Classement</Button>
                  </div>
                </Backdrop>
              </div>
            </div>
            <Specimen label={`Fond de l’écran\u00a0: ${photo + 1} sur ${backdrops.length}`}>
              <Button kind="secondary" onPress={() => setPhoto((p) => (p + backdrops.length - 1) % backdrops.length)}>
                Précédent
              </Button>
              <Button kind="secondary" onPress={() => setPhoto((p) => (p + 1) % backdrops.length)}>
                Suivant
              </Button>
            </Specimen>
          </Section>

          <Section id="kit-cartes" title="Cartes">
            <div className="kit-cards kit-cards--l">
              {LARGE.map((id) => (
                <CardView key={id} card={card(id)} size="l" tilt flippable />
              ))}
            </div>
          </Section>

          <Section id="kit-grille" title="Cartes en grille">
            <div className="kit-cards kit-cards--s">
              {SMALL.map((id) => (
                <CardView key={id} card={card(id)} size="s" flippable />
              ))}
            </div>
            <div className="kit-cards kit-cards--m">
              {MEDIUM.map((id) => (
                <CardView key={id} card={card(id)} size="m" flippable />
              ))}
            </div>
          </Section>

          <Section id="kit-minis" title="Mini-cartes">
            <Specimen label="Sur 64 px">
              <div className="kit-cards kit-cards--64">
                <MiniCard card={card("foot:34145514")} onPress={noop} />
                <MiniCard card={card("foot:34196608")} onPress={noop} />
                <MiniCard card={card("foot:34175829")} onPress={noop} />
                <MiniCard card={card("foot:34194308")} onPress={noop} />
                <MiniCard card={card("foot:34146220")} onPress={noop} />
              </div>
            </Specimen>
            <Specimen label="Sur 76 px, et hors poste">
              <div className="kit-cards kit-cards--76">
                <MiniCard card={card("foot:34154871")} onPress={noop} />
                <MiniCard card={card("foot:34145444")} pos="MDC" fit={0.9} onPress={noop} />
                <MiniCard card={card("foot:34154871")} pos="DC" fit={0.8} onPress={noop} />
                <MiniCard card={card("foot:34146220")} pos="G" fit={0.8} onPress={noop} />
              </div>
            </Specimen>
          </Section>

          <Section id="kit-suite" title="Joueur suivant">
            <div className="kit-paged">
              <CardView card={card(PAGED[paged]!)} size="m" flippable />
              <Button kind="secondary" onPress={() => setPaged((n) => (n + 1) % PAGED.length)}>
                Suivant
              </Button>
            </div>
          </Section>
        </div>
        <NavBar current={tab} onSelect={setTab} />
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} title={PACKS.classique.title}>
        <PackOffer pack={PACKS.classique} coins={coins} onDone={() => setSheet(false)} />
      </Sheet>
    </Backdrop>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="kit-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="kit-head display">
        <span className="tick" aria-hidden="true" />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Specimen({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="kit-specimen">
      {label && <p className="label">{label}</p>}
      <div className="kit-row">{children}</div>
    </div>
  );
}

function PackOffer({ pack, coins, onDone }: { pack: (typeof PACKS)["classique"]; coins: number; onDone: () => void }) {
  return (
    <div className="kit-offer">
      <p className="muted">{pack.content}</p>
      <p className="kit-offer-price">
        <Coins value={pack.price} />
      </p>
      <Button kind="primary" size="l" sfx="coin" disabled={coins < pack.price} className="kit-offer-buy" onPress={onDone}>
        Acheter
      </Button>
      <Button kind="quiet" className="kit-offer-buy" onPress={onDone}>
        Annuler
      </Button>
    </div>
  );
}
