"""Short display names for mini-cards and match commentary."""

PARTICLES = {"van", "von", "de", "da", "di", "do", "dos", "das", "del", "della", "der", "den", "ten", "ter", "le", "la",
             "lo", "el", "al", "ben", "aït", "ait", "dal", "dall'", "mac", "mc"}
SUFFIXES = {"jr", "jr.", "junior", "júnior", "filho", "neto", "sr", "sr."}


def _surname(words):
    i = len(words) - 1
    if words[i].lower() in SUFFIXES and i > 0:
        i -= 1  # keep "Vinícius Júnior" together
    while i > 1 and words[i - 1].lower() in PARTICLES:  # the first word is the given name ("Ben White")
        i -= 1
    return " ".join(words[i:])


def short_name(full, taken):
    """Surname with its particles ("Van Dijk"); first initial added if `taken` already has it."""
    words = full.split()
    if len(words) < 2:
        return full.strip()
    sur = _surname(words)
    sur = sur[0].upper() + sur[1:]
    if sur not in taken:
        return sur
    first = words[0]
    cand = f"{first[0].upper()}. {sur}"
    return cand if cand not in taken else full.strip()
