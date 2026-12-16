"""Augment cards.json with flag codes, club/league badges and copy the flag SVGs used.

Usage: python3 pipeline/extras.py --data ../sportsdb-dataset1/data   (also called at the end of build.py)
"""
import argparse, glob, json, os, shutil, sys

sys.path.insert(0, os.path.dirname(__file__))
import images

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
FLAGS_SRC = os.path.join(ROOT, "node_modules", "flag-icons", "flags", "4x3")

ISO = {
    "United States": "us", "USA": "us", "England": "gb-eng", "Scotland": "gb-sct", "Wales": "gb-wls",
    "Northern Ireland": "gb-nir", "United Kingdom": "gb", "Brazil": "br", "Spain": "es", "France": "fr",
    "Germany": "de", "Italy": "it", "The Netherlands": "nl", "Netherlands": "nl", "Canada": "ca", "Portugal": "pt",
    "Argentina": "ar", "Russia": "ru", "Belgium": "be", "Japan": "jp", "Nigeria": "ng", "Austria": "at",
    "Croatia": "hr", "Poland": "pl", "Serbia": "rs", "Mexico": "mx", "Switzerland": "ch", "Senegal": "sn",
    "Australia": "au", "Sweden": "se", "Turkey": "tr", "Ivory Coast": "ci", "Morocco": "ma", "Denmark": "dk",
    "Uruguay": "uy", "Ireland": "ie", "Colombia": "co", "Georgia": "ge", "Ukraine": "ua", "Norway": "no",
    "South Korea": "kr", "Ghana": "gh", "Bosnia and Herzegovina": "ba", "China": "cn", "Hungary": "hu",
    "Ecuador": "ec", "New Zealand": "nz", "Algeria": "dz", "Greece": "gr", "Slovakia": "sk", "Cameroon": "cm",
    "Romania": "ro", "Israel": "il", "Slovenia": "si", "Kosovo": "xk", "Czechia": "cz", "Czech Republic": "cz",
    "Dominican Republic": "do", "Paraguay": "py", "DR Congo": "cd", "Uzbekistan": "uz", "Venezuela": "ve",
    "Mali": "ml", "Montenegro": "me", "Bahamas": "bs", "Gabon": "ga", "Guinea": "gn", "Armenia": "am",
    "Chile": "cl", "Burkina Faso": "bf", "Albania": "al", "Jamaica": "jm", "Iceland": "is", "Lithuania": "lt",
    "Puerto Rico": "pr", "Central African Republic": "cf", "Egypt": "eg", "Macedonia": "mk",
    "North Macedonia": "mk", "Cape Verde": "cv", "Guinea-Bissau": "gw", "Zambia": "zm", "Togo": "tg",
    "Finland": "fi", "Peru": "pe", "Tunisia": "tn", "Kazakhstan": "kz", "Iran": "ir", "Saudi Arabia": "sa",
    "South Africa": "za", "Angola": "ao", "Bulgaria": "bg", "Latvia": "lv", "Estonia": "ee", "Cuba": "cu",
    "Philippines": "ph", "Thailand": "th", "Haiti": "ht", "Costa Rica": "cr", "Honduras": "hn", "Panama": "pa",
    "Kenya": "ke", "Mozambique": "mz", "Benin": "bj", "Congo": "cg", "Moldova": "md", "Belarus": "by",
    "Luxembourg": "lu", "Cyprus": "cy", "Suriname": "sr", "Curacao": "cw", "Martinique": "mq", "Guadeloupe": "gp",
    "Bolivia": "bo", "Qatar": "qa", "Iraq": "iq", "Syria": "sy", "Lebanon": "lb", "Jordan": "jo",
    "United Arab Emirates": "ae", "Tajikistan": "tj", "Kyrgyzstan": "kg", "Mongolia": "mn", "Azerbaijan": "az",
    "Dagestan": "ru", "Chechnya": "ru", "Samoa": "ws", "Tonga": "to", "Fiji": "fj", "Trinidad and Tobago": "tt",
    "Sierra Leone": "sl", "Liberia": "lr", "Gambia": "gm", "Mauritania": "mr", "Comoros": "km",
    "Equatorial Guinea": "gq", "Madagascar": "mg", "Zimbabwe": "zw", "Uganda": "ug", "Tanzania": "tz",
    "Ethiopia": "et", "Sudan": "sd", "Libya": "ly", "Taiwan": "tw", "India": "in", "Vietnam": "vn",
    "Indonesia": "id", "Malaysia": "my", "Singapore": "sg", "Hong Kong": "hk", "Belize": "bz",
    "Guatemala": "gt", "El Salvador": "sv", "Nicaragua": "ni", "Grenada": "gd", "Barbados": "bb",
    "Bermuda": "bm", "Guyana": "gy", "French Guiana": "gf", "Reunion": "re", "New Caledonia": "nc", "Afghanistan": "af", "South Sudan": "ss",
}
LEAGUE_DIR = {"ufc": "fighting/ufc", "pfl": "fighting/pfl", "ksw": "fighting/ksw", "wwe": "fighting/wwe"}


def _load(path):
    with open(path) as f:
        d = json.load(f)
    return d if isinstance(d, list) else next(iter(d.values()))


def augment(cards, data_dir):
    # pid -> idTeam, idTeam -> badge url
    team_of, badge = {}, {}
    for sport_dir in ("soccer", "basketball"):
        for lg in glob.glob(os.path.join(data_dir, sport_dir, "*")):
            tp, ap = os.path.join(lg, "teams.json"), os.path.join(lg, "athletes.json")
            if os.path.exists(tp):
                for t in _load(tp):
                    if t.get("strBadge"):
                        badge.setdefault(t["idTeam"], t["strBadge"])
            if os.path.exists(ap):
                for p in _load(ap):
                    team_of.setdefault(p["idPlayer"], p.get("idTeam"))
    league_badge = {}
    for key, d in LEAGUE_DIR.items():
        with open(os.path.join(data_dir, d, "league.json"), encoding="utf-8") as f:
            lg = json.load(f)["league"]
        if lg.get("strBadge"):
            league_badge[key] = lg["strBadge"]
        for p in _load(os.path.join(data_dir, d, "athletes.json")):
            team_of.setdefault(p["idPlayer"], "L" + key)

    jobs, missing = {}, set()
    for c in cards:
        iso = ISO.get(c.get("nat") or "")
        if iso:
            c["iso"] = iso
        elif c.get("nat"):
            missing.add(c["nat"])
        tid = team_of.get(c["pid"])
        if not tid:
            continue
        url = league_badge.get(tid[1:]) if tid.startswith("L") else badge.get(tid)
        if url:
            rel = f"img/b/{tid}.webp"
            jobs[rel] = (url, os.path.join(PUBLIC, rel), 160, 85)
            c["badge"] = rel
    ok = dict(zip(jobs, images.batch(list(jobs.values()))))
    for c in cards:
        if c.get("badge") and not ok.get(c["badge"]):
            del c["badge"]
    os.makedirs(os.path.join(PUBLIC, "img", "f"), exist_ok=True)
    for iso in {c["iso"] for c in cards if c.get("iso")}:
        src = os.path.join(FLAGS_SRC, iso + ".svg")
        if os.path.exists(src):
            shutil.copy(src, os.path.join(PUBLIC, "img", "f", iso + ".svg"))
        else:
            print("  drapeau absent", iso)
    if missing:
        print("  nationalités sans drapeau:", sorted(missing))
    print(f"  extras: {sum(1 for c in cards if c.get('iso'))} drapeaux, {sum(1 for c in cards if c.get('badge'))} blasons")
    return cards


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    a = ap.parse_args()
    path = os.path.join(PUBLIC, "data", "cards.json")
    with open(path, encoding="utf-8") as f:
        cards = augment(json.load(f), a.data)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(cards, f, ensure_ascii=False, separators=(",", ":"))
