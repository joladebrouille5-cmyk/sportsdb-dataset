"""Card ratings from real-world facts (TheSportsDB): note, rarity, cost, VIT/TEC/PUI, ability, "facts".

Every number on a card comes from what the athlete actually did or is:
  - note   = rank in their sport of a score built from their record:
             foot   : honours (weighted: Ballon d'Or > Champions League > league title > cup...), big-game milestones,
                      current wage, league level, age;
             basket : honours (MVP, titles, All-NBA, All-Star...), milestones (50-point games, triple-doubles...), salary, age;
             mma    : fight record in the UFC/PFL/KSW results (wins, losses, title fights, main events, recent form);
             catch  : championships (world titles > midcard titles > tag titles), Royal Rumble, Money in the Bank...
  - rarity = position in that ranking (top 2 % Mythique, 6 % Épique, 12 % Rare, 25 % Peu commun, rest Commun);
  - cost   = from the note (45-54 → 1 ... 92-97 → 6);
  - stats  = the note, shifted by a profile measured on the athlete: position, height, weight (read within their own
             roster: men or women), age, and for fighters how they win (KO → PUI, submission → TEC, early finishes /
             light division → VIT); the best stat of a top card is 99 and the others keep their gap; where the data
             misses a well-known style, overrides.json sets the profile ('style');
  - ability= by rarity and best stat (the athlete's style), Ballon d'or only for real winners;
  - facts  = up to 3 short lines shown on the card ("2 Ballons d'Or", "Bilan 27-1, 9 KO"...).

    python3 pipeline/facts.py                       # fetch (cached)
    python3 pipeline/ratings.py ../sportsdb-dataset1/data
    (the old merge step is gone: foot.json comes from pipeline/omni)
"""
import glob, json, math, os, re, sys, unicodedata
from collections import Counter, defaultdict
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from facts import load
from scoring import percentiles
from sources import parse_height, parse_weight, parse_wage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V2 = os.path.join(ROOT, "cards-v2.json")
OVERRIDES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "overrides.json")
THIS_YEAR = date.today().year
RARITY_SHARE = [0.55, 0.25, 0.12, 0.06, 0.02]
# percentile in the sport -> note (monotone; each rarity stays inside its DESIGN-V2 range)
NOTE_CURVE = [(0.0, 45), (0.55, 63), (0.80, 73), (0.92, 83), (0.98, 90), (1.0, 97)]
SPREAD = [13, 11, 9, 7, 5]  # stat spread around the note, by rarity: strong identity low, complete cards high

ABILITIES = {
    1: {"VIT": ("Régulier", "+1 si posée au tour 1 ou 2."), "TEC": ("Régulier", "+1 si posée au tour 1 ou 2."), "PUI": ("Endurant", "+1 au dernier tour.")},
    2: {"VIT": ("Sprinteur", "+3 si c’est ta 1re carte ici."), "TEC": ("Meneur", "Tes autres cartes ici +2."), "PUI": ("Mur", "Les adverses ici ont −2.")},
    3: {"VIT": ("Clutch", "+4 si tu perds ce terrain."), "TEC": ("Capitaine", "Tes cartes du même sport ici +2."), "PUI": ("Intimidation", "Les adverses ici ont −3.")},
}
BALLON = ("Ballon d’or", "Toutes tes cartes +1.")
LEGENDE = ("Légende", "+5 ici, tes autres terrains +1.")


def norm(s):
    s = unicodedata.normalize("NFD", s or "")
    return re.sub(r"[^a-z]", "", "".join(ch for ch in s if unicodedata.category(ch) != "Mn").lower())


def season_year(s):
    m = re.search(r"(\d{4})", s or "")
    return int(m.group(1)) if m else None


def recency(year):
    """Recent achievements weigh more (current level), old ones still count (legend)."""
    if not year:
        return 0.6
    age = THIS_YEAR - year
    return 1.0 if age <= 3 else 0.8 if age <= 7 else 0.6


def age_of(p):
    try:
        return THIS_YEAR - int(p["dateBorn"][:4])
    except Exception:
        return 28


def curve(p):
    for (x0, y0), (x1, y1) in zip(NOTE_CURVE, NOTE_CURVE[1:]):
        if p <= x1:
            return y0 + (y1 - y0) * (p - x0) / (x1 - x0)
    return NOTE_CURVE[-1][1]


def cost_of(note):
    return 1 if note <= 54 else 2 if note <= 64 else 3 if note <= 74 else 4 if note <= 83 else 5 if note <= 91 else 6


def place_fixed(rows, overrides, note_at=curve, key=lambda r: r["c"]["id"]):
    """Cards whose note is set by hand in overrides.json take the rank that gives that note on the curve; the
    rest keep their order. Rarity and cost then follow from the rank, so the rarity shares stay the same.
    `note_at` is the curve (percentile -> note) and `key` the override id of a row (FC Omnisport passes its own)."""
    fixed = [r for r in rows if overrides.get(key(r), {}).get("note")]
    if not fixed:
        return rows
    rest = iter([r for r in rows if r not in fixed])
    n = len(rows)
    at, last = {}, -1
    for r in sorted(fixed, key=lambda r: -overrides[key(r)]["note"]):
        want = overrides[key(r)]["note"]
        rank = min(range(n), key=lambda k: (abs(note_at(1 - k / (n - 1)) - want), k))
        # two cards cannot share a rank: the next one asking for the same note takes the rank just below
        rank = max(rank, last + 1)
        at[rank], last = r, rank
    return [at[k] if k in at else next(rest) for k in range(n)]


def rarity_by_rank(n):
    """Rarity per rank (0 = best) with the shares of RARITY_SHARE."""
    bounds, acc = [], 0.0
    for share in reversed(RARITY_SHARE):
        acc += share
        bounds.append(round(acc * n))
    return [4 - next(k for k, b in enumerate(bounds) if r < b) for r in range(n)]


# ---------------------------------------------------------------- honours: weight + French label (for facts)
def rules(*rows):
    return [(re.compile(rx, re.I), w, fr) for rx, w, fr in rows]


FOOT_HONOURS = rules(
    (r"^FIFA Ballon d Or$", 15, "Ballon d'Or"), (r"^FIFA The Best$", 10, "FIFA The Best"),
    (r"^FIFA Golden Ball$", 8, "Ballon d'or de la Coupe du monde"), (r"UEFA Best Player in Europe", 8, "Meilleur joueur UEFA"),
    (r"Laureus World Sportsman", 8, "Laureus du sportif de l'année"), (r"^Yashin Trophy$", 6, "Trophée Yachine"),
    (r"^Kopa Trophy$", 5, "Trophée Kopa"), (r"^European Golden Shoe$", 5, "Soulier d'or européen"),
    (r"^Gerd Muller Trophy$", 5, "Trophée Gerd Müller"), (r"African Footballer of the Year", 5, "Ballon d'or africain"),
    (r"^Onze d Or$", 4, "Onze d'or"), (r"FIFPro World XI", 4, "FIFPro World XI"),
    (r"FIFA World Cup Golden (Boot|Glove)", 4, "Meilleur de la Coupe du monde"),
    (r"^FIFA World Cup$", 8, "Coupe du monde"), (r"^UEFA Champions League$", 5, "Ligue des champions"),
    (r"^UEFA European Championship$", 5, "Euro"), (r"^Copa America$", 5, "Copa América"),
    (r"^Africa Cup of Nations$", 4, "CAN"), (r"^Copa Libertadores$", 3, "Copa Libertadores"),
    (r"^UEFA Europa League$", 2, "Ligue Europa"), (r"Soccer Olympics Gold", 3, "Or olympique"),
    (r"^(English Premier League|Spanish La Liga|Italian Serie A|German Bundesliga|French Ligue 1)$", 2.5, None),
    (r"Player of the (Season|Year)|Footballer of the Year|Players Player", 4, None),
    (r"Golden Boot|Pichichi|Torjagerkanone|Capocannoniere|Top Scorer", 3, None),
    (r"Team of the (Season|Year)", 2, None), (r"Golden Glove", 2, None),
    (r"^UEFA Nations League$|CONCACAF Gold Cup|Confederations Cup|Conference League$|^FIFA Club World Cup$|FIFA Intercontinental", 0.8, None),
    (r"Young Player|Rookie|Breakthrough|Youth|Under|U21|U19", 0.7, None),
    (r"Super ?Cup|Supercopa|Supercoppa|Supertaça|Shield|Trophée des Champions|DFL-Supercup|Johan Cruijff|Recopa", 0.3, None),
    (r"Cup|Coupe|Copa|Coppa|Pokal|Taça|Taca|Beker", 0.6, None),
    (r"League|Liga|Lig|Ligue|Division|Eredivisie|Bundesliga|Brasileirao|Ekstraklasa|Superliga|Campeonato", 1, None),
)
FOOT_TOP_LEAGUE = {"English Premier League": "Premier League", "Spanish La Liga": "Liga", "Italian Serie A": "Serie A",
                   "German Bundesliga": "Bundesliga", "French Ligue 1": "Ligue 1"}

BASKET_HONOURS = rules(
    (r"^NBA MVP$", 12, "MVP NBA"), (r"^NBA Finals MVP$", 9, "MVP des Finales NBA"), (r"^NBA$", 6, "Champion NBA"),
    (r"75th Anniversary", 8, "Équipe du 75e anniversaire NBA"), (r"Hall of Fame", 8, "Hall of Fame"),
    (r"Defensive Player of the Year", 6, "Défenseur de l'année NBA"), (r"^All NBA First Team$", 5, "All-NBA 1re équipe"),
    (r"^All NBA Second Team$", 3.5, "All-NBA 2e équipe"), (r"^All NBA Third Team$", 2.5, "All-NBA 3e équipe"),
    (r"scoring champion", 4, "Meilleur marqueur NBA"), (r"Basketball Olympics Gold|^Olympics Gold$", 3, "Or olympique"),
    (r"^FIBA World Cup$", 3, "Champion du monde FIBA"), (r"^NBA Rookie of the year$", 3, "Rookie de l'année NBA"),
    (r"Clutch Player", 3, "Clutch player de l'année"), (r"Associated Press Athlete|SI SportsPerson", 3, None),
    (r"(rebounding|assists|blocks|steals) leader", 2.5, None), (r"Sixth Man", 2.5, "6e homme de l'année"),
    (r"^EuroLeague MVP$|EuroLeague Final Four MVP", 4, "MVP EuroLeague"), (r"^FIBA EuroBasket$", 2.5, "Champion d'Europe"),
    (r"^NBA All Star$", 2, "All-Star NBA"), (r"Most Improved", 2, None), (r"All Defensive First", 2, None),
    (r"^EuroLeague$", 2, "EuroLeague"), (r"Conference Champion", 1.5, None), (r"All Star MVP", 1.5, None),
    (r"Olympics Silver", 1.5, None), (r"In-Season Tournament MVP", 1.5, None), (r"In-Season Tournament", 1, None),
    (r"Olympics Bronze|All Defensive Second|Three-Point Contest|Slam Dunk", 1, None),
    (r"Gatorade|Jordan Brand|Summer League|G League|Rising Star|NCAA|Naismith|Big Ten|All-Tournament", 0.4, None),
)
CATCH_HONOURS = rules(
    (r"^WWE (Champion|Universal Champion|World Heavyweight Champion)$", 8, "Champion du monde WWE"),
    (r"^WWE (Raw |SmackDown )?Womens Champion$", 7, "Championne WWE"), (r"WWE Hall of Fame", 6, "Hall of Fame WWE"),
    (r"^Royal Rumble$", 6, "Royal Rumble"), (r"^WWE Divas Champion$", 5, "Championne des Divas"),
    (r"^AEW World Champion$", 6, "Champion du monde AEW"), (r"^IWGP Heavyweight Champion$", 5, "Champion IWGP"),
    (r"^(NWA Worlds Heavyweight|ROH World|Impact World|ECW) Champion$", 4, None),
    (r"^Money in the Bank$", 3, "Money in the Bank"), (r"^G1 Climax$", 3, "G1 Climax"),
    (r"Intercontinental Champion", 3, "Champion Intercontinental"), (r"United States Champion", 3, "Champion des États-Unis"),
    (r"^NXT (Womens )?Champion$", 3, "Champion NXT"), (r"King of the Ring|New Japan Cup", 2, None),
    (r"North American|European Champion|Television|TNT|TBS|Openweight Champion|Heritage Cup|Pure|NXT United Kingdom Champion", 2, None),
    (r"Cruiserweight|Junior Heavyweight|X-Division|Best of the Super Juniors", 1.5, None),
    (r"Tag|Trios|6-Man|World Tag League", 1.2, None),
)
MMA_HONOURS = rules(
    (r"UFC .*Championship", 8, "Champion UFC"), (r"Fighter of the Year|ESPY", 4, "Combattant de l'année"),
    (r"Olympics Gold", 3, "Champion olympique"), (r"Cage Warriors", 2, None), (r"of the Year", 1, None),
)
HONOURS = {"foot": FOOT_HONOURS, "basket": BASKET_HONOURS, "catch": CATCH_HONOURS, "mma": MMA_HONOURS}


def honour_rule(sport, name):
    for rx, w, fr in HONOURS[sport]:
        if rx.search(name):
            return w, fr
    return 1.0, None


def milestone_weight(name):
    n = name.lower()
    if "career goals" in n or re.search(r"\d{5} points|all-time|10000 assists|3500 3-pointers|2500 3-pointers", n):
        return 3
    if "dream team" in n or "mvp" in n or "footballer of the year" in n:
        return 2
    if "player of the month" in n or "team of the season" in n or "best xi" in n:
        return 1
    if re.search(r"\b(5\d|6\d|7\d) points", n) or "hat-trick" in n or "4 goals" in n or "100 triple" in n or "200 triple" in n:
        return 0.8
    if "world cup" in n or "champions league" in n or "european championships" in n:
        return 0.6
    if "triple-doubles" in n:
        return 0.12
    return 0.3


def honours_score(sport, honours):
    """Weighted record + list of (weight, label, season) for the facts."""
    total, rows = 0.0, []
    for h in honours:
        w, fr = honour_rule(sport, h.get("strHonour", ""))
        yr = season_year(h.get("strSeason"))
        total += w * recency(yr)
        rows.append((w, fr, h.get("strHonour", ""), yr))
    return total, rows


def recent_honours(sport, honours, years=3):
    """Weighted honours of the last seasons: the current level."""
    return sum(honour_rule(sport, h.get("strHonour", ""))[0] for h in honours if (season_year(h.get("strSeason")) or 0) >= THIS_YEAR - years)


# ---------------------------------------------------------------- MMA: fight records from the event results
def parse_fight(line):
    """'Lightweight<TAB>A (c)<TAB>def.<TAB>B<TAB>KO (punch)<TAB>1<TAB>3:14' -> (a, b, method, round, title)."""
    parts = [x.strip() for x in line.replace("\r", "").split("\t")]
    if "def." not in parts:
        return None
    i = parts.index("def.")
    if i < 1 or i + 1 >= len(parts):
        return None
    a_raw, b_raw = parts[i - 1], parts[i + 1]
    meth = (parts[i + 2] if i + 2 < len(parts) else "").lower()
    rnd = parts[i + 3] if i + 3 < len(parts) else ""
    title = bool(re.search(r"\((c|ic)\)", a_raw + b_raw))
    clean = lambda x: norm(re.sub(r"\(.*?\)", "", x))
    return clean(a_raw), clean(b_raw), meth, int(rnd) if rnd.isdigit() else 0, title


def mma_records(data_dir, pid_by_name):
    """Per fighter: wins/losses (all / last 3 years), finishes by type, title fights, main events.
    Main event = the fighter's name is in the event title ("UFC 229 Khabib vs McGregor"); on a numbered UFC card
    it is almost always a title fight, which the results text does not always say."""
    rec = defaultdict(lambda: Counter())
    for lg in ("ufc", "pfl", "ksw"):
        for f in glob.glob(os.path.join(data_dir, "fighting", lg, "events", "*.json")):
            with open(f) as fh:
                d = json.load(fh)
            evs = d if isinstance(d, list) else next(iter(d.values()))
            for ev in evs:
                yr = season_year(ev.get("dateEvent")) or 0
                recent = yr >= THIS_YEAR - 3
                results = ev.get("results") or []
                names = {norm(r["strPlayer"]): r["idPlayer"] for r in results}
                title_ev = norm(ev.get("strEvent", ""))
                numbered = bool(re.match(r"^(xtb )?(ufc|ksw) \d+", (ev.get("strEvent") or "").lower()))
                for r in results:
                    k = (r.get("strDetail") or "").upper()
                    c = rec[r["idPlayer"]]
                    if k == "WIN":
                        c["w"] += 1
                        c["rw"] += recent
                    elif k == "LOSS":
                        c["l"] += 1
                        c["rl"] += recent
                    toks = [norm(t) for t in (r.get("strPlayer") or "").split()]
                    if "vs" in title_ev and any(len(t) >= 4 and t in title_ev for t in toks):
                        c["main"] += 1
                        c["rmain"] += recent
                        if numbered:
                            c["ppv"] += 1
                            c["ppvw"] += k == "WIN"
                            c["rppvw"] += recent and k == "WIN"
                for line in (ev.get("strResult") or "").splitlines():
                    fx = parse_fight(line)
                    if not fx:
                        continue
                    a, b, meth, rnd, title = fx
                    pa = names.get(a) or pid_by_name.get(a)
                    if pa:
                        c = rec[pa]
                        c["ko"] += meth.startswith(("ko", "tko"))
                        c["sub"] += "submission" in meth
                        c["dec"] += meth.startswith("decision")
                        c["r1"] += rnd == 1 and not meth.startswith("decision")
                        c["tw"] += title
    return rec


# ---------------------------------------------------------------- football: league level of the current club
def foot_levels(data_dir):
    top = {"english-premier-league", "spanish-la-liga", "italian-serie-a", "german-bundesliga", "french-ligue-1"}
    second = {"portuguese-primeira-liga", "dutch-eredivisie", "saudi-arabian-pro-league", "turkish-super-lig",
              "american-major-league-soccer", "belgian-pro-league", "english-league-championship", "scottish-premier-league"}
    lv = {}
    for slug_dir in glob.glob(os.path.join(data_dir, "soccer", "*")):
        slug = os.path.basename(slug_dir)
        level = 1.0 if slug in top else 0.7 if slug in second else 0.5
        tp = os.path.join(slug_dir, "teams.json")
        if not os.path.exists(tp):
            continue
        with open(tp) as f:
            d = json.load(f)
        for t in d if isinstance(d, list) else next(iter(d.values())):
            k = norm(t.get("strTeam"))
            lv[k] = max(lv.get(k, 0), level)
    return lv


# ---------------------------------------------------------------- style profiles (VIT, TEC, PUI) in ~[0, 1]
FOOT_GROUP = [  # (regex on position, group)
    (r"goal", "GK"), (r"centre-back|center-back|defender", "CB"), (r"back", "FB"), (r"defensive mid", "DM"),
    (r"attacking mid|second striker", "AM"), (r"wing|left mid|right mid", "W"), (r"centre-forward|striker", "CF"),
    (r"forward|attacker", "FW"), (r"mid", "CM"),
]
FOOT_BASE = {  # VIT, TEC, PUI
    "GK": (.15, .50, .80), "CB": (.35, .45, .90), "FB": (.80, .55, .50), "DM": (.45, .65, .75), "CM": (.55, .85, .55),
    "AM": (.65, .92, .40), "W": (.92, .78, .38), "CF": (.68, .68, .82), "FW": (.75, .72, .65),
}
FOOT_POS_FR = {"GK": "Gardien", "CB": "Défenseur central", "FB": "Latéral", "DM": "Milieu défensif", "CM": "Milieu central",
               "AM": "Milieu offensif", "W": "Ailier", "CF": "Avant-centre", "FW": "Attaquant"}
BASKET_BASE = {"PG": (.92, .92, .30), "SG": (.82, .85, .42), "SF": (.68, .70, .62), "PF": (.48, .58, .85), "C": (.30, .45, .95)}
BASKET_POS_FR = {"PG": "Meneur", "SG": "Arrière", "SF": "Ailier", "PF": "Ailier fort", "C": "Pivot"}


def foot_group(pos_raw, pos_fr):
    s = (pos_raw or "").lower()
    for rx, g in FOOT_GROUP:
        if re.search(rx, s):
            return g
    fr = (pos_fr or "").lower()
    for g, name in FOOT_POS_FR.items():
        if name.lower() in fr:
            return g
    return "CM"


def basket_group(pos_raw, pos_fr):
    s = (pos_raw or "").lower()
    if "point" in s:
        return "PG"
    if "shooting" in s:
        return "SG"
    if "center" in s or "centre" in s:
        return "PF" if "forward" in s else "C"
    if "power" in s:
        return "PF"
    if "forward" in s:
        return "SF"
    if "guard" in s:
        return "SG"
    for g, name in BASKET_POS_FR.items():
        if name.lower() == (pos_fr or "").lower():
            return g
    return "SF"


def age_speed(age):
    return 0.06 if age <= 23 else 0.03 if age <= 27 else 0.0 if age <= 30 else -0.025 * (age - 30)


def clamp01(x):
    return max(0.0, min(1.2, x))


def stats_from(note, spread, prof):
    """VIT, TEC, PUI: the note (+2), shifted by the style profile, at most `spread` either way.

    The best stat of a top card would pass 99: the three stats then move down together so the best one is 99, rather
    than two or three of them being cut to 99 and the card losing its style (a sprinter keeps VIT as his best stat).
    """
    mean = sum(prof) / 3
    d = [x - mean for x in prof]
    span = max(0.08, max(abs(x) for x in d))
    raw = [note + 2 + spread * dk / span for dk in d]
    over = max(0.0, max(raw) - 99)
    return {k: max(30, min(99, round(x - over))) for k, x in zip(("VIT", "TEC", "PUI"), raw)}


def foot_profile(c, p, hon_names, mil_names):
    g = foot_group(p.get("strPosition"), c["pos"])
    v, t, u = FOOT_BASE[g]
    h, w, age = parse_height(p.get("strHeight")) or 181, parse_weight(p.get("strWeight")) or 76, age_of(p)
    v += age_speed(age) - (h - 181) * 0.006
    t += min(0.12, 0.012 * max(0, min(age, 32) - 22)) + min(0.12, 0.03 * sum(1 for n in hon_names if re.search(r"Ballon|Best|Player of the", n)))
    u += (h - 181) * 0.008 + (w - 76) * 0.006 + min(0.08, 0.015 * sum(1 for n in mil_names if "Hat-Trick" in n))
    return g, [clamp01(v), clamp01(t), clamp01(u)]


def basket_profile(c, p, hon_names, mil_names):
    g = basket_group(p.get("strPosition"), c["pos"])
    v, t, u = BASKET_BASE[g]
    h, w, age = parse_height(p.get("strHeight")) or 200, parse_weight(p.get("strWeight")) or 100, age_of(p)
    v += age_speed(age) - (h - 200) * 0.006 + 0.08 * sum("steals leader" in n for n in hon_names)
    t += (0.08 * sum(bool(re.search(r"assists leader|Three-Point|scoring champion", n)) for n in hon_names)
          + min(0.12, 0.004 * sum("Triple" in n for n in mil_names)))
    u += (h - 200) * 0.006 + (w - 100) * 0.005 + 0.08 * sum(bool(re.search(r"rebounding|blocks leader|Dunk", n)) for n in hon_names)
    return g, [clamp01(v), clamp01(t), clamp01(u)]


# Build is read against the athlete's own roster. On the men's scale every woman was light, so fast: 44 of the 48 MMA
# women and 24 of the 36 wrestlers had VIT as best stat, Amanda Nunes and Mackenzie Dern included.
BUILD = {  # (sport, woman) -> (kg read as light = 1, kg read as heavy = 0, default kg, default cm)
    ("mma", False): (55, 120, 77, 180), ("mma", True): (52, 70, 57, 168),
    ("catch", False): (60, 140, 100, 185), ("catch", True): (50, 80, 62, 168),
}


def is_woman(p):
    return (p.get("strGender") or "").lower() == "female"


def build_of(sport, p):
    """(lightness in [0, 1] within the athlete's roster, height in cm above the roster's default)."""
    lo, hi, kg0, cm0 = BUILD[sport, is_woman(p)]
    kg = parse_weight(p.get("strWeight")) or kg0
    cm = parse_height(p.get("strHeight")) or cm0
    return max(0.0, min(1.0, (hi - kg) / (hi - lo))), cm - cm0


def mma_profile(c, p, r):
    age = age_of(p)
    wins = max(1, r["w"])
    light, _ = build_of("mma", p)  # men: 55 kg -> 1, 120 kg -> 0; women: 52 kg -> 1, 70 kg -> 0
    v = 0.35 + 0.45 * light + 0.25 * r["r1"] / wins + age_speed(age)
    t = 0.40 + 0.55 * r["sub"] / wins + 0.20 * r["dec"] / wins
    u = 0.30 + 0.45 * (1 - light) + 0.55 * r["ko"] / wins
    return [clamp01(v), clamp01(t), clamp01(u)]


def catch_profile(c, p, hon_names):
    age = age_of(p)
    light, dh = build_of("catch", p)  # men: 60 kg -> 1, 140 kg -> 0; women: 50 kg -> 1, 80 kg -> 0
    v = 0.35 + 0.5 * light + 0.07 * sum(bool(re.search(r"Cruiserweight|Junior|X-Division|Super Juniors", n)) for n in hon_names) + age_speed(age)
    t = 0.45 + 0.05 * sum(bool(re.search(r"Intercontinental|Pure|Heritage|Television|NEVER|Junior|G1|IWGP", n)) for n in hon_names) + min(0.15, 0.01 * max(0, age - 25))
    u = 0.30 + 0.55 * (1 - light) + dh * 0.005
    return [clamp01(v), clamp01(t), clamp01(u)]


# ---------------------------------------------------------------- facts shown on the card
def plural_fr(n, label):
    if n == 1:
        return label
    return f"{n} {label}" if label[0].isdigit() else f"{n}× {label}"


def honour_facts(rows, limit=3):
    """Most prestigious honours, grouped: '2× Ballon d'Or', 'Coupe du monde 2022'."""
    groups = {}
    for w, fr, raw, yr in rows:
        if not fr or w < 2:
            continue
        g = groups.setdefault(fr, {"w": w, "n": 0, "years": []})
        g["n"] += 1
        if yr:
            g["years"].append(yr)
    out = []
    for fr, g in sorted(groups.items(), key=lambda kv: -(kv[1]["w"] * (1 + 0.15 * (kv[1]["n"] - 1)))):
        if g["n"] == 1 and g["years"]:
            out.append(f"{fr} {max(g['years'])}")
        else:
            out.append(plural_fr(g["n"], fr))
        if len(out) == limit:
            break
    return out


def league_titles_fact(rows):
    n = Counter(FOOT_TOP_LEAGUE[raw] for w, fr, raw, yr in rows if raw in FOOT_TOP_LEAGUE)
    if not n:
        return None
    lg, k = n.most_common(1)[0]
    return f"{k}× champion ({lg})" if k > 1 else f"Champion ({lg})"


def milestone_facts(names):
    """Counted exploits: '12× homme du match', '3 triplés', '5 matchs à 50 pts', '40 triple-doubles'."""
    def n(rx):
        return sum(1 for m in names if re.search(rx, m))
    out = []
    for rx, one, many in (
        (r"Player Of The Match|Player Of The Game", "Homme du match", "{}× homme du match"),
        (r"Hat-Trick|4 Goals", "1 triplé", "{} triplés"),
        (r"Player Of The Month", "Joueur du mois", "{}× joueur du mois"),
        (r"NBA \d\d Points", "1 match à 50 pts", "{} matchs à 50 pts ou plus"),
        (r"Triple-Doubles", "1 triple-double", "{} triple-doubles"),
    ):
        k = n(rx)
        if k:
            out.append((k, one if k == 1 else many.format(k)))
    return [t for k, t in sorted(out, key=lambda x: -x[0])]


def money_fact(wage):
    if wage >= 1e6:
        return f"Salaire {wage / 1e6:.1f} M$/an".replace(".0 ", " ").replace(".", ",")
    return None


def body_fact(p):
    h, w = parse_height(p.get("strHeight")), parse_weight(p.get("strWeight"))
    bits = []
    if h:
        bits.append(f"{h / 100:.2f} m".replace(".", ","))
    if w:
        bits.append(f"{round(w)} kg")
    return " · ".join(bits) or None


# ---------------------------------------------------------------- main
def main(data_dir):
    with open(V2, encoding="utf-8") as f:
        v2 = json.load(f)
    with open(os.path.join(ROOT, "public", "data", "cards.json"), encoding="utf-8") as f:
        pid_of = {c["id"]: c.get("pid") for c in json.load(f)}

    mma_names = {norm(c["name"]): pid_of[c["id"]] for c in v2 if c["sport"] == "mma"}
    records = mma_records(data_dir, mma_names)
    levels = foot_levels(data_dir)

    with open(OVERRIDES, encoding="utf-8") as f:
        overrides = {int(k): v for k, v in json.load(f).items() if not k.startswith("_")}
    info = {}
    for c in v2:
        pid = pid_of[c["id"]]
        p = load("profiles", pid) or {}
        hon = load("honours", pid) or []
        mil = load("milestones", pid) or []
        o = overrides.get(c["id"])
        if o:  # hand corrections where TheSportsDB is incomplete (pipeline/overrides.json)
            if o.get("name") != c["name"]:
                sys.exit(f"overrides.json: card {c['id']} is {c['name']}, not {o.get('name')}")
            p = {**p, **o.get("profile", {})}
            have = {(h.get("strHonour"), h.get("strSeason")) for h in hon}
            hon = hon + [h for h in o.get("honours", []) if (h["strHonour"], h["strSeason"]) not in have]
            for k, v in o.get("record", {}).items():
                records[pid][k] = max(records[pid][k], v)
        info[c["id"]] = (pid, p, hon, mil)

    by_sport = defaultdict(list)
    for c in v2:
        by_sport[c["sport"]].append(c)

    out = {}
    for sport, cs in by_sport.items():
        rows = []
        for c in cs:
            pid, p, hon, mil = info[c["id"]]
            hs, hrows = honours_score(sport, hon)
            ms = sum(milestone_weight(m.get("strMilestone", "")) * recency(season_year(m.get("dateMilestone"))) for m in mil)
            age = age_of(p)
            wage = parse_wage(p.get("strWage"))
            x = {"c": c, "p": p, "hon": hon, "mil": mil, "hrows": hrows, "age": age, "wage": wage, "rec": records.get(pid, Counter())}
            recent_m = sum(1 for m in mil if (season_year(m.get("dateMilestone")) or 0) >= THIS_YEAR - 2)
            # legacy = what the athlete has won; current = their level now. Each part is ranked within the sport.
            if sport == "foot":
                lvl = levels.get(norm(p.get("strTeam") or c["team"]), 0.5)
                x["legacy"] = [(hs + 0.5 * ms, 1.0)]
                x["current"] = [(math.log1p(wage), 0.45), (lvl, 0.15), (recent_honours(sport, hon) + 0.3 * recent_m, 0.40)]
            elif sport == "basket":
                x["legacy"] = [(hs + 0.6 * ms, 1.0)]
                x["current"] = [(math.log1p(wage), 0.6), (recent_honours(sport, hon) + 0.3 * recent_m, 0.4)]
            elif sport == "mma":
                r = x["rec"]
                x["legacy"] = [(hs + 2 * max(r["tw"], r["ppvw"]) + r["ppv"] + 0.5 * r["main"] + max(0, r["w"] - 0.7 * r["l"]) + 0.15 * (r["ko"] + r["sub"]), 1.0)]
                # recent form on the same points scale as the record (a 7-0 run on prelims is not a title reign)
                x["current_pts"] = 3 * r["rppvw"] + r["rmain"] + max(0, r["rw"] - 0.7 * r["rl"])
                x["current"] = [(x["current_pts"], 1.0)]
            else:
                fame = len(p.get("strDescriptionEN") or "") + 400 * sum(1 for k in p if k.startswith("strFanart") and p[k])
                x["legacy"] = [(hs, 1.0)]
                x["current"] = [(recent_honours(sport, hon), 0.5), (fame, 0.5)]
            rows.append(x)
        # each part -> percentile in the sport; score = mostly the better of legacy / current, so a legend past their
        # prime and a young star without trophies both rank where players expect them; small decline past 35
        def ranked(key):
            k = len(rows[0][key])
            cols = [percentiles([r[key][j][0] for r in rows]) for j in range(k)]
            return [sum(rows[i][key][j][1] * cols[j][i] for j in range(k)) for i in range(len(rows))]

        # the record keeps its scale (8 Ballons d'Or is far above 1 league title): log of points / best of the sport
        top = max(math.log1p(max(0, r["legacy"][0][0])) for r in rows) or 1
        legacy = [math.log1p(max(0, r["legacy"][0][0])) / top for r in rows]
        if "current_pts" in rows[0]:
            ctop = max(math.log1p(r["current_pts"]) for r in rows) or 1
            current = [math.log1p(max(0, r["current_pts"])) / ctop for r in rows]
        else:
            current = ranked("current")
        for r, lg, cu in zip(rows, legacy, current):
            r["L"], r["C"] = lg, cu
            r["score"] = 0.7 * max(lg, cu) + 0.3 * min(lg, cu) - 0.004 * max(0, r["age"] - 35)
        rows.sort(key=lambda r: -r["score"])
        rows = place_fixed(rows, overrides)
        rar = rarity_by_rank(len(rows))
        n = len(rows)
        for rank, (r, ra) in enumerate(zip(rows, rar)):
            pct = 1 - rank / (n - 1)
            note = round(curve(pct))
            c, p = r["c"], r["p"]
            hon_names = [h.get("strHonour", "") for h in r["hon"]]
            mil_names = [m.get("strMilestone", "") for m in r["mil"]]
            pos = c["pos"]
            if sport == "foot":
                g, prof = foot_profile(c, p, hon_names, mil_names)
                if pos in ("Joueur", "Attaquant", "Milieu", "Défenseur") or not pos:
                    pos = FOOT_POS_FR[g]
            elif sport == "basket":
                g, prof = basket_profile(c, p, hon_names, mil_names)
                if pos in ("Joueur",) or not pos:
                    pos = BASKET_POS_FR[g]
            elif sport == "mma":
                prof = mma_profile(c, p, r["rec"])
            else:
                prof = catch_profile(c, p, hon_names)
            style = overrides.get(c["id"], {}).get("style")
            if style:  # the athlete's known style, where the model reads it wrong (pipeline/overrides.json)
                prof = [style["VIT"], style["TEC"], style["PUI"]]
            stats = stats_from(note, SPREAD[ra], prof)
            spec = "VIT" if stats["VIT"] >= stats["TEC"] and stats["VIT"] >= stats["PUI"] else "TEC" if stats["TEC"] >= stats["PUI"] else "PUI"
            if ra == 0:
                ability = None
            elif ra == 4:
                won_ballon = any(re.search(r"Ballon d Or|^FIFA The Best$", n) for n in hon_names)
                name, text = BALLON if sport == "foot" and won_ballon else LEGENDE
                ability = {"name": name, "text": text}
            else:
                name, text = ABILITIES[ra][spec]
                ability = {"name": name, "text": text}
            facts = []
            if sport == "mma":
                rec = r["rec"]
                if rec["w"] + rec["l"]:
                    facts.append(f"Bilan {rec['w']}-{rec['l']} (UFC/PFL/KSW)")
                fin = [f"{rec['ko']} KO" if rec["ko"] else "", f"{rec['sub']} soumission{'s' if rec['sub'] > 1 else ''}" if rec["sub"] else ""]
                if any(fin):
                    facts.append(" · ".join(x for x in fin if x))
                if rec["tw"]:
                    facts.insert(0, f"{rec['tw']} victoire{'s' if rec['tw'] > 1 else ''} en combat pour le titre")
                elif rec["ppvw"]:
                    facts.insert(0, f"{rec['ppvw']} victoire{'s' if rec['ppvw'] > 1 else ''} en tête d'affiche")
                facts = honour_facts(r["hrows"], 1) + facts
            else:
                facts = honour_facts(r["hrows"], 3)
                if sport == "foot" and len(facts) < 3:
                    lt = league_titles_fact(r["hrows"])
                    if lt and lt not in facts:
                        facts.append(lt)
                if sport in ("foot", "basket") and len(facts) < 3:
                    facts += milestone_facts(mil_names)[: 3 - len(facts)]
                if sport in ("foot", "basket") and len(facts) < 3:
                    mf = money_fact(r["wage"])
                    if mf:
                        facts.append(mf)
            if len(facts) < 3:
                bf = body_fact(p)
                if bf:
                    facts.append(f"{bf} · {r['age']} ans")
            if c["id"] in overrides and overrides[c["id"]].get("facts"):
                facts = overrides[c["id"]]["facts"]
            out[c["id"]] = {**c, "pos": pos, "rarity": ra, "note": note, "cost": cost_of(note), "stats": stats, "ability": ability,
                            "facts": facts[:3]}
        print(sport, "top:", ", ".join(f"{r['c']['name']} {out[r['c']['id']]['note']}" for r in rows[:14]))

    res = [out[c["id"]] for c in v2]
    with open(V2, "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)
    print(len(res), "cartes ->", os.path.relpath(V2, ROOT))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "..", "sportsdb-dataset1", "data"))
