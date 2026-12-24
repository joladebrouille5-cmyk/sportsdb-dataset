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
- Ruling R18: foot stats follow the position profile proportionally instead of the plan's narrow spread [12,10,8,6]: main stat of the position = min(99, note + 2), the others = top × (0.40 + 0.60 × prof_k / max(prof)) before the honours adjustments (floor 30, cap 99, the best stat of the catalogue is 99) — e.g. Haaland ≈ 98/77/55, Van Dijk ≈ 53/66/95, Pedri ≈ 73/94/75, Courtois ≈ 44/60/96 — the draft gave Haaland DEF 87 and Van Dijk ATT 88, which a fan reads as fake (spec 15.2, the user's « contenu qui sonne faux »), and T18 draws shooters by ATT among outfield players, so flat stats would have defenders shoot nearly as often as strikers; line strengths use each line's main stat, so balance is unaffected — costs a T2 rework of stats_from usage if wrong.
- Ruling R19: a missing wage is missing data, not a zero: C is the weighted mean of the components present (weights re-normalised; club strength still uses the known wages) — 136 players (5.5 %) lack a wage and 86 % of them came out Bronze vs 35 % overall (Palacios 78, Sels 75, Diomande 73), a catalogue-wide bias hand overrides cannot reach — costs a few unknown-wage bench players rated a little higher if wrong.
- Ruling R20: the T2 top-40 test names Lamine Yamal instead of Mohamed Salah — the December 2026 data has Salah at Trabzonspor, outside the 5 leagues — none.
- Ruling R21 (amends R19): R19's re-normalisation applies only to a player with a record (any honours or milestones on file); with neither a wage nor a record the wage counts as the bottom percentile, as before R19 — after R19, 109 such players (academy and fringe) rose to 56–71 and 40 became Argent (Real Madrid, Arsenal, Chelsea academy players at 70–71) on club strength alone, with no evidence of level — a few genuine unpaid prospects stay Bronze if wrong.
- Ruling R22: no general weekly-wage heuristic; the data's weekly-looking wages are handled one by one: Kean already by override, Zaïre-Emery left (2 notes off), De Ketelaere (73, £48,348) gets a note override with the reason « salaire hebdomadaire dans les données » — only 3 of 2 320 paid players look weekly, the other low wages are real youth wages — none.
- Ruling R23: card HD images are ~500 px, not 720 (TheSportsDB cutouts are at most 500 px and nothing is upscaled); `imgHi` stays (AVIF of the full source, sharper than the 360 WebP) and every UI task sizes images from their natural pixels × 1.25 in device pixels (R8, R9): a large bust box is at most ~625 device px tall (≈ 225 CSS px at DPR 2.75); section visuals are ≤ 500 px (tennis 181×487) — T9, T10, T15, T17 dispatches carry this — smaller large-card busts than the spec imagined if wrong.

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
Task 2: controller commit 6d753d2 (ledger copy refresh) on da378ea; Task 2 review package range = 6d753d2..HEAD
Task 2: implementer stopped by the usage limit (work saved, uncommitted); resumed by message after reset with R18 + override guidance
Task 2: implementer DONE_WITH_CONCERNS 149cb7f, 3f5e3ba (36 passed); concerns 1 (58 note overrides, formula root causes) and 4 (cut compound short names) are correctness → fix round before review: R19 + short-name pass on Or/Élite cards + N.Ireland alias
Task 2: minor (deferred): rating.py SEASON = 2026 and GBP_EUR are constants to bump with the data
Task 2: minor (deferred): foot.json `version` is the build date, so the file changes every build day
Task 2: minor (deferred): rating/facts tests need ../sportsdb-dataset1/data and pipeline/.cache and fail instead of skipping without them (same as Task 1)
Task 2: fix round 1 (pre-review, concerns) b45e026 — R19, short names, N.Ireland; 38 passed; R21 + R22 batched into the post-review fix round
Task 2: review dispatched  on 6d753d2..b45e026 (package without foot.json)
Task 2: review — spec ❌ (R4 partial; one wrong fact), 2 Important: (1) Gabriel (Arsenal) shows « Champion de Croatie 2018 », a source-data misattribution, and overrides cannot drop a fact; (2) R4 fallbacks lack arrival at the club and birthplace, 29 cards carry only « Né en YYYY »
Task 2: ⚠️ resolved by controller: the milestone window `>= SEASON - 2` is the one ratings.main uses (ratings.py:551, `>= THIS_YEAR - 2`), which the brief names as the formula — not a gap
Task 2: minor (deferred): card_facts generic « Homme du match » with no competition on 131 cards (+46 « 2× homme du match »); « 2× Copa América » could read as participation
Task 2: minor (deferred): card_facts can show two near-duplicate honours of one season (Bruno Fernandes: Meilleur joueur + Équipe type de Premier League 2026)
Task 2: minor (deferred): wage facts on many Bronze cards, 37 cards share exactly « 730 000 €/an » (looks like a data default)
Task 2: minor (deferred): ratings.py place_fixed `r not in fixed` compares whole row dicts (works, fragile); key-based test is clearer
Task 2: minor (deferred): report.py `*` also marks short-name-only overrides (noisy top-30 review)
Task 2: fix round 1/5 dispatched (resume implementer): findings 1-2 + R21 + R22; FIX_BASE b45e026
Task 2: fix round 1 implementer DONE_WITH_CONCERNS a5cc469 (42 passed); Gabriel's Croatian title is real per TheSportsDB (2018 loan to Dinamo Zagreb, 1 match): the reviewer's "misattribution" was wrong
Task 2: Ruling: keep Gabriel's « Champion de Croatie 2018 » dropped — true but won with 1 match on loan, not representative among the 3 facts of an Arsenal Élite card; the override's why says it is real — cost: one true fact hidden
Task 2: minor (deferred): Emegha (Chelsea) falls 70 → 59 under R21 (no wage, no record on file, established Ligue 1 striker): add a note override with a reason
Task 2: minor (deferred): the arrival fact needs the new cached kind "teams" (pipeline/.cache, filled by foot.py --fetch)
Task 2: re-review fix round 1 dispatched  on b45e026..a5cc469
Task 2: fix round 1/5 (5 addressed, 0 open — Gabriel fact drop + drop_facts, R4 fallbacks, R21, R22, overrides re-check; commits b45e026..a5cc469)
Task 2: minor (deferred): card_facts `_arrival` says « Formé au club » for any youth stint at the club, even one season
Task 2: minor (deferred): facts.py main loops over RATINGS_KINDS, so only foot.py --fetch fills the new "teams" cache
Task 2: minor (deferred): card_facts CITY_FR is a static list (~110 cities); other foreign city names print as the data writes them
Task 2: complete (commits 6d753d2..a5cc469, review clean after fix round 1)
Task 3: dispatched (base 0b45384, implementer)
Task 3: implementer DONE_WITH_CONCERNS e223556 (49 passed); HD sources max 500 px (755 « 720 px » AVIF are ~500 px); 1 card 257×300; sections ≤ 500 px (tennis 181×487); 56 MB new folders
Task 3: backdrop #2 checked by controller: the shipped stades/2.webp is the Stadium of Light at sunset, match on (picks.png tile 2 showed an older pick, the empty Etihad); kept
Task 3: review dispatched  on 0b45384..e223556 (package without images and foot.json)
Task 3: review — spec ✅, quality Approved with 2 Important: (1) report.md commits a 780-line list of 762 undersized images (noisy diff every run); (2) export resume keyed on file existence only (stale exports if a source URL or a setting changes, unless --force)
Task 3: ⚠️ resolved by controller: backdrops viewed (picks.png: 11 of 12 tiles match backdrops.json; #2 checked on the shipped file) — interior match views, no watermark; foot.json content is covered by the T2/T3 tests
Task 3: minor (deferred): images.download caches any bytes without checking they decode as an image
Task 3: minor (deferred): the PNG-repair test asserts only that some exception occurs, not the path load() repairs; repair skipped if the failure comes at .load()/.convert()
Task 3: minor (deferred): _job returns an unused size; test_images does not check HD RGBA nor pin the backdrops beyond width 1280
Task 3: minor (deferred): 25 HD files are 539–651 × 700 px (R23's "about 500" is approximate: UI caps from each file's real size)
Task 3: minor (deferred): foot.py writes foot.json before the images are made (a failed image leaves a catalogue pointing at a missing file; run exits 1)
Task 3: fix round 1/5 dispatched (resume implementer): findings 1-2; FIX_BASE e223556
Task 3: fix round 1 implementer DONE 3f64853 (50 passed)
Task 3: fix round 1/5 (2 addressed, 0 open — report.md trimmed to counts, resume caveat documented in help/comment/report; commits e223556..3f64853)
Task 3: minor (deferred): report.py hardcodes « au plus 700 px de haut » instead of computing it
Task 3: note: re-reviewer flagged the fix commit's trailer (implementer's own model) against its own environment's reminder — not an issue: implementers sign with their own model (Task 1 ruling)
Task 3: complete (commits 0b45384..3f64853, review clean after fix round 1)
Task 4: dispatched (base f000412, implementer)
Task 4: implementer stopped by the usage limit mid-work (uncommitted tree kept); resumed after the reset
Controller check (data, before T5): foot.json matches the T5 interfaces (2 456 cards, 266 G, 0 missing club/nation/league); 1 club under 16 cards (Le Mans 133848, 5 cards) → R2 applies
Task 1: minor (deferred, confirmed in data): club short fallback gives Le Mans « LE  » (trailing space) and duplicates MON (Monaco, Monza) and PAR (Paris FC, Parma) — must be fixed before the match screens show shorts (T20) or in the final wave
Task 4: implementer DONE_WITH_CONCERNS 46cc5a3 (vitest 6, pytest 49, build OK, cap sync OK); concerns: facts.py and ratings.py main read the deleted cards.json; fonts via src/app/fonts.css; not run on a device
Task 4: 46cc5a3 pushed (no keys, builds or password in the diff)
Ruling: the dead pipeline entry points are T4's to clean (the task deleted their inputs): delete facts.main, ratings.main + V2/OVERRIDES, the old pipeline/overrides.json; keep all helpers; README/docs left to T26/T18 — why: a CLI that crashes on a missing file is a defect this task introduced — cost if wrong: one small extra commit
Task 4: pre-review fix dispatched (resume implementer): dead entry points + headless smoke run
Task 1/4: minor (deferred): ratings.py keeps helpers only the deleted main used (mma_records, foot_levels, *_profile…) — prune or reuse when other sports come back
Task 4: pre-review fix DONE f67f44c (pytest 49, vitest 6, build OK, cap sync OK; headless smoke 390×844: collection fallback, no console or page errors; fallback back control now always shown, pop is a no-op at the root) — pushed
Task 4: review dispatched  on f000412..f67f44c (package without images, lockfile body and deleted-file contents)
Task 4: review — spec ✅, quality Approved-with-1-Important: (1) back button minimises during a match when the match is the only screen (listener checks length before the match guard)
Task 4: ⚠️ resolved by controller: cap sync confirmed by the regenerated gradle files; test evidence is in the report (fix round re-runs them); safe areas — .screen insets use env(safe-area-inset-*) (app.css:21), so screens respect the bars; only the sheet content lacks the bottom inset (Minor 2 below); no emulator here, T7 shots.cjs measures overflow and T26 runs on device
Task 4: minor (deferred → carry to T7): clipPath polygon stays applied at rest (App.tsx:673): clips focus rings and shadows at the edges, one compositing layer per screen; animate to none at the end
Task 4: minor (deferred → carry to T7 and the first task that opens a sheet): .shell safe-area padding is dead (screens use their own inset); .layers-sheet > div has no bottom safe-area padding, sheet content can sit under the system nav bar
Task 4: minor (deferred → carry to the first task that opens a sheet): the Android back button does not close an open Layers sheet
Task 4: minor (deferred): Layers.tsx calls useLayers() without a selector (re-renders on any store change)
Task 4: minor (deferred): replace with the same screen id does not animate (key = stack length + id)
Task 4: minor (deferred): stale comments: pipeline/scoring.py:42 points to deleted src/game/cards.ts; pipeline/ratings.py:32 mentions deleted DESIGN-V2
Task 4: minor (deferred): Layers.tsx has no test (toast replacement and expiry, fake timers)
Task 4: fix round 1/5 dispatched (resume implementer): finding 1; FIX_BASE f67f44c
Task 4: fix round 1 implementer DONE 6c6d6b7 (vitest src/app 9 passed, RED 3 failed first; build OK) — pushed
Task 4: re-review dispatched  on f67f44c..6c6d6b7
Task 4: fix round 1/5 (1 addressed, 0 open — back button now does nothing during a match whatever the stack: pure backAction(stack) in nav.ts, 3 tests; commits f67f44c..6c6d6b7)
Task 4: note: re-reviewer flagged the fix commit's trailer (implementer's own model) — not an issue (Task 1 ruling)
Task 4: complete (commits f000412..6c6d6b7, review clean after fix round 1)
Ruling: T5 index lists (byClub, byPos, byRarity) sort by note desc, ties by name (localeCompare fr) — why: stable order for every later screen — cost if wrong: one comparator change
Ruling: T5 STAT_LABELS for the 6 other sports come from the spec's table (4.1), F1 uses the driver labels — why: Record<Sport, …> needs all 7 and the spec names them — cost if wrong: labels edited when those sports arrive
Task 5: dispatched (base b1ee5c1, implementer) with R2
Task 5: implementer DONE 384d034 (vitest src/data 11, full 20, build OK); notes: /// <reference types="node" /> in catalog.test.ts (tsc -b lacked node types), catalog.ts re-exports the types — pushed
Task 5: review dispatched  on b1ee5c1..384d034
Task 5: review — spec ✅, quality Approved, 0 Critical/Important
Task 5: ⚠️ resolved by controller: `npx vitest run src/data` → 11 passed; real data has 1 club of 96 under 16 cards (98,96 % ≥ 95 %), minimum 5 (Le Mans)
Task 5: minor (deferred): catalog.test.ts unstubs the fetch global at the end of each test instead of afterEach (a failed assertion leaks the stub)
Task 5: minor (deferred): no test for a duplicate card id or a non-ok response without status; `!` on byPos.get("G") gives an unclear failure
Task 5: complete (commits b1ee5c1..384d034, review clean)
Ruling: T6 migrate throws SaveError for a non-object, a missing/non-numeric v or v > SAVE_VERSION; otherwise keeps known fields only, each wrong field → newSave default (coins 1 000), ranges clamped — why: "inutilisable" needs a line and a bad field must never cost the player more than that field — cost if wrong: migrate rule tweak
Ruling: T6 default settings sfx 0.8, ambience 0.5, haptics on, reduceMotion off, speed 1 — why: the plan gives none — cost if wrong: defaults edited in T24 settings
Ruling: T6 unreadable save also written once under "fc-save-broken" (saveStorage(key = "fc-save")) — why: otherwise the new game's first write erases the only copy before the player can export it — cost if wrong: one optional parameter
Ruling: T6 initGame rejects when the catalog fails (save already loaded); a failed write retries after 2 s with one console.warn, never console.error — why: capture scripts fail on console errors; the boot screen (T24) shows the error — cost if wrong: small store change
Task 6: dispatched (base 40629fa, implementer)
Task 6: implementer DONE 247d4b5 (vitest 38 passed, 17 in src/core; tsc and build clean); notes: store debounce test with mocks, dev hook also guarded by typeof window; export = base64 of "<fnv1a hex>\n<json>" — pushed
Task 6: review dispatched  on 40629fa..247d4b5
Task 6: review — spec ✅, quality Approved, 0 Critical/Important
Task 6: ⚠️ resolved by controller: `npx vitest run src/core` → 18 passed (4 files); useNav (nav.ts:37) and loadCatalog (catalog.ts:44) exported
Task 6: note: extra deterministic tests beyond the brief's list (shuffle, hashSeed, int bounds, msUntilNextDay, more weekKey cases) — kept
Task 6: minor (deferred): store retry/warn-once/flush/initGame (broken save, catalog rejection), importSave bad JSON or checksum, non-finite v — untested
Task 6: minor (deferred): repairOwned writes out[id] on a plain object, an id "__proto__" would be lost (ids are controlled)
Task 6: minor (deferred): a failed write's 2 s retry replaces a newer 400 ms timer (newer change saved up to 2 s later); writes not serialized (overlapping async flushes could finish out of order)
Task 6: minor (deferred): web build has no visibilitychange flush (pause is native only); the pause-listener .catch swallows a registration failure
Task 6: minor (deferred): a rejected storage.read() makes initGame reject without the broken-save backup
Task 6: complete (commits 40629fa..247d4b5, review clean)
Ruling: T8 sound sources — try the plan's sources; a refused host (www.kenney.nl refused here; Freesound API needs a key) is replaced by another CC0/public-domain recording on a reachable host (OpenGameArt, Wikimedia Commons) or by Python synthesis; never an unlicensed file; credits.json lists what is used — why: the user is away and asked not to be stopped; quality bar kept (real crowd recordings) — cost if wrong: sounds swapped later, a credential asked for Freesound
Ruling: T8 raw downloads cached in scripts/sounds/.cache (git-ignored), only public/audio committed; App.tsx switches to fx/motion useReducedMotion (setting + OS)
Task 8: dispatched (base d6c276f, implementer)
Controller check (data, before T9/T10): short names reduce some players commonly called by both words or the first name to a common surname — Diego Carlos → Carlos, Juan Jesus → Jesus, Alisson de Almeida Santos → Santos, Andrey Santos / Kauã Santos → Santos, Igor Silva → Silva, Fábio Silva → Silva, Deivid Washington → Washington, Fabián Ruiz → Ruiz; Iñaki Williams → Williams beside N. Williams
Ruling: a small data-fix task runs after T8 and before T7 (pipeline only): club shorts (Le Mans « LE  », MON ×2, PAR ×2) and a short-name pass on the top of the catalogue through overrides.json (with why), foot.json regenerated, notes and rarities unchanged — why: T9's Kit and the T10 checkpoint show names to the user, and fake-sounding names are one of the four « effet IA » faults the user named — cost if wrong: one extra small task
Ruling: T9 Kit edge cases add the longest name (Ransford-Yeboah Königsdörffer, 29 chars) and the longest short name (Nicolussi Caviglia) to the plan's Aubameyang, goalkeeper and out-of-position cases
User decision (17 Dec): player short names stay as they are (« Diego Carlos, Juan Jesus c'est normal, laisse comme ça ») — the data-fix task is cancelled
Ruling: the club short defects (Le Mans « LE  », MON ×2, PAR ×2) stay a deferred item, fixed with the first task that displays club shorts (T20 at the latest) or in the final wave — why: the user asked to keep moving; no screen shows club shorts before the match screens — cost if wrong: a small fix later
Task 8: implementer stopped by the usage limit mid-work (07:31 outputs on disk, uncommitted); resumed after the 10:30 reset
Task 8: implementer DONE_WITH_CONCERNS 15f0941 (vitest src/fx 5/5, full 43/43, build clean) — pushed; concerns: no CC0 football-stadium recording reachable (ambiences layered from PD/CC0 crowd recordings + stadium echo, not listened to), short UI sounds −19 to −24 LUFS (peak ceiling), crowd ≈ −33 LUFS at ambience 0.5, MP3 loops not seamless (WebM are), build.py 746 lines, ambiences.json + MotionConfig extra, Kenney Casino/RPG packs instead of UI Audio, light/particles only checked headless
Task 8: controller check: credits.json — 10 entries, all CC0 1.0, public domain (Wikimedia Commons / PDSounds) or synthesized for the game; no other licence
Task 8: concerns are observations (no correctness or scope blocker) → straight to review
Task 8: review dispatched  on d6c276f..15f0941
Task 8: review — spec ✅, quality Approved, 0 Critical/Important (sizes: sprite 373 KB webm / 467 KB mp3, largest ambience 659 KB; sprite −16.2 LUFS integrated, −1.3 dBFS peak; credits all CC0/PD, derived from what build.py loads)
Task 8: ⚠️ resolved by controller: reduced motion zeroes the screen-transition duration (App.tsx:47 d = reduce ? 0 : 0.28), so the clip-path wipe is instant; MP3 loop seam — WebM is what Android plays; spectrograms checked by the implementer; first-tap unlock on Android WebView → device check (T25/T26)
Task 8: minor (deferred → carry to T20 and T25): crowd ambience is quiet — ambiences at −23 LUFS (plan) with the 1.6× swell headroom taken from the normal level give ≈ −27 LUFS at slider 1.0 and ≈ −33 LUFS at the default 0.5; listen on a device; fix by normalising hotter or letting the swell use the headroom above the normal level; possibly raise the default ambience volume
Task 8: minor (deferred → device check T25): unlock() on pointerdown only starts loading, so the very first tap's sound is probably lost; Howler unlocks on its own touch listeners
Task 8: minor (deferred): a sprite load failure leaves `effects` set, so play() queues in Howler forever (set effects = null on load error)
Task 8: minor (deferred): build.py ALL_SYNTH / SYNTH_LAYERS credit lists are hand-kept (recordings are derived); build.py 746 lines could split into dsp/recipes/build
Task 8: minor (deferred): LightRays falls back to white on an invalid tint; shader compile errors only seen via link status
Task 8: complete (commits d6c276f..15f0941, review clean)
Ruling: T7 carries the T4 deferred items it owns (clip-path at rest, dead .shell padding, sheet bottom safe area, back closes a sheet first, one sheet implementation, Layers selectors) — why: T7 owns the visual system and Sheet; fixing them later means reworking every screen — cost if wrong: slightly larger T7 diff
Ruling: T7 capture tools start their own Vite dev server (DEV, so window.__fc exists) and write to SHOTS_DIR (controller: scratchpad/shots); fonts loaded once from src/ui/styles, src/app/fonts.css removed
Task 7: dispatched (base 7c269b5, implementer)
Ruling: visual milestones are shown to the user as soon as they pass review, not only at T10: after T7 (Kit), after T9 (the 4 rarities), then the full T10 checkpoint (collection, Élite card tilted and flipped, 30 s video, the stadium ambience to listen to) — why: early renders catch taste problems before 20 more tasks build on them — cost if wrong: a few extra SendUserFile calls
Controller commits now end with the [modèle] Co-Authored-By line (the session's model changed; the new attribution reminder replaces the earlier one)
Task 7: implementer DONE_WITH_CONCERNS 885a079 (shots kit: no failure, 12 captures × 2 sizes, planted faults caught; vitest 51/51; tsc and build clean; Kit absent from release; video 34.9 s) — pushed; concerns: font subpaths /900 and /wdth (the brief's .css paths 500), NavBar not in the shell yet, video at CSS pixels, all flag-icons ship (2.2 MB), components.css 559 lines + kit.css/harness.cjs/Coins.test.ts extra, backdrop at 1.248×, Context7 unreachable
Ruling: T10 (first real tab screen) renders NavBar once in the App shell for the tab screens (hub, squad, store, collection, season) so the marker slides between tabs; tab presses go through go({t:"tab"}) — why: the implementer left it out for want of tab screens; the shell is the right owner — cost if wrong: NavBar moves later
Task 7: concerns are observations (no correctness or scope blocker) → straight to review
Task 7: review dispatched  on 7c269b5..885a079
Ruling: speed levers — (1) implementers on the mid tier by default; the top tier only for T9 (cards), T17 (pack opening), T20 (match screens); (2) after T10 build and send the perso APK and the Play Store AAB (both, as always) so the user can hold the collection; (3) visual milestones sent as soon as reviewed — why: three usage-limit pauses cost ~7 h; mid-tier agents take 10–20 min where the top tier took ~1 h, and use less of the usage window — cost if wrong: a screen needing a second design pass
Ruling: plan order kept — checked: rollWelcome and matchReward live in T16 (plan lines 712, 726) and T21 consumes matchReward (line 943), so the first playable match cannot come before T16; moving only T15/T17 later would save little and break the welcome-pack path (R11)
Task 7: reviewer stopped by the usage limit right after starting (reset 15:30 UTC); resumed with SendMessage at 15:39
Controller commits end with the current attribution reminder's Co-Authored-By line (the session is back on the earlier model; the ledger copy strips model names)
Task 7: review — spec ❌ (req. 6: overflow check blind to boxes the shell clips, Button ellipsis hides cut labels; no capture simulates safe-area insets), quality Needs fixes; 0 Critical, 2 Important (I1 shots checks blind to shell clipping + Button ellipsis; I2 NavBar double bottom inset inside .screen, no inset emulation); decisions 2(a)–(d) ✅; look vs 15.2 ✅
Ruling: inset contract — edge to edge: .screen full-bleed (inset 0, Backdrop under the status bar, no seam); TopBar carries --safe-top, NavBar carries --safe-bottom at the physical bottom, screen content pads its own top without TopBar and reserves nav-h + safe-bottom (or safe-bottom) at the bottom; 412×915 captures emulate --safe-top 32 / --safe-bottom 24 — why: a phone game draws under the bars (Capacitor insetsHandling css + viewport-fit cover were set in T4 for this); the reviewer's other option leaves bare ink strips and a seam under the status bar — cost if wrong: screens re-pad their tops later
Task 7: ⚠️ (clip-path none at rest; reduced-motion probe) → evidence asked in fix round 1; ⚠️ 60 fps with backdrop-filter over the travelling photo → T10 perf.cjs and device check T25; touch drag-to-close, real insets, sound/haptic firing → device check T25
Task 7: minor (deferred): Backdrop 1.25× cap exceeded at DPR ≥ 3.5 on 412 px (min-width 108 % takes over: 1.265); lower the floor to ~106.5 % or cap max-width
Task 7: minor (deferred → carry to T10/T15): small --ivory-3 labels over the backdrop photo fall to ~2.4–3.2:1 on bright crowd patches; deepen the ink cast in the top 40 %, keep small labels off the photo or use --ivory-2
Task 7: minor (deferred → T25): Sheet does not trap focus nor make the background inert (TalkBack/Tab reach behind the scrim); inert on #root while a sheet is open
Task 7: minor (deferred → T16): Coins screen-reader text « 1 pièces » / « 0 pièces » (French singular below 2); Math.max(0, NaN) renders NaN wheels (guard Number.isFinite)
Task 7: minor (deferred → carry to T15): art direction — the coin mark reads as « ⓘ » / a slashed circle at TopBar size; the outlined Club tab icon reads as a « forbidden » shield; one more iteration (most repeated glyphs)
Task 7: minor (deferred → carry to T10/T15): Backdrop flash every ~3.4 s is lively against « rares » / « le reste reste calme »; 4–10 s
Task 7: minor (deferred → T25): behaviour only checked by looking (vitest runs in node); computed-style assertions in the kit scenario + a reduced-motion run
Task 7: minor (deferred): usePressed lives in Button.tsx but serves NavBar/Sheet/TopBar; components.css hard-codes ivory alphas, scrim and 70 ms presses despite tokens.css's claim
Task 7: minor (deferred): Flag globs all ~280 flag-icons (2.2 MB of SVG URLs, fetched on demand, APK size only); restrict to the catalogue's 107 nations
Task 7: fix round 1 dispatched — resume implementer with task-7-findings-r1.md (I1, I2, inset ruling, ⚠️ evidence); FIX_BASE 885a079
Task 7: fix round 1 — implementer DONE_WITH_CONCERNS 3e778c6 (shots kit: no failure at both sizes, 412×915 under emulated bars; planted faults: 72 failures with the new checks, 0 with the old; vitest 51/51; tsc and build clean); fix report has the covering checks, commands, output and both evidence probes; secrets check clean; pushed on 22 Dec
Weekly usage limit from 17 Dec 16:09 to 22 Dec 14:00 UTC: no work in between; the hourly resume messages were queued and delivered on 22 Dec 14:39; nothing was lost
Task 8: minor (deferred → T25): reduce-motion changes made in the phone settings while the app runs are only read at the next launch (useReducedMotion in src/fx/motion.ts reads matchMedia once at mount); useSyncExternalStore on matchMedia would follow them
Task 7: fix round 1 re-review dispatched  on 885a079..3e778c6
Ruling: T9 sizes — CardView and MiniCard take the width of the box that holds them; checked widths s 104/121, m 160, l 280, MiniCard 64/76 px — why: the plan gives s/m/l no widths and T10 (3-column grid), T14 (5 across the pitch) and T17 (fan) each need their own — cost if wrong: a width to add in the screen that needs it
Ruling: T9 stat labels may shorten to ATT / CRÉ / DÉF at s and m (full on l and for screen readers) — why: « Création » at the 11 px floor does not fit a third of a 104 px card — cost if wrong: a label change
Ruling: T9 may add bronze, silver, obsidian and gold-leaf tones to tokens.css/materials.css — why: the four materials need them and the tokens only hold gold — cost if wrong: none
Ruling: a player's name never ends in an ellipsis on a card; the cut-text check refuses it there — why: review focus 4 (nothing cut) and the check exempts ellipses outside .btn — cost if wrong: two-line names on a few cards
Task 7: fix round 1/5 (2 addressed, 0 open; commits 885a079..3e778c6) — re-review: I1 and I2 ADDRESSED, both evidence items ADDRESSED, no new Critical/Important
Task 7: minor (deferred → carry to T10): overflowCheck reports an intended ellipsis when the text sits in a child element of the .display-line box (<div class="display-line"><span>…); it fails loudly; excuse the x axis for a text-overflow: ellipsis box outside .btn and cards
Task 7: complete (commits 7c269b5..3e778c6, review clean)
Task 7: reviewed Kit captures sent to the user (top of the page, navigation)
Task 9: dispatched (base f2109c5, implementer) with task-9-brief.md + task-9-notes.md
Ruling (amends the 17 Dec speed-lever ruling, point 2): no Android build at T10 — spec 15.1 (a decision validated with the user) starts the builds in step 2, once the game is playable, because the update replaces the old game on the phone; T10 sends captures, the 30 s video and the ambience; first pair of builds (perso APK + Play Store AAB) after T22, then T26 — cost if wrong: the user asks for one earlier and it takes minutes
Ruling (T16, sale values): the plan's values (Bronze 50-120, Argent 150-400, Or 500-1200, Élite 2000) make buying a Classique and selling its cards return 163 % of its price (simulated, 40 000 draws, guarantee and pity included): endless coins. New values: Bronze 50-70, Argent 80-140, Or 150-400, Élite 1500-2000, still inside the spec's 50 to 2 000, with a test that selling everything returns under 80 % of any pack's price — cost if wrong: four constants to change
Task 9: implementer DONE (commit 7dffcb2, pushed); 76/76 vitest, tsc and build clean, 22 Kit captures per phone without a failure; review dispatched on f2109c5..7dffcb2
Task 9 observations carried forward: a card costs 18-24 ms of main thread to mount at CPU ×4 (T10 mounts rows ahead); the idle sweep takes about 10 % of the main thread with 39 cards mounted (T10: pause it while scrolling if needed); MiniCard's position is red as soon as `pos` differs from `card.pos` (T14); tilt feel and vibration need a real phone (T25); 8 portraits moved aside by hand (`ASIDE`), to check again when the photos change; some photos show a former club's shirt (catalogue data); « Ballon d'or africain » and « Ballon d'Or » are written differently on the backs (T2 texts, final wave)
Task 9: review (f2109c5..7dffcb2): spec compliant, 0 Critical, 1 Important (a turned card given another `card` shows an empty face: `Turn` not keyed), 5 Minor; fix round 1 sent to the implementer
Task 9: minor (deferred): TILT_ROOM 1.04 looks short (the nearest corner grows about 6-8 % at 12° on both axes); only the Élite is tilted in the captures, so a tilted Bronze « l » is not checked against the 1.25 rule
Task 9: minor (deferred): the Élite sheen uses the --foot, --catch and --f1 tokens; changing a sport's colour would repaint the football cards, and its comment is wrong
Task 9: minor (deferred): the SVG drawings in card.css and materials.css come from a script that is not in the repository; card.css is 755 lines
Task 9: minor (deferred): the kit scenario never turns an « s » card (three facts at 104 px); no test for useTilt's cleanup, the flip state or MiniCard's out-of-position rule
Task 9: minor (deferred): ASIDE (8 portraits) is per-player data in the component; it belongs with the pipeline overrides
Task 9: unverifiable items resolved: phone feel, 60 fps and vibration -> T25; density 3 seen on the one-off capture, not guarded later; contrast and text fit on 2 456 cards accepted from the implementer's measurements (scratch scripts); mounting cost -> T10 perf.cjs
Task 9: fix round 1/5 (1 addressed, 0 open — a turned card reused for another player, plus a second fault the implementer found: the first player came back on his back; commits 7dffcb2..0278598)
Task 9: complete (commits f2109c5..0278598, review clean)
Task 9: reviewed card captures sent to the user (four fronts, four backs, grid)
Task 10: dispatched (base 950b910, implementer) with task-10-brief.md + task-10-notes.md
Ruling (T26 icons brought forward): the icon and the splash screen (T26 step 1) are made right after T22, before the first Android builds, so that the first install does not show the old game's icon — cost if wrong: none, the same work done earlier
Task 10: implementer stopped by the 5-hour usage limit (about 17:48 to 19:30 UTC); resumed at 19:39 with its working tree intact
Task 10: implementer DONE_WITH_CONCERNS (commits 41c650d, 05488a8, pushed). Controller looked at the captures and the video before the review and sent back two correctness points: opening a card shows 5 plain dark frames (0.17 s; the report said 1), then the card without its player; perf.cjs judges a speed at which no card is drawn, while reading speed runs at 7-34 % slow frames
Ruling (T10 perf): reading speed (600 px/s) is what a player does most, so the 5 % limit applies to it as well — time-boxed to one pass on the cost of the small card; if still over, the gap is reported and carried to T25, where a screen over the limit is fixed — cost if wrong: some time on a cost a real phone's GPU might have hidden
Task 10: corrections before review done (commits 70cd9a2, b1f07b2, pushed): the shell keeps the screen being left until the next one is ready (src/app/Stage.tsx), Android back closes the search, new video without a dark frame (checked by the controller with blackdetect)
Task 10: reading speed NOT reached (600 px/s: about 15 % of slow frames with 200 cards, 27-49 % with all, on a noisy machine without GPU; the small-card changes gave about 22 % on a bench, nothing visible in perf.cjs, and were dropped) — carried to T25
Task 10: review dispatched ([modèle], reviewer package review-950b910..b1f07b2.diff)
Task 10: checkpoint media sent to the user (four captures, the 33 s video, the stadium ambience); the card opening was checked frame by frame by the controller: the grid stays, a short cross-fade, the card arrives with its player
Task 10: review : 0 Critical, 2 Important (back during a card's entrance leaves the collection without its tab bar; a navigation during an entrance shows the screen before last), 1 spec gap (gold text « ÉLITE » / « OR » on unowned cards), 6 Minor. Fix round 1 dispatched (FIX_BASE b1f07b2)
Task 10: minor (deferred): Collection.tsx is 736 lines with the sketch pacing, the view store, the picker and the grid in one file; `pace.moving` is written during render; collection.css 530 lines
Task 10: minor (deferred): Android back during a card's entrance can close the search underneath instead of popping the card (Collection.tsx:217)
Task 10: minor (deferred): no error boundary in the app; a screen whose code fails to load unmounts everything (natural place: Screen in Stage.tsx) — carry to T25
Task 10: minor (deferred): unused `--value` in CardDetail.tsx:112; misplaced require in scenarios.cjs:5-6; perf.cjs repeats the server start of harness.cjs
Task 10: ⚠️ resolved: no plain frame and card arriving with its player — checked by the controller on the delivered video; video length and content — seen; Android back on a device — T25
Ruling (T10 ⚠️ perf): perf.cjs is not reliably green on this machine (1.8 to 8.4 % for the same code, the previous code included), and its judged speed shows sketches. Accepted for T10, carried to T25 with the method (alternating runs, median of five) — why: the machine's noise is larger than the effect to measure, and sketches at that speed are what the player sees — cost if wrong: slow browsing found later, on a real phone, with leads already written down
Ruling (other sports): after this plan's final review, continue with the spec's next steps in order (3 basketball, 4 tennis, 5 cycling, 6 F1, 7 combat and wrestling, 8 multisport), each with its own plan written with superpowers:writing-plans and run the same way, both Android builds at the end of each step. Football is finished first (spec 13). common-notes.md now tells every task to keep what is football-only in football's files — cost if wrong: none for football, the next plans can be reordered
Task 10: fix round 1/5 (3 addressed, 0 open — tab bar lost on a back during an entrance, screen before last shown again, gold rarity text on unowned cards; the implementer also fixed a blank app when leaving a card within a second; commits b1f07b2..68e245a)
Task 10: minor (deferred): stageState.ts:654 — tab A to B then A again before B enters mounts a second copy of A (local state such as an open search is lost)
Task 10: minor (deferred): stageState.ts:663 — a navigation while a turned-back card is still leaving removes it at once
Task 10: complete (commits 950b910..68e245a, review clean)
Task 11: dispatched (base f29512c, implementer on) with task-11-brief.md + task-11-notes.md + common-notes.md
Task 11: implementer DONE_WITH_CONCERNS (commits 548b9d6, 9628531, pushed; concerns are phone-only checks -> T25); review dispatched ([modèle], package review-f29512c..9628531.diff)
Task 11: reviewer stopped by the 5-hour usage limit (about 21:40 to 00:30 UTC); resumed at 00:39 on 23 Dec, nothing lost
Task 11: review : 0 Critical, 1 Important (colour buttons 40 px high instead of 44), 5 Minor; controller added: two identical dice with nothing to tell them apart, and the unverified empty-frame check. Fix round 1 dispatched (FIX_BASE 9628531)
Task 11: minor (deferred): stars use #e9c46a instead of var(--gold-2) (CrestView.tsx)
Task 11: minor (carried to T15): a crest with black or navy letters loses its outer rim on the ink background; a thin ivory keyline would fix it
Task 11: minor (carried to T24): during the stamp the lower 45 % of the screen stays flat and dark for 1.3 s; let the crest move to the centre
Task 11: minor (deferred): a tap on Boot before the display font is loaded is ignored
Task 11: minor (deferred): Onboarding.tsx is 509 lines; NameField/Die, Showcase/useStamp and Choices/Colours could be files of their own
Task 11: fix round 1/5 (3 addressed, 0 open — 44 px colour buttons, two distinct dice, no empty frame on film; the implementer also moved the stamp's flakes behind the crest; commits 9628531..ae8a41f)
Task 11: ⚠️ resolved: Boot to Onboarding, Onboarding to Collection and Boot to Collection filmed, no empty frame (implementer, re-reviewer and controller); keyboard, boot sound and vibration on a phone -> T25
Task 11: complete (commits f29512c..ae8a41f, review clean)
Task 11: founding video and captures sent to the user
Task 12: dispatched (base 95b07c7, implementer on) with task-12-brief.md + task-12-notes.md + common-notes.md
Task 12: implementer DONE_WITH_CONCERNS (commit f06b1c9, pushed); concern 2 is about correctness, handled before review
Ruling: changeFormation places the eleven with the fewest players far from their position (0.8) first, then note × fit, then least movement — with note × fit alone, 4-3-3 to 3-5-2 put a full-back at centre-forward for 0.3 point — costs a few tenths of team rating after a change of formation
Ruling: autoBuild stays on note × fit as the brief says (Rodri on the bench in 4-4-2), and ensurePlayable may remove cards not owned and draw on the bench last — matches ruling 5 of the notes — costs nothing known
Ruling (replaces the one on changeFormation): highest total of note × fit − d²/200, d = distance between the old slot and the new one in % of the pitch — « fewest at 0.8 first » moved four players in a chain (98d5d70, Rodri at centre-back); five rules simulated over the 20 changes, this one leaves one player to replace in the commonest changes and no full-back at centre-forward — costs up to a point of team rating in a few changes
Task 12: change before review done (98d5d70 then 41afacd, pushed; the four expected changes match, the one difference comes from the simulation's starting eleven); review dispatched ([modèle], package review-95b07c7..41afacd.diff)
Task 12: review : spec ✅, quality approved, 0 Critical, 0 Important, 2 Minor
Task 12: ⚠️ resolved: autoBuild timed by the controller on the whole catalogue, 7.5 to 10.9 ms median, 15.2 ms at most over 100 runs (limit 50 ms)
Task 12: minor (carried to T13): ensurePlayable's comment does not say that a benched outfield player is used when only a goalkeeper is left outside; no test for it; no loose guard on the speed of autoBuild
Task 12: complete (commits 95b07c7..41afacd, review clean)
Task 13: dispatched (base 05e34b3, implementer on) with task-13-brief.md + task-13-notes.md + common-notes.md
Task 13: implementer DONE_WITH_CONCERNS (commit 0f82bf8, pushed); the deviation is decided before review
Ruling: the collectif may cost at most 5 points of note × fit at each place of an automatic team — the literal rule put Zaïre-Emery 79 in for Pedri 92 and took 0.5 s; with the bound the dream team keeps its note (95) and its collectif goes from 23 to 52 — costs a few points of collectif in automatic teams, one constant to change
Task 13: review dispatched ([modèle], package review-05e34b3..0f82bf8.diff)
Task 13: review : spec ✅, 1 Important (the test of the keeper rule passes with the rule removed), 2 Minor. The reviewer wrote a stray copy of src into public/data by mistake and removed it; the controller checked: tree clean, public/data holds only foot.json. Fix round 1 dispatched (FIX_BASE 0f82bf8)
Task 13: minor (deferred): `const value` hides the function `value` inside seekCollectif (squad.ts); a starter is never moved into an empty slot when fewer than 11 cards are owned
Task 13: fix round 1/5 (1 addressed, 0 open — the keeper-rule test now fails without the rule; commits 0f82bf8..80ba6b1)
Task 13: ⚠️ resolved: the controller timed autoBuild on the whole catalogue (9.5 to 15.1 ms median, 21.1 ms at most) and read the five elevens: all dream teams, notes 94 and 95, collectif 52 to 70; full suite and tsc pass
Task 13: complete (commits 05e34b3..80ba6b1, review clean)
Task 14: dispatched (base c1e62f9, implementer on) with task-14-brief.md + task-14-notes.md + common-notes.md
Task 14: preview of the pitch sent to the user (01:40)
Task 14: implementer DONE_WITH_CONCERNS (commit 95fdda4, pushed): the « Remplacer » list and the first frame of « Équipe auto » miss the speed target; the rest are observations. Review dispatched ([modèle], package review-c1e62f9..95fdda4.diff); the controller looks at the captures, the film and the speed meanwhile
Ruling: « Mettre dans l'équipe » follows placeCard, the replaced starter goes back to the collection even when the bench has room — one rule everywhere — costs one more gesture to put them on the bench
Task 14: controller looked at the captures on both phones and at the film (27.9 s, no dark frame): the pitch, the links, the flights and the empty places are good. To join to the review's findings: (a) candidates sorted by gain alone put Mbappé BU second for a centre-back's place; (b) speed of the « Remplacer » list and first frame of « Équipe auto »; (c) the list stops above the phone's gesture bar instead of running under it
Ruling: candidates are grouped by position first (own position, then neighbour, then the rest), by gain for the team inside each group — note 5 says « the best players for the position come first », and a striker offered at centre-back looks absurd — costs that a useful swap out of position sits lower in the list
Task 14: review : spec ❌ (touch targets of 40 px, speed), 0 Critical, 2 Important, 6 Minor. The controller adds the order of the candidates, the feedback of the gestures and the bottom of the sheet. Fix round 1 dispatched (FIX_BASE 95fdda4)
Task 14: ⚠️ film watched by the controller (flights, links and « Équipe auto » in a chain: good); sounds, vibrations and the Android back button on a phone -> T25
Task 14: minor (deferred): rgb() colours and durations written outside the tokens (pitch.css, squad.css, flights.ts, Squad.tsx); signed numbers formatted twice (Squad.tsx, SquadSheet.tsx); perf.cjs guesses the shape of a save from `gestures`; the first capture shows « +93 » because the scenario sets the save after the screen is mounted
Task 14: fix round 1 back (6c46180, pushed): all points done, one speed target missed; re-review dispatched ([modèle], package review-95fdda4..6c46180.diff)
Ruling: the cards of « Équipe auto » may set off 217 to 317 ms after the finger on a processor slowed 4 times (target 200) — the button answers in 17 ms, what is left is the drawing of a whole new team — costs a slight delay on a slow phone; checked on a real phone in T25
Ruling: inside a group, the candidates are ranked by the change of `mean(note × fit) × chemistryFactor`, and no longer of `squadNote × chemistryFactor`; the two differences shown stay those of the team note and the collectif — squadNote barely sees a weak player, so a 56 and a 54 came before a 75 (checked by the controller on a club of 200 cards, three positions) — costs that the order may differ slightly from the two figures shown
Task 14: fix round 1/5 (4 addressed, 1 open — choosing a candidate still plays two sounds and two vibrations, the sheet's closing pair on top of the card's; commits 95fdda4..6c46180). The controller adds the ranking inside a group. Fix round 2 dispatched (FIX_BASE 6c46180)
Task 14: minor (deferred): leaving the screen within a frame of « Équipe auto » lets its card sounds play on the next screen (Squad.tsx)
Task 14: fix round 2 back (a0da6f7, pushed); re-review dispatched ([modèle], package review-6c46180..a0da6f7.diff)
Task 14: fix round 2/5 (2 addressed, 0 open — a choice closes the sheet silently, the candidates are ranked by the mean of the eleven; commits 6c46180..a0da6f7)
Task 14: minor (deferred): opening the « Remplacer » sheet stacks the card's tap with the sheet's sound, and « Voir la fiche » / « Aller à la boutique » stack theirs with the closing (Pitch.tsx, Squad.tsx, SquadSheet.tsx, Sheet.tsx)
Task 14: complete (commits c1e62f9..a0da6f7, review clean)
Task 15: dispatched (base abcf2a2, implementer on) with task-15-brief.md + task-15-notes.md + common-notes.md
Task 14: film and two captures of the team screen sent to the user
Task 15: implementer stopped by the 5-hour usage limit (02:43 UTC, resets 05:30 UTC); its unfinished files stay in the working copy; resume the same agent (SendMessage) after the reset, the hourly task wakes the session at 05:39
Task 15: same implementer resumed (05:39 UTC, base abcf2a2, nothing had been written before the limit)
Task 15: implementer DONE_WITH_CONCERNS (b084c59, pushed): arrival on the hub answers in 117 to 217 ms from the collection (the tab itself answers on press); a star with a 360 px picture stays inside its panel. Captures and film looked at by the controller: strong, no dark frame. Review dispatched ([modèle], package review-abcf2a2..b084c59.diff)
Ruling: the concern on the arrival (117–217 ms, processor slowed 4 times) goes to the reviewer as a fact and to T25 as a measure to improve; it does not hold the task back — the finger is answered at once by the tab, the wipe follows — costs a slightly late wipe on a slow phone
Task 15: review clean (spec ✅, quality Approved, no Critical or Important). ⚠️ resolved by the controller: arrival timing ruled above and carried to T25; film looked at whole, no dark frame; navigation, onboarding, fondation, reprise, collection, squad and kit re-run on b084c59, no failure
Task 15: minor (deferred): a bench but no starter shows « Note 0 » and « Collectif 0 » (Hub.tsx); hide the figures when clubNote is null
Task 15: minor (deferred): colours and durations outside the tokens (hub.css, HubSections.tsx, Hub.tsx); GROUND copies --ink (crest.ts)
Task 15: minor (deferred): MAX_SCALE 1.25 defined in naturalLimit.ts and Backdrop.tsx; .hub-sweep sets inset and clip-path twice
Task 15: minor (deferred): the backdrop's focus starts at scale 1.06 where bandMax leaves room for 1.04 (hub.css)
Task 15: minor (deferred): the hub scenario asserts neither the toast, nor the season tab, nor « Compléter l'équipe »
Task 15: minor (deferred): the toast covers the names of the slats for 2 s at 360×640
Task 15: complete (commits abcf2a2..b084c59, review clean)
Task 16: dispatched (base 5fe709c, implementer on) with task-16-brief.md + task-16-notes.md + common-notes.md
Task 15: found by the controller on the film after the review: the title of a tab without a screen stays 0.3 s over the next one (`.screen` makes no stacking context at rest, pre-existing in the shell since T4). Carried to T17, which creates one of these two tabs
Task 16: implementer DONE_WITH_CONCERNS (cec9aa6): 303 tests, resale 72.9 % of the price at most (Classique), longest run without an Élite 14
Ruling: the welcome pack is refused as soon as `opened > 0` (replaces the wording of R11) — selling the sixteen cards and asking again was an endless source of coins — costs nothing: a club without a card still has the coins of the sale and the free pack
Ruling: setting the clock forward gives one free pack per new day — the game is solo and offline, no trustworthy time — costs a few Bronze to someone who cheats alone
Ruling: the store shows the chance per card, then the guarantee and the pity in words (T17, ruling 9) — the shares after the guarantee (20.7 % of Or in a Classique) would hide the rule that produces them — costs that the figures shown are lower than what comes out
Task 16: welcome pack closed after the first one (6b124c0, test first, pushed). Review dispatched ([modèle], package review-5fe709c..6b124c0.diff)
Task 16: review clean (spec ✅, quality Approved, no Critical or Important). ⚠️ for later tasks: rates in words and duplicates before the reveal are in the T17 notes; the welcome pack first of all is in the T24 notes
Task 16: minor (deferred): a damaged `best` of a pending pack falls back to its first card, not its best (save.ts); initGame could recompute it
Task 16: minor (deferred): the welcome line-up of football sits in the shared packs.ts; move it with the second sport
Task 16: minor (deferred): no test that the rarities drawn follow `odds` for a pack without a minimum
Task 16: complete (commits 5fe709c..6b124c0, review clean)
Task 17: dispatched (base ddf6ed5, implementer on [modèle]: the signature moment of the game) with task-17-brief.md + task-17-notes.md + common-notes.md
Task 17: implementer stopped by the 5-hour usage limit (resets 10:30 UTC) before its report; six commits 19859aa..6ce47b9 checked by the controller (no key, no network call, 458 tests, tsc and build clean) and pushed; same agent resumed at 10:40 UTC for the report and one finding on the captures
Task 17: film of the Élite opening and view of the four packs sent to the user (state 6ce47b9, before the review); finding of the controller sent to the implementer: « Touche le pack pour l'ouvrir » unreadable over the chalk
Ruling: the opening is revised before the review (sections A to F of the T17 notes): the top strip is cut with the finger (a touch does it too), the cards rise one by one from the weakest to the best, the clues come before the last one — requested change; the clues, the silence and the turn are kept — the summary, the store and the proofs do not move
Task 17: revised opening (ef75a4e, eb01ef3) looked at by the controller: matches the request; two small defects sent to the implementer (gold hairline at the mouth on the captures, straight edge of a layer in the backdrop); film v2 of the Élite sent to the user
Task 17: implementer stopped by the usage limit again before its report; db50ff6..e6f5573 checked (no key, no network call) and pushed; the controller re-ran pack-preuves: all the proofs pass, one check fails (the flakes' canvas 16 px past the top at 360×640); same agent resumed at 13:46 UTC
Task 17: implementer DONE_WITH_CONCERNS (513/513, tsc and build clean, pack-preuves and pack-elite pass); 26dc70f checked and pushed; captures looked at by the controller: hairline and straight edge gone
Ruling: two flakes canvases on the opening, and the pouch goes down once open — a small canvas costs less than repainting the screen; a large card needs the room on a 640 px phone — cheap to undo
Task 17: to try on a real phone (T25, T26): feel of the cut, vibrations, sound of the foil
Spec 9.3 and the plan (T17, T24) follow the revised opening; brief of T24 written again
Task 17: review of ddf6ed5..26dc70f: quality approved, no Critical or Important; spec gaps: no sound on the touch that hurries a step, permanent will-change (fix round 1), soft lights over 1.25×
Ruling: soft light without detail (glow, beam, shade) is exempt from the 1.25× rule — the rule is there against blurred photos, badges and prints — cheap to undo (render the pictures larger)
Ruling: a card of the team shows why it cannot be sold on its own screen, without opening a sheet — one gesture less for the same information
Task 17: ⚠️ resolved: Season → Club filmed by the controller frame by frame, every .screen isolated, no title of the season over the hub; kit, hub, collection, squad re-run on 26dc70f: no failure (kit and hub had not started the first time: one Vite server at a time)
Task 17: ⚠️ carried to T25/T26: feel of the cut, vibrations, sound and 60 images/s on a real phone
Task 17: minor (deferred): « Le prochain dans » counts to midnight when freePackDay is later than today (clock set back): wrong text, no extra pack (carried to T23, which opens Store.tsx)
Task 17: minor (deferred): a waiting pack whose cards have all left the catalogue stays on the shelf for good (carried to T25, hard cases)
Task 17: minor (deferred): scenarios-packs.cjs:239 accepts either count of opened packs
Task 17: minor (deferred): buildOpening is one function of about 350 lines, the cut gesture is inline in PackOpening.tsx (465 lines)
Task 17: fix round 1/5 (2 addressed, 0 open — sound of the hurrying touch, will-change only while something moves; commits 0aebbdb..b1d5868)
Task 17: minor (deferred): the layers stay ready while the opening waits for the player's touch (13 and 7 elements)
Task 17: minor (carried to T25): perf of the cut measured from 0 to 25 % of slow frames from one hour to the next on this machine, old code included; to measure again, and on a real phone
Task 17: complete (commits ddf6ed5..b1d5868, review clean after 1 round)
Task 18: BASE 8e44972, implementer dispatched 14:38 UTC 
Task 18: implementer DONE_WITH_CONCERNS (2b14ca8, 536/536, checked and pushed; balance on target for seeds 1 to 4; 0.25 ms a match); read by the controller; rulings 9 to 16 of the T18 notes sent back before the review
Ruling: ratings and player of the match per side, `cards` on an option, `penalty` on a chance, `tactics` getter — the same card can be in both teams all season; the screens need the faces and the true tactics — types changed before anything uses them
Ruling: no option without an effect, effects that tell the truth, ratings that vary without an event (±0.7) — a choice that does nothing and eight players on 6.0 would read as fake content — cheap to tune
Ruling: T19 (commentary) goes to the most capable model — « textes de robot » is one of the four things to avoid, and the task is almost only French writing — costs a little more usage
Task 18: implementer stopped by the usage limit during rulings 9 to 16 (work kept, uncommitted, 37/37); same agent resumed 23 Dec 18:39 UTC
Task 18: rulings 9 to 16 applied (6ba5e02, 555/555, balance unchanged on seeds 1 to 4), checked and pushed; review dispatched on 8e44972..6ba5e02
Task 18: review of 8e44972..6ba5e02: 1 Important (the injury decision says « Poste pour poste » for a player out of position, 47 % of the cases measured), sent back (fix round 1); quality otherwise praised
Task 18: ⚠️ resolved: tests, tsc and timing re-run by the controller on the same code (37/37 before the last commit, 9.6 s in all); narrow margins accepted (ruling 9)
Task 18: minor (carried to T19): ratings.ts takes a player's role from the card's own position, forces from the slot: a forward at centre-back is rated as a forward
Task 18: minor (carried to T19): forces.ts imports fatigueFactor and slotPos from decisions.ts: they belong in forces.ts
Task 18: minor (deferred): no test for the best defender putting the gloves on
Task 18: minor (deferred): balance.test.ts simulates its table at module load, outside any test
Task 18: minor (deferred): sim.ts still 506 lines, ballPath could be its own module
Task 18: fix round 1 committed (12ac3b2, 556/556, seed 1 table identical), checked and pushed; src/match re-run by the controller, 43/43; scoped re-review dispatched on 6ba5e02..12ac3b2
Task 18: fix round 1/5 (2 addressed, 0 open; commits 6ba5e02..12ac3b2)
Task 18: minor (deferred): with an outfield player in goal, the three injury options show the same effect (their labels still name the posture)
Task 18: minor (carried to T19): on an injury, « Plus offensif » and « Plus défensif » compare with the neutral replacement, not with the player who leaves
Task 18: complete (commits 8e44972..12ac3b2, review clean)
Task 19: started, BASE aca4d9a, implementer dispatched on the most capable model (ruling: French text quality)
Task 19: implementer reported DONE_WITH_CONCERNS (1106ace, 2d889ff; 621/621, balance and events of 3 000 matches unchanged), checked and pushed. Concerns read: a match takes 0.55 ms instead of 0.21 (harmless: a season round is a few matches); two long tests given 30 s; hole told for 47 % of the goals concerned (brief: one in two); extra file french.ts accepted
Task 19: review dispatched on aca4d9a..2d889ff; the controller reads every line of lines.ts
Task 19: controller read all of lines.ts, text.ts, french.ts and the three matches: no line to send back; full suite re-run, 621/621 in 23 s
Task 19: minor (carried to T25): the commentary uses the typographic apostrophe (’), most of the rest of the interface and 9 names (O'Riley) the straight one: one pass over the visible text
Task 19: review of aca4d9a..2d889ff: 4 Important, all lines that can be false (« charnière » for a full-back, « recollait à peine » 25 minutes later, « endort le match » while losing, « à dix » after a late red card), sent back (fix round 1) with six lines of the same kind the review listed as minor (same rule, note 4)
Task 19: ⚠️ resolved: balance and events unchanged by the implementer's hash of 3 000 matches; full suite re-run by the controller, 621/621
Task 19: minor (deferred): the no-repeat test does not mask the gesture (the code tracks the templates themselves)
Task 19: minor (deferred): `line()` throws when no sentence is possible; every « arrêt » line names the keeper (never met in 60 000 matches)
Task 19: fix round 1 committed (900c0c6, 694/694, events of 3 000 matches unchanged; about 45 more lines given a condition), read by the controller, checked and pushed; scoped re-review dispatched on 2d889ff..900c0c6
Task 19: fix round 1/5 (5 addressed, 0 open; commits 2d889ff..900c0c6)
Task 19: minor (carried to T20): « À dix, {team} sauve un nul » can be said of a team that led while at ten: ask for `f.led === 0`
Task 19: complete (commits aca4d9a..900c0c6, review clean)
Task 21: started (before T20, ruling R12), BASE 92a7c84, implementer dispatched
Task 21: implementer reported DONE_WITH_CONCERNS (b4244c0; 742/742; newSeason 10 to 28 ms, 4.6 KB in the save), checked and pushed; the controller read the three seasons and the 314 towns
Task 21: Ruling: no « SS » for Italian clubs; userName kept in the season; season rewards paid by startNextSeason — each is sound and tested — cost if wrong: a few lines
Task 21: minor (carried to T22): « Stade de Vannes » reads like a ground in the commentary (« le stade se lève »): drop this form from FORMS.fr
Task 21: review dispatched on 92a7c84..b4244c0
Task 21: ⚠️ resolved: newSeason 28 ms at most over 5 000 seasons (implementer's measure), to be felt on a phone in T25; league block: the notes replace the brief's half, collectif 34 to 70 measured; towns read by the controller, no famous club
Task 21: minor (carried to T22): a damaged `done` or `round` lets a scored match be finished again: `finishMatch` must require `score === null`
Task 21: minor (carried to T22): a damaged fixture that loses the player's match passes the repair and blocks the season for good: one player's match per round, or the season is dropped
Task 21: minor (carried to T22): the stand-in for a card gone from the catalogue may already play for another rival
Task 21: complete (commits 92a7c84..b4244c0, review clean)
Task 20: started, BASE 16ff1d1, implementer dispatched on the most capable model (ruling: the match is the heart of the game)
Task 20: implementer cut by the usage limit after two commits (9d0f85a a line of the commentary, dc8da46 the course of a match); the pitch, the figures and the script of the highlights are written, not committed; controller: secrets check clean, 160 tests of the area pass, types clean, both commits pushed; same implementer resumed
Task 20: nine more commits checked for secrets and pushed (9be1911..8232689); the controller looked at the captures of the three screens: direction right
Task 20: Ruling: the staged pitch replaces the brief's radar band — richer, and what the spec wants of a match — cost if wrong: one component
Task 20: Ruling: figures shown never go ahead of the clock; the player of the match did not leave before the 60th minute — both seen in the captures, sent to the implementer — cost if wrong: small
Task 20: implementer cut a second time by the usage limit (all its work committed, report not written); five commits cca4dfb..7983f13 checked for secrets and pushed; same implementer resumed for the last touch and the report
Task 20: implementer reported DONE_WITH_CONCERNS (16ff1d1..1367555, 805/805, types and build clean, 19 scenarios); checked for secrets and pushed; the controller watched the new film on contact sheets: nothing cut, score with the goals, both defects gone
Task 20: concerns: shots, 22 in one match: the engine's average at equal strength is in its table within 10 to 15 (Task 18), one match may exceed it; frame rate at processor/4: median 16.7 ms, 95th centile about 33 ms: carried to T25 with the phone checks (sound in the background, crowd by ear, TalkBack)
Task 20: Ruling: default ambience 0.8 instead of 0.5, and files beyond the plan's list, accepted — asked by the notes — cost if wrong: one value
Task 20: review dispatched on 16ff1d1..1367555
Task 20: review: spec ❌, 1 Critical (a choice made in the last 0.4 s shown as taken, then discarded), 3 Important (direct result during the half-time board, two owners of the pause, boards flashing under reduced motion); round 1 sent to the same implementer
Task 20: Ruling: boards stay plain on a goal conceded — the notes ask for no celebration — cost if wrong: one line
Task 20: ⚠️ duration at ×1: measure over 200 seeds asked in round 1; ⚠️ sound in the background, crowd by ear, TalkBack, frame rate: a real phone, T25
Task 20: minor (carried to T25): `foot/draw.ts` drawFlashes uses Math.random()
Task 20: minor (carried to T25): `foot/grass.ts` tints the middle of the pitch with --gold-1
Task 20: minor (carried to T25): ×1/×2 pressed after the whistle undoes the slow-down behind « Terminé »
Task 20: minor (deferred to the second sport): `Match.tsx` holds football's events and wording without saying so
Task 20: fix round 1 reported (c10465b, 02b6d72; 819/819, two new scenarios that failed on the old code); checked for secrets and pushed; match at ×1 over 200 seeds: median 107.9 s with answers, 121.0 s without: ⚠️ duration resolved; re-review dispatched on 1367555..02b6d72
Task 20: minor (carried to T25): the photographers' flashes still multiply on a goal conceded
Task 20: fix round 1/5 (4 addressed, 0 open — late choice, direct result at half-time, two pauses, boards; commits 1367555..02b6d72)
Task 20: minor (carried to T25): after a decision the match goes on for 0.42 s under the sheet: an announcement to screen readers may be missed, a goal could start under it
Task 20: complete (commits 16ff1d1..02b6d72, review clean)
Task 22: started, BASE e2283de, implementer dispatched
Plan: Ruling: a Task 24a is added between Task 22 and the first Android builds: the way from a new club to a team (part of Task 24: today no screen gives the welcome pack, the first build would start with an empty club), the icon, the splash screen and the names (part of Task 26) — cost if wrong: none, the work is only moved forward
Task 22: implementer cut by the usage limit after 690f104 (5 commits checked for secrets and pushed, 2 small edits uncommitted)
Task 22: resumed; controller's look at the captures: season screen, table and hub kept; sent during the work: empty height of « Maintien » and « Relégation », stripe touching « MONTÉE » at 360, ordinals in capitals, flat field of « Montée » with any club colours
Task 22: implementer reported DONE_WITH_CONCERNS (a2de576..ff84133, 829/829, tsc and build clean, whole loop played); concerns read: nothing on correctness, « Champion » left dark in its lower part; 7 commits checked for secrets and pushed; review dispatched on e2283de..ff84133
Task 22: controller's finding on the captures: the ten results and the staircase stand 40 px too far right (default padding of `ol`, never reset in story.css): goes with the review's findings
Task 22: controller's finding, confirmed on the code: the 1.25× rule counts device pixels (spec 9.4, naturalLimit.ts), and the stadium of the ceremonies (`.end-ground img`, max-height 440px) reaches 1.83× on a 3× screen; same rule broken by `.poster-ground` (Task 20, 420px, 1.75×): both go in the fix round
Task 22: review of e2283de..ff84133: no Critical, 2 Important (table blinks when it reorders and its stagger never plays; scrolled content under the status bar), 8 minors
Task 22: Ruling: four of the minors join round 1 (invisible button that takes taps, ceremony that can come back, ladder that blinks, skip without feedback) — they show or lose something in the hands of the player, who gets a build right after — cost if wrong: a slightly longer round
Task 22: Ruling: « Champion » joins round 1: the rarest moment must not be poorer than « Montée » (spec 9.1, 15.2) — cost if wrong: one ceremony drawn again
Task 22: minor (deferred): colours outside the tokens (`#fff3cf` in SeasonEnd.tsx, `rgb(244 239 228 / 0.1)` in season-end.css and next-match.css)
Task 22: minor (deferred): duplications: V/N/D derivation in Rounds.tsx and SeasonHead.tsx, result words in Table.tsx and Rounds.tsx, « first hole of the team » in Hub.tsx and Season.tsx
Task 22: fix round 1 dispatched (BASE ff84133)
Task 22: fix round 1 reported (0b3561c, 829/829, tsc and build clean), checked for secrets and pushed; films looked at by the controller: cup, ten results and centred stairs hold; re-review dispatched on ff84133..0b3561c
Task 22: fix round 1/5 (8 addressed, 2 open — poster photo loses its limit after the intro; new: it jumps in size at the end of the intro; commits ff84133..0b3561c)
Task 22: fix round 2 dispatched (BASE 0b3561c)
Task 22: fix round 2 reported (9131720), checked for secrets and pushed; re-review dispatched on 0b3561c..9131720
Task 22: minor (carried to T25): the six faces of the pre-match are enlarged 1.45× on a 3.5× screen (`PreMatch.tsx`, Task 20); the scenario `poster-35` fails on them until then
Task 22: fix round 2/5 (2 addressed, 0 open; commits 0b3561c..9131720)
Task 22: minor (deferred): on a 4× screen the poster photo (225 px) ends about 17 px above the foot of the head (calculated, faded by the mask); a comment of poster.css:11 still names useNaturalLimit
Task 22: complete (commits e2283de..9131720, review clean)
Task 24a: started, BASE f3e6d56, implementer dispatched
Task 24a: implementer cut by the usage limit before any commit (tree kept, sensitive edits read by the controller: nothing alarming), resumed at 14:40 UTC
Task 24a: implementer reported DONE_WITH_CONCERNS (c12171d, eb81047, f0df2e4; 840/840, tsc and build clean, resources compile); checked for secrets and pushed; review dispatched on f3e6d56..f0df2e4
Task 24a: Ruling: the first team fields the eleven of the welcome pack at their own positions (rollWelcome draws one player per slot): a centre-back on the wing in the very first team reads as a bug — « Équipe auto » itself is unchanged — cost if wrong: a first note one point lower; goes with the review's findings
Task 24a: carried to T24: from the team to « Jouer » (coach mark or first season); carried to T26: README still presents the old game, splash seen on no device
Task 24a: review: approved, no Critical/Important; three minors. ⚠️ splash theme switch: resolved, BridgeActivity.onCreate sets AppTheme_NoActionBar; look on a device: the first install will show it
Task 24a: Ruling: two minors join a fix round (the first team at its own positions, as already ruled; a team emptied by hand must stay empty) — the first build goes to the user right after — cost if wrong: one small round
Task 24a: minor (deferred): `onb-closer 2.6s` in onboarding.css is a duration outside the tokens
Task 24a: fix round 1 reported (2c792d5, 844/844), checked for secrets and pushed; re-review dispatched on f0df2e4..2c792d5
Task 24a: carried to T24: module flag `born` of Squad.tsx if the game can be restarted from the settings
Task 24a: fix round 1/5 (2 addressed, 0 open; commits f0df2e4..2c792d5)
Task 24a: complete (commits f3e6d56..2c792d5, review clean); first Android builds started
Task 23: started, BASE 8d7d478, implementer dispatched
Builds: first pair 2026.12.24.1501 (APK perso, AAB Play Store) built from 2c792d5; both signatures checked by hand with ANDROID_HOME set; script bug without it carried to T26
Task 23: implementer reported DONE_WITH_CONCERNS (c24f159, 0747931, b69a39d; 876/876, tsc and build clean); checked for secrets and pushed; review dispatched on 8d7d478..b69a39d
Task 23: Ruling: the pace of the economy stands (first gold eleven about day 6 for football alone) — the spec's target is a gold team in EACH sport in two weeks, on one shared currency, and six sports are still to come — cost if wrong: a price or match reward to change; to be measured again with each new sport
Task 23: Ruling: collectif asked is 25 (day) and 30 (week) instead of 70 — 70 is out of reach (best seen 53) and an objective must be possible for everyone; extra `cat`/`now` arguments accepted — cost if wrong: two numbers
Task 23: review: 2 Important (first mercato drawn against an empty team; claim without animation), 6 minors; fix round 1 dispatched
Task 23: Ruling: ⚠️ collectif confirmed as a gap (notes: possible for everyone): a collectif objective is drawn only when the club's own cards can reach it — cost if wrong: a kind seen later by new players
Task 23: Ruling: four minors join round 1, all wrong behaviour seen by a player (pending card sold as free, « Renfort » label on a card that is none, timer of a second claim, truncated list accepted by the repair) — cost if wrong: a longer round
Task 23: minor (deferred): `isDone` rewritten in ObjectiveRow and Progress; raw colours and durations outside the tokens in the two new CSS files and Progress.tsx, `STAMP_MS` kept in step by hand; nothing enforces the 20 s of the progression test
Task 23: implementer cut by the usage limit during fix round 1 (tree kept), resumed after 19:30 UTC
Task 23: fix round 1 reported (76de4ce, 888/888), checked for secrets and pushed; re-review dispatched on b69a39d..76de4ce
Task 23: fix round 1/5 (7 addressed, 0 open; commits b69a39d..76de4ce)
Task 23: minor (carried to T25): a team emptied by hand freezes the mercato (yesterday's offers stay on sale under today's clock)
Task 23: complete (commits 8d7d478..76de4ce, review clean)
Task 24: started, BASE 5de79ab, implementer dispatched
Task 24: implementer reported DONE_WITH_CONCERNS (34d0e5b, a8bf86d, 2efa156, c61ff5a, e5c1c00; 904/904, tsc and build clean; first kick-off at 66 s); checked for secrets and pushed; review dispatched on 5de79ab..e5c1c00
Task 24: review: approved, no Critical/Important; seven minors
Task 24: minor (carried to T25): `replaceSave` race with a pause; second broken save overwrites the first; Android back on a reopened pre-match; « Premier match » tappable while invisible; `collectif` mark missed for good
Task 24: minor (deferred): values outside the tokens in coach.css and save-sheets.css
Task 24: complete (commits 5de79ab..e5c1c00, review clean)
