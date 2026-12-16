"""Build public/data/cards.json + images from a sportsdb-dataset1 checkout.

Usage: python3 pipeline/build.py --data ../sportsdb-dataset1/data
"""
import argparse, hashlib, json, os, re, sys
from datetime import date

sys.path.insert(0, os.path.dirname(__file__))
import extras, images, profiles, sources
from scoring import assign_cost, assign_rarity, finalize, percentiles, scale

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
QUOTA = {"foot": 900, "basket": 400, "mma": 380, "catch": 120}
SPORT_ORDER = ["foot", "basket", "mma", "catch"]

FOOT_POS = {
    "Goalkeeper": ("Gardien", "GK"), "Defender": ("Défenseur", "DEF"), "Centre-Back": ("Défenseur central", "DEF"),
    "Right-Back": ("Latéral droit", "DEF"), "Left-Back": ("Latéral gauche", "DEF"),
    "Midfielder": ("Milieu", "MID"), "Central Midfield": ("Milieu central", "MID"),
    "Defensive Midfield": ("Milieu défensif", "MID"), "Attacking Midfield": ("Milieu offensif", "MID"),
    "Left Midfield": ("Milieu gauche", "MID"), "Right Midfield": ("Milieu droit", "MID"),
    "Attacker": ("Attaquant", "ATT"), "Forward": ("Attaquant", "ATT"), "Centre-Forward": ("Avant-centre", "ATT"),
    "Left Wing": ("Ailier gauche", "ATT"), "Right Wing": ("Ailier droit", "ATT"), "Right Winger": ("Ailier droit", "ATT"),
    "Left Winger": ("Ailier gauche", "ATT"), "Winger": ("Ailier", "ATT"), "Second Striker": ("Second attaquant", "ATT"),
}
FOOT_PROFILE = {"GK": [.35, .6, .8, .75], "DEF": [.55, .8, .55, .9], "MID": [.65, .9, .85, .6], "ATT": [.9, .65, .85, .65]}
BASKET_POS = {
    "Point Guard": ("Meneur", [.95, .75, .9, .45]), "Shooting Guard": ("Arrière", [.85, .75, .9, .55]),
    "Guard": ("Arrière", [.85, .75, .9, .55]), "Small Forward": ("Ailier", [.75, .8, .75, .7]),
    "Forward": ("Ailier", [.75, .8, .75, .7]), "Power Forward": ("Ailier fort", [.6, .75, .65, .9]),
    "Center": ("Pivot", [.45, .7, .6, 1.0]), "Centre": ("Pivot", [.45, .7, .6, 1.0]),
}
MMA_DIV = [("Light Heavyweight", "Mi-lourds", 93), ("Heavyweight", "Poids lourds", 115), ("Middleweight", "Poids moyens", 84),
           ("Welterweight", "Mi-moyens", 77), ("Lightweight", "Poids légers", 70), ("Featherweight", "Poids plumes", 66),
           ("Bantamweight", "Poids coqs", 61), ("Flyweight", "Poids mouches", 57), ("Strawweight", "Poids pailles", 52)]


def jitter(pid, i):
    return int(hashlib.md5(f"{pid}:{i}".encode()).hexdigest()[:6], 16) / 0xFFFFFF


def fame(cs):
    a = percentiles([c.get("n_images", 0) for c in cs])
    b = percentiles([len(c.get("bio_en", "")) + len(c.get("bio_fr", "")) for c in cs])
    d = percentiles([c.get("ext_ids", 0) for c in cs])
    e = percentiles([c.get("loved", 0) for c in cs])
    for c, *v in zip(cs, a, b, d, e):
        c["fame"] = .35 * v[0] + .25 * v[1] + .2 * v[2] + .2 * v[3]


def age(c):
    try:
        return date.today().year - int(c["born"][:4])
    except Exception:
        return 28


def prepare(sport, cs):
    """Fill c['pos'], c['profile'], c['score'] for one sport's candidates."""
    fame(cs)
    if sport == "foot":
        wage = percentiles([c.get("wage", 0) for c in cs])
        for c, w in zip(cs, wage):
            c["pos"], grp = FOOT_POS.get(c["pos_raw"], ("Joueur", "MID"))
            c["profile"] = FOOT_PROFILE[grp]
            c["score"] = .45 * w + .25 * c["fame"] + .3 * c["level"]
    elif sport == "basket":
        for c in cs:
            c["pos"], c["profile"] = BASKET_POS.get(c["pos_raw"], ("Joueur", [.75, .75, .75, .75]))
            c["score"] = .8 * c["fame"] + .2 * (c.get("status") == "Active")
    elif sport == "mma":
        perf = percentiles([c["wins"] - .5 * c["losses"] for c in cs])
        ratio = percentiles([(c["wins"] + 1) / (c["wins"] + c["losses"] + 2) for c in cs])
        fights = percentiles([c["wins"] + c["losses"] for c in cs])
        for c, p, r, f in zip(cs, perf, ratio, fights):
            label, kg = "Combattant", c.get("weight") or 75
            for key, fr, w in MMA_DIV:
                if key in c["division"]:
                    label, kg = fr + (" (F)" if "Women" in c["division"] else ""), w
                    break
            wp = min(1, max(0, (kg - 52) / 63))
            c["pos"] = label
            c["profile"] = [1 - .6 * wp, .5 + .5 * f, .5 + .5 * r, .4 + .6 * wp]
            c["score"] = .45 * p + .15 * r + .4 * c["fame"]
    else:
        for c in cs:
            d = c["division"]
            c["pos"] = "RAW" if "Raw" in d else "SMACKDOWN" if "Smackdown" in d else "NXT" if "NXT" in d else "WWE"
            wp = min(1, max(0, ((c.get("weight") or 100) - 55) / 90))
            c["profile"] = [1 - .5 * wp, .7, .6 + .3 * c["fame"], .4 + .6 * wp]
            c["score"] = c["fame"]


def stats_for(cs):
    """Base stats per card, scaled per stat within the sport."""
    o = percentiles([c["score"] for c in cs])
    raw = [[.6 * oi + .3 * c["profile"][i] + .1 * jitter(c["pid"], i) for i in range(4)] for c, oi in zip(cs, o)]
    cols = [scale([r[i] for r in raw]) for i in range(4)]
    for k, c in enumerate(cs):
        c["stats"] = [cols[i][k] for i in range(4)]


def short_bio(c):
    txt = (c.get("bio_fr") or c.get("bio_en") or "").strip()
    if len(txt) <= 600:
        return txt
    cut = txt[:600]
    return cut[: cut.rfind(". ") + 1] or cut


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    args = ap.parse_args()

    load = {"foot": sources.foot_candidates, "basket": sources.basket_candidates,
            "mma": sources.mma_candidates, "catch": sources.catch_candidates}
    bgs = {"foot": sources.venue_images(args.data, "soccer"), "basket": sources.venue_images(args.data, "basketball")}
    all_cards = []
    for sport in SPORT_ORDER:
        cs = load[sport](args.data)
        if sport == "foot":
            profs = profiles.fetch_all([c["pid"] for c in cs])
            for c in cs:
                sources.enrich(c, {**profs.get(c["pid"], {}), "strCutout": c["img_url"]})
        prepare(sport, cs)
        cs.sort(key=lambda c: -c["score"])
        picked, i = [], 0
        while len(picked) < QUOTA[sport] and i < len(cs):
            chunk = cs[i: i + (QUOTA[sport] - len(picked)) + 20]
            i += len(chunk)
            ok = images.batch([(c["img_url"], os.path.join(PUBLIC, "img", "p", c["pid"] + ".webp"), 360, 80) for c in chunk])
            picked += finalize(chunk, lambda c, okmap=dict(zip([x["pid"] for x in chunk], ok)): okmap[c["pid"]])
        picked = picked[: QUOTA[sport]]
        for c, r in zip(picked, assign_rarity([c["score"] for c in picked])):
            c["rarity"] = r
        stats_for(picked)
        # backgrounds (foot / basket): club venue
        if sport in bgs:
            jobs, owners = [], []
            for c in picked:
                v = bgs[sport].get(c["team_id"])
                if v:
                    jobs.append((v[1], os.path.join(PUBLIC, "img", "v", v[0] + ".webp"), 480, 70))
                    owners.append((c, "img/v/" + v[0] + ".webp"))
            uniq = {j[1]: j for j in jobs}
            done = dict(zip(uniq, images.batch(list(uniq.values()))))
            for (c, rel), j in zip(owners, jobs):
                if done.get(j[1]):
                    c["bg"] = rel
        picked.sort(key=lambda c: (-c["rarity"], -c["score"]))
        print(sport, len(picked), [sum(1 for c in picked if c["rarity"] == r) for r in range(5)])
        print("   top:", ", ".join(c["name"] for c in picked[:12]))
        all_cards += picked

    assign_cost(all_cards)
    out = []
    for n, c in enumerate(all_cards, 1):
        card = {"id": n, "pid": c["pid"], "name": c["name"], "sport": c["sport"], "pos": c["pos"],
                "team": c["team"] if c["sport"] in ("foot", "basket") else c.get("pos", ""),
                "rarity": c["rarity"], "cost": c["cost"], "stats": c["stats"], "img": "img/p/" + c["pid"] + ".webp"}
        if c["sport"] in ("mma", "catch"):
            card["team"] = c.get("division", "")
        for k in ("nat", "bg"):
            if c.get(k):
                card[k] = c[k]
        bio = short_bio(c)
        if bio:
            card["bio"] = bio
        out.append(card)
    extras.augment(out, args.data)
    os.makedirs(os.path.join(PUBLIC, "data"), exist_ok=True)
    with open(os.path.join(PUBLIC, "data", "cards.json"), "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("TOTAL", len(out), "coûts", [sum(1 for c in out if c["cost"] == k) for k in range(1, 6)])


if __name__ == "__main__":
    main()
