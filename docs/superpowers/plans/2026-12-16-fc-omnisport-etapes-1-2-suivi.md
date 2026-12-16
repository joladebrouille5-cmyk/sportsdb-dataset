# Suivi d'exécution — copie de sauvegarde

Copie du registre de suivi (`.superpowers/sdd/2026-12-16-fc-omnisport-etapes-1-2/progress.md`, ignoré par git),
poussée pour pouvoir reprendre si le conteneur est recyclé : recréer l'espace avec le script `sdd-workspace`
du skill subagent-driven-development, puis copier ce fichier (sans cet en-tête) dans `progress.md`.

---

# SDD ledger — plan: /home/user/sportsdb-dataset/docs/superpowers/plans/2026-12-16-fc-omnisport-etapes-1-2.md

Spec: /home/user/sportsdb-dataset/docs/superpowers/specs/2026-12-16-club-omnisport-design.md
Branch: claude/modest-ramanujan-ak66vy (dedicated feature branch, not main). Plan commit: ac483df.
Execution method: subagent-driven (chosen by the user, 2026-12-16).
Execution order (rulings R1, R12): 1 2 3 4 5 6 8 7 9 10 | 11 12 13 14 15 16 17 18 19 21 20 22 23 24 25 26
Visual reference validated by the user (pack opening, cards; minus the full-body poster):
/tmp/claude-0/s/490897041225/scratchpad/proto/tpl.html and prototype-club-omnisports.mp4

## Pre-flight scan

### Pairs of tasks sharing a file or an interface

| Tasks | Producer → consumer | Finding |
|---|---|---|
| 1 → 2 | foot.py `extract`/`clubs`; `short_name` + overrides `short` | OK. Data: map players to clubs by `idTeam` (teams.json); `strTeam` is unreliable (R3) |
| 2 → 3 | foot.py, report.py, foot.json | OK (T3 adds image fields) |
| 2,3 → 5 | foot.json = `RawCatalog` | OK; league `short` names not given: derive (Premier League, Liga, Serie A, Bundesliga, Ligue 1) |
| 3 → 4 | public/img: new folders vs deleted old `b,f,p,v` | OK no collision; T3 size test must ignore old folders (R5) |
| 4 → 25 | T4 deletes public/data/cards.json; pipeline/tests/test_ratings.py::test_overrides_file_is_well_formed reads it | Conflict → R6 |
| 4 → UI tasks (7,9,10,11,14,15,17,20,22,23,24) | `src/app/screens.ts` registry | Files lists omit screens.ts → R7 |
| 4 → 18, 23 | package.json scripts simulate/progression | OK |
| 5 → 6 | `Catalog` in store | OK (order 5 then 6) |
| 6 → 7 | `window.__fc` for scenarios; `catalog.backdrops` | OK |
| 6 → 11,12,16,21,23,24 | `Save` fields, `newSave`, `migrate` | OK (declared per task) |
| 7 ↔ 8 | `Button` props use `Sfx`/`Haptic` defined in T8 | Conflict → R1 (run T8 before T7) |
| 7 → 9 | Kit.tsx, shots.cjs (T9 adds the 1.25× check) | Files lists omit them → R7 |
| 7, 9 ↔ Global Constraint 1.25× | Backdrop band up to 55 % height upscales a 1280×720 photo ~1.8× | Conflict → R8 |
| 9 → 10, 15, 17, 20 | `CardView size "l"` for Bronze/Argent (no imgHi) upscales the 360 px image | Conflict → R9 |
| 10 → 14, 17 | CardDetail buttons | OK (declared) |
| 11 → 18, 21, 24 | `Crest`, `randomCrest`, Onboarding | OK |
| 12 → 13 | squad.ts `autoBuild` (T13 adds chemistry) | OK (declared in plan) |
| 12,13 → 14,15,16,18,21,23,24 | Squad, fit, autoBuild, inSquad, Chemistry | OK |
| 16 → 17, 21, 23, 24 | packs, matchReward, quickSellValue, rollWelcome | matchReward test vs formula → R10; welcome pack flow → R11 |
| 18 → 19 | sim.ts `text` | OK (T18 placeholder text, T19 replaces) |
| 18 → 20, 21 | MatchRunner, FootEvent, simulateQuick, TeamSheet | OK |
| 20 ↔ 21 | PreMatch needs the opponent and a TeamSheet builder that only T21 can give | Conflict → R12 |
| 21 → 22, 23 | season, finish.ts, PlayedMatch | OK |
| 23 → 15, 17, 20 | Hub, Store, PostMatch edits | OK (declared) |
| 24 → 4, 11, 17 | App.tsx, Onboarding, PackOpening for the welcome pack | OK with R11 |

### Each task against itself

| Task | Finding |
|---|---|
| 1 | OK. Data check: 96 clubs (not 98), 2 525 players with cutout (test range 2300–2603 holds) |
| 2 | Test needs 1–3 facts on every card; low-profile players have no honours/milestones/wage → R4 |
| 3 | `folder_mb(public/img) < 120` counts the old 40 MB folders still present before T4 → R5. "98 clubs" is 96 |
| 4 | Deleting cards.json breaks an old pipeline test → R6 |
| 5 | Test "each club ≥ 16 players" fails: Le Mans has 5 players with cutout → R2 |
| 6 | OK (2026-12-31 is ISO week 53: 2026 starts on a Thursday) |
| 7 | Depends on T8 types → R1; Backdrop vs 1.25× → R8 |
| 8 | OK |
| 9 | Edits Kit.tsx and shots.cjs (not listed) → R7; size "l" fallback → R9 |
| 10 | Checkpoint "send to the user": a subagent cannot → R13 |
| 11 | OK (+ screens.ts, R7) |
| 12 | OK |
| 13 | OK |
| 14 | OK |
| 15 | OK (hub star image obeys R9) |
| 16 | `matchReward(1,"V") === 400` contradicts `×(1+(10−div)×0.06)` (=385) → R10; "part d'Élite par pack" ambiguous → R14; rollWelcome positions → R15 |
| 17 | OK |
| 18 | "2 or 3 decisions" breaks when the bench is empty → R16 |
| 19 | OK |
| 20 | Needs T21 → R12 |
| 21 | Adds the TeamSheet builder → R12 |
| 22–26 | OK |

### Rulings

- Ruling R1: run Task 8 before Task 7 — T7's Button imports `Sfx`/`Haptic` from T8 and T8 uses nothing from T7 — costs nothing if wrong (order only).
- Ruling R2: T5 test asserts every club has ≥ 5 cards and ≥ 95 % of clubs have ≥ 16 (Le Mans has 5) — the intent is index sanity, not squad depth — if wrong, a thin club slips by (harmless: AI squads draw across clubs).
- Ruling R3: T1 maps players to clubs by `idTeam` from each league's teams.json, never by `strTeam` (strTeam has aliases like "Ath Madrid") — data fact — none.
- Ruling R4: T2 adds fallback facts from the profile (height, birthplace/year, arrival at the club, nationality caps if present) so every card has 1–3 facts — spec 4.1 says 1 to 3 facts on every card — weak facts on minor players if wrong.
- Ruling R5: T3's size test sums only the new folders (cards, cards-hd, clubs, leagues, stades, sections) — the old folders are deleted in T4 — none.
- Ruling R6: T4 also deletes `test_overrides_file_is_well_formed` from pipeline/tests/test_ratings.py (it checks the old game's cards.json) — the old output no longer exists — none.
- Ruling R7: every screen task registers its component in `src/app/screens.ts`; T9 may edit Kit.tsx and shots.cjs — implied by the plan text — none.
- Ruling R8: Backdrop never upscales past 1.25×: band height = min(55 % of screen, the height at which cover-scaling of the photo stays ≤ 1.25× its natural pixels, measured with devicePixelRatio); the T9 1.25× check covers backdrops too — spec 9.4 and 12 state the rule without exemption — a shorter photo band if wrong.
- Ruling R9: CardView "l" uses imgHi when present; without it (Bronze, Argent) the photo box is capped so the 360 px image stays ≤ 1.25× — spec §10 keeps 720 px for Or/Élite only — smaller busts on low-rarity detail views.
- Ruling R10: matchReward multiplier is 0.07 per division (Div 1 win = min(400, 407.5) = 400; Div 10 loss = 150) — spec 8 range is 150–400 and the test asserts 400 — rewards ~5 % higher at top divisions if wrong.
- Ruling R11: the welcome pack goes through `pending` like any pack: `buyPack(s, "bienvenue", …)` costs 0, draws with `rollWelcome`, and is refused once the player owns a card or already has a pending "bienvenue" — Review Focus 1 (app killed mid-opening) — none.
- Ruling R12: run Task 21 before Task 20, and T21 adds `teamSheet(save: Save, clubId: "user" | string, cat: Catalog): TeamSheet` in src/modes/season.ts (user: ensurePlayable squad, club crest; AI: its club) used by finishMatch and by PreMatch — the opponent only exists once the season exists — none.
- Ruling R13: the Task 10 checkpoint media (screenshots + 30 s video) are produced by the implementer in the scratchpad; the controller sends them to the user — subagents do not talk to the user — none.
- Ruling R14: the T16 Élite share is per card (Élite cards / all cards over 20 000 Classiques, pity included), expected ≈ 1.9 % — the per-pack reading is impossible (≈ 9 % of packs hold one) — none.
- Ruling R15: `rollWelcome` draws the 11 starters slot by slot from `FORMATIONS["4-3-3"]` (exact positions), then 5 subs: 1 G, 2 defenders, 2 midfielders — totals 2 G, 6 DEF, 5 MID, 3 ATT as the plan states — none.
- Ruling R16: when no substitution is possible at 60', that decision becomes a posture choice (Tout pour l'attaque · **Garder le plan** · Fermer le jeu), so a user match always has 2 or 3 decisions — spec 6.1 "2 ou 3 fois" — none.
- Ruling R17: T3 section visuals use each athlete's `strCutout` (bust), never `strRender` (full body) — the user called the full-body Mbappé poster "très cheap"; sources found in the data repo: basketball/nba Victor Wembanyama, tennis/atp-world-tour Carlos Alcaraz, cycling/uci-world-tour Tadej Pogačar, motorsport/formula-1 Pierre Gasly, fighting/ufc Ciryl Gane, fighting/wwe Cody Rhodes (all have a cutout); images download from r2.thesportsdb.com (checked: HTTP 200) — smaller section visuals if wrong.

## Tasks
Task 1: dispatched (base ac483df, implementer)
Task 1: implementer DONE e061ec9; review dispatched 
Task 1: review — spec ✅; 1 Important (commit trailer names the controller model, [modèle], while the implementer ran on); 2 ⚠️ verified by controller (test file 5 passed; `foot.py` run: 2456 players, 0 unknown positions, 0 unknown nationalities, exit 0)
Task 1: Ruling: trailer finding — the implementer used the trailer the controller dictated; rewriting pushed e061ec9 needs a force-push (destructive) for metadata only, so e061ec9 stays; from Task 2 on, implementers end commits with the attribution lines their own environment gives them (their own model's Co-Authored-By + Claude-Session) — cost if wrong: one commit credits the controller model
Task 1: minor (deferred): test_omni_extract depends on the git-ignored pipeline/.cache with no hint when it is absent (skip or explicit message)
Task 1: minor (deferred): foot.py `_read` returns a dict instead of failing when a file has an unexpected shape (raise TypeError if not a list)
Task 1: minor (deferred): foot.py club short fallback `strTeam[:3]` can collide
Task 1: minor (deferred): positions.py module-level `unknown` set is filled as a side effect of foot_pos (pollutes reports within one process)
Task 1: complete (commits ac483df..e061ec9, review clean after ruling)
Task 2: dispatched (base e061ec9, implementer)
Task 2: controller commit da378ea (ledger copy docs/.../-suivi.md) landed on e061ec9 while the implementer works; review package range = <last controller ledger-copy commit>..HEAD (see next line)
Session: hourly auto-resume scheduled task ("Reprise FC Omnisport", minute 39) created at the user's request; delete it after Task 26 + final review
