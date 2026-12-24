"""Load athlete candidates per sport from a sportsdb-dataset1 checkout."""
import glob, json, os, re

FOOT_LEAGUES = {  # slug -> league level (1 = elite)
    "english-premier-league": 1.0, "spanish-la-liga": 1.0, "italian-serie-a": 1.0,
    "german-bundesliga": 1.0, "french-ligue-1": 1.0, "uefa-champions-league": 1.0,
    "saudi-arabian-pro-league": 0.6, "american-major-league-soccer": 0.6,
}
STAFF = {None, "Manager", "Assistant Coach", "Coach", "Goalkeeping Coach", "Head Coach", "Assistant Manager"}
IMG_FIELDS = ["strThumb", "strCutout", "strRender", "strFanart1", "strFanart2", "strFanart3", "strFanart4", "strBanner"]


def _load(path):
    with open(path) as f:
        d = json.load(f)
    return d if isinstance(d, list) else next(iter(d.values()))


def parse_height(s):
    if not s:
        return None
    m = re.search(r"(\d\.\d+)\s*m", s)
    if m:
        return float(m.group(1)) * 100
    m = re.search(r"(\d{3})\s*cm", s)
    return float(m.group(1)) if m else None


def parse_weight(s):
    if not s:
        return None
    m = re.search(r"(\d{2,3})\s*kg", s)
    if m:
        return float(m.group(1))
    m = re.search(r"(\d{2,3})\s*lb", s)
    return float(m.group(1)) * 0.4536 if m else None


def parse_wage(s):
    if not s:
        return 0.0
    digits = re.sub(r"[^\d]", "", s.split(".")[0])
    return float(digits) if digits else 0.0


def base_fields(p, sport, league):
    return {
        "pid": p["idPlayer"], "name": p["strPlayer"], "sport": sport, "league": league,
        "pos_raw": p.get("strPosition") or "", "team": p.get("strTeam") or "", "team_id": p.get("idTeam"),
        "nat": p.get("strNationality"), "born": p.get("dateBorn"),
        "img_url": p.get("strCutout"),
    }


def enrich(c, p):
    """Notoriety + physical features from a full profile."""
    c["n_images"] = sum(1 for f in IMG_FIELDS if p.get(f))
    c["bio_en"] = p.get("strDescriptionEN") or ""
    c["bio_fr"] = p.get("strDescriptionFR") or ""
    c["loved"] = int(p.get("intLoved") or 0)
    c["ext_ids"] = sum(1 for k in ("idWikidata", "idESPN", "idTransferMkt", "idFBRef", "idAPIfootball") if p.get(k))
    c["height"] = parse_height(p.get("strHeight"))
    c["weight"] = parse_weight(p.get("strWeight"))
    c["wage"] = parse_wage(p.get("strWage"))
    c["nat"] = p.get("strNationality") or c.get("nat")
    c["status"] = p.get("strStatus")
    return c


def venue_images(data_dir, sport_dir):
    """team_id -> background image URL (venue thumb/fanart, else team fanart)."""
    out = {}
    for lg in glob.glob(os.path.join(data_dir, sport_dir, "*")):
        venues = {}
        vp = os.path.join(lg, "venues.json")
        if os.path.exists(vp):
            for v in _load(vp):
                url = v.get("strThumb") or v.get("strFanart1") or v.get("strFanart2")
                if url:
                    venues[v["idVenue"]] = (v["idVenue"], url)
        tp = os.path.join(lg, "teams.json")
        if not os.path.exists(tp):
            continue
        for t in _load(tp):
            if t["idTeam"] in out:
                continue
            if t.get("idVenue") in venues:
                out[t["idTeam"]] = venues[t["idVenue"]]
            elif t.get("strFanart1"):
                out[t["idTeam"]] = ("t" + t["idTeam"], t["strFanart1"])
    return out


def foot_candidates(data_dir):
    seen = {}
    for slug, level in FOOT_LEAGUES.items():
        for p in _load(os.path.join(data_dir, "soccer", slug, "athletes.json")):
            if not p.get("strCutout") or p.get("strPosition") in STAFF or "Coach" in (p.get("strPosition") or ""):
                continue
            c = seen.get(p["idPlayer"])
            if c:
                c["level"] = max(c["level"], level)
                continue
            c = base_fields(p, "foot", slug)
            c["level"] = level
            seen[p["idPlayer"]] = c
    return list(seen.values())


def basket_candidates(data_dir):
    out = []
    for p in _load(os.path.join(data_dir, "basketball", "nba", "athletes.json")):
        pos = p.get("strPosition") or ""
        if not p.get("strCutout") or "Coach" in pos or pos in STAFF or p.get("strStatus") == "Coaching":
            continue
        out.append(enrich(base_fields(p, "basket", "nba"), p))
    return out


def mma_records(data_dir, league):
    rec = {}
    for f in glob.glob(os.path.join(data_dir, "fighting", league, "events", "*.json")):
        for ev in _load(f):
            for r in ev.get("results") or []:
                w = rec.setdefault(r["idPlayer"], [0, 0, 0])
                d = (r.get("strDetail") or "").upper()
                w[0 if d == "WIN" else 1 if d == "LOSS" else 2] += 1
    return rec


def mma_candidates(data_dir):
    out = []
    for league in ("ufc", "pfl", "ksw"):
        rec = mma_records(data_dir, league)
        for p in _load(os.path.join(data_dir, "fighting", league, "athletes.json")):
            if not p.get("strCutout"):
                continue
            c = enrich(base_fields(p, "mma", league), p)
            c["wins"], c["losses"], c["other"] = rec.get(p["idPlayer"], [0, 0, 0])
            c["division"] = p.get("strTeam") or ""
            out.append(c)
    return out


def catch_candidates(data_dir):
    out = []
    for p in _load(os.path.join(data_dir, "fighting", "wwe", "athletes.json")):
        if not p.get("strCutout"):
            continue
        c = enrich(base_fields(p, "catch", "wwe"), p)
        c["division"] = p.get("strTeam") or ""
        out.append(c)
    return out
