import json, os, sys, unicodedata
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from omni import card_facts, rating
from omni.foot import build, card_facts_of, load_overrides, note_curve, rarity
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
    assert sum(len(c["facts"]) < 2 for c in cards) <= 0.01 * len(cards)  # R4: one fact only when the profile is empty


def test_catalog_contract(catalog):
    assert set(catalog) == {"version", "cards", "clubs", "leagues", "nations", "backdrops"}
    assert len(catalog["backdrops"]) == 12 and isinstance(catalog["version"], str)
    keys = {"id", "pid", "sport", "name", "short", "pos", "note", "rarity", "stats", "nation", "club", "league", "born",
            "facts", "img", "imgHi"}
    cards = catalog["cards"]
    assert len({c["id"] for c in cards}) == len(cards)
    for c in cards:
        assert set(c) == keys and c["sport"] == "foot" and c["pos"] in CODES
        assert c["rarity"] == rarity(c["note"]) and 52 <= c["note"] <= 97
        assert c["img"] == f"img/cards/{c['pid']}.webp"
        assert c["imgHi"] == (f"img/cards-hd/{c['pid']}.avif" if c["rarity"] >= 2 else None)
        assert c["club"] in catalog["clubs"] and c["league"] in catalog["leagues"] and c["nation"] in catalog["nations"]
        assert all(isinstance(f, str) and f and f[0] == f[0].upper() and "$" not in f for f in c["facts"])
    assert {k: v["short"] for k, v in catalog["leagues"].items()} == {
        "4328": "Premier League", "4335": "Liga", "4332": "Serie A", "4331": "Bundesliga", "4334": "Ligue 1"}
    for k, club in catalog["clubs"].items():
        assert set(club) == {"id", "name", "short", "league", "stadium", "badge"} and club["id"] == k
        assert club["badge"] == f"img/clubs/{k}.webp"
        shorts = [c["short"] for c in cards if c["club"] == k]
        assert shorts and len(shorts) == len(set(shorts))  # overrides keep the short names unique in a club
    assert all(set(lg) == {"id", "name", "short", "logo"} and lg["logo"] == f"img/leagues/{k}.webp"
               for k, lg in catalog["leagues"].items())
    assert catalog["nations"]["fr"] == "France"


def test_overrides_are_applied(catalog):
    with open(OVERRIDES, encoding="utf-8") as f:
        overrides = json.load(f)
    cards = {c["pid"]: c for c in catalog["cards"]}
    assert overrides
    for pid, o in overrides.items():
        c = cards[pid]
        assert set(o) <= {"name", "note", "pos", "short", "drop_facts", "why"} and o["why"]
        assert nfc(o["name"]) == nfc(c["name"])
        assert c["note"] == o.get("note", c["note"]) and c["pos"] == o.get("pos", c["pos"])
        assert c["short"] == o.get("short", c["short"])
        assert not [f for f in c["facts"] if any(card_facts.same_fact(f, d) for d in o.get("drop_facts", []))]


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


def test_no_wage_and_no_record_is_the_bottom_wage():
    """Ruling R21 (amends R19): leaving a missing wage out needs a record on file. With neither a wage nor a record,
    the wage counts as the bottom percentile, so an academy player does not rise on the strength of his club."""
    squad = [player(pid=str(k), wage=1e6 * k, wage_cur="€") for k in range(1, 21)]
    old_title = player(pid="r", honours=[hon("French Ligue 2", "2014-2015")])
    rows = {r["pid"]: r for r in rating.score(squad + [player(pid="0"), old_title])}
    assert rows["0"]["C"] == pytest.approx(0.45 * 0 + 0.15 * 0.5 + 0.40 * 0.5)  # club and record at mid-table
    assert rows["r"]["C"] == pytest.approx((0.15 * 0.5 + 0.40 * 0.5) / 0.55)  # a record on file: R19 still applies
    assert rows["0"]["score"] <= min(rows[str(k)]["score"] for k in range(1, 21))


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
    assert card_facts.facts(p) == ["FA Cup 2023", "International gallois", "Salaire 4,7 M£/an"]
    q = player(wage=4_680_000, wage_cur="£", height=185.0, nation="Wales")
    assert card_facts.facts(q) == ["Salaire 4,7 M£/an", "1,85 m"]


def test_facts_of_an_unknown_youngster():
    assert card_facts.facts(player(wage=280_000, wage_cur="€", height=181.0, intl="France U20")) == [
        "International U20", "1,81 m"]
    assert card_facts.facts(player(wage=280_000, wage_cur="€", intl="France U20")) == [
        "International U20", "Salaire 280\u00a0000 €/an"]
    assert card_facts.facts(player(height=194.0)) == ["1,94 m", "Né en 1998"]
    assert card_facts.facts(player()) == ["Né en 1998"]


def test_facts_fall_back_on_the_arrival_and_the_birthplace():
    """Ruling R4: a little-known player's card tells his arrival at the club, his birthplace and his height before a
    player-of-the-match award (no competition named) and his wage, which many cards shared as a default of the data."""
    teams = [{"idFormerTeam": "9", "strMoveType": "Permanent", "strJoined": "2019", "strDeparted": "2023"},
             {"idFormerTeam": "1", "strMoveType": "Permanent", "strJoined": "2023", "strDeparted": ""}]
    match = [{"strMilestone": "French Ligue 1 Player Of The Match"}]
    p = player(wage=730_000, wage_cur="€", height=181.0, birthplace="Lyon, France", teams=teams, milestones=match)
    assert card_facts.facts(p) == ["Au club depuis 2023", "Né à Lyon"]
    londoner = player(birthplace="London, England", milestones=match)
    assert card_facts.facts(londoner) == ["Né à Londres", "Homme du match"]
    assert card_facts.facts(player(wage=730_000, wage_cur="€", height=181.0, birthplace="Lyon, France",
                                   milestones=match)) == ["Né à Lyon", "1,81 m"]
    assert card_facts.facts(player(wage=730_000, wage_cur="€", milestones=match)) == [
        "Homme du match", "Salaire 730\u00a0000 €/an"]
    academy = [{"idFormerTeam": "1", "strMoveType": "Youth", "strJoined": "2015", "strDeparted": ""},
               {"idFormerTeam": "1", "strMoveType": "Permanent", "strJoined": "2025", "strDeparted": ""}]
    assert card_facts.facts(player(teams=academy)) == ["Formé au club", "Né en 1998"]
    signed = [{"idFormerTeam": "1", "strMoveType": "Loan", "strJoined": "2023", "strDeparted": "2024"},
              {"idFormerTeam": "1", "strMoveType": "Permanent", "strJoined": "2024", "strDeparted": ""}]
    assert card_facts.facts(player(teams=signed))[0] == "Au club depuis 2023"  # from the loan that led to the deal
    left = [{"idFormerTeam": "1", "strMoveType": "Loan", "strJoined": "2019", "strDeparted": "2020"}]
    assert card_facts.facts(player(teams=left)) == ["Né en 1998"]  # a stint that ended says nothing of today


def test_birthplaces_read_in_french():
    def born_in(place):
        return card_facts.facts(player(birthplace=place))[0]
    assert born_in("München, Germany") == "Né à Munich" and born_in("Roma, Italy") == "Né à Rome"
    assert born_in("Valencia, Spain") == "Né à Valence" and born_in("Valencia, Venezuela") == "Né à Valencia"
    assert born_in("Le Havre, France") == "Né au Havre" and born_in("Les Abymes, Guadeloupe") == "Né aux Abymes"
    assert born_in("Boecillo (Valladolid), Spain") == "Né à Boecillo"
    for place in ("Senegal", "Northern Ireland", "Kanagawa, Japan", ", Spain", None):  # a country, a region, nothing
        assert born_in(place) == "Né en 1998"


def test_overrides_drop_a_fact_the_data_gets_wrong(tmp_path):
    p = player(honours=[hon("Croatian Prva Liga", "2017-2018"), hon("English FA Cup", "2024-2025")],
               birthplace="Itanhaém, Brazil")
    path = tmp_path / "overrides.json"
    entry = {"name": "Jean Test", "drop_facts": ["Champion de Croatie 2018"], "why": "test"}
    path.write_text(json.dumps({"1": entry}), encoding="utf-8")
    overrides = load_overrides([p], path)
    assert card_facts_of(p, overrides) == ["FA Cup 2025", "Né à Itanhaém"]  # the next fact in line takes its place
    with pytest.raises(SystemExit):  # a dropped fact the card does not have is a typo, not a silent no-op
        card_facts_of(player(), overrides)
    # a wage is typed with a plain space, the card prints a no-break space
    assert card_facts.facts(player(wage=46_000, wage_cur="€"), ["salaire 46 000 €/an"]) == ["Né en 1998"]
    path.write_text(json.dumps({"1": {**entry, "drop_facts": "Champion de Croatie 2018"}}), encoding="utf-8")
    with pytest.raises(SystemExit):
        load_overrides([p], path)


def test_every_honour_on_file_reads_in_french():
    from omni.foot import extract
    names = {h.get("strHonour", "") for p in extract(DATA) for h in p["honours"]}
    assert not [n for n in names if card_facts.honour_label(n) is None]
