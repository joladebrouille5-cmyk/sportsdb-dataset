"""TheSportsDB position -> one of the 10 FC Omnisport football codes."""
import re

CODES = ("G", "DD", "DC", "DG", "MDC", "MC", "MOC", "AD", "AG", "BU")

# Club staff and executives that appear in squad files with a cutout: not players.
NON_PLAYERS = {"manager", "assistant coach", "coach", "academy coach", "goalkeeping coach", "head coach",
               "assistant manager", "ceo", "owner", "chairman", "president", "director of football operations"}

# First match wins: specific positions before the generic ones.
_RULES = [
    (r"goalkeeper", "G"),
    (r"right[- ]?back|right[- ]?wing[- ]?back|full[- ]?back", "DD"),
    (r"left[- ]?back|left[- ]?wing[- ]?back", "DG"),
    (r"centre[- ]?back|center[- ]?back|sweeper|defender", "DC"),
    (r"defensive mid", "MDC"),
    (r"attacking mid", "MOC"),
    (r"left (mid|wing)", "AG"),
    (r"right (mid|wing)|winger", "AD"),
    (r"central mid|centre mid|midfielder", "MC"),
    (r"forward|striker|attacker", "BU"),
]
_COMPILED = [(re.compile(rx, re.I), code) for rx, code in _RULES]
unknown = set()  # raw positions that matched nothing (logged by foot.py)


def is_player(raw):
    return (raw or "").strip().lower() not in NON_PLAYERS


def foot_pos(raw):
    if not raw:
        return "MC"
    for rx, code in _COMPILED:
        if rx.search(raw):
            return code
    unknown.add(raw)
    return "MC"
