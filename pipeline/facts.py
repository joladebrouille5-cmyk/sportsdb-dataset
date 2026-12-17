"""Fetch the real-world record of every card from TheSportsDB v2 (cached, resumable).

For each player id: full profile (height, weight, birth date, wage), honours
(trophies and titles, with seasons) and milestones (records, awards, big games).
These are the facts the card ratings are computed from (see ratings.py). The FC
Omnisport cards also read the former teams (arrival at the club, omni/card_facts.py).

    python3 pipeline/facts.py            # fetches what is missing in pipeline/.cache/
"""
import json, os, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".cache")
API = "https://www.thesportsdb.com/api/v2/json/lookup/{}/{}"
KINDS = {"profiles": "player", "honours": "player_honours", "milestones": "player_milestones",
         "teams": "player_teams"}
RATINGS_KINDS = ("profiles", "honours", "milestones")  # what ratings.py reads


def fetch(kind, pid):
    path = os.path.join(CACHE, kind, f"{pid}.json")
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    for attempt in range(7):
        try:
            req = urllib.request.Request(API.format(KINDS[kind], pid), headers={"User-Agent": "multisport-tcg-pipeline"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.load(r)
            rows = data.get("lookup") or []
            if not isinstance(rows, list):
                rows = []
            out = (rows[0] if rows else {}) if kind == "profiles" else rows
            with open(path, "w") as f:
                json.dump(out, f)
            return out
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return {} if kind == "profiles" else []
            time.sleep(1.5 * 2 ** attempt)
        except Exception:
            time.sleep(1.5 * 2 ** attempt)
    return None


def load(kind, pid):
    path = os.path.join(CACHE, kind, f"{pid}.json")
    if not os.path.exists(path):
        return None
    with open(path) as f:
        return json.load(f)


def main(workers=6):
    with open(os.path.join(ROOT, "public", "data", "cards.json"), encoding="utf-8") as f:
        pids = [c["pid"] for c in json.load(f) if c.get("pid")]
    for kind in RATINGS_KINDS:
        os.makedirs(os.path.join(CACHE, kind), exist_ok=True)
        todo = [p for p in pids if not os.path.exists(os.path.join(CACHE, kind, f"{p}.json"))]
        print(f"{kind}: {len(pids) - len(todo)} en cache, {len(todo)} à récupérer", flush=True)
        failed = 0
        with ThreadPoolExecutor(workers) as ex:
            for i, res in enumerate(ex.map(lambda p: fetch(kind, p), todo), 1):
                failed += res is None
                if i % 200 == 0:
                    print(f"  {kind} {i}/{len(todo)}", flush=True)
        print(f"  {kind}: terminé ({failed} échecs)", flush=True)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 6)
