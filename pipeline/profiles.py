"""Fetch full football profiles from TheSportsDB v2 (cached, resumable)."""
import json, os, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://www.thesportsdb.com/api/v2/json/lookup/player/{}"
CACHE = os.path.join(os.path.dirname(__file__), ".cache", "profiles")


def fetch(pid):
    path = os.path.join(CACHE, f"{pid}.json")
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    for attempt in range(6):
        try:
            req = urllib.request.Request(API.format(pid), headers={"User-Agent": "multisport-tcg-pipeline"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.load(r)
            prof = (data.get("lookup") or [{}])[0] or {}
            with open(path, "w") as f:
                json.dump(prof, f)
            return prof
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return {}
            time.sleep(2 ** attempt)
        except Exception:
            time.sleep(2 ** attempt)
    return {}


def fetch_all(pids, workers=4):
    os.makedirs(CACHE, exist_ok=True)
    out = {}
    with ThreadPoolExecutor(workers) as ex:
        for i, (pid, prof) in enumerate(zip(pids, ex.map(fetch, pids))):
            out[pid] = prof
            if i % 250 == 0:
                print(f"  profils foot {i}/{len(pids)}", flush=True)
    return out
