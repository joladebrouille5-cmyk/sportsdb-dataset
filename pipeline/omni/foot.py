"""Football extraction for FC Omnisport: the 5 big leagues, players with a cutout photo.

    python3 pipeline/omni/foot.py --data ../sportsdb-dataset1/data --fetch

Players are mapped to their club by idTeam (strTeam holds unreliable aliases). Nationality comes
from the cached TheSportsDB profile (facts.fetch), which squad files do not carry.
"""
import argparse, json, os, sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import facts
from sources import parse_height, parse_wage
from omni import names, nations, positions

LEAGUES = {  # TheSportsDB league id -> folder in sportsdb-dataset1/data/soccer
    "4328": "english-premier-league", "4335": "spanish-la-liga", "4332": "italian-serie-a",
    "4331": "german-bundesliga", "4334": "french-ligue-1",
}
KINDS = ("profiles", "honours", "milestones")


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
                        "league": lid, "badge_url": t.get("strBadge"), "stadium": t.get("strStadium")}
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
            "wage": parse_wage(prof.get("strWage")), "cutout_url": a["strCutout"],
            "honours": facts.load("honours", pid) or [], "milestones": facts.load("milestones", pid) or [],
        })
    return out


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
    args = ap.parse_args()
    sys.exit(0 if report(extract(args.data, args.fetch)) else 1)
