"""Football ratings for FC Omnisport: score, note, rarity and stats [ATT, CRE, DEF] of every player.

The score is the football formula of pipeline/ratings.py (main), ranked within the 5 big leagues:
  L = log of the record (weighted honours + 0.5 x milestones, older ones weigh less) over the best record;
  C = the current level, a weighted mean of percentiles: wage (log) 0.45, strength of the club (median wage of
      its squad) 0.15, recent record (honours of the last 3 seasons + 0.3 x milestones of the last 2) 0.40;
      a wage missing from the data is missing, not a zero (ruling R19): C is then the mean of the parts that are
      known, their weights re-normalised, and wage percentiles are taken among the known wages only; this needs a
      record on file (ruling R21): with neither a wage nor any honour or milestone, the wage counts as the bottom
      percentile, so an academy player does not rise on the strength of his club alone;
  score = 0.7 max(L, C) + 0.3 min(L, C) - 0.004 per year past 35.
The rank gives the note on NOTE_POINTS and the note the rarity. overrides.json corrects the outliers by hand:
{"<pid>": {"name", "note"?, "pos"?, "short"?, "drop_facts"?, "why"}}; a set note makes the player take the first
rank of that note while the others keep their order (ratings.place_fixed), so the rarity shares do not move.
Stats [ATT, CRE, DEF] follow the position (ruling R18): its main stat is note + 2, the others fall with its profile,
so a striker does not defend like a centre-back; awards that name a strength (top scorer...) raise that stat.
"""
import math, os, re, statistics, sys
from collections import defaultdict
from contextlib import contextmanager

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import ratings
from ratings import age_of, honours_score, milestone_weight, place_fixed, recency, recent_honours, season_year
from scoring import percentiles

SEASON = 2026  # the data is the 2026-27 season (December 2026): recency and ages are counted from this year
GBP_EUR = 1.17  # Premier League wages are in pounds, the other leagues' in euros
NOTE_POINTS = [(0, 52), (0.5, 70), (0.8, 77), (0.95, 83), (0.97, 85), (0.99, 89), (1, 97)]
PROFILES = {  # ATT, CRE, DEF; for a goalkeeper DEF is his goalkeeping
    "G": (.10, .35, .95), "DC": (.25, .45, .92), "DD": (.50, .62, .75), "DG": (.50, .62, .75), "MDC": (.38, .70, .82),
    "MC": (.55, .88, .58), "MOC": (.78, .92, .35), "AD": (.86, .78, .30), "AG": (.86, .78, .30), "BU": (.95, .62, .25),
}
# Awards that say what a player is best at: top scorer -> ATT, most assists -> CRE, best goalkeeper or defender -> DEF
SCORER = re.compile(r"Golden Shoe|Golden Boot|Gerd Muller|Torjagerkanone|Capocannoniere|Pichichi|Top Scorer", re.I)
PLAYMAKER = re.compile(r"Playmaker|Assists", re.I)
STOPPER = re.compile(r"Golden Glove|Yashin|Goalkeeper of the|Defender of the", re.I)
BOOST, BOOST_MAX = 0.05, 0.15  # weight added per award of the kind, at most
C_WEIGHTS = (0.45, 0.15, 0.40)  # wage, club strength, recent record


def note_at(p):
    """Percentile in the 5 leagues (0 = last, 1 = best) -> note, not rounded."""
    for (x0, y0), (x1, y1) in zip(NOTE_POINTS, NOTE_POINTS[1:]):
        if p <= x1:
            return y0 + (y1 - y0) * (p - x0) / (x1 - x0)
    return NOTE_POINTS[-1][1]


def note_curve(p):
    return round(note_at(p))


def rarity(note):
    """0 Bronze (< 65), 1 Argent (65-74), 2 Or (75-84), 3 Élite (85 and more)."""
    return 0 if note < 65 else 1 if note < 75 else 2 if note < 85 else 3


def profile(pos, honours, milestones):
    """[ATT, CRE, DEF] weights of a player, 1 for the main stat of his position: the position's profile over its best
    value, raised by the awards that name his strength, at most 1."""
    names = [h.get("strHonour", "") for h in honours] + [m.get("strMilestone", "") for m in milestones]
    base = PROFILES[pos]
    return [min(1.0, b / max(base) + min(BOOST_MAX, BOOST * sum(1 for n in names if rx.search(n))))
            for b, rx in zip(base, (SCORER, PLAYMAKER, STOPPER))]


def stats(note, prof):
    """[ATT, CRE, DEF]: the main stat is note + 2 (99 at most), each other one top x (0.40 + 0.60 x its weight)."""
    top = min(99, note + 2)
    return [max(30, min(99, round(top * (0.40 + 0.60 * w)))) for w in prof]


def known_percentiles(values):
    """Percentile of each value among the known ones; None (missing) stays None."""
    pct = iter(percentiles([v for v in values if v is not None]))
    return [None if v is None else next(pct) for v in values]


@contextmanager
def _season():
    """ratings.py counts recency and ages from today's year: pin it to the season of the data."""
    old, ratings.THIS_YEAR = ratings.THIS_YEAR, SEASON
    try:
        yield
    finally:
        ratings.THIS_YEAR = old


def score(players):
    """Rows (the players plus eur, legacy, recent, age, L, C, score), in the order of `players`."""
    with _season():
        rows = []
        for p in players:
            hs, _ = honours_score("foot", p["honours"])
            mil = p["milestones"]
            ms = sum(milestone_weight(m.get("strMilestone", "")) * recency(season_year(m.get("dateMilestone"))) for m in mil)
            recent_m = sum(1 for m in mil if (season_year(m.get("dateMilestone")) or 0) >= SEASON - 2)
            rows.append({**p, "eur": p["wage"] * (GBP_EUR if p.get("wage_cur") == "£" else 1), "legacy": hs + 0.5 * ms,
                         "recent": recent_honours("foot", p["honours"]) + 0.3 * recent_m,
                         "age": age_of({"dateBorn": p.get("born")})})
    squads = defaultdict(list)
    for r in rows:
        if r["eur"] > 0:  # a wage missing from the profile says nothing about the club
            squads[r["club"]].append(r["eur"])
    strength = {club: statistics.median(w) for club, w in squads.items()}
    top = max(math.log1p(max(0.0, r["legacy"])) for r in rows) or 1
    cols = (known_percentiles([math.log1p(r["eur"]) if r["eur"] > 0 else None for r in rows]),
            known_percentiles([strength.get(r["club"]) for r in rows]), known_percentiles([r["recent"] for r in rows]))
    for r, *parts in zip(rows, *cols):
        if parts[0] is None and not (r["honours"] or r["milestones"]):
            parts[0] = 0.0  # ruling R21: no wage and no record, nothing says the missing wage is not the lowest
        known = [(w, p) for w, p in zip(C_WEIGHTS, parts) if p is not None]  # the record is always known
        r["L"] = math.log1p(max(0.0, r["legacy"])) / top
        r["C"] = sum(w * p for w, p in known) / sum(w for w, _ in known)
        r["score"] = 0.7 * max(r["L"], r["C"]) + 0.3 * min(r["L"], r["C"]) - 0.004 * max(0, r["age"] - 35)
    return rows


def rank(players, overrides):
    """Scored rows, best first, with note, rarity, stats and the hand corrections of `overrides` (keyed by pid)."""
    rows = sorted(score(players), key=lambda r: (-r["score"], r["pid"]))
    # the rounded curve: a hand-set note takes the first rank that gives it, so its whole band can be set by hand
    rows = place_fixed(rows, overrides, note_at=note_curve, key=lambda r: r["pid"])
    n = len(rows)
    for k, r in enumerate(rows):
        o = overrides.get(r["pid"], {})
        r["note"] = note_curve(1 - k / (n - 1)) if n > 1 else NOTE_POINTS[-1][1]
        r["rarity"] = rarity(r["note"])
        r["pos"], r["short"] = o.get("pos", r["pos"]), o.get("short", r["short"])
        r["stats"] = stats(r["note"], profile(r["pos"], r["honours"], r["milestones"]))
    return rows
