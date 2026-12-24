"""Fetch the real-world record of every card from TheSportsDB v2 (cached, resumable).

For each player id: full profile (height, weight, birth date, wage), honours
(trophies and titles, with seasons) and milestones (records, awards, big games).
These are the facts the card ratings are computed from (see ratings.py). The FC
Omnisport cards also read the former teams (arrival at the club, omni/card_facts.py).

    python3 pipeline/omni/foot.py --fetch   # fetches what is missing in pipeline/.cache/
"""
import json, os, time, urllib.error, urllib.request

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
