"""Football catalog for FC Omnisport: the 5 big leagues, players with a cutout photo -> public/data/foot.json.

    python3 pipeline/omni/foot.py --data ../sportsdb-dataset1/data [--fetch] [--images]
    python3 pipeline/omni/report.py            # review of the ratings -> pipeline/omni/report.md

Players are mapped to their club by idTeam (strTeam holds unreliable aliases). Nationality, wage, national team and
birthplace come from the cached TheSportsDB profile (facts.fetch), the arrival at the club from the cached former
teams; squad files carry none of them. Notes, stats and facts: rating.py and card_facts.py; hand corrections:
overrides.json (note, position, short name, facts the data gets wrong).
"""
import argparse, json, os, sys, unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import facts
from sources import parse_height, parse_wage
from omni import card_facts, images, names, nations, positions, rating
from omni.rating import note_curve, rarity  # noqa: F401 (part of this module's interface)

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "public", "data", "foot.json")
OVERRIDES = os.path.join(HERE, "overrides.json")
BACKDROPS = os.path.join(HERE, "backdrops.json")
IMG = os.path.join(ROOT, "public", "img")
SECTION_SOURCES = {  # section key -> (folder in sportsdb-dataset1/data, athlete id): the cutout (bust), never the render
    "basket": ("basketball/nba", "34219796"), "tennis": ("tennis/atp-world-tour", "34200554"),
    "cyclisme": ("cycling/uci-world-tour", "34172412"), "f1": ("motorsport/formula-1", "34162285"),
    "combat": ("fighting/ufc", "34216865"), "catch": ("fighting/wwe", "34160757"),
}

LEAGUES = {  # TheSportsDB league id -> folder in sportsdb-dataset1/data/soccer
    "4328": "english-premier-league", "4335": "spanish-la-liga", "4332": "italian-serie-a",
    "4331": "german-bundesliga", "4334": "french-ligue-1",
}
LEAGUE_NAMES = {  # id -> (name, short name)
    "4328": ("Premier League", "Premier League"), "4335": ("LaLiga", "Liga"), "4332": ("Serie A", "Serie A"),
    "4331": ("Bundesliga", "Bundesliga"), "4334": ("Ligue 1", "Ligue 1"),
}
KINDS = ("profiles", "honours", "milestones", "teams")  # teams: former teams, for the arrival at the club
KEYS = {"name", "note", "pos", "short", "drop_facts", "why"}  # of an entry of overrides.json


def _read(path):
    """Read a JSON file, unwrapping {"key": [...]} wrappers until a list is reached."""
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    while isinstance(d, dict) and len(d) == 1:
        d = next(iter(d.values()))
    return d


def _soccer_dir(data_dir):
    sub = os.path.join(data_dir, "soccer")
    return sub if os.path.isdir(sub) else data_dir


def _league_teams(root, folder):
    return {t["idTeam"]: t for t in _read(os.path.join(root, folder, "teams.json"))}


def clubs(data_dir):
    root, out = _soccer_dir(data_dir), {}
    for lid, folder in LEAGUES.items():
        for tid, t in _league_teams(root, folder).items():
            out[tid] = {"id": tid, "name": t["strTeam"], "short": t.get("strTeamShort") or t["strTeam"][:3].upper(),
                        "league": lid, "badge_url": t.get("strBadge"), "stadium": t.get("strStadium"),
                        "venue": t.get("idVenue")}
    return out


def _candidates(root):
    rows = []
    for lid, folder in LEAGUES.items():
        teams = _league_teams(root, folder)
        for a in _read(os.path.join(root, folder, "athletes.json")):
            if not a.get("strCutout") or not positions.is_player(a.get("strPosition")):
                continue
            if a.get("idTeam") not in teams:
                print(f"club inconnu pour {a.get('strPlayer')} (idTeam {a.get('idTeam')})", file=sys.stderr)
                continue
            rows.append((lid, a))
    return rows


def fetch_all(pids, workers=6):
    """Fetch the missing profiles, honours and milestones into the facts cache."""
    for kind in KINDS:
        os.makedirs(os.path.join(facts.CACHE, kind), exist_ok=True)
        todo = [p for p in pids if facts.load(kind, p) is None]
        print(f"{kind}: {len(pids) - len(todo)} en cache, {len(todo)} à récupérer", flush=True)
        failed = 0
        with ThreadPoolExecutor(workers) as ex:
            for i, res in enumerate(ex.map(lambda p: facts.fetch(kind, p), todo), 1):
                failed += res is None
                if i % 200 == 0:
                    print(f"  {kind} {i}/{len(todo)}", flush=True)
        print(f"  {kind}: terminé ({failed} échecs)", flush=True)


def extract(data_dir, fetch_missing=False):
    rows = _candidates(_soccer_dir(data_dir))
    if fetch_missing:
        fetch_all([a["idPlayer"] for _, a in rows])
    out, taken = [], {}
    for lid, a in sorted(rows, key=lambda r: r[1]["idPlayer"]):
        pid = a["idPlayer"]
        prof = facts.load("profiles", pid) or {}
        used = taken.setdefault(a["idTeam"], set())
        short = names.short_name(a["strPlayer"], used)
        used.add(short)
        out.append({
            "pid": pid, "name": a["strPlayer"], "short": short, "pos": positions.foot_pos(a.get("strPosition")),
            "club": a["idTeam"], "league": lid, "born": a.get("dateBorn") or prof.get("dateBorn"),
            "nation": prof.get("strNationality") or None, "height": parse_height(prof.get("strHeight")),
            "wage": parse_wage(prof.get("strWage")), "wage_cur": _currency(prof.get("strWage")),
            "intl": prof.get("strTeam2") or None, "birthplace": prof.get("strBirthLocation") or None,
            "cutout_url": a["strCutout"], "teams": facts.load("teams", pid) or [],
            "honours": facts.load("honours", pid) or [], "milestones": facts.load("milestones", pid) or [],
        })
    return out


def _currency(wage):
    w = (wage or "").strip()
    return w[0] if w[:1] in ("£", "€", "$") else None


def _nfc(text):
    return unicodedata.normalize("NFC", text or "")


def load_overrides(players, path=OVERRIDES):
    """overrides.json, checked against the players: a wrong pid or name would silently correct nobody.
    {"<pid>": {"name", "note"?, "pos"?, "short"?, "drop_facts"?: [fact as the card prints it], "why"}}."""
    with open(path, encoding="utf-8") as f:
        overrides = json.load(f)
    by_pid = {p["pid"]: p for p in players}
    for pid, o in overrides.items():
        p = by_pid.get(pid)
        if p is None or _nfc(o.get("name")) != _nfc(p["name"]):  # some names in the data are decomposed (NFD)
            sys.exit(f"overrides.json: {pid} is {p and p['name']}, not {o.get('name')}")
        if not o.get("why") or set(o) - KEYS or o.get("pos", "G") not in positions.CODES:
            sys.exit(f"overrides.json: {pid} ({p['name']}) needs a 'why' and only note, pos, short, drop_facts")
        drop = o.get("drop_facts", [])
        if not isinstance(drop, list) or not all(isinstance(f, str) and f.strip() for f in drop):
            sys.exit(f"overrides.json: {pid} ({p['name']}) drop_facts is a list of facts as the card prints them")
    return overrides


def card_facts_of(r, overrides):
    """The card's facts, without the ones overrides.json drops; a dropped fact the card does not have is a typo."""
    drop = overrides.get(r["pid"], {}).get("drop_facts", [])
    record, fallbacks = card_facts.candidates(r)
    for d in drop:
        if not any(card_facts.same_fact(d, f) for f in record + fallbacks):
            sys.exit(f"overrides.json: {r['pid']} ({r['name']}) has no fact {d!r} to drop")
    return card_facts.facts(r, drop)


def load_backdrops(path=BACKDROPS):
    """The 12 hand-picked stadium photos: [{"n", "club", "stadium", "source", "reason"}]; none before the choice."""
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _read_league(root, folder):
    with open(os.path.join(root, folder, "league.json"), encoding="utf-8") as f:
        return json.load(f)["league"]


def venue_photos(data_dir):
    """Stadium photo candidates of the clubs: [{"club", "stadium", "league", "urls": [...]}]."""
    root, out = _soccer_dir(data_dir), []
    for lid, folder in LEAGUES.items():
        venues = {v["idVenue"]: v for v in _read(os.path.join(root, folder, "venues.json"))}
        for tid, t in _league_teams(root, folder).items():
            v = venues.get(t.get("idVenue"))
            if v:
                urls = [v.get(k) for k in ("strFanart1", "strFanart2", "strFanart3", "strFanart4", "strThumb")]
                out.append({"club": tid, "stadium": v["strVenue"], "league": lid, "urls": [u for u in urls if u]})
    return out


def make_images(data_dir, players, catalog, workers=8, force=False):
    """Download (cached) and export every image of the catalog into public/img.
    Files already exported are kept unless force. Returns [(url, error)] of the pictures that failed."""
    root, specs = _soccer_dir(data_dir), []
    hi = {c["pid"] for c in catalog["cards"] if c["imgHi"]}
    all_clubs = clubs(data_dir)

    def spec(kind, url, outs):  # outs: [(path under public, quality, target size)]
        specs.append((kind, url, [(os.path.join(ROOT, "public", o), q) for o, q, _ in outs], tuple(t for *_, t in outs)))

    for p in players:
        outs = [(f"img/cards/{p['pid']}.webp", images.Q_CARD, images.CARD)]
        if p["pid"] in hi:
            outs.append((f"img/cards-hd/{p['pid']}.avif", images.Q_HD, images.CARD_HD))
        spec("cutout", p["cutout_url"], outs)
    for k, club in all_clubs.items():
        if k in catalog["clubs"]:
            spec("icon", club["badge_url"], [(catalog["clubs"][k]["badge"], images.Q_ICON, images.ICON)])
    for lid, folder in LEAGUES.items():
        spec("icon", _read_league(root, folder)["strBadge"], [(catalog["leagues"][lid]["logo"], images.Q_ICON, images.ICON)])
    for b in load_backdrops():
        spec("stadium", b["source"], [(f"img/stades/{b['n']}.webp", images.Q_STADIUM, images.STADIUM)])
    for key, (folder, aid) in SECTION_SOURCES.items():
        a = next(a for a in _read(os.path.join(data_dir, folder, "athletes.json")) if a["idPlayer"] == aid)
        spec("cutout", a["strCutout"], [(f"img/sections/{key}.webp", images.Q_SECTION, images.SECTION)])
    failed = [(url, err) for url, _, _, err in images.run(specs, workers, force) if err]
    return failed


def build(data_dir, players=None):
    """(catalog in the RawCatalog format, rated rows best first with L and C for the report)."""
    players = extract(data_dir) if players is None else players
    overrides = load_overrides(players)
    rows = rating.rank(players, overrides)
    all_clubs = clubs(data_dir)
    seen = set()
    for r in rows:
        r["facts"] = card_facts_of(r, overrides)
        if (r["club"], r["short"]) in seen:
            sys.exit(f"overrides.json: short name {r['short']} twice at {all_clubs[r['club']]['name']}")
        seen.add((r["club"], r["short"]))
    cards = [{"id": "foot:" + r["pid"], "pid": r["pid"], "sport": "foot", "name": r["name"], "short": r["short"],
              "pos": r["pos"], "note": r["note"], "rarity": r["rarity"], "stats": r["stats"],
              "nation": nations.iso2(r["nation"]), "club": r["club"], "league": r["league"], "born": r["born"],
              "facts": r["facts"], "img": f"img/cards/{r['pid']}.webp",
              "imgHi": f"img/cards-hd/{r['pid']}.avif" if r["rarity"] >= images.MIN_RARITY_HD else None}
             for r in rows]
    used = {r["club"] for r in rows}
    catalog = {
        "version": date.today().isoformat(),
        "cards": cards,
        "clubs": {k: {**{key: c[key] for key in ("id", "name", "short", "league", "stadium")},
                      "badge": f"img/clubs/{k}.webp"} for k, c in sorted(all_clubs.items()) if k in used},
        "leagues": {lid: {"id": lid, "name": name, "short": short, "logo": f"img/leagues/{lid}.webp"}
                    for lid, (name, short) in LEAGUE_NAMES.items()},
        "nations": {code: nations.NAME_FR[code] for code in sorted({c["nation"] for c in cards})},
        "backdrops": [f"img/stades/{b['n']}.webp" for b in load_backdrops()],
    }
    return catalog, rows


def write(catalog, path=OUT):
    """One card and one club per line: readable diffs when the ratings move."""
    def one(x):
        return json.dumps(x, ensure_ascii=False, separators=(",", ":"))

    def block(key, items):
        return f'"{key}":{{\n' + ",\n".join(f"{one(k)}:{one(v)}" for k, v in items.items()) + "\n}"

    parts = [f'"version":{one(catalog["version"])}',
             '"cards":[\n' + ",\n".join(one(c) for c in catalog["cards"]) + "\n]",
             block("clubs", catalog["clubs"]), block("leagues", catalog["leagues"]), block("nations", catalog["nations"]),
             f'"backdrops":{one(catalog["backdrops"])}']
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write("{" + ",\n".join(parts) + "}\n")


def report(players):
    """Print what the tables do not know yet; the goal is an empty log."""
    unknown_nat = sorted({p["nation"] for p in players if p["nation"] and not nations.iso2(p["nation"])})
    no_nat = sum(1 for p in players if not p["nation"])
    print(f"{len(players)} joueurs, {no_nat} sans nationalité")
    print("postes inconnus :", sorted(positions.unknown) or "aucun")
    print("nationalités inconnues :", unknown_nat or "aucune")
    return not positions.unknown and not unknown_nat


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--force", action="store_true", help="with --images: export again what already exists. Without it a file already exported is kept, even if its source URL or the crop, quality and size settings changed: use it after a data update or a settings change")
    ap.add_argument("--images", action="store_true", help="download (cached) and export the images into public/img; already exported files are kept (see --force)")
    args = ap.parse_args()
    players = extract(args.data, args.fetch)
    ok = report(players)
    catalog, _ = build(args.data, players)
    write(catalog)
    if args.images:
        failed = make_images(args.data, players, catalog, force=args.force)
        for url, err in failed:
            print(f"image KO {url}: {err}", file=sys.stderr)
        print(f"images : {len(failed)} échecs")
        ok = ok and not failed
        from omni import report
        report.main(args.data)
    print(f"{len(catalog['cards'])} cartes -> {os.path.relpath(OUT, ROOT)}")
    sys.exit(0 if ok else 1)
