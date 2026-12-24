"""Pure scoring helpers: percentile scaling, rarity, rarity bonus, energy cost."""
from bisect import bisect_left, bisect_right

RARITY_SHARE = [0.55, 0.25, 0.12, 0.06, 0.02]  # Commun .. Mythique
STAT_MIN, STAT_MAX = 30, 99


def percentiles(values):
    """Each value -> its percentile rank in [0, 1] (ties share the mid rank)."""
    s = sorted(values)
    n = len(s)
    if n <= 1:
        return [1.0] * n
    out = []
    for v in values:
        lo, hi = bisect_left(s, v), bisect_right(s, v) - 1
        out.append(((lo + hi) / 2) / (n - 1))
    return out


def scale(values):
    """Percentile -> integer stat in 30..99."""
    return [round(STAT_MIN + p * (STAT_MAX - STAT_MIN)) for p in percentiles(values)]


def assign_rarity(scores):
    """Rarity index per score: top 2% Mythique, next 6% Epique, 12% Rare, 25% Peu commun, rest Commun."""
    n = len(scores)
    order = sorted(range(n), key=lambda i: -scores[i])
    bounds, acc = [], 0.0
    for share in reversed(RARITY_SHARE):  # from Mythique down
        acc += share
        bounds.append(round(acc * n))
    out = [0] * n
    for rank, i in enumerate(order):
        tier = next(k for k, b in enumerate(bounds) if rank < b) if rank < bounds[-1] else 4
        out[i] = 4 - tier
    return out


def effective(stats, rarity):
    """Stats with the passive rarity bonus (must match src/game/cards.ts)."""
    st = list(stats)
    if rarity == 1:
        b = max(range(4), key=lambda i: st[i])
        st[b] = min(STAT_MAX, st[b] + 3)
    elif rarity == 2:
        st = [min(STAT_MAX, x + 5) for x in st]
    return st


def assign_cost(cards):
    """Set card['cost'] in 1..5 from effective-average quintiles; Epique >= 4, Mythique = 5."""
    avgs = [sum(effective(c["stats"], c["rarity"])) / 4 for c in cards]
    for c, p in zip(cards, percentiles(avgs)):
        cost = min(5, 1 + int(p * 5))
        if c["rarity"] == 3:
            cost = max(4, cost)
        if c["rarity"] == 4:
            cost = 5
        c["cost"] = cost
    return cards


def finalize(cands, have_image):
    """Drop candidates whose image could not be obtained."""
    return [c for c in cands if have_image(c)]
