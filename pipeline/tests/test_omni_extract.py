import os, sys
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from omni.foot import extract
from omni.names import short_name
from omni.nations import NAME_FR, iso2
from omni.positions import foot_pos

DATA = os.path.join(os.path.dirname(__file__), "..", "..", "..", "sportsdb-dataset1", "data")


@pytest.fixture(scope="module")
def extracted():
    return extract(DATA, fetch_missing=False)  # profiles come from the cache: never the network


def test_positions():
    assert foot_pos("Goalkeeper") == "G" and foot_pos("Centre-Back") == "DC"
    assert foot_pos("Right-Back") == "DD" and foot_pos("Left-Back") == "DG"
    assert foot_pos("Defensive Midfield") == "MDC" and foot_pos("Attacking Midfield") == "MOC"
    assert foot_pos("Left Winger") == "AG" and foot_pos("Right Midfield") == "AD"
    assert foot_pos("Centre-Forward") == "BU" and foot_pos("Second Striker") == "BU"
    assert foot_pos(None) == "MC"


def test_short_names():
    assert short_name("Kylian Mbappé", set()) == "Mbappé"
    assert short_name("Virgil van Dijk", set()) == "Van Dijk"
    assert short_name("Kevin De Bruyne", set()) == "De Bruyne"
    assert short_name("Theo Hernández", {"Hernández"}) == "T. Hernández"
    assert short_name("Rodrygo", set()) == "Rodrygo"


def test_short_names_keep_the_particles_of_the_surname():
    assert short_name("Micky van de Ven", set()) == "Van de Ven"
    assert short_name("Marc-André ter Stegen", set()) == "Ter Stegen"
    assert short_name("Erik ten Hag", set()) == "Ten Hag"
    assert short_name("Eliesse Ben Seghir", set()) == "Ben Seghir"
    assert short_name("Abdelhamid Aït Boudlal", set()) == "Aït Boudlal"
    assert short_name("Giovani Lo Celso", set()) == "Lo Celso"
    # the first word is the given name, never a particle
    assert short_name("Ben White", set()) == "White" and short_name("El Bilal Toure", set()) == "Toure"


def test_nations():
    assert iso2("France") == "fr" and iso2("England") == "gb-eng"
    assert iso2("Ivory Coast") == iso2("Côte d'Ivoire") == "ci"
    assert iso2("DR Congo") == "cd" and iso2("Korea Republic") == "kr"
    assert iso2("N.Ireland") == iso2("Northern Ireland") == "gb-nir"
    assert NAME_FR["gb-eng"] == "Angleterre"


def test_extraction(extracted):
    assert 2300 <= len(extracted) <= 2603
    assert {p["league"] for p in extracted} == {"4328", "4335", "4332", "4331", "4334"}
    assert all(p["cutout_url"] and p["pos"] and p["club"] for p in extracted)
    assert sum(1 for p in extracted if p["nation"]) / len(extracted) > 0.97
    for club in {p["club"] for p in extracted}:  # no two identical short names in a club
        shorts = [p["short"] for p in extracted if p["club"] == club]
        assert len(shorts) == len(set(shorts))


def test_clubs_cover_every_player(extracted):
    from omni.foot import clubs
    cl = clubs(DATA)
    assert len(cl) == 96
    assert {p["club"] for p in extracted} <= set(cl)
    assert all(c["badge_url"] and c["name"] for c in cl.values())
