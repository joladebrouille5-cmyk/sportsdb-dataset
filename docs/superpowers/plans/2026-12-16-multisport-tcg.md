# Multi-Sport TCG Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local, browser-based multi-sport card game: ~1 800 real-athlete cards, pack opening with rarities and pity, and stat duels with a 15-energy team budget.

**Architecture:** A Python pipeline (`pipeline/`) reads `sportsdb-dataset1`. It fetches the football profiles and the images, computes stats, rarity and cost, and writes `public/data/cards.json` plus WebP images. A Vite + React + TypeScript app holds pure game logic in `src/game/` (tested with vitest) and screens in `src/ui/`. State is saved in `localStorage`.

**Tech Stack:** Python 3 stdlib + Pillow + pytest; Node 22, Vite, React 18, TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-16-multisport-tcg-design.md` (visuals in `docs/superpowers/specs/visuels/`)

## Global Constraints

- UI text in French. Sports: `foot`, `basket`, `mma`, `catch`. Stats order is always `[VIT, END, TEC, PUI]`, range 30–99.
- Rarity index: 0 Commun, 1 Peu commun, 2 Rare, 3 Épique, 4 Mythique.
- Catalogue share per sport: ~55/25/12/6/2 %. Pack per-card rates: 70 / 20 / 7.5 / 2 / 0.5 %.
- Bonuses: Peu commun +3 on best base stat; Rare +5 on all; Épique Relance (once per duel); Mythique Joker.
- Cost 1–5, computed from effective-stat average (bonus included) in quintiles; Épique ≥ 4; Mythique = 5.
- Team = 5 cards, total cost ≤ 15. Duel = 5 rounds; first to 3 wins.
- Packs: Standard 100 coins (≥1 PC+); Sport 150 (one sport); Élite 500 (≥1 R+, É and M rates ×3). Daily free Standard pack, reset at local midnight.
- Pity, counted in packs of any type: Épique+ guaranteed in the 20th pack without one; Mythique in the 100th.
- Dust from duplicates: 5/20/50/200/800. Craft costs: 40/100/400/1600/6400.
- Rewards: win 30/50/80 (Facile/Normal/Difficile); loss or draw 10.
- First launch: 10 starter cards (C/PC, valid team possible) + 3 unopened Standard packs.
- No server, no public hosting, no real money.

## Review Focus

- Re-opening the app after midnight: exactly one daily pack, never stacked across days. Test: `claimDaily` same day twice → one pack; next day → one more.
- Corrupted or old save in localStorage → fresh save, no crash. Test: `loadSave` with garbage JSON returns `newSave()`.
- Collection smaller than 5 cards, or no valid team ≤ 15 → "Jouer" blocked with a message, never a broken duel. Test: `validateTeam` rejects 4 cards and cost 16.
- A pack in a sport/rarity with no cards (e.g. Sport pack, Mythique, small sport) → fall back to the nearest lower rarity of that sport. Test in packs.
- A missing image (404 at pipeline time) → the card is excluded from the catalogue, so no broken image in the game. Test in pipeline: athlete with no downloaded cutout is dropped.

---

## File Structure

```
pipeline/
  sources.py      load candidates from sportsdb-dataset1 (per sport), MMA records
  profiles.py     fetch/cache football profiles (TheSportsDB v2 lookup)
  scoring.py      features → stats, score, percentile, rarity, cost (pure)
  images.py       download + resize cutouts/venues to WebP (cached)
  build.py        orchestrate → public/data/cards.json
  tests/test_scoring.py
src/game/
  types.ts        Card, Save, PackKind, Rarity…
  constants.ts    rates, bonuses, prices, dust, rewards
  rng.ts          seedable RNG
  cards.ts        effectiveStats(card), catalogue indexes
  packs.ts        openPack
  economy.ts      newSave, loadSave/persist, claimDaily, addCards (dust), craft, buyPack, reward
  team.ts         validateTeam, starterCards
  duel.ts         compare, round resolution, duel state
  ai.ts           aiTeam, aiPickCard, aiStat, aiJoker, aiRelance
  *.test.ts
src/ui/
  Card.tsx + card.css     card renderer matching the visuals
  App.tsx (screen router), screens/{Home,Shop,PackOpening,Collection,TeamBuilder,Duel}.tsx
```

### Task 1: Data pipeline → `public/data/cards.json` + images

**Interfaces — Produces** `cards.json`: `Card[]` where
`{id:number, pid:string, name:string, sport:'foot'|'basket'|'mma'|'catch', pos:string /*FR*/, team:string, nat?:string, rarity:0..4, cost:1..5, stats:[n,n,n,n] /*base*/, img:string /*'img/p/<pid>.webp'*/, bg?:string /*'img/v/<id>.webp'*/, bio?:string /*FR else EN, ≤600 chars*/}`.
`id` is 1..N, ordered by sport (foot, basket, mma, catch), then rarity desc, then score desc.

- [ ] Tests in `pipeline/tests/test_scoring.py`:
  - `test_percentile_scale`: `scale([1,2,3,4,5])` → min 30, max 99, monotonic.
  - `test_rarity_split`: 1000 scores → counts per rarity ≈ 550/250/120/60/20 (±1).
  - `test_cost_rules`: Mythique → 5; Épique → ≥4; every cost in 1..5.
  - `test_bonus_matches_game`: `effective([50,60,70,40],1)` → `[50,60,73,40]`; rarity 2 → all +5, capped at 99.
  - `test_drop_without_image`: `finalize(cands, have_image=lambda c: c['pid']!='x')` drops pid `x`.
- [ ] Implement `scoring.py`: `scale(values)->list[int]` (percentile → 30..99), `assign_rarity(scores)->list[int]`, `effective(stats,rarity)`, `assign_cost(cards)`, `finalize(...)`. Stat recipes per sport (weights left to the builder): football = position profile + league level + notoriety (wage, images, bio, external IDs, height/weight from profile); NBA = position + height/weight + notoriety; MMA = record from `results` (wins, losses, ratio, fights) + weight class; catch = notoriety + physique.
- [ ] Implement `sources.py`, `profiles.py` (cache in `pipeline/.cache/`, resumable, polite rate), `images.py` (cutout `/preview`-free original 500 px → 360 px WebP; venue thumb → 480 px WebP; cache), `build.py` (quotas foot 900 / basket 400 / mma 380 / catch 120; exclude staff and managers; dedupe players across leagues).
- [ ] Run `pytest pipeline/tests -q` → pass. Run `python3 pipeline/build.py --data ../sportsdb-dataset1` → prints counts per sport × rarity; total in 1 500–2 000; spot-check that known stars (Messi/Mbappé, LeBron/Curry, Jon Jones, top WWE) are Épique or Mythique.
- [ ] Commit pipeline + outputs (`.cache` git-ignored).

### Task 2: Game logic core (`src/game/`)

**Interfaces — Produces:**
`effectiveStats(c:Card): Stats` · `openPack(kind:'standard'|'sport'|'elite', save:Save, cat:Catalog, rng:Rng, sport?:Sport): {cards:Card[], save:Save}` (updates pity) · `addCards(save, ids): {save, results:{id, isNew, dust}[]}` · `craft(save, id): Save|null` · `buyPack(save, kind): Save|null` · `claimDaily(save, today:string): Save` · `newSave(cat, rng)` · `loadSave(raw:string|null, cat, rng)` · `validateTeam(ids, cat): {ok:boolean, reason?:string}` · `rewardFor(result:'win'|'loss'|'draw', level:0|1|2): number`.
Save: `{v:1, coins, dust, owned:Record<number,number>, unopened:{kind,sport?}[], pityEpic, pityMythic, lastDaily:string, team:number[]}`.

- [ ] Tests (vitest), written first:
  - packs: 100 000 simulated Standard pack cards have per-rarity shares within ±0.5 pt of the rates (excluding the forced slot); every Standard pack has ≥1 rarity ≥1; every Élite pack ≥1 rarity ≥2; with `pityEpic=19` the pack has a rarity ≥3; with `pityMythic=99` it has a 4; counters reset when obtained; a Sport pack only contains that sport; an empty rarity bucket falls back lower.
  - economy: a duplicate gives dust per table; crafting a Mythique costs 6400 and fails below; `claimDaily` gives one pack per day; `loadSave('garbage')` gives a fresh save with 10 starter cards and 3 unopened packs; `buyPack` fails without enough coins.
  - team: 4 cards rejected; total 16 rejected; unowned card rejected; the starter collection admits a valid team.
- [ ] Implement until green: `npx vitest run`.
- [ ] Commit.

### Task 3: Duel engine and AI

**Interfaces — Produces:**
`compare(a:Card, b:Card, stat:0..3): 1|-1|0` (stat, then sum of effective stats, then 0).
`resolveRound(input:{lead:Card, other:Card, leadStat, jokerStat?:number, relanceStat?:number, relanceBy?:'lead'|'other'}): {winner:'lead'|'other'|'none', finalStat}`. The Joker applies only if `other` is Mythique and `lead` is not. The Relance applies only to the loser's Épique, with a stat different from the current one. Order: Joker → compare → Relance → compare (final).
`DuelState` + `startDuel(playerTeam, aiTeam, level)`, `isOver(state)` (3 wins, or 5 rounds → more wins; equal → draw).
AI: `aiTeam(cat, level, rng)` (Facile: from C/PC only; Normal: random valid; Difficile: best sum within 15), `aiChooseCard`, `aiChooseStat(card)` (best effective stat), `aiJoker(lead, own)`, `aiRelance(own, opp, used)`.

- [ ] Tests: compare tie-break; a Joker overrides the stat and wins; Mythique vs Mythique → no Joker; Relance flips a loss once and is refused the second time; Relance not allowed for non-Épique; `isOver` after 3 wins and after 5 rounds with 2-2-1 draws; `aiTeam` always valid ≤15 for all levels.
- [ ] Implement; `npx vitest run` green; commit.

### Task 4: Card renderer

- [ ] `Card.tsx` props `{card:Card, size?:'s'|'m'|'l', faceDown?:boolean, owned?:boolean}`; `card.css` reproduces the 5 frames in the visuals: crest + 4 sport icons (current one highlighted), cost circle, venue background with cutout on top, name band + "SPORT • POSTE", rarity tag with stars, stats bar (boosted stat marked), footer `#NNN/<total>` + "MULTI-SPORT TCG". Effects: none / sheen / gold sparkle / animated violet lightning / pointer-tracked holographic gradient + golden halo.
- [ ] Verify with Playwright: screenshot one card of each rarity × sport at deviceScaleFactor 1 and compare by eye against `visuels/`.
- [ ] Commit.

### Task 5: Screens and flow

- [ ] `App.tsx`: load or persist the save; screens Home, Shop, PackOpening, Collection (filters sport/rarity/cost, x/N, silhouettes, detail with bio + craft), TeamBuilder (energy gauge 0–15), Duel (level choice, board, secret pick, stat choice, reveal, Joker/Relance prompts, result + coins).
- [ ] Pack opening: tear animation → 5 face-down cards with a rarity-colour edge glow → tap to flip → stronger flash for É/M → summary (new cards, dust).
- [ ] Mobile-first layout (works at 390×844 and desktop).
- [ ] Playwright end-to-end: fresh start → open 3 packs → build team → play a duel to the end → coins increase; no console errors.
- [ ] README: how to run (`npm install`, `npm run dev`; phone: `npm run build && npm run preview -- --host`) and how to rebuild data.
- [ ] Commit and push.
