"""Build public/data/cards.json from the rebalanced cards-v2.json (repo root).

cards-v2.json is the source of truth for gameplay (note, cost, stats, ability, rarity, facts), as computed by
ratings.py from the athletes' real record. Ids never change, so saved collections keep working (a card's
rarity may change when its rating does).
It does not carry the cosmetic fields produced by build.py (bio, flag iso, club badge,
TheSportsDB player id), so they are copied over from the current public/data/cards.json
by card id. Run this after build.py:

    python3 pipeline/build.py --data ../sportsdb-dataset1/data   # (images, bios: only when the card list changes)
    python3 pipeline/facts.py && python3 pipeline/ratings.py ../sportsdb-dataset1/data
    python3 pipeline/merge_v2.py
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V2 = os.path.join(ROOT, "cards-v2.json")
OUT = os.path.join(ROOT, "public", "data", "cards.json")
COSMETIC = ("pid", "bio", "iso", "badge")
GAMEPLAY = ("id", "name", "sport", "pos", "team", "nat", "rarity", "note", "cost", "stats", "ability", "facts", "img", "bg")
# One name per club: the club bonus of a match compares names, so "Paris SG" and "Paris Saint-Germain" must agree.
# (src/game/data.test.ts fails when two spellings of one club are left in the data.)
TEAM_ALIASES = {
    "Paris SG": "Paris Saint-Germain",
    "Atletico Madrid": "Atlético Madrid",
    "Fenerbahce": "Fenerbahçe",
    "Alaves": "Deportivo Alavés",
    "Köln": "FC Köln",
    "Porto": "FC Porto",
    "Vallecano": "Rayo Vallecano",
}


def main():
    with open(V2, encoding="utf-8") as f:
        v2 = json.load(f)
    old = {}
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            old = {c["id"]: c for c in json.load(f)}

    out = []
    for c in v2:
        if set(c["stats"]) != {"VIT", "TEC", "PUI"}:
            sys.exit(f"card {c['id']}: stats must be VIT/TEC/PUI, got {sorted(c['stats'])}")
        prev = old.get(c["id"], {})
        card = {k: c[k] for k in GAMEPLAY if c.get(k) is not None}
        card["ability"] = c.get("ability")  # explicit null for Communes
        card["team"] = TEAM_ALIASES.get(card["team"], card["team"])
        for k in COSMETIC:
            if prev.get(k) is not None:
                card[k] = prev[k]
        out.append(card)

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(out)} cards -> {os.path.relpath(OUT, ROOT)} ({sum(1 for c in out if 'bio' in c)} with bio)")


if __name__ == "__main__":
    main()
