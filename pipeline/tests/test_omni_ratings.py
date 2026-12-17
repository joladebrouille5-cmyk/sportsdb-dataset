import json, os, sys, unicodedata
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from omni import card_facts, rating
from omni.foot import build, load_overrides, note_curve, rarity
from omni.positions import CODES

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
CATALOG = os.path.join(ROOT, "public", "data", "foot.json")
OVERRIDES = os.path.join(ROOT, "pipeline", "omni", "overrides.json")
DATA = os.path.join(ROOT, "..", "sportsdb-dataset1", "data")


@pytest.fixture(scope="module")
def catalog():
    with open(CATALOG, encoding="utf-8") as f:
        return json.load(f)


def player(**kw):
    """A player as omni.foot.extract returns it, with nothing on file."""
    p = {"pid": "1", "name": "Jean Test", "short": "Test", "pos": "MC", "club": "1", "league": "4334",
         "born": "1998-12-20", "nation": "France", "height": None, "wage": 0.0, "wage_cur": None, "intl": None,
         "honours": [], "milestones": []}
    p.update(kw)
    return p


def nfc(text):
    return unicodedata.normalize("NFC", text)


def hon(name, season):
    return {"strHonour": name, "strSeason": season}


def test_rarity_thresholds():
    assert [rarity(n) for n in (64, 65, 74, 75, 84, 85)] == [0, 1, 1, 2, 2, 3]


def test_note_curve():
    notes = [note_curve(i / 1000) for i in range(1001)]
    assert notes == sorted(notes) and notes[0] == 52 and notes[-1] == 97
    assert [note_curve(p) for p in (0.5, 0.8, 0.95, 0.97, 0.99)] == [70, 77, 83, 85, 89]


def test_catalog(catalog):
    cards = catalog["cards"]
    assert 0.02 <= sum(c["rarity"] == 3 for c in cards) / len(cards) <= 0.045
    assert all(len(c["stats"]) == 3 and min(c["stats"]) >= 30 and max(c["stats"]) <= 99 for c in cards)
    assert max(max(c["stats"]) for c in cards) == 99
    top = {c["name"] for c in sorted(cards, key=lambda c: -c["note"])[:40]}
    # Mohamed Salah plays for Trabzonspor in the 2026-27 data: Lamine Yamal takes his place in this check
    assert {"Kylian Mbappé", "Erling Haaland", "Lamine Yamal", "Harry Kane"} <= top
    assert all(c["id"] == "foot:" + c["pid"] and 1 <= len(c["facts"]) <= 3 for c in cards)


def test_catalog_contract(catalog):
    assert set(catalog) == {"version", "cards", "clubs", "leagues", "nations", "backdrops"}
    assert catalog["backdrops"] == [] and isinstance(catalog["version"], str)
    keys = {"id", "pid", "sport", "name", "short", "pos", "note", "rarity", "stats", "nation", "club", "league", "born",
            "facts"}
    cards = catalog["cards"]
    assert len({c["id"] for c in cards}) == len(cards)
    for c in cards:
        assert set(c) == keys and c["sport"] == "foot" and c["pos"] in CODES
        assert c["rarity"] == rarity(c["note"]) and 52 <= c["note"] <= 97
        assert c["club"] in catalog["clubs"] and c["league"] in catalog["leagues"] and c["nation"] in catalog["nations"]
        assert all(isinstance(f, str) and f and f[0] == f[0].upper() and "$" not in f for f in c["facts"])
    assert {k: v["short"] for k, v in catalog["leagues"].items()} == {
        "4328": "Premier League", "4335": "Liga", "4332": "Serie A", "4331": "Bundesliga", "4334": "Ligue 1"}
    for k, club in catalog["clubs"].items():
        assert set(club) == {"id", "name", "short", "league", "stadium"} and club["id"] == k
        shorts = [c["short"] for c in cards if c["club"] == k]
        assert shorts and len(shorts) == len(set(shorts))  # overrides keep the short names unique in a club
    assert catalog["nations"]["fr"] == "France"


def test_overrides_are_applied(catalog):
    with open(OVERRIDES, encoding="utf-8") as f:
        overrides = json.load(f)
    cards = {c["pid"]: c for c in catalog["cards"]}
    assert overrides
    for pid, o in overrides.items():
        c = cards[pid]
        assert set(o) <= {"name", "note", "pos", "short", "why"} and o["why"] and nfc(o["name"]) == nfc(c["name"])
        assert c["note"] == o.get("note", c["note"]) and c["pos"] == o.get("pos", c["pos"])
        assert c["short"] == o.get("short", c["short"])


def test_override_names_match_in_any_unicode_form(tmp_path):
    """A few names in the data are decomposed (a + combining accent): a name typed by hand must still match."""
    path = tmp_path / "overrides.json"
    path.write_text(json.dumps({"1": {"name": "Dro Fernández", "note": 80, "why": "test"}}), encoding="utf-8")
    assert load_overrides([player(name="Dro Ferna\u0301ndez")], path)["1"]["note"] == 80


def test_file_is_what_the_pipeline_builds(catalog):
    built, _ = build(DATA)
    keep = ("id", "short", "pos", "note", "rarity", "stats", "facts")
    assert [{k: c[k] for k in keep} for c in built["cards"]] == [{k: c[k] for k in keep} for c in catalog["cards"]]


def test_score_mixes_the_record_and_the_current_level():
    players = [
        player(pid="1", wage=20e6, wage_cur="€", honours=[hon("UEFA Champions League", "2024-2025")] * 3),
        player(pid="2", wage=20e6, wage_cur="£", born="2004-01-01"),
        player(pid="3", wage=1e5, wage_cur="€", born="1988-05-01", club="2",
               honours=[hon("French Ligue 1", "2012-2013"), hon("UEFA Champions League", "2015-2016")]),
        player(pid="4", club="2"),
    ]
    rows = rating.score(players)
    assert [r["pid"] for r in rows] == ["1", "2", "3", "4"]  # order kept, rows enriched
    assert max(r["L"] for r in rows) == 1.0 and rows[3]["L"] == 0.0
    for r in rows:
        age = 2026 - int(r["born"][:4])
        want = 0.7 * max(r["L"], r["C"]) + 0.3 * min(r["L"], r["C"]) - 0.004 * max(0, age - 35)
        assert r["score"] == pytest.approx(want)
    assert rows[1]["eur"] == pytest.approx(20e6 * rating.GBP_EUR)  # pounds are converted before wages are compared
    assert rows[0]["score"] > rows[1]["score"] > rows[3]["score"]


def test_a_missing_wage_is_missing_data_not_a_zero():
    """Ruling R19: C is the mean of the parts that are known. A player with no wage on file but the same strong recent
    record as his teammates ranks among them, not in the bottom percentiles."""
    record = [hon("English Premier League", "2025-2026"), hon("English FA Cup", "2024-2025")]
    squad = [player(pid=str(k), wage=1e6 * k, wage_cur="€", honours=record) for k in range(1, 21)]
    rows = rating.score(squad + [player(pid="0", honours=record)])
    no_wage = rows[-1]
    assert no_wage["C"] == pytest.approx((0.15 * 0.5 + 0.40 * 0.5) / 0.55)  # club and record, re-weighted
    order = [r["pid"] for r in sorted(rows, key=lambda r: -r["score"])]
    assert order.index("16") < order.index("0") < order.index("5")  # below the best paid, above the low earners


def test_hand_set_notes_take_their_place():
    players = [player(pid=str(i), wage=1e4 * (1000 - i), wage_cur="€") for i in range(1000)]
    rows = rating.rank(players, {"800": {"note": 88, "pos": "BU"}, "3": {"note": 70}})
    notes = {r["pid"]: r["note"] for r in rows}
    assert notes["800"] == 88 and notes["3"] == 70
    assert next(r for r in rows if r["pid"] == "800")["pos"] == "BU"
    others = [int(r["pid"]) for r in rows if r["pid"] not in ("800", "3")]
    assert others == sorted(others)  # the other players keep their order
    assert all(r["rarity"] == rarity(r["note"]) for r in rows)
    # a hand-set note takes the first free rank of that note: the whole band is available, not half of it
    band = sum(1 for r in rows if r["note"] == 88)
    fixed = {str(900 + k): {"note": 88} for k in range(band)}
    notes = {r["pid"]: r["note"] for r in rating.rank(players, fixed)}
    assert all(notes[pid] == 88 for pid in fixed)


def test_stats_follow_the_position():
    def best(pos):
        s = rating.stats(78, rating.profile(pos, [], []))
        return "ATT CRE DEF".split()[s.index(max(s))]
    assert [best(p) for p in ("G", "DC", "DD", "MDC", "MC", "MOC", "AG", "BU")] == [
        "DEF", "DEF", "DEF", "DEF", "CRE", "CRE", "ATT", "ATT"]
    top = rating.stats(97, rating.profile("BU", [], []))
    assert top[0] == 99 and top[0] > top[1] > top[2]  # the best card keeps its style under the 99 cap
    assert min(rating.stats(52, rating.profile("G", [], []))) >= 30


def test_stats_are_shaped_by_the_position():
    """Ruling R18: the main stat of the position is note + 2 and the others fall with the profile, so a striker does
    not defend like a centre-back, nor a centre-back shoot like a striker."""
    def at(pos, note):
        return rating.stats(note, rating.profile(pos, [], []))
    assert at("BU", 96) == [98, 78, 55]  # Haaland
    assert at("DC", 93) == [53, 66, 95]  # Van Dijk
    assert at("MC", 92) == [73, 94, 75]  # Pedri
    assert at("G", 94) == [44, 60, 96]  # Courtois
    for note in (60, 75, 90):
        striker, back, keeper = at("BU", note), at("DC", note), at("G", note)
        assert striker[2] <= striker[0] - 25 and back[0] <= back[2] - 25 and keeper[2] == max(keeper)


def test_honours_shift_the_profile():
    base = rating.profile("MOC", [], [])
    scorer = rating.profile("MOC", [hon("Spanish La Liga Trofeo Pichichi", "2024-2025")], [])
    playmaker = rating.profile("AD", [], [{"strMilestone": "English Premier League Playmaker Of The Season"}])
    stopper = rating.profile("MC", [hon("Italian Serie A Defender of the Year", "2024-2025")], [])
    assert scorer[0] > base[0] and scorer[1:] == base[1:]
    assert playmaker[1] > rating.profile("AD", [], [])[1]
    assert stopper[2] > rating.profile("MC", [], [])[2]
    # the main stat is already the top of the card: an award of that kind leaves it there
    assert rating.profile("G", [hon("Yashin Trophy", "2025")], []) == rating.profile("G", [], [])
    assert rating.stats(90, scorer)[0] > rating.stats(90, base)[0] and max(rating.stats(90, scorer)) == 92


def test_facts_of_a_star():
    p = player(wage=34.4e6, wage_cur="€", honours=[
        hon("FIFA World Cup", "2018"), hon("UEFA Champions League", "2023-2024"),
        hon("UEFA Champions League", "2024-2025"), hon("UEFA Super Cup", "2024"),
        hon("French Ligue 1", "2017-2018"), hon("French Ligue 1", "2018-2019"), hon("French Ligue 1", "2021-2022")])
    assert card_facts.facts(p) == ["Champion du monde 2018", "2× Ligue des champions", "3× champion de France"]


def test_facts_use_the_year_the_season_ends():
    p = player(honours=[hon("UEFA Champions League", "2024-2025"), hon("Spanish La Liga Trofeo Pichichi", "2025-2026")])
    assert card_facts.facts(p)[:2] == ["Ligue des champions 2025", "Meilleur buteur de Liga 2026"]


def test_facts_of_a_squad_player():
    p = player(wage=4_680_000, wage_cur="£", height=185.0, nation="Wales", intl="Wales",
               honours=[hon("English FA Cup", "2022-2023"), hon("English FA Community Shield", "2023")],
               milestones=[{"strMilestone": "English Premier League Player Of The Match"}] * 2)
    assert card_facts.facts(p) == ["2× homme du match", "FA Cup 2023", "International gallois"]
    q = player(wage=4_680_000, wage_cur="£", height=185.0, nation="Wales")
    assert card_facts.facts(q) == ["Salaire 4,7 M£/an", "1,85 m"]


def test_facts_of_an_unknown_youngster():
    assert card_facts.facts(player(wage=280_000, wage_cur="€", height=181.0, intl="France U20")) == [
        "International U20", "Salaire 280\u00a0000 €/an"]
    assert card_facts.facts(player(height=194.0)) == ["1,94 m", "Né en 1998"]
    assert card_facts.facts(player()) == ["Né en 1998"]


def test_every_honour_on_file_reads_in_french():
    from omni.foot import extract
    names = {h.get("strHonour", "") for p in extract(DATA) for h in p["honours"]}
    assert not [n for n in names if card_facts.honour_label(n) is None]
