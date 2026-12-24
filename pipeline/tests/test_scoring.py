import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from scoring import scale, assign_rarity, assign_cost, effective, finalize


def test_percentile_scale():
    out = scale([1, 2, 3, 4, 5])
    assert out[0] == 30 and out[-1] == 99
    assert out == sorted(out)


def test_rarity_split():
    r = assign_rarity(list(range(1000)))
    counts = [r.count(k) for k in range(5)]
    for got, want in zip(counts, [550, 250, 120, 60, 20]):
        assert abs(got - want) <= 1
    assert r[999] == 4 and r[0] == 0


def test_cost_rules():
    cards = [{"stats": [40 + i % 50] * 4, "rarity": i % 5} for i in range(200)]
    assign_cost(cards)
    for c in cards:
        assert 1 <= c["cost"] <= 5
        if c["rarity"] == 4:
            assert c["cost"] == 5
        if c["rarity"] == 3:
            assert c["cost"] >= 4


def test_bonus_matches_game():
    assert effective([50, 60, 70, 40], 1) == [50, 60, 73, 40]
    assert effective([50, 60, 97, 40], 2) == [55, 65, 99, 45]
    assert effective([50, 60, 70, 40], 0) == [50, 60, 70, 40]


def test_drop_without_image():
    c = [{"pid": "a"}, {"pid": "x"}]
    assert finalize(c, lambda c: c["pid"] != "x") == [{"pid": "a"}]
