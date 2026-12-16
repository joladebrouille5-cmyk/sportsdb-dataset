import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ratings import NOTE_CURVE, cost_of, curve, honour_rule, honour_facts, milestone_facts, parse_fight, rarity_by_rank

RANGES = [(45, 65), (60, 75), (72, 85), (83, 92), (90, 97)]  # DESIGN-V2: note range of each rarity


def test_note_curve_monotone_and_inside_rarity_ranges():
    n = 1000
    rar = rarity_by_rank(n)
    notes = [round(curve(1 - rank / (n - 1))) for rank in range(n)]
    assert notes == sorted(notes, reverse=True)
    assert notes[0] == NOTE_CURVE[-1][1] and notes[-1] == NOTE_CURVE[0][1]
    for note, r in zip(notes, rar):
        lo, hi = RANGES[r]
        assert lo <= note <= hi, (note, r)


def test_rarity_shares_and_cost():
    r = rarity_by_rank(1000)
    assert [r.count(k) for k in range(5)] == [550, 250, 120, 60, 20]
    assert r[0] == 4 and r[-1] == 0
    assert [cost_of(x) for x in (45, 54, 55, 64, 65, 74, 75, 83, 84, 91, 92, 97)] == [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]


def test_honours_weigh_individual_awards_above_team_cups():
    assert honour_rule("foot", "FIFA Ballon d Or")[0] > honour_rule("foot", "UEFA Champions League")[0] > honour_rule("foot", "English FA Cup")[0]
    assert honour_rule("basket", "NBA MVP")[0] > honour_rule("basket", "NBA All Star")[0]
    rows = [(15, "Ballon d'Or", "FIFA Ballon d Or", 2019), (15, "Ballon d'Or", "FIFA Ballon d Or", 2021), (5, "Ligue des champions", "UEFA Champions League", 2015)]
    assert honour_facts(rows) == ["2× Ballon d'Or", "Ligue des champions 2015"]


def test_fight_lines_and_exploits():
    a, b, meth, rnd, title = parse_fight("Light Heavyweight\tAlex Pereira (c)\tdef.\tJamahal Hill\tKO (punches)\t1\t3:14\t")
    assert (a, b, meth[:2], rnd, title) == ("alexpereira", "jamahalhill", "ko", 1, True)
    assert parse_fight("Bantamweight \tSong Yadong \tdef. \tUmar Nurmagomedov \tKO (punch) \t2 \t1:48 \t")[:2] == ("songyadong", "umarnurmagomedov")
    assert parse_fight("Main card") is None
    assert milestone_facts(["UEFA Champions League Player Of The Match"] * 3 + ["LaLiga Hat-Trick"]) == ["3× homme du match", "1 triplé"]
