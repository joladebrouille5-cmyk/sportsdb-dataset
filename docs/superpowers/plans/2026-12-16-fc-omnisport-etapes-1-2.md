# FC Omnisport, étapes 1 et 2 (socle + foot complet) : plan de construction

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** remplacer MultiSport TCG par FC Omnisport, jouable de bout en bout sur le foot : fonder son club, ouvrir
des packs, composer son onze, jouer une saison de matchs en accéléré où l'on coache, avec la finition visuelle et
sonore d'un jeu de studio.

**Architecture:** un pipeline Python transforme les données du dépôt `sportsdb-dataset1` en `public/data/foot.json`
et en images optimisées. L'appli React est découpée par domaine (`core`, `data`, `club`, `match`, `modes`,
`economy`, `fx`, `ui`). Toute la logique de jeu est faite de fonctions pures testées avec vitest ; l'interface joue
les événements qu'elles produisent. La sauvegarde (`Save`) est la seule source de vérité : tenue dans un store
zustand, écrite sur le téléphone.

**Tech Stack:** React 18, TypeScript strict, Vite, vitest, zustand 5, motion 15 (`motion/react`), GSAP 3.15 (avec
SplitText), Howler 2.2, @tanstack/react-virtual 3, Capacitor 9 (app, haptics, preferences), Python 3 + Pillow 13
(WebP, AVIF) + pytest, ffmpeg (sons), Playwright et Chromium préinstallés (captures, vidéos, parcours).

**Spec:** `docs/superpowers/specs/2026-12-16-club-omnisport-design.md`. Ce plan couvre les étapes 1 et 2 de la
section 13 : le pipeline du foot (celui de chaque autre sport est fait dans son étape), puis le foot jouable avec
ses objectifs, son mercato et son pack du jour.

## Global Constraints

- Langue : tout le texte visible est en français ; vocabulaire du sport, phrases courtes ; pas de
  « Félicitations ! », pas de point d'exclamation en série, pas d'emoji (spec 15.2).
- Contenu : uniquement les joueurs des 5 grands championnats (Premier League 4328, Liga 4335, Serie A 4332,
  Bundesliga 4331, Ligue 1 4334) qui ont une photo détourée, avec leurs vrais club, poste, nation et photo.
- Raretés : Bronze < 65, Argent 65–74, Or 75–84, Élite ≥ 85, environ 3 % d'Élite (spec 4.3).
- Collectif : même club 3 points, même championnat 1, même nation 1 ; effet de −6 % (collectif 0) à +6 %
  (collectif 100) sur les stats de chaque titulaire (spec 5.1).
- Hors poste : −10 %, et −20 % complètement hors poste (un gardien en attaque) (spec 3).
- Match : 6 tranches de 15 minutes ; une tactique parmi 3 avant (pressing haut, équilibré, contre-attaque) ;
  2 ou 3 décisions pendant, 3 choix avec leur effet en clair, 10 secondes, option neutre sinon ; 60 à 120 s ;
  boutons « accélérer » et « résultat direct » ; tirage déterministe par graine (spec 6.1, 6.2).
- Équilibre : +10 de note ≈ 75 % de victoires, +5 ≈ 62 % ; environ 2,7 buts par match ; 10 à 15 tirs par équipe
  (spec 6.1, 15.2).
- Packs : Classique 1 000 pièces (5 cartes, au moins 1 Or) ; Sport 2 500 (6 cartes du sport choisi, au moins
  2 Or) ; Élite 7 500 (5 cartes, au moins 1 Élite) ; Gratuit du jour (3 cartes) ; un Élite au plus tous les 15
  Classiques ; taux affichés ; doublons revendus automatiquement de 50 à 2 000 pièces (spec 8).
- Pièces : un match de saison rapporte 150 à 400 pièces selon la division et le résultat (spec 8).
- Progression : 30 minutes par jour → une équipe Or en 2 semaines, un premier Élite en 1 semaine (spec 8).
- Saison : 10 divisions, 6 clubs, aller-retour, 10 journées, 3 points la victoire et 1 le nul, 2 montées et 2
  descentes ; clubs de l'ordinateur aux noms de vraies villes, jamais de grands clubs (spec 7.1, 15.2).
- Couleurs : encre `#06120F`, ivoire `#F4EFE4`, or `#FFF3CF → #E9C46A → #B8862F` réservé à la rareté, aux notes et
  aux actions principales ; une couleur par sport pour la lumière et les repères (foot `#2E9E67`, basket
  `#E07A2E`, tennis `#C9DB4A`, cyclisme `#F2C230`, F1 `#E8463A`, combat `#B8322E`, catch `#9358E0`) (spec 9.2).
- Typographie : Big Shoulders Display 900 pour noms, notes et titres ; Archivo pour le texte (spec 9.2).
- Visuel interdit : dégradé décoratif, lueur autour des éléments, grille de cartes arrondies identiques, texte doré
  ailleurs que sur les notes, contour lumineux autour des athlètes (spec 9.4, 15.2).
- Images : jamais affichées à plus de 1,25 fois leur taille réelle ; 360 px WebP pour toutes les cartes, 720 px
  AVIF pour Or et Élite ; appli installée < 150 Mo (spec 9.4, 10).
- Mouvement : tout ce qui change est animé, chaque geste a un son et une vibration, les écrans au repos
  respirent, réglage « réduire les animations » respecté ; 60 images/s (spec 9.1, 12, 15.2).
- Son : ambiance et effets réglables séparément et coupables ; uniquement des sons CC0 ou créés pour le jeu,
  listés dans les crédits (spec 15.1, 15.3).
- Android : on remplace l'appli actuelle (`com.multisport.tcg`, suffixe `.perso` pour la version perso), mêmes clés,
  nom « FC Omnisport » ; deux builds à chaque livraison (APK perso et AAB Play Store) ; les clés et les builds
  ne vont jamais dans git (dépôt public).
- Git : branche `claude/modest-ramanujan-ak66vy` ; messages terminés par les lignes `Co-Authored-By` et
  `Claude-Session` ; aucun identifiant de modèle ailleurs.
- Commandes : tests TS `npx vitest run <dossier>` ; tests Python `python3 -m pytest pipeline/tests -q` ; scripts
  Playwright `NODE_PATH=$(npm root -g):$PWD/node_modules node scripts/e2e/<script>.cjs`, captures pour
  l'utilisateur à DSF 2, enregistrées dans le scratchpad.

## Review Focus

1. **Appli tuée pendant une ouverture de pack ou un match** : les cartes sont données une seule fois, le pack
   reste rouvrable ; un match interrompu se rejoue, sans pièces ni points en double. Tests : Task 16
   (`revealPack` deux fois), Task 17 (rechargement au milieu de l'ouverture), Task 21 (`finishMatch` deux fois).
2. **Horloge du téléphone modifiée** : reculer ou avancer la date ne donne ni pack gratuit ni objectifs en plus.
   Tests : Task 16 (`claimFreePack` avec une date antérieure), Task 23 (`refreshObjectives` avec une date
   antérieure).
3. **Carte vendue alors qu'elle est dans l'équipe, ou onze incomplet** : la vente d'un titulaire ou d'un remplaçant
   est refusée ; un match ne démarre jamais avec un trou, l'équipe est complétée. Tests : Task 12
   (`ensurePlayable`), Task 16 (`sellCard`).
4. **Petits et grands écrans, encoche** (portrait de 360×640 à 430×932) : rien ne déborde, rien n'est coupé, les
   zones sûres sont respectées. Test : `shots.cjs` (Task 7) mesure les débordements à chaque capture.
5. **Son et arrière-plan** : rien ne joue en arrière-plan, la reprise est propre, le son est débloqué au premier
   toucher, le réglage muet est respecté. Tests : Task 8 (son sur backend factice).

---

## Structure des fichiers

```
pipeline/omni/            foot.py, positions.py, names.py, nations.py, images.py, report.py,
                          overrides.json, backdrops.json
pipeline/tests/           test_omni_extract.py, test_omni_ratings.py, test_omni_images.py
public/data/foot.json     catalogue du foot
public/img/cards/         cartes 360 px WebP        public/img/cards-hd/  720 px AVIF (Or, Élite)
public/img/clubs/         blasons                   public/img/leagues/   logos des championnats
public/img/stades/        12 fonds choisis à la main  public/img/sections/ visuels des 6 sections « Bientôt »
public/audio/             sprite d'effets, ambiances, credits.json
scripts/sounds/build.py   récupération CC0, synthèse, normalisation, sprite
scripts/e2e/              shots.cjs, video.cjs, scenarios.cjs, perf.cjs, journey.cjs
scripts/simulate.ts       table d'équilibre des matchs (npm run simulate)
scripts/progression.ts    simulation de progression (npm run progression)
src/main.tsx
src/app/                  App.tsx, nav.ts, screens.ts, Layers.tsx
src/core/                 rng.ts, time.ts, save.ts, storage.ts, store.ts
src/data/                 types.ts, catalog.ts, filters.ts
src/club/                 crest.ts, formations.ts, squad.ts, chemistry.ts
src/match/engine.ts       types et déroulé communs à tous les sports
src/match/sports/foot/    types.ts, tactics.ts, decisions.ts, sim.ts, text.ts, balance.ts
src/modes/                season.ts, aiclubs.ts, towns.ts, finish.ts, objectives.ts
src/economy/              packs.ts, wallet.ts, mercato.ts, progression.ts
src/fx/                   sound.ts, haptics.ts, motion.ts, tilt.ts, LightRays.tsx, Particles.tsx
src/ui/styles/            tokens.css, base.css, materials.css
src/ui/components/        Backdrop, Button, Sheet, TopBar, NavBar, Coins, Flag, ClubBadge, CrestView,
                          CardView, MiniCard, PackView, Pitch, ScoreBug
src/ui/pack/timeline.ts   chorégraphie GSAP de l'ouverture de pack
src/ui/match/             player.ts, Radar.tsx, Feed.tsx, DecisionSheet.tsx
src/ui/coach/             CoachMarks.tsx
src/ui/screens/           Kit, Boot, Onboarding, Hub, Squad, Collection, CardDetail, Store, PackOpening,
                          Season, PreMatch, Match, PostMatch, SeasonEnd, Objectives, Settings, Credits
```

---

## Étape 1 : le socle

### Task 1: Pipeline foot, extraction (joueurs, postes, noms, nations, clubs)

**Files:**
- Create: `pipeline/omni/__init__.py`, `pipeline/omni/positions.py`, `pipeline/omni/names.py`, `pipeline/omni/nations.py`, `pipeline/omni/foot.py`
- Test: `pipeline/tests/test_omni_extract.py`

**Interfaces:**
- Consumes: `pipeline/facts.py` `fetch(kind, pid)` et `load(kind, pid)` (cache `pipeline/.cache/`, kinds
  `profiles`, `honours`, `milestones`) ; dépôt `../sportsdb-dataset1/data/soccer/<ligue>/{league,teams,athletes}.json`.
- Produces:
  - `positions.foot_pos(raw: str | None) -> str` : un code parmi `G DD DC DG MDC MC MOC AD AG BU`.
  - `names.short_name(full: str, taken: set[str]) -> str` : nom pour les mini-cartes et le commentaire.
  - `nations.iso2(nationality: str) -> str | None` et `nations.NAME_FR: dict[str, str]`, codes de `flag-icons`
    (`gb-eng`, `gb-sct`, `gb-wls`, `gb-nir` pour le Royaume-Uni).
  - `foot.extract(data_dir: str, fetch_missing: bool) -> list[dict]` : un dict par joueur qui a une photo
    détourée : `pid, name, short, pos, club, league, born, nation, height, wage, cutout_url, honours, milestones`.
  - `foot.clubs(data_dir: str) -> dict[str, dict]` : `id, name, short, league, badge_url, stadium`.

- [ ] **Step 1: Write the failing tests**

```python
def test_positions():
    assert foot_pos("Goalkeeper") == "G" and foot_pos("Centre-Back") == "DC"
    assert foot_pos("Right-Back") == "DD" and foot_pos("Left-Back") == "DG"
    assert foot_pos("Defensive Midfield") == "MDC" and foot_pos("Attacking Midfield") == "MOC"
    assert foot_pos("Left Winger") == "AG" and foot_pos("Right Midfield") == "AD"
    assert foot_pos("Centre-Forward") == "BU" and foot_pos("Second Striker") == "BU"
    assert foot_pos(None) == "MC"

def test_short_names():
    assert short_name("Kylian Mbappé", set()) == "Mbappé"
    assert short_name("Virgil van Dijk", set()) == "Van Dijk"
    assert short_name("Kevin De Bruyne", set()) == "De Bruyne"
    assert short_name("Theo Hernández", {"Hernández"}) == "T. Hernández"
    assert short_name("Rodrygo", set()) == "Rodrygo"

def test_nations():
    assert iso2("France") == "fr" and iso2("England") == "gb-eng"
    assert iso2("Ivory Coast") == iso2("Côte d'Ivoire") == "ci"
    assert iso2("DR Congo") == "cd" and iso2("Korea Republic") == "kr"
    assert NAME_FR["gb-eng"] == "Angleterre"

def test_extraction(extracted):        # fixture : extract() sur le vrai dépôt, profils en cache
    assert 2300 <= len(extracted) <= 2603
    assert {p["league"] for p in extracted} == {"4328", "4335", "4332", "4331", "4334"}
    assert all(p["cutout_url"] and p["pos"] and p["club"] for p in extracted)
    assert sum(1 for p in extracted if p["nation"]) / len(extracted) > 0.97
    for club in {p["club"] for p in extracted}:          # pas deux noms courts identiques dans un club
        shorts = [p["short"] for p in extracted if p["club"] == club]
        assert len(shorts) == len(set(shorts))
```

- [ ] **Step 2: Run** `python3 -m pytest pipeline/tests/test_omni_extract.py -q` → FAIL (modules absents).
- [ ] **Step 3: Implement.** `foot_pos` par expressions régulières sur le poste TheSportsDB (les postes inconnus
  sont journalisés). `short_name` : dernier mot, avec ses particules (`van`, `de`, `da`, `di`, `dos`, `ter`,
  `van der`) ; initiale ajoutée si le nom est déjà pris dans le club ; `overrides.json` (Task 2) peut l'imposer.
  `nations.py` couvre toutes les nationalités présentes dans les 5 championnats. La nationalité vient du profil
  (`facts.fetch("profiles", pid)["strNationality"]`).
- [ ] **Step 4: Run** `python3 pipeline/omni/foot.py --data ../sportsdb-dataset1/data --fetch` (récupère les profils,
  palmarès et jalons manquants, environ 1 600 joueurs) puis les tests → PASS ; le journal ne liste aucun poste ni
  aucune nationalité inconnus.
- [ ] **Step 5: Commit** `pipeline/omni/ pipeline/tests/test_omni_extract.py` — « Pipeline foot : les 5 grands
  championnats, postes, noms, nations ».

### Task 2: Pipeline foot, notes, stats, faits et sortie `foot.json`

**Files:**
- Modify: `pipeline/omni/foot.py`
- Create: `pipeline/omni/overrides.json`, `pipeline/omni/report.py`
- Test: `pipeline/tests/test_omni_ratings.py`

**Interfaces:**
- Consumes: `extract`, `clubs` (Task 1) ; de `pipeline/ratings.py` : `honours_score`, `recent_honours`,
  `milestone_weight`, `recency`, `season_year`, `age_of`, `stats_from`, `place_fixed`, `honour_facts`,
  `league_titles_fact`, `milestone_facts`, `money_fact` ; de `pipeline/scoring.py` : `percentiles`.
- Produces: `public/data/foot.json` au format `RawCatalog` (Task 5 ; les champs d'images arrivent en Task 3) et
  `pipeline/omni/report.md`.
  - `foot.note_curve(p: float) -> int` : percentile → note, points `(0, 52) (0.5, 70) (0.8, 77) (0.95, 83)
    (0.97, 85) (0.99, 89) (1, 97)`, interpolation linéaire.
  - `foot.rarity(note: int) -> int` : 0 Bronze, 1 Argent, 2 Or, 3 Élite.
  - `overrides.json` : `{"<pid>": {"note"?: int, "pos"?: str, "short"?: str, "why": str}}`.

Score d'un joueur (la formule foot de `ratings.main`, classée dans les 5 championnats) : `L` = log du palmarès
(`honours_score + 0,5 × jalons pondérés par l'ancienneté`) rapporté au meilleur ; `C` = moyenne pondérée de
percentiles : salaire (log) 0,45, force du club 0,15 (salaire médian de l'effectif), palmarès récents + 0,3 ×
jalons des 2 dernières saisons 0,40 ; `score = 0,7 × max(L, C) + 0,3 × min(L, C) − 0,004 × max(0, âge − 35)`.

Stats `[ATT, CRE, DEF]` : `stats_from(note, spread, profil)` avec un écart par rareté de `[12, 10, 8, 6]` et ces
profils de poste, ajustés par le palmarès (meilleur buteur → ATT, meilleur passeur ou meneur → CRE, meilleur
gardien ou défenseur → DEF). Pour un gardien, DEF est son jeu de gardien.

| G | DC | DD, DG | MDC | MC | MOC | AD, AG | BU |
|---|---|---|---|---|---|---|---|
| .10 .35 .95 | .25 .45 .92 | .50 .62 .75 | .38 .70 .82 | .55 .88 .58 | .78 .92 .35 | .86 .78 .30 | .95 .62 .25 |

- [ ] **Step 1: Write the failing tests**

```python
def test_rarity_thresholds():
    assert [rarity(n) for n in (64, 65, 74, 75, 84, 85)] == [0, 1, 1, 2, 2, 3]

def test_note_curve():
    notes = [note_curve(i / 1000) for i in range(1001)]
    assert notes == sorted(notes) and notes[0] == 52 and notes[-1] == 97

def test_catalog(catalog):              # fixture : public/data/foot.json
    cards = catalog["cards"]
    assert 0.02 <= sum(c["rarity"] == 3 for c in cards) / len(cards) <= 0.045
    assert all(len(c["stats"]) == 3 and min(c["stats"]) >= 30 and max(c["stats"]) <= 99 for c in cards)
    assert max(max(c["stats"]) for c in cards) == 99
    top = {c["name"] for c in sorted(cards, key=lambda c: -c["note"])[:40]}
    assert {"Kylian Mbappé", "Erling Haaland", "Mohamed Salah", "Harry Kane"} <= top
    assert all(c["id"] == "foot:" + c["pid"] and 1 <= len(c["facts"]) <= 3 for c in cards)
```

- [ ] **Step 2: Run** `python3 -m pytest pipeline/tests/test_omni_ratings.py -q` → FAIL.
- [ ] **Step 3: Implement** le score, le classement, `note_curve`, les overrides (`place_fixed`), les stats, 1 à 3
  faits en français (palmarès, titres de championnat, jalons, salaire) et l'écriture de `foot.json`.
- [ ] **Step 4: Review the ratings.** `python3 pipeline/omni/report.py` écrit pour chaque championnat les 30
  meilleurs (note, poste, stats, faits), la répartition des raretés et les 20 plus gros écarts entre `L` et `C`.
  Corriger par overrides, avec leur raison, jusqu'à ce que chaque top 30 semble juste à un fan (spec 15.2).
  Tests → PASS.
- [ ] **Step 5: Commit** `pipeline/omni/ pipeline/tests/test_omni_ratings.py public/data/foot.json` — « Notes du
  foot fondées sur les palmarès ».

### Task 3: Pipeline images (cartes, blasons, stades, sections)

**Files:**
- Create: `pipeline/omni/images.py`, `pipeline/omni/backdrops.json`
- Modify: `pipeline/omni/foot.py` (champs `img`, `imgHi`, blasons, logos, `backdrops`), `pipeline/omni/report.py` (tailles)
- Test: `pipeline/tests/test_omni_images.py`

**Interfaces:**
- Consumes: `pipeline/images.py` `save_webp(url, dest, width, quality)`, `batch(jobs, workers)` ; URL des images
  TheSportsDB du dépôt de données (`strCutout`, `strBadge`, photos de stade).
- Produces: `public/img/cards/<pid>.webp` (côté le plus long 360 px, q78), `public/img/cards-hd/<pid>.avif`
  (720 px, q55, Or et Élite), `public/img/clubs/<id>.webp` et `public/img/leagues/<id>.webp` (160 px),
  `public/img/stades/<n>.webp` (12 photos de stade choisies à la main, 1 280 px de large, q72),
  `public/img/sections/<sport>.webp` (basket Wembanyama, tennis Alcaraz, cyclisme Pogačar, F1 Gasly, combat Gane,
  catch Cody Rhodes ; 720 px). Les chemins dans `foot.json` sont relatifs à `public/`.

- [ ] **Step 1: Write the failing test**

```python
def test_images(catalog):
    for c in catalog["cards"]:
        im = Image.open(PUBLIC / c["img"]); assert im.mode == "RGBA" and max(im.size) <= 360
        if c["rarity"] >= 2:
            assert max(Image.open(PUBLIC / c["imgHi"]).size) <= 720
        else:
            assert c["imgHi"] is None
    assert len(catalog["backdrops"]) == 12 and all((PUBLIC / b).exists() for b in catalog["backdrops"])
    assert folder_mb(PUBLIC / "img") < 120
```

- [ ] **Step 2: Run** `python3 -m pytest pipeline/tests/test_omni_images.py -q` → FAIL.
- [ ] **Step 3: Implement** `images.py` : recadrage sur la boîte englobante de l'alpha avec 4 % de marge en haut,
  jamais d'agrandissement (une source plus petite que la cible garde sa taille et est signalée dans le rapport),
  export WebP et AVIF avec Pillow, en parallèle.
- [ ] **Step 4: Choose the 12 backdrops.** Générer une planche contact des photos de stade des 98 clubs qui font
  au moins 1 280 px de large, la regarder, retenir 12 vues de l'intérieur (tribunes pleines, éclairage de match, pas
  de filigrane) et les noter dans `backdrops.json` avec la raison du choix.
- [ ] **Step 5: Run** `python3 pipeline/omni/foot.py --data ../sportsdb-dataset1/data --images` puis le test → PASS ;
  le rapport affiche la taille totale.
- [ ] **Step 6: Commit** les scripts, le test, `foot.json` et `public/img/{cards,cards-hd,clubs,leagues,stades,sections}`
  — « Images du foot optimisées ».

### Task 4: Nouvelle appli : dépendances, coquille, navigation, renommage

**Files:**
- Delete: `src/game/`, `src/ui/`, `scripts/simulate.ts`, `scripts/progression.ts`, `public/data/cards.json`, `public/img/{b,f,p,v}/`, `cards-v2.json`, `DESIGN-V2.md`, `POLISH.md`, `pipeline/{build,merge_v2,extras,textures,profiles}.py`
- Create: `src/app/nav.ts`, `src/app/nav.test.ts`, `src/app/screens.ts`, `src/app/App.tsx`, `src/app/Layers.tsx`
- Modify: `src/main.tsx`, `package.json` (nom `fc-omnisport` ; scripts `simulate` et `progression` retirés jusqu'aux Tasks 18 et 23), `capacitor.config.json` (`appName: "FC Omnisport"`, `backgroundColor: "#06120F"`), `android/app/src/main/res/values/strings.xml`, `index.html` (titre, `theme-color` `#06120F`)

**Interfaces:**

```ts
export type Screen =
  | { id: "boot" } | { id: "onboarding" } | { id: "hub" } | { id: "squad" } | { id: "collection" }
  | { id: "card"; cardId: string } | { id: "store" } | { id: "pack"; pendingId: string }
  | { id: "season" } | { id: "prematch" } | { id: "match" } | { id: "postmatch" } | { id: "seasonEnd" }
  | { id: "objectives" } | { id: "settings" } | { id: "credits" } | { id: "kit" };
export type TabId = "hub" | "squad" | "store" | "collection" | "season";
export interface NavState { stack: Screen[]; dir: 1 | -1 | 0 }      // 0 = changement d'onglet
export type NavAction = { t: "push"; s: Screen } | { t: "pop" } | { t: "replace"; s: Screen } | { t: "tab"; tab: TabId };
export function navReducer(st: NavState, a: NavAction): NavState;
export const useNav: UseBoundStore<StoreApi<NavState & { go(a: NavAction): void }>>;
// screens.ts : chaque tâche d'écran y inscrit son composant ; un écran absent affiche sa barre de titre et un retour.
export const SCREENS: Partial<Record<Screen["id"], React.ComponentType<any>>>;
```

- [ ] **Step 1: Install** `npm i motion@15 gsap@3.15 howler@2.2 zustand@5 @tanstack/react-virtual@3 @capacitor/haptics@9 @capacitor/preferences@9 && npm i -D @types/howler`, puis `npx cap sync android` → sans erreur.
- [ ] **Step 2: Write the failing test** `src/app/nav.test.ts` : `push` empile avec `dir 1` ; `pop` d'une pile d'un
  seul écran ne la vide pas ; `tab` remplace la pile par l'écran de l'onglet avec `dir 0` ; `pop` depuis `match`
  ne fait rien (on ne quitte pas un match en cours par le bouton retour).
- [ ] **Step 3: Run** `npx vitest run src/app` → FAIL.
- [ ] **Step 4: Implement.** `App.tsx` : pile d'écrans avec `AnimatePresence` (poussée : glissement de 24 px et
  fondu ; onglet : volet en biais de 280 ms), bouton retour Android (`@capacitor/app`) relié à `pop`, affichage bord
  à bord avec les marges `env(safe-area-inset-*)` (réglage des barres système de Capacitor 9). `Layers.tsx` :
  couches globales (messages brefs, feuilles). À la fin de l'étape 1, l'appli s'ouvre sur la collection.
  Supprimer l'ancien jeu et renommer l'appli.
- [ ] **Step 5: Run** `npx vitest run && npm run build` → vert.
- [ ] **Step 6: Commit** — « FC Omnisport remplace MultiSport TCG : nouvelle coquille ».

### Task 5: Catalogue

**Files:**
- Create: `src/data/types.ts`, `src/data/catalog.ts`
- Test: `src/data/catalog.test.ts` (sur `public/data/foot.json`)

**Interfaces:**

```ts
export type Sport = "foot" | "basket" | "tennis" | "cyclisme" | "f1" | "combat" | "catch";
export type Rarity = 0 | 1 | 2 | 3;                      // Bronze, Argent, Or, Élite
export type FootPos = "G" | "DD" | "DC" | "DG" | "MDC" | "MC" | "MOC" | "AD" | "AG" | "BU";
export interface Card { id: string; pid: string; sport: Sport; name: string; short: string; pos: FootPos;
  note: number; rarity: Rarity; stats: [number, number, number]; nation: string; club: string; league: string;
  born: string | null; img: string; imgHi: string | null; facts: string[] }
export interface ClubInfo { id: string; name: string; short: string; league: string; badge: string; stadium: string | null }
export interface LeagueInfo { id: string; name: string; short: string; logo: string }
export interface RawCatalog { version: string; cards: Card[]; clubs: Record<string, ClubInfo>;
  leagues: Record<string, LeagueInfo>; nations: Record<string, string>; backdrops: string[] }
export interface Catalog extends RawCatalog { byId: Map<string, Card>; byClub: Map<string, Card[]>;
  byPos: Map<FootPos, Card[]>; byRarity: Map<Rarity, Card[]> }
export function indexCatalog(raw: RawCatalog): Catalog;
export function loadCatalog(url?: string): Promise<Catalog>;   // défaut "data/foot.json"
export const STAT_LABELS: Record<Sport, [string, string, string]>;   // foot : Attaque, Création, Défense
export const RARITY_NAMES: readonly ["Bronze", "Argent", "Or", "Élite"];
```

- [ ] **Step 1: Write the failing test** : `byId` contient toutes les cartes ; chaque `card.club` est dans `clubs`
  et chaque `nation` dans `nations` ; `byPos.get("G")` compte au moins 150 gardiens ; chaque club a au moins 16
  joueurs ; les listes de `byPos` et `byRarity` sont triées par note décroissante.
- [ ] **Step 2: Run** `npx vitest run src/data` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — « Catalogue du foot ».

### Task 6: Noyau : hasard, dates, sauvegarde, store

**Files:**
- Create: `src/core/rng.ts`, `src/core/time.ts`, `src/core/save.ts`, `src/core/storage.ts`, `src/core/store.ts`
- Test: `src/core/rng.test.ts`, `src/core/time.test.ts`, `src/core/save.test.ts`

**Interfaces:**

```ts
// rng.ts (mulberry32)
export interface Rng { seed: number; next(): number; int(min: number, max: number): number; chance(p: number): boolean;
  pick<T>(a: readonly T[]): T; weighted<T>(a: readonly T[], w: (t: T) => number): T; shuffle<T>(a: readonly T[]): T[];
  normal(mean?: number, sd?: number): number; poisson(mean: number): number; fork(label: string): Rng }
export function makeRng(seed: number): Rng;
export function hashSeed(...parts: (string | number)[]): number;
// time.ts (heure locale)
export function dayKey(d?: Date): string;               // "2026-12-16"
export function weekKey(d?: Date): string;              // "2026-W51", semaine ISO
export function msUntilNextDay(d?: Date): number;
// save.ts
export const SAVE_VERSION = 1;
export interface Settings { sfx: number; ambience: number; haptics: boolean; reduceMotion: boolean; speed: 1 | 2 }
export interface Save { v: number; createdAt: number; coins: number; owned: Record<string, { at: number; seen: boolean }>;
  settings: Settings; stats: { matches: number; wins: number; goals: number } }
export function newSave(now: number): Save;             // 1 000 pièces au départ
export function migrate(raw: unknown): Save;             // champs manquants ou faux réparés ; lève SaveError si inutilisable
export function exportSave(s: Save): string;             // JSON + somme de contrôle, en base64
export function importSave(text: string): Save;          // lève SaveError si le texte est abîmé
// storage.ts
export interface SaveStorage { read(): Promise<string | null>; write(text: string): Promise<void> }
export function saveStorage(): SaveStorage;              // Preferences sur Android, localStorage sur le web
// store.ts
export interface GameState { save: Save; catalog: Catalog | null; ready: boolean; brokenSave: string | null;
  update(fn: (s: Save) => Save): void; flush(): Promise<void> }
export const useGame: UseBoundStore<StoreApi<GameState>>;
export function initGame(): Promise<void>;
```

`Save` grandit au fil des tâches : `club` (Task 11), `squads` (Task 12), `economy` et `pending` (Task 16),
`division` et `season` (Task 21), `objectives` et `mercato` (Task 23), `seen` (Task 24). Chaque tâche ajoute son
champ à `Save`, sa valeur à `newSave` et sa réparation à `migrate` ; `SAVE_VERSION` reste 1 jusqu'à la première
livraison.

- [ ] **Step 1: Write the failing tests** : même graine → même suite ; `fork("a")` et `fork("b")` divergent ;
  `weighted` respecte les poids à ±2 % sur 100 000 tirages ; `poisson(2.7)` a une moyenne de 2,7 ± 0,05 ;
  `dayKey` change à minuit local ; `weekKey(new Date(2026, 11, 31)) === "2026-W53"` ; `migrate(newSave(0))` rend
  la même sauvegarde ; `migrate({ v: 1, coins: "x" })` répare `coins` ; `migrate("garbage")` lève `SaveError` ;
  `importSave(exportSave(s))` égale `s` ; un texte exporté modifié d'un caractère est refusé.
- [ ] **Step 2: Run** `npx vitest run src/core` → FAIL.
- [ ] **Step 3: Implement.** Le store écrit la sauvegarde 400 ms après la dernière modification, et tout de suite
  quand l'appli passe en arrière-plan (`App.addListener("pause")`) ; une écriture ratée garde l'état et réessaie.
  Une sauvegarde illisible est gardée de côté dans `brokenSave` (exportable depuis les réglages) et une partie
  neuve commence. En développement, `window.__fc = { getSave, setSave, go }` sert aux scripts Playwright.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — « Noyau : hasard reproductible, sauvegarde versionnée ».

### Task 7: Système visuel, composants de base, outils de capture

**Files:**
- Create: `src/ui/styles/{tokens,base,materials}.css`, `src/ui/components/{Backdrop,Button,Sheet,TopBar,NavBar,Coins,Flag,ClubBadge}.tsx`, `src/ui/screens/Kit.tsx` (écran de revue, ouvert par `?kit` en développement)
- Create: `scripts/e2e/shots.cjs`, `scripts/e2e/video.cjs`, `scripts/e2e/scenarios.cjs`

**Interfaces:**
- `Backdrop({ src, children })` : une photo de `catalog.backdrops`, en haut de l'écran sur au plus 55 % de la
  hauteur, désaturée, noirs écrasés, teinte encre, léger flou de profondeur, grain fixe, fondue dans l'encre
  (limite l'agrandissement d'une photo de 1 280 px, que le flou masque). Au repos : lent travelling de 20 s et
  rares flashs d'appareils photo dans la tribune.
- `Button({ kind: "primary" | "secondary" | "quiet", size?: "m" | "l", sfx?: Sfx, haptic?: Haptic, onPress, disabled?, children })`
  (l'or seulement pour `primary`) ; `Sheet({ open, onClose, title, children })` (glisser vers le bas pour
  fermer) ; `TopBar({ title, onBack?, right? })` ; `NavBar({ current: TabId })` ; `Coins({ value })` (chiffres
  qui défilent) ; `Flag({ iso, size })` (`flag-icons`) ; `ClubBadge({ id, size })`.
- Jetons CSS : les couleurs des Global Constraints (`--ink`, `--ivory`, `--gold-1..3`, `--foot` et les 6 autres
  sports), `--ink-2 #0B1C17`, `--line rgba(244,239,228,.14)`, `--live #C8442F` (marqueur « direct », lien
  absent), coin coupé `--cut 10px`, espacements 4/8/12/16/24/32, échelle de texte 11/13/15/18/24/32/48/72.
  Polices : `@fontsource/big-shoulders-display/900.css` et `@fontsource-variable/archivo/wdth.css` (axes wght et
  wdth : chiffres d'interface en Archivo étroit).
- `shots.cjs <scénario|all>` : captures à 360×640 et 412×915, DSF 2, dans le scratchpad ; échoue si un élément
  dépasse la largeur de l'écran, si un texte est coupé (`scrollWidth > clientWidth` sans points de suspension
  voulus) ou si la console a une erreur. `video.cjs <scénario>` : vidéo 412×915. `scenarios.cjs` : chaque scénario
  prépare une sauvegarde par `window.__fc` et enchaîne les gestes.

- [ ] **Step 1: Implement** les styles et composants ; l'écran Kit les montre tous, dans tous leurs états.
- [ ] **Step 2: Verify** `node scripts/e2e/shots.cjs kit` → aucun échec ; relire les captures contre la spec 15.2
  (pas de dégradé décoratif ni de lueur, coins coupés en biais, texte d'au moins 11 px, contraste d'au moins 4,5:1
  pour le texte courant).
- [ ] **Step 3: Commit** — « Système visuel : encre, ivoire, or, coins en biais ».

### Task 8: Son, vibrations, mouvement, lumière, particules

**Files:**
- Create: `scripts/sounds/build.py`, `public/audio/` (`sfx.webm`, `sfx.mp3`, `sfx.json`, ambiances `menu`, `stadium`, `tunnel` en `.webm` et `.mp3`, `credits.json`)
- Create: `src/fx/sound.ts`, `src/fx/sound.test.ts`, `src/fx/haptics.ts`, `src/fx/motion.ts`, `src/fx/LightRays.tsx`, `src/fx/Particles.tsx`

**Interfaces:**

```ts
export type Sfx = "tap" | "confirm" | "back" | "error" | "coin" | "swap" | "card_flip" | "pack_shake" | "pack_burst"
  | "riser" | "reveal_impact" | "sparkle" | "whistle" | "whistle_end" | "goal_roar" | "chance_ooh" | "levelup";
export type Ambience = "menu" | "stadium" | "tunnel";
export interface AudioBackend { load(): Promise<void>; play(id: string, volume: number, rate: number): void;
  loop(id: string, volume: number, fadeMs: number): void; fade(id: string, to: number, ms: number): void; stopAll(): void }
export interface SoundApi { unlock(): void; play(s: Sfx, o?: { volume?: number; rate?: number }): void;
  ambience(a: Ambience | null, fadeMs?: number): void; swell(level: number, ms: number): void;   // la foule monte
  setVolumes(v: { sfx: number; ambience: number }): void; suspend(): void; resume(): void }
export function createSound(backend: AudioBackend): SoundApi;
export const sound: SoundApi;                                  // backend Howler
export type Haptic = "selection" | "light" | "medium" | "heavy" | "success" | "warning";
export function haptic(h: Haptic): void;                       // rien si désactivé ou sans vibreur
export const spring: { ui: object; card: object; soft: object };
export const dur: { fast: 0.16; base: 0.28; slow: 0.6 };
export function useReducedMotion(): boolean;                   // réglage ou prefers-reduced-motion
export function LightRays(p: { intensity: number; tint: string; className?: string }): JSX.Element;   // WebGL
export function useBurst(): { canvasRef: React.RefObject<HTMLCanvasElement>;
  burst(x: number, y: number, o: { count: number; colors: string[]; power: number }): void };
```

Sources des sons (`build.py` ; tout est CC0 ou synthétisé, et noté dans `credits.json` avec auteur, lien et
licence) : ambiance de stade Freesound 868982 et 424354, réactions de foule 829456 et 494362, acclamations 397434,
sifflets d'arbitre trouvés par la recherche Freesound filtrée CC0 ; interface : packs Kenney « Interface Sounds »
et « UI Audio » via OpenGameArt ; montée, souffle, impact et scintillement synthétisés en Python (bruit filtré
balayé, sinus en glissando, coup grave à enveloppe exponentielle). Normalisation ffmpeg `loudnorm` : −16 LUFS pour
les effets, −23 LUFS pour les ambiances ; ambiances bouclées par un fondu enchaîné de 500 ms.

- [ ] **Step 1: Write the failing tests** (`sound.test.ts`, backend factice) : rien ne joue avant `unlock()` ;
  volume des effets à 0 → `play` n'appelle pas le backend ; `ambience("stadium")` puis `ambience("menu")` fait un
  fondu croisé ; `suspend()` arrête tout et `resume()` relance seulement l'ambiance en cours ; `swell` ne dépasse
  jamais 1,6 fois le volume d'ambiance réglé.
- [ ] **Step 2: Run** `npx vitest run src/fx` → FAIL.
- [ ] **Step 3: Implement** les modules et `build.py`, lancer `python3 scripts/sounds/build.py`, relier
  `suspend`/`resume` aux événements `pause`/`resume` de Capacitor et `unlock` au premier toucher.
- [ ] **Step 4: Run** → PASS ; relire le spectrogramme de chaque son (`ffmpeg -lavfi showspectrumpic`) ; sprite
  sous 1,5 Mo, chaque ambiance sous 2 Mo.
- [ ] **Step 5: Commit** — « Son, vibrations, lumière : la boîte à effets ».

### Task 9: Cartes (grande carte et mini-carte)

**Files:**
- Create: `src/ui/components/CardView.tsx`, `src/ui/components/MiniCard.tsx`, `src/ui/components/card.css`, `src/fx/tilt.ts`

**Interfaces:**
- `CardView({ card, size: "s" | "m" | "l", tilt?: boolean, flippable?: boolean })` : silhouette propre au jeu
  (rectangle aux coins hauts coupés en biais, encoche en bas), note et poste en haut à gauche, drapeau et blason,
  photo en buste avec une fine lumière de bord d'un seul côté à la couleur du sport, nom en ivoire sur bandeau, 3
  stats avec leur libellé ; matière selon la rareté (bronze, argent, or brossé, Élite obsidienne à feuille d'or
  avec reflet holographique qui suit l'inclinaison) ; reflet de lumière qui balaie la carte toutes les 6 s ;
  `size: "l"` prend `imgHi` s'il existe ; `flippable` : un toucher la retourne et montre les faits au dos.
- `MiniCard({ card, pos?: FootPos, fit?: 1 | 0.9 | 0.8, onPress? })` : version terrain (note, poste du créneau en
  rouge si hors poste, photo, nom court).
- `tilt.ts` : `useTilt(ref, { max: 12 })` : gyroscope sur Android, pointeur sinon, rien si animations réduites.

- [ ] **Step 1: Implement** ; ajouter à l'écran Kit les 4 raretés, la mini-carte et les cas limites (« Pierre-Emerick
  Aubameyang », un gardien, un joueur hors poste).
- [ ] **Step 2: Verify** `node scripts/e2e/shots.cjs kit` : en plus des contrôles habituels, le script vérifie que
  chaque image affichée fait au plus 1,25 fois sa taille réelle (`naturalWidth` comparé à la taille affichée × DSF) ;
  relecture des 4 raretés.
- [ ] **Step 3: Commit** — « Cartes : 4 matières, reflet Élite ».

### Task 10: Collection et fiche carte

**Files:**
- Create: `src/data/filters.ts`, `src/data/filters.test.ts`, `src/ui/screens/Collection.tsx`, `src/ui/screens/CardDetail.tsx`, `scripts/e2e/perf.cjs`

**Interfaces:**

```ts
export interface CardFilter { owned: "all" | "owned" | "missing"; league?: string; club?: string; nation?: string;
  pos?: FootPos; rarity?: Rarity; q?: string }
export type CardSort = "note" | "recent" | "name" | "pos";
export function filterCards(cards: Card[], f: CardFilter, owned: Save["owned"]): Card[];
export function sortCards(cards: Card[], s: CardSort, owned: Save["owned"]): Card[];
```

- `perf.cjs <scénario>` : Chromium avec processeur ralenti ×4, mesure des images par `requestAnimationFrame` ;
  échoue si plus de 5 % des images dépassent 20 ms.

- [ ] **Step 1: Write the failing tests** : la recherche ignore accents et majuscules (« mbappe » trouve Mbappé) ;
  le tri par note est stable (égalités par nom) ; `missing` exclut les cartes possédées ; filtres cumulables.
- [ ] **Step 2: Run** `npx vitest run src/data` → FAIL.
- [ ] **Step 3: Implement** les filtres, la Collection (grille virtualisée, puces de filtres, compteur « 214 /
  2 461 », cartes non possédées en silhouette) et la fiche carte (grande carte inclinable et retournable, stats en
  barres qui se remplissent, club, nation et championnat ; les boutons d'équipe et de vente viennent en Tasks 14
  et 17).
- [ ] **Step 4: Run** tests → PASS ; `shots.cjs collection` et `perf.cjs collection` (défilement de toute la
  collection) → aucun échec.
- [ ] **Step 5: Checkpoint étape 1.** Envoyer à l'utilisateur les captures et une vidéo de 30 s (Kit, collection,
  fiche d'un Élite inclinée et retournée). Commit — « Collection : les joueurs des 5 grands championnats ».

---

## Étape 2 : le foot complet

### Task 11: Club, blason, création

**Files:**
- Create: `src/club/crest.ts`, `src/club/crest.test.ts`, `src/ui/components/CrestView.tsx`, `src/ui/screens/Boot.tsx`, `src/ui/screens/Onboarding.tsx`
- Modify: `src/core/save.ts` (`club: ClubProfile | null`)

**Interfaces:**

```ts
export type CrestShape = "ecu" | "rond" | "bouclier" | "losange" | "hexa" | "fanion";
export type CrestPattern = "uni" | "bande" | "tierce" | "chevron" | "rayures" | "quartiers";
export interface Crest { shape: CrestShape; pattern: CrestPattern; c1: string; c2: string; c3: string; mono: string; stars: 0 | 1 | 2 | 3 }
export interface ClubProfile { name: string; short: string; crest: Crest; founded: number }
export const CREST_COLORS: readonly string[];          // 14 couleurs de maillot
export function monogram(name: string): string;        // « FC Omnisport » → « FCO », « Racing Albi » → « RA »
export function shortName(name: string): string;       // 3 lettres sans accents pour le tableau d'affichage
export function validateClubName(name: string, cat: Catalog): string | null;   // message d'erreur ou null
export function randomCrest(rng: Rng, mono: string): Crest;
```

- [ ] **Step 1: Write the failing tests** : `monogram` et `shortName` sur 5 noms (accents, tirets, articles
  « de », « la ») ; `validateClubName` refuse le vide, plus de 24 caractères et le nom d'un club du catalogue
  (« Real Madrid ») ; `randomCrest` ne donne jamais `c1 === c2` sur 1 000 tirages.
- [ ] **Step 2: Run** `npx vitest run src/club` → FAIL.
- [ ] **Step 3: Implement**, puis `CrestView` (SVG), `Boot` (le blason FC Omnisport se trace, le nom arrive lettre
  par lettre avec SplitText, souffle sonore) et `Onboarding` (nom avec suggestion, blason en direct : forme, motif,
  couleurs, dé pour tirer au hasard ; « Fonder le club » frappe le blason comme un tampon, vibration forte).
- [ ] **Step 4: Run** → PASS ; `shots.cjs onboarding`.
- [ ] **Step 5: Commit** — « Création du club et du blason ».

### Task 12: Formations, équipe, note d'équipe

**Files:**
- Create: `src/club/formations.ts`, `src/club/formations.test.ts`, `src/club/squad.ts`, `src/club/squad.test.ts`
- Modify: `src/core/save.ts` (`squads: { foot: Squad }`), `src/core/store.ts` (`initGame` retire des équipes les cartes absentes du catalogue)

**Interfaces:**

```ts
export type FormationId = "4-3-3" | "4-4-2" | "4-2-3-1" | "3-5-2" | "5-3-2";
export interface Slot { pos: FootPos; x: number; y: number; links: number[] }   // x, y en % du terrain, y = 0 côté but adverse
export const FORMATIONS: Record<FormationId, Slot[]>;                           // 11 créneaux, index 0 = gardien
export interface Squad { formation: FormationId; xi: (string | null)[]; bench: (string | null)[] }   // 11 et 5 ids
export type SlotRef = { zone: "xi" | "bench"; index: number };
export function emptySquad(f?: FormationId): Squad;
export function fit(card: Card, pos: FootPos): 1 | 0.9 | 0.8;
export function autoBuild(cards: Card[], formation: FormationId, cat: Catalog): Squad;   // maximise note × fit (+ collectif en Task 13)
export function ensurePlayable(s: Squad, owned: Card[], cat: Catalog): Squad;            // comble les trous du onze
export function placeCard(s: Squad, cardId: string, to: SlotRef): Squad;                 // échange si la place est prise
export function changeFormation(s: Squad, f: FormationId, cat: Catalog): Squad;
export function removeCard(s: Squad, cardId: string): Squad;
export function squadNote(s: Squad, cat: Catalog): number;
export function isComplete(s: Squad): boolean;
export function inSquad(s: Squad, cardId: string): boolean;
```

Règles. `fit` : 1 au poste de la carte ; 0,9 au poste voisin (DC avec DD, DG, MDC ; DD avec DG et AD ; DG avec
AG ; MDC avec MC ; MC avec MOC ; MOC avec BU, AG, AD ; AG, AD et BU entre eux) ; 0,8 partout ailleurs, et toujours
pour un gardien hors des cages ou un joueur de champ dans les cages. Liens écrits à la main pour chaque formation,
comme dans les jeux du genre : gardien relié à ses défenseurs centraux, latéraux reliés à leur central et au
joueur du même côté devant eux, milieux reliés entre eux et à la ligne de devant. `squadNote` : avec `e = note ×
fit` pour chaque titulaire et `m` leur moyenne, `round(m + Σ max(0, e − m) / 11)`.

- [ ] **Step 1: Write the failing tests** : chaque formation a 11 créneaux, un seul `G`, des liens symétriques,
  un graphe connexe et au moins 2 liens par créneau ; `autoBuild` sur tout le catalogue met un gardien dans les
  cages et ne laisse aucun trou ; `placeCard` d'un remplaçant sur un titulaire échange les deux ;
  `changeFormation` garde les 11 mêmes joueurs ; `removeCard` laisse un trou que `isComplete` signale et que
  `ensurePlayable` comble avec la meilleure carte possédée hors de l'équipe ; 11 cartes notées 80 à leur poste
  donnent `squadNote` 80.
- [ ] **Step 2: Run** `npx vitest run src/club` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — « Formations, équipe et note d'équipe ».

### Task 13: Collectif

**Files:**
- Create: `src/club/chemistry.ts`, `src/club/chemistry.test.ts`
- Modify: `src/club/squad.ts` (`autoBuild` cherche aussi le collectif : à partir du meilleur onze par note × fit,
  échanges successifs avec le reste des cartes tant que `squadNote × chemistryFactor` augmente)

**Interfaces:**

```ts
export type LinkKind = "club" | "ligue" | "nation" | "aucun";
export interface Link { a: number; b: number; kind: LinkKind; points: number }   // a, b : index de créneau
export interface Chemistry { total: number; perSlot: number[]; links: Link[] }   // total de 0 à 100
export function linkBetween(a: Card, b: Card): { kind: LinkKind; points: number };
export function squadChemistry(s: Squad, cat: Catalog): Chemistry;
export function chemistryFactor(total: number): number;                          // 0,94 → 1,06, linéaire
```

Règles : `points = (même club ? 3 : même championnat ? 1 : 0) + (même nation ? 1 : 0)` ; `kind` est le plus fort
des trois (club, puis championnat, puis nation). Un créneau additionne les points de ses liens, plafonnés à 8,
divisés par deux si son joueur est hors poste ; `total = round(100 × Σ points des créneaux / 88)`.

- [ ] **Step 1: Write the failing tests** (cartes fabriquées pour le test) : onze du même club et de la même nation
  à leurs postes → 100 ; onze où deux voisins n'ont jamais ni club, ni championnat, ni nation en commun → 0 ;
  `chemistryFactor(0) === 0.94`, `(50) === 1`, `(100) === 1.06` ; sur le vrai catalogue, `autoBuild` des cartes du
  PSG → au moins 85.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — « Collectif : liens de club, de championnat et de nation ».

### Task 14: Écran Équipe

**Files:**
- Create: `src/ui/components/Pitch.tsx`, `src/ui/screens/Squad.tsx`
- Modify: `src/ui/screens/CardDetail.tsx` (bouton « Mettre dans l'équipe »)

**Interfaces:**
- Consumes: Tasks 12 et 13 uniquement pour la logique.
- `Pitch({ squad, cat, chemistry, selected?: SlotRef, onSlot(ref: SlotRef) })` : terrain vu de dessus, lignes en
  SVG, tonte en bandes, traits de collectif qui se dessinent à chaque changement (or : même club ; ivoire : même
  championnat ou nation ; rouge pointillé : aucun lien).
- `Squad` : note d'équipe et collectif en tête (chiffres qui défilent) ; sélecteur de formation (les mini-cartes
  glissent vers leurs nouvelles places) ; banc de 5 ; feuille « Remplacer » avec les candidats triés par gain pour
  l'équipe et l'écart affiché (« +3 note, +12 collectif ») ; bouton « Équipe auto ».

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** `shots.cjs squad` et `video.cjs squad` (changement de formation, remplacement) : les
  traits partent du centre des cartes, aucun nom tronqué au milieu d'une lettre.
- [ ] **Step 3: Commit** — « Écran Équipe : terrain, collectif, remplacements ».

### Task 15: Hub du club

**Files:**
- Create: `src/ui/screens/Hub.tsx`

**Interfaces:**
- Consumes: `squadNote`, `squadChemistry` ; la saison (Task 21) et les objectifs (Task 23) quand ils existent,
  sinon leurs zones sont masquées.
- Composition : fond de stade ; blason, nom et note du club (la note de l'équipe de foot tant que c'est la seule
  section, spec 3) ; panneau Foot (vedette de l'équipe, note, collectif, « Jouer ») ; 6 panneaux « Bientôt »
  (basket, tennis, cyclisme, F1, combat, catch) avec leur visuel de `public/img/sections/` et leur couleur de
  sport ; barre de navigation.

- [ ] **Step 1: Implement.** Arrivée sur le hub : le fond se met au point, le blason se pose, les panneaux entrent
  en cascade de 40 ms ; une lumière balaie le panneau Foot toutes les 6 s.
- [ ] **Step 2: Verify** `shots.cjs hub` et `video.cjs hub` (10 s) ; relecture contre la spec 15.2.
- [ ] **Step 3: Commit** — « Hub du club omnisports ».

### Task 16: Économie et packs (logique)

**Files:**
- Create: `src/economy/packs.ts`, `src/economy/packs.test.ts`, `src/economy/wallet.ts`, `src/economy/wallet.test.ts`
- Modify: `src/core/save.ts` (`economy: { pity: number; freePackDay: string | null; opened: number }`, `pending: PendingPack[]`)

**Interfaces:**

```ts
export type PackId = "gratuit" | "classique" | "sport" | "elite" | "bienvenue";
export interface PackDef { id: PackId; name: string; price: number; size: number;
  odds: [number, number, number, number];               // Bronze, Argent, Or, Élite, pour chaque carte
  min: { rarity: Rarity; count: number } | null }
export const PACKS: Record<PackId, PackDef>;            // « sport » s'affiche « Pack Foot » tant que le foot est seul
export interface PendingPack { id: string; pack: PackId; cards: string[]; best: string; at: number }
export function rollPack(def: PackDef, rng: Rng, cat: Catalog, pity: number): { cards: string[]; pity: number };
export function rollWelcome(rng: Rng, cat: Catalog): string[];
export function buyPack(s: Save, pack: PackId, rng: Rng, cat: Catalog, now: number): Save;    // débite, ajoute à pending
export function claimFreePack(s: Save, rng: Rng, cat: Catalog, now: Date): Save;              // une fois par jour
export function revealPack(s: Save, pendingId: string, cat: Catalog): { save: Save; duplicates: string[]; coins: number };
export function quickSellValue(card: Card): number;
export function sellCard(s: Save, cardId: string, cat: Catalog): Save;                        // refusé si la carte est dans l'équipe
export function matchReward(division: number, outcome: "V" | "N" | "D"): number;
```

Valeurs : odds Classique `[0.60, 0.30, 0.09, 0.01]`, Sport `[0.55, 0.30, 0.13, 0.02]`, Élite `[0.20, 0.40, 0.32,
0.08]`, Gratuit `[0.70, 0.25, 0.045, 0.005]` ; le minimum de chaque pack remplace ses pires cartes ; pitié : le 15e
Classique d'affilée sans Élite en contient un. Pack de bienvenue : 16 cartes (2 G, 6 défenseurs, 5 milieux, 3
attaquants), Bronze et Argent, plus 1 Or. Vente : Bronze 50 à 120, Argent 150 à 400, Or 500 à 1 200 selon la note,
Élite 2 000. Récompense de match : `min(400, round(base × (1 + (10 − division) × 0.06)))`, base V 250, N 190, D 150.

- [ ] **Step 1: Write the failing tests** : sur 20 000 Classiques, chacun a au moins 1 Or, la part d'Élite par
  pack est entre 1,2 % et 2,6 % et il n'y a jamais 15 Classiques d'affilée sans Élite ; `buyPack` sans les pièces
  ne change rien ; `buyPack` met le pack dans `pending`, `revealPack` l'en retire et donne les cartes, un second
  `revealPack` du même id ne fait rien ; un doublon rapporte `quickSellValue` ; `claimFreePack` deux fois le même
  jour, ou avec une date antérieure au dernier pack gratuit, donne un seul pack ; `sellCard` d'un titulaire ou d'un
  remplaçant ne change rien ; `matchReward(10, "D") === 150` et `matchReward(1, "V") === 400` ; `rollWelcome` donne
  16 cartes distinctes qui forment un 4-3-3 sans joueur hors poste.
- [ ] **Step 2: Run** `npx vitest run src/economy` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — « Packs, pitié, pièces, ventes ».

### Task 17: Boutique et ouverture de pack

**Files:**
- Create: `src/ui/screens/Store.tsx`, `src/ui/screens/PackOpening.tsx`, `src/ui/pack/timeline.ts`, `src/ui/components/PackView.tsx`
- Modify: `src/ui/screens/CardDetail.tsx` (bouton « Vendre (+X) » avec confirmation)

**Interfaces:**
- `Store` : rayon de packs (matière propre à chaque pack, prix, taux dépliables), pack gratuit avec compte à rebours
  (`msUntilNextDay`), packs en attente rouvrables, pièces animées ; acheter → `buyPack` puis
  `go({ t: "push", s: { id: "pack", pendingId } })`.
- `PackOpening({ pendingId })` lit `save.pending` et ne donne les cartes qu'à la fin (`revealPack`).
- `timeline.ts` : `buildOpening(el: OpeningElements, pack: PendingPack, cat: Catalog, opts: { reduced: boolean }): gsap.core.Timeline`,
  avec les étiquettes `idle`, `cut`, `cards`, `clues`, `reveal`, `summary` (les scripts e2e sautent de l'une à
  l'autre).

Séquence (spec 9.3, revue le 23 décembre) : le pack flotte devant la tribune (`Backdrop` et `LightRays`) → le doigt
découpe la bande du haut (ou un toucher la découpe d'un coup) : lumière dans la fente, son de l'aluminium, vibrations →
les cartes sortent une par une, de la plus faible à la meilleure, et se rangent au pied de l'écran, doublons marqués
« +X » → si la meilleure est Or ou Élite : projecteur, puis la nation, le club et la note qui grimpe, puis la carte se
retourne en 3D (Élite : silence, reflet holographique et scintillement) → résumé, « Envoyer au club ». Pas d'affiche du
joueur en pied.
Toucher l'écran accélère l'étape en cours ; « Passer » va au résumé.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** `video.cjs pack-elite` et `video.cjs pack-bronze` ; rechargement de la page au milieu de
  l'ouverture : le pack est toujours dans `pending`, rouvrable depuis la boutique, et ses cartes ne sont données
  qu'une fois.
- [ ] **Step 3: Commit** — « Boutique et ouverture de pack ».

### Task 18: Moteur de match foot

**Files:**
- Create: `src/match/engine.ts`, `src/match/sports/foot/{types,tactics,decisions,sim,balance}.ts`, `src/match/sports/foot/sim.test.ts`, `src/match/sports/foot/balance.test.ts`, `scripts/simulate.ts`
- Modify: `package.json` (script `simulate`, construit comme avant avec `vite build --ssr`), `docs/simulation-equilibrage.md` (réécrit avec la table de `npm run simulate`)

**Interfaces:**

```ts
// engine.ts, commun à tous les sports
export type Side = "home" | "away";
export interface DecisionOption { id: string; label: string; effect: string; neutral: boolean }
export interface DecisionEvent { t: "decision"; min: number; id: string; title: string; options: DecisionOption[] }
export interface MatchRunner<E extends { t: string; min: number }, R> {
  next(): E[];                    // événements de la phase suivante ; s'arrête après une décision ou à la fin
  decide(optionId: string): void; // lève une erreur s'il n'y a pas de décision en attente
  readonly done: boolean;
  result(): R;
}
// sports/foot/types.ts
export type TacticId = "pressing" | "equilibre" | "contre";
export type Mode = "normal" | "attaque" | "ferme";
export interface TeamSheet { name: string; short: string; crest: Crest | null; squad: Squad; xi: Card[]; bench: Card[];
  chem: Chemistry; style: TacticId | null }        // style : habitude de jeu des clubs de l'ordinateur
export interface MatchSetup { seed: number; home: TeamSheet; away: TeamSheet; userSide: Side | null; tactics: [TacticId, TacticId] }
export interface LiveStats { possession: [number, number]; shots: [number, number]; onTarget: [number, number] }
export type GoalKind = "jeu" | "tete" | "loin" | "contre" | "penalty" | "csc";
export type FootEvent =
  | { t: "goal"; min: number; side: Side; scorer: string; assist: string | null; kind: GoalKind; text: string }   // ids de cartes
  | { t: "chance"; min: number; side: Side; player: string; outcome: "arret" | "poteau" | "a_cote" | "contre"; text: string }
  | { t: "card"; min: number; side: Side; player: string; color: "jaune" | "rouge"; text: string }
  | { t: "injury"; min: number; side: Side; player: string; text: string }
  | { t: "sub"; min: number; side: Side; out: string; in: string; text: string }
  | { t: "plan"; min: number; side: Side; text: string }        // changement de plan annoncé
  | { t: "phase"; min: number; stats: LiveStats; momentum: number; ball: number[] }   // ball : trajectoire 0..1
  | { t: "whistle"; min: number; kind: "start" | "half" | "end"; text: string }
  | DecisionEvent;
export interface FootResult { score: [number, number]; events: FootEvent[]; ratings: Record<string, number>;
  motm: string; stats: LiveStats }
// sports/foot/sim.ts
export class FootMatch implements MatchRunner<FootEvent, FootResult> { constructor(setup: MatchSetup) }
export function simulateQuick(setup: MatchSetup): FootResult;     // décisions neutres
// sports/foot/tactics.ts
export const TACTICS: Record<TacticId, { label: string; effect: string }>;
// sports/foot/balance.ts
export interface BalanceRow { label: string; matches: number; winRate: number; drawRate: number; goals: number; shots: number }
export function balanceTable(n: number, seed: number, cat: Catalog): BalanceRow[];   // pour le test et npm run simulate
```

Modèle. Pour chaque tranche de 15 minutes, chaque équipe a des forces d'attaque, de création, de défense et de
gardien : stats des titulaires selon la ligne de leur créneau × `fit` × `chemistryFactor` × fatigue × tactique ×
mode. La possession suit la création ; le nombre de tirs suit une loi de Poisson dont la moyenne dépend de la
possession et du rapport attaque / défense adverse ; chaque tir devient but, arrêt, poteau, à côté ou contré selon
le tireur et le gardien. Tireur et passeur sont tirés selon l'Attaque et la Création des joueurs de champ. Au plus 2
temps forts par tranche (les buts sont toujours montrés) ; les autres tirs ne vont que dans les statistiques.
Fatigue : −6 par tranche (−8 en pressing), effet `0,85 + 0,15 × endurance / 100` ; un remplaçant entre à 100.
Tactiques : le pressing prend le dessus sur l'équilibré, l'équilibré sur le contre, le contre sur le pressing ;
les clubs de l'ordinateur jouent leur style 7 fois sur 10.

Décisions (au plus 3, dans l'ordre où elles arrivent ; la fin de match seulement s'il en reste une) :

| Décision | Quand | Options (la neutre en gras) |
|---|---|---|
| Mi-temps | toujours | Tout pour l'attaque (« Plus d'occasions, défense exposée ») · **Garder le plan** · Fermer le jeu (« Moins d'occasions pour eux, et pour toi ») |
| Changements | 60', s'il reste des remplaçants | Faire entrer {remplaçant offensif} pour {attaquant le plus fatigué} · Faire entrer {remplaçant défensif ou milieu} pour {le plus fatigué de ces lignes} · **Garder le plan** |
| Fin de match | 78', écart d'un but au plus | Mené ou nul : Tout pour l'attaque · **Garder le plan** · Jouer le contre. Devant : Fermer le jeu · **Garder le plan** · Chercher le but du break |
| Blessure | quand elle arrive (environ 1 match sur 8), s'il reste un remplaçant | **{remplaçant poste pour poste}** · {remplaçant plus offensif} · {remplaçant plus défensif} |
| Carton rouge pour toi | quand il arrive | Reculer d'un cran (mode fermé) · **Garder le plan** · Tout pour l'attaque |

Valeurs de départ, réglées par la simulation : mode attaque → tirs créés et concédés ×1,25 ; mode fermé → tirs
concédés ×0,75, créés ×0,7 ; « Jouer le contre » passe la tactique en contre ; « Chercher le but du break » =
mode attaque ; à 10, forces ×0,85. L'ordinateur remplace ses joueurs sous 60 d'endurance à 60', passe en mode
attaque s'il est mené à 70' et en mode fermé s'il mène d'un but à 80'. Notes des joueurs sur 10 : 6,0, but +1,0,
passe décisive +0,6, arrêt +0,3, défenseurs et gardien sans but encaissé +0,5, victoire +0,3, défaite −0,3, jaune
−0,2, rouge −1,5, bornées de 3 à 10 ; homme du match : la meilleure note, le vainqueur en cas d'égalité.

- [ ] **Step 1: Write the failing tests** (`sim.test.ts`) : même graine → mêmes événements ; `decide` sans
  décision en attente lève une erreur ; minutes croissantes de 1 à 90 (temps additionnel jusqu'à 95) ; chaque but a
  pour buteur un joueur sur le terrain à ce moment ; un joueur exclu ou remplacé n'apparaît plus ; 2 ou 3
  décisions quand l'utilisateur joue, jamais plus ; chaque décision a exactement une option neutre ;
  `simulateQuick` ne produit aucune décision ; au plus 2 temps forts hors buts par tranche.
- [ ] **Step 2: Write the failing balance test** (`balance.test.ts`, 4 000 matchs par cas, équipes `autoBuild` sur
  des cartes de note visée, tactique équilibrée) : équipes égales → 2,4 à 3,0 buts par match, 20 à 32 % de nuls,
  10 à 15 tirs par équipe en moyenne ; +5 de note → 57 à 67 % de victoires (nuls exclus) ; +10 → 70 à 80 % ;
  collectif 100 contre 0 à note égale → 45 à 55 % de victoires ; 3 joueurs complètement hors poste → au moins 5
  points de victoires en moins ; la bonne tactique contre celle d'en face, à note égale → 42 à 48 % de victoires
  (contre environ 37 %).
- [ ] **Step 3: Run** `npx vitest run src/match` → FAIL.
- [ ] **Step 4: Implement**, puis régler les constantes jusqu'à PASS ; `npm run simulate` affiche la table,
  recopiée dans `docs/simulation-equilibrage.md`.
- [ ] **Step 5: Commit** — « Moteur de match foot réglé par simulation ».

### Task 19: Commentaires en français

**Files:**
- Create: `src/match/sports/foot/text.ts`, `src/match/sports/foot/text.test.ts`
- Modify: `src/match/sports/foot/sim.ts` (le champ `text` des événements vient de `Commentary`)

**Interfaces:**

```ts
export type TextKind = "coup_envoi" | "but_jeu" | "but_tete" | "but_loin" | "but_contre" | "but_penalty" | "but_csc"
  | "but_lien_club" | "arret" | "poteau" | "a_cote" | "contre" | "jaune" | "rouge" | "blessure" | "remplacement"
  | "plan_attaque" | "plan_ferme" | "mi_temps" | "fin_victoire" | "fin_nul" | "fin_defaite" | "trou_defense";
export interface TextCtx { min: number; p?: string; p2?: string; gk?: string; team?: string; score?: string }
export class Commentary { constructor(rng: Rng); line(kind: TextKind, ctx: TextCtx): string }
```

Au moins 12 modèles par type de but, 8 pour les autres types, écrits comme un commentateur télé, avec les noms
courts : « 23' Mbappé, frappe du gauche, au ras du poteau… but. », « 67' Long ballon de Rodri, Yamal contrôle de
la poitrine et croise. », « 81' Aucun lien entre Hernández et Van Dijk : l'axe s'ouvre, Saka s'engouffre. »
`but_lien_club` sert quand buteur et passeur sont du même club ; `trou_defense`, une fois sur deux, quand un but ou
une grosse occasion arrive face à deux défenseurs voisins sans lien.

- [ ] **Step 1: Write the failing tests** : aucune phrase rendue ne contient `{` ni `undefined` ; dans un match,
  jamais deux fois le même modèle tant que son type n'est pas épuisé ; chaque type a son nombre minimal de
  modèles ; aucune phrase ne contient « Félicitations » ni « !! ».
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** et relire chaque phrase à voix haute : rien qui sonne traduit.
  **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — « Commentaires de match en français ».

### Task 20: Écrans de match (avant, pendant, après)

**Files:**
- Create: `src/ui/screens/PreMatch.tsx`, `src/ui/screens/Match.tsx`, `src/ui/screens/PostMatch.tsx`, `src/ui/components/ScoreBug.tsx`, `src/ui/match/{player.ts,player.test.ts,Radar.tsx,Feed.tsx,DecisionSheet.tsx}`

**Interfaces:**
- `player.ts` : `playMatch<E extends { t: string; min: number }, R>(m: MatchRunner<E, R>, ui: { onEvents(e: E[], phaseMs: number): Promise<void>;
  onDecision(d: DecisionEvent): Promise<string | null> }, opts: { speed: 1 | 2; clock: Clock }): { done: Promise<R>; finishNow(): void }` :
  une phase dure 12 s à ×1 et 6 s à ×2, les événements sont répartis dans la phase, une décision sans réponse après
  10 s prend l'option neutre ; `finishNow()` joue le reste avec les options neutres (« Résultat direct »). `Clock`
  (`now()`, `wait(ms)`) vient de l'horloge réelle, ou d'une horloge factice dans les tests.
- `PreMatch` : habillage de retransmission (les deux blasons face à face, stade, division et journée), 3 joueurs clés
  par équipe, comparaison Attaque, Milieu, Défense, habitude de jeu de l'adversaire (« Joue souvent en
  pressing »), choix de la tactique (3 cartes avec un petit schéma), « Coup d'envoi ». Ambiance « tunnel » puis
  « stadium ».
- `Match` : `ScoreBug` (blasons, noms courts, score qui bascule, horloge), `Radar` (bande de terrain où le ballon
  suit `ball`), fil des temps forts (la photo du joueur glisse dans le cadre, minute, texte), barre de domination,
  statistiques ; but : « BUT » animé avec SplitText, clameur (`swell`), vibration forte ; occasion : « Ohhh » de la
  foule ; `DecisionSheet` avec anneau de 10 s ; boutons ×1/×2 et « Résultat direct ».
- `PostMatch` : sifflet final, score, homme du match en grande carte, notes des joueurs, pièces qui s'ajoutent ;
  progression des objectifs et mini-classement quand les Tasks 21 et 23 sont faites ; « Continuer ».

- [ ] **Step 1: Write the failing test** `player.test.ts` (horloge factice) : à ×2 une phase dure 6 s ; sans
  réponse, la décision prend l'option neutre après 10 s ; `finishNow()` sans aucune décision prise rend le même
  score que `simulateQuick` sur la même graine.
- [ ] **Step 2: Run** `npx vitest run src/ui` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Verify** `video.cjs match` (match complet à ×2) : lisible, aucun texte coupé, le score ne saute pas,
  la clameur part avec le but.
- [ ] **Step 6: Commit** — « Match en accéléré : avant-match, direct, après-match ».

### Task 21: Saison (logique)

**Files:**
- Create: `src/modes/towns.ts`, `src/modes/aiclubs.ts`, `src/modes/aiclubs.test.ts`, `src/modes/season.ts`, `src/modes/season.test.ts`, `src/modes/finish.ts`, `src/modes/finish.test.ts`
- Modify: `src/core/save.ts` (`division: number`, `season: SeasonState | null`)

**Interfaces:**

```ts
export const DIVISION_NOTE: Record<number, number>;  // 10:60 9:63 8:66 7:69 6:72 5:75 4:78 3:81 2:84 1:87
export interface Town { name: string; country: "fr" | "en" | "es" | "it" | "de" | "pt" | "nl" | "be" }
export const TOWNS: readonly Town[];                 // au moins 150 vraies villes sans club dans le catalogue
export interface AiClub { id: string; name: string; short: string; crest: Crest; squad: Squad; note: number;
  star: string; style: TacticId }
export function makeAiClub(rng: Rng, target: number, cat: Catalog, used: Set<string>): AiClub;
export interface Fixture { round: number; home: string; away: string; score: [number, number] | null }   // "user" ou id IA
export interface SeasonState { number: number; division: number; seed: number; clubs: AiClub[]; fixtures: Fixture[];
  round: number; done: boolean }
export interface StandingRow { club: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number; form: ("V" | "N" | "D")[] }
export function newSeason(division: number, number: number, seed: number, cat: Catalog): SeasonState;
export function standings(s: SeasonState): StandingRow[];       // points, différence, buts marqués, puis nom
export function userFixture(s: SeasonState): Fixture | null;
export function seasonOutcome(s: SeasonState): { rank: number; move: -1 | 0 | 1; coins: number; pack: PackId | null };
export function startNextSeason(save: Save, cat: Catalog, now: number): Save;
// finish.ts : tout ce qu'un match terminé change, en une seule mise à jour
export interface PlayedMatch { round: number; result: FootResult; side: Side; tactic: TacticId; chemistry: number }
export function finishMatch(save: Save, m: PlayedMatch, cat: Catalog, now: number): { save: Save; coins: number };
```

Règles. Noms des clubs de l'ordinateur selon le pays de la ville : « US Saint-Malo », « Kendal Town », « SV
Hameln », « US Lucca », « CD Teruel ». Leur onze : formation au hasard, la moitié des joueurs pris dans un même
championnat (collectif de 40 à 70), notes autour de la cible ; les 5 clubs d'une division ont des cibles de −3, −1,
0, +1 et +3 autour de `DIVISION_NOTE`. Calendrier : méthode du cercle, phase retour inversée. `finishMatch` écrit le
score, simule les 2 autres matchs de la journée (`simulateQuick`), ajoute les pièces (`matchReward`) et les
statistiques, passe à la journée suivante ; un second appel pour la même journée ne change rien. Fin de saison :
les 2 premiers montent (titre en Division 1), les 2 derniers descendent (rien sous la Division 10) ; récompenses
rang 1 : 3 000 pièces et un pack Élite, rang 2 : 2 000 et un pack Sport, rangs 3 et 4 : 1 000, rangs 5 et 6 : 500,
pièces × `(1 + (10 − division) × 0,1)`.

- [ ] **Step 1: Write the failing tests** : chaque club rencontre chacun des autres deux fois, une fois à domicile ;
  aucun club ne joue deux fois la même journée ; aucune ville de `TOWNS` n'apparaît dans le nom d'un club du
  catalogue ; la note moyenne des 5 clubs de l'ordinateur est à ±2 de `DIVISION_NOTE` et leur collectif entre 30 et
  80 ; aucune carte n'est dans deux clubs de l'ordinateur ; classement trié selon les critères ; montée et descente
  aux bornes (Divisions 1 et 10) ; `finishMatch` appelé deux fois pour la même journée compte le match une fois.
- [ ] **Step 2: Run** `npx vitest run src/modes` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — « Saison : divisions, rivaux, calendrier aller-retour ».

### Task 22: Écrans de saison

**Files:**
- Create: `src/ui/screens/Season.tsx`, `src/ui/screens/SeasonEnd.tsx`

**Interfaces:**
- `Season` : écusson de la division, classement (ton club surligné, forme sur 5 matchs), prochain adversaire
  (blason, nom, note, sa vedette en mini-carte, domicile ou extérieur), « Jouer la journée X » → `PreMatch` ;
  journées jouées avec leur score.
- `SeasonEnd` : cérémonie selon le sort (montée : confettis or, blason agrandi, la nouvelle division s'imprime ;
  maintien ; descente : ton sobre), récompenses, « Saison suivante » (`startNextSeason`).

- [ ] **Step 1: Implement.** **Step 2: Verify** `shots.cjs season` et `video.cjs promotion` (sauvegarde préparée en
  fin de saison). **Step 3: Commit** — « Écrans de saison et de fin de saison ».

### Task 23: Objectifs, mercato, progression

**Files:**
- Create: `src/modes/objectives.ts`, `src/modes/objectives.test.ts`, `src/economy/mercato.ts`, `src/economy/mercato.test.ts`, `src/economy/progression.ts`, `src/economy/progression.test.ts`, `scripts/progression.ts`, `src/ui/screens/Objectives.tsx`
- Modify: `src/core/save.ts` (`objectives: ObjectivesState | null`, `mercato: MercatoState | null`), `src/modes/finish.ts` (progression des objectifs), `src/ui/screens/Store.tsx` (onglet Mercato), `src/ui/screens/Hub.tsx` et `PostMatch.tsx` (objectifs), `package.json` (script `progression`)

**Interfaces:**

```ts
export type ObjectiveKind = "gagner" | "marquer" | "tactique" | "ouvrir_pack" | "collectif" | "clean_sheet" | "buteur_nation" | "ecart_2";
export interface Objective { id: string; kind: ObjectiveKind; target: number; param: string | null; progress: number;
  reward: { coins: number; pack: PackId | null }; label: string; claimed: boolean }
export interface ObjectivesState { day: string; week: string; daily: Objective[]; weekly: Objective[] }   // 3 et 5
export type Signal = { t: "match"; m: PlayedMatch } | { t: "pack"; pack: PackId };
export function refreshObjectives(st: ObjectivesState | null, now: Date, rng: Rng): ObjectivesState;
export function applySignal(st: ObjectivesState, sig: Signal, cat: Catalog): ObjectivesState;
export function claim(save: Save, objectiveId: string): Save;
export interface MercatoState { day: string; offers: { cardId: string; price: number; sold: boolean }[] }
export function dailyMercato(day: string, cat: Catalog, save: Save): MercatoState;   // 6 offres, dont 1 au poste le plus faible du onze
export function buyOffer(save: Save, index: number, cat: Catalog): Save;
export interface ProgressionReport { days: number; firstEliteByDay: number[]; allGoldByDay: number[] }   // part des joueurs, jour par jour
export function simulateProgression(players: number, days: number, seed: number, cat: Catalog): ProgressionReport;
```

Libellés : « Gagne 2 matchs », « Marque avec un joueur français », « Gagne en contre-attaque », « Finis un match
avec un collectif d'au moins 70 ». Prix du mercato : `quickSellValue × 3`.

- [ ] **Step 1: Write the failing tests** : `refreshObjectives` le même jour rend le même état ; avec une date
  antérieure à `st.day`, rien ne change ; un nouveau jour remplace les 3 objectifs du jour, une nouvelle semaine les
  5 de la semaine ; un objectif réclamé ne se réclame pas deux fois ; `buteur_nation` ne progresse qu'avec un but
  d'un joueur de la nation demandée ; `dailyMercato` est identique pour le même jour et la même sauvegarde ;
  `buyOffer` sans les pièces ne change rien.
- [ ] **Step 2: Write the failing progression test** (`simulateProgression(60, 14, …)` : 8 matchs par jour, objectifs
  faits, Classique acheté dès 1 000 pièces, `autoBuild` après chaque pack, résultats tirés selon l'écart de note) :
  `firstEliteByDay[7] >= 0.8` et `allGoldByDay[14] >= 0.8`.
- [ ] **Step 3: Run** `npx vitest run src/modes src/economy` → FAIL.
- [ ] **Step 4: Implement**, puis régler les récompenses des objectifs jusqu'à PASS ; `npm run progression`
  affiche le rapport, ajouté à `docs/simulation-equilibrage.md`.
- [ ] **Step 5: Commit** — « Objectifs, mercato du jour, progression vérifiée ».

### Task 24: Premier lancement, réglages, crédits

**Files:**
- Create: `src/ui/screens/Settings.tsx`, `src/ui/screens/Credits.tsx`, `src/ui/coach/CoachMarks.tsx`
- Modify: `src/app/App.tsx` (enchaînement du premier lancement), `src/ui/screens/Onboarding.tsx`, `src/core/save.ts` (`seen: string[]`)

**Interfaces:**
- Premier lancement (spec 7.5) : `Boot` → `Onboarding` → pack de bienvenue (`rollWelcome`, l'Or garanti a ses indices,
  les seize cartes sortent une par une, l'Or en dernier) → `autoBuild` → `Squad` avec un repère « Touche un joueur pour le remplacer » →
  première saison en Division 10 → premier avant-match avec un repère sur la tactique, puis sur la première
  décision. Chaque repère ne s'affiche qu'une fois (`seen`).
- `Settings` : volume des effets, volume de l'ambiance, vibrations, réduire les animations, vitesse de match par
  défaut, exporter et importer la sauvegarde (texte à copier, vérifié par `importSave`), sauvegarde abîmée à
  exporter (`brokenSave`), recommencer (double confirmation).
- `Credits` : TheSportsDB (données et photos), chaque son de `public/audio/credits.json`, polices, bibliothèques et
  leurs licences.

- [ ] **Step 1: Implement.** **Step 2: Verify** `video.cjs first-run` (de zéro au premier coup d'envoi).
  **Step 3: Commit** — « Premier lancement guidé, réglages, crédits ».

### Task 25: Recette complète

**Files:**
- Create: `scripts/e2e/journey.cjs`

- [ ] **Step 1: Write** `journey.cjs` : nouvelle partie → club → pack de bienvenue → équipe → une saison complète
  (première journée en direct à ×2 avec une décision prise, les 9 autres en « Résultat direct ») → fin de saison et
  saison suivante → achat et ouverture d'un Classique → vente d'un doublon → réglages → rechargement de la page,
  sauvegarde relue à l'identique. Aucune erreur de console.
- [ ] **Step 2: Run** `journey.cjs` → « 0 erreur ».
- [ ] **Step 3: Run** `perf.cjs` sur le hub, la collection, l'équipe, l'ouverture de pack et le match → moins de 5 %
  d'images au-delà de 20 ms ; premier écran affiché en moins de 3 s.
- [ ] **Step 4: Visual review** `shots.cjs all` aux deux tailles ; chaque écran relu contre la spec 15.2 (visuels,
  textes, vie de l'interface, contenu) ; chaque défaut est corrigé et recapturé.
- [ ] **Step 5: Run** `npx vitest run && python3 -m pytest pipeline/tests -q && npm run build` → vert.
- [ ] **Step 6: Commit** — « Recette : parcours complet, performance, revue visuelle ».

### Task 26: Android et livraison

**Files:**
- Create: `scripts/icons.cjs` (icône adaptative et écran de démarrage tirés du blason FC Omnisport en SVG, rendus par Chromium)
- Modify: `android/app/src/main/res/mipmap-*/`, `android/app/src/main/res/drawable*/splash.png`, `scripts/android-builds.sh` (fichiers `FCOmnisport-perso-*.apk` et `FCOmnisport-playstore-*.aab`), `docs/android-builds.md`, `README.md`

- [ ] **Step 1: Generate** l'icône (fond encre, blason or) et l'écran de démarrage ; `npx cap sync android`.
- [ ] **Step 2: Build** `npm run android` → APK perso signé avec la clé perso, AAB signé avec la clé d'envoi ;
  `bash scripts/android-keys.sh verify` → les deux empreintes attendues.
- [ ] **Step 3: Check** `git status` sans clé ni build ; le mot de passe du keystore absent du diff ; APK sous 150 Mo.
- [ ] **Step 4: Commit and push** — « FC Omnisport : le foot jouable » ; copier les deux fichiers dans le
  scratchpad, les envoyer, avec un rapport : ce qui marche, captures, chiffres d'équilibre et de progression, la
  suite (étape 3, le basket).
