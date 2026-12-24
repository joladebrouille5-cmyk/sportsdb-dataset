"""What is printed on the packs: flat artwork, drawn large in the units of pouch.py and brought down to the picture."""
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from pouch import CRIMP, CUT, H, MARGIN, W, Grid, noise

FONT = "node_modules/@fontsource/big-shoulders-display/files/big-shoulders-display-latin-900-normal.woff2"
CAP = 0.8
"""Height of a capital, in ems."""

# The tokens of src/ui/styles/tokens.css.
INK, IVORY, FOOT = "#06120f", "#f4efe4", "#2e9e67"
SILVER, OBSIDIAN, LEAF = "#bfc9cd", "#0b1013", "#dba43a"
HOUSE = "#0b4f30"
"""The green of the game's own crest (Boot.tsx)."""


def rgb(hex_colour: str) -> np.ndarray:
    return np.array([int(hex_colour[i : i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def linear(c):
    return np.asarray(c, np.float32) ** 2.2


class Sheet:
    """A one-ink layer, white on black, in units; antialiased when it is brought down to the picture's size."""

    OVER = 2

    def __init__(self, g: Grid):
        self.g = g
        self.k = g.scale * self.OVER
        self.img = Image.new("L", (g.shape[1] * self.OVER, g.shape[0] * self.OVER), 0)
        self.d = ImageDraw.Draw(self.img)

    def p(self, x, y):
        return ((x + MARGIN) * self.k, (y + MARGIN) * self.k)

    def poly(self, points, value=255):
        self.d.polygon([self.p(*q) for q in points], fill=value)
        return self

    def rect(self, x0, y0, x1, y1, value=255):
        self.d.rectangle([self.p(x0, y0), self.p(x1, y1)], fill=value)
        return self

    def line(self, points, width, value=255):
        self.d.line([self.p(*q) for q in points], fill=value, width=max(1, round(width * self.k)), joint="curve")
        return self

    def arc(self, x, y, r, width, start=0, end=360, value=255):
        half = width / 2
        self.d.arc([self.p(x - r - half, y - r - half), self.p(x + r + half, y + r + half)], start, end, fill=value,
                   width=max(1, round(width * self.k)))
        return self

    def disc(self, x, y, r, value=255):
        self.d.ellipse([self.p(x - r, y - r), self.p(x + r, y + r)], fill=value)
        return self

    def text(self, words, x, y, cap, anchor="ms", value=255, track=0.0):
        """Capitals `cap` units high on the baseline `y`; `track` adds space between the letters, in units."""
        font = ImageFont.truetype(FONT, round(cap / CAP * self.k))
        if not track:
            self.d.text(self.p(x, y), words, font=font, fill=value, anchor=anchor)
            return self
        widths = [font.getlength(c) / self.k for c in words]
        at = x - (sum(widths) + track * (len(words) - 1)) / 2
        for c, w in zip(words, widths):
            self.d.text(self.p(at, y), c, font=font, fill=value, anchor="ls")
            at += w + track
        return self

    def done(self) -> np.ndarray:
        rows, cols = self.g.shape
        return np.asarray(self.img.resize((cols, rows), Image.LANCZOS), np.float32) / 255


def text_cap(words: str, width: float) -> float:
    """The height of capitals that makes `words` span `width`."""
    font = ImageFont.truetype(FONT, 1000)
    return width / (font.getlength(words) / 1000) * CAP


def bezier(p0, p1, p2, p3, n=24):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2, p3 = map(np.asarray, (p0, p1, p2, p3))
    return list(map(tuple, (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t**2 * p2 + t**3 * p3))


def shield(cx, cy, size, inset=0.0):
    """The « ecu » of CrestView.tsx, on its 100 × 100 field, `inset` towards its middle."""
    pts = [(7, 4), (93, 4), (93, 45), *bezier((93, 45), (93, 71), (75, 87), (50, 97)),
           *bezier((50, 97), (25, 87), (7, 71), (7, 45))]
    k = size / 100
    shrink = 1 - inset / 43
    return [(cx + (x - 50) * shrink * k, cy + ((y - 48) * shrink) * k) for x, y in pts]


def crest(s: Sheet, cx, cy, size):
    """The game's crest in one ink: rim, chief with its letters, and the band across the field."""
    s.poly(shield(cx, cy, size)).poly(shield(cx, cy, size, 3.6), 0).poly(shield(cx, cy, size, 6.6)).poly(
        shield(cx, cy, size, 8.6), 0)
    k = size / 100
    # The field under the chief carries the diagonal; both are cut to the inner line.
    cut = Sheet(s.g).poly(shield(cx, cy, size, 8.6))
    field = Sheet(s.g)
    field.rect(cx - 50 * k, cy - 8 * k, cx + 50 * k, cy - 5.4 * k)
    field.line([(cx - 48 * k, cy - 22 * k + 0 * k), (cx + 42 * k, cy + 52 * k)], 23 * k)
    field.rect(cx - 50 * k, cy - 50 * k, cx + 50 * k, cy - 8 * k, 0)
    field.text("FCO", cx, cy - 12.5 * k, 23 * k)
    both = Image.fromarray(np.minimum(np.asarray(cut.img), np.asarray(field.img)))
    s.img.paste(255, (0, 0), both)
    s.d = ImageDraw.Draw(s.img)
    return s


def floodlights(s: Sheet, x, y, side, size=1.0, value=255):
    """A pylon's head: three rows of lamps on a leaning frame."""
    for row in range(3):
        for col in range(4):
            s.disc(x + side * (col * 3.1 + row * 0.7) * size, y + row * 3.1 * size, 1.08 * size, value)
    return s


@dataclass
class Print:
    """The flat colour of each pixel, how much of it is bare metal, and what is raised."""

    colour: np.ndarray
    metal: np.ndarray
    raised: np.ndarray
    gloss: float = 1.0


def lay(base, layer, ink):
    """Prints `ink` (a colour, or a picture) through `layer`."""
    a = layer[..., None]
    return base * (1 - a) + linear(ink) * a


def small_print(g: Grid, cards: int) -> Sheet:
    """At the foot of every pack: how many cards it holds, between two rules."""
    s = Sheet(g)
    s.text(f"{cards} CARTES", 50, H - CRIMP - 5.4, 4.6, track=0.5)
    s.rect(9, H - CRIMP - 7.6, 33, H - CRIMP - 7.1).rect(67, H - CRIMP - 7.6, 91, H - CRIMP - 7.1)
    return s


def cut_mark(g: Grid) -> np.ndarray:
    """Where to open it, as on any pouch: a pair of scissors and a dotted line, from one notch to the other."""
    s = Sheet(g)
    for up in (-1, 1):
        s.arc(6.4, CUT + up * 1.65, 1.15, 0.62)
        s.line([(7.4, CUT + up * 1.15), (13.4, CUT - up * 1.25)], 0.72)
    for i in range(20):
        s.rect(16 + i * 4.05, CUT - 0.3, 18.3 + i * 4.05, CUT + 0.3)
    return s.done()


def jour(g: Grid, rng) -> Print:
    """Ivory paper foil: the sun rises on the halfway line, and the sun is the centre circle."""
    base = np.broadcast_to(linear(rgb(IVORY)) * 1.12, (*g.shape, 3)).copy()
    green, ink = Sheet(g), Sheet(g)
    cx, cy, r = 50, 76, 25
    # Rays cut on the bias of the sun, wider as they go.
    for i in range(13):
        a = np.pi + (i + 0.5) / 13 * np.pi
        green.poly([(cx + d * np.cos(a + turn), cy + d * np.sin(a + turn))
                    for d, turn in ((r + 5, -0.052), (130, -0.052), (130, 0.052), (r + 5, 0.052))])
    green.disc(cx, cy, r)
    green.rect(-5, cy, 105, 200, 0)
    ink.rect(-5, cy, 105, cy + 1.1)
    cap = text_cap("JOUR", 66)
    ink.text("PACK DU", 50, 93.4, 9.4, track=2.05)
    ink.text("JOUR", 50, 97 + cap, cap)
    mark = crest(Sheet(g), 50, 64.5, 19).done()
    foot = small_print(g, 3).done()
    green_l, ink_l = green.done(), np.maximum.reduce([ink.done(), foot, cut_mark(g)])
    base = lay(base, green_l, rgb(FOOT))
    base = lay(base, mark, rgb(IVORY))
    base = lay(base, ink_l, rgb(INK))
    return Print(base, 0.22 + 0.3 * green_l, 0.35 * ink_l + 0.3 * mark, 0.75)


def classique(g: Grid, rng) -> Print:
    """Bare silver foil: the pack is a whole pitch seen from above, the crest on its centre spot."""
    base = np.broadcast_to(linear(rgb(SILVER)) * 0.95, (*g.shape, 3)).copy()
    lines, band, name = Sheet(g), Sheet(g), Sheet(g)
    top, bottom, cy = CUT + 4, H - CRIMP - 5, 66
    w = 0.95
    lines.line([(8, top), (92, top), (92, bottom), (8, bottom), (8, top)], w)
    lines.line([(8, cy), (92, cy)], w).arc(50, cy, 24, w)
    lines.line([(26, top), (26, top + 17), (74, top + 17), (74, top)], w)
    lines.line([(38, top), (38, top + 6), (62, top + 6), (62, top)], w)
    lines.arc(50, top + 11.5, 9.5, w, 35, 145).disc(50, top + 11.5, 0.9)
    for x, a in ((8, 0), (92, 90)):
        lines.arc(x, top, 3.4, w, a, a + 90)
    # The name on a broadcast band, cut on the bias.
    cap = text_cap("CLASSIQUE", 76)
    y0, y1 = 101, 101 + cap + 8.6
    band.poly([(-5, y0 + 3), (105, y0 - 3), (105, y1 - 3), (-5, y1 + 3)])
    name.text("CLASSIQUE", 50, y1 - 4.6, cap)
    lines_l = lines.done()
    band_l, name_l = band.done(), name.done()
    lines_l = lines_l * (1 - band_l)
    hole = Sheet(g).poly(shield(50, cy, 33)).done()
    mark = crest(Sheet(g), 50, cy, 31).done()
    lines_l = lines_l * (1 - hole)
    foot = np.maximum(small_print(g, 5).done(), cut_mark(g))
    base = lay(base, np.maximum(lines_l, foot) * 0.94, rgb(HOUSE))
    base = lay(base, mark, rgb(HOUSE))
    base = lay(base, band_l, rgb(HOUSE))
    base = lay(base, name_l, rgb(IVORY))
    metal = 0.96 - 0.5 * np.maximum.reduce([lines_l, mark, foot]) - 0.52 * band_l
    return Print(base, metal, 0.4 * name_l + 0.35 * mark + 0.2 * lines_l, 1.0)


def sport(g: Grid, rng, word="FOOT", colour=FOOT) -> Print:
    """Foil of the sport's colour: its mown ground under two banks of floodlights, its name as large as it goes."""
    x, y = np.broadcast_to(g.x, g.shape), np.broadcast_to(g.y, g.shape)
    # Stripes laid out towards the goal, as the mower leaves them.
    far = 40.0
    depth = np.clip(y - 34, 0.1, None)
    stripes = np.sin((x - 50) / (depth + far) * 21)
    ground = (0.86 + 0.2 * np.tanh(stripes * 7))[..., None]
    base = linear(rgb(colour)) * ground
    chalk, light, name = Sheet(g), Sheet(g), Sheet(g)
    # The penalty area as the striker sees it.
    chalk.line([(-6, 55), (106, 55)], 1.0)
    chalk.line([(17, 55), (4.5, 81), (95.5, 81), (83, 55)], 1.3)
    chalk.line([(33, 55), (29.5, 63), (70.5, 63), (67, 55)], 1.05)
    chalk.line([(38.5, 55), (38.5, 41.5), (61.5, 41.5), (61.5, 55)], 1.25)
    for i in range(1, 6):
        chalk.line([(38.5 + i * 3.83, 41.5), (38.5 + i * 3.83, 55)], 0.28, 150)
    for i in range(1, 4):
        chalk.line([(38.5, 41.5 + i * 3.4), (61.5, 41.5 + i * 3.4)], 0.28, 150)
    chalk.disc(50, 71, 1.0)
    floodlights(light, 9, 19.5, 1)
    floodlights(light, 91, 19.5, -1)
    beams = np.zeros(g.shape, np.float32)
    for sx, tx in ((14, 46), (86, 54)):
        ang = np.arctan2(x - sx, np.clip(y - 20, 0.5, None)) - np.arctan2(tx - sx, 62)
        beams += np.exp(-((ang / 0.2) ** 2)) * np.exp(-np.clip(y - 20, 0, None) / 46) * (y > 20)
    cap = min(37, text_cap(word, 83))
    name.text(word, 50, 87 + cap, cap)
    chalk_l, light_l, name_l = chalk.done(), light.done(), name.done()
    foot = np.maximum(small_print(g, 6).done(), cut_mark(g))
    mark = crest(Sheet(g), 50, 29, 19).done()
    base = base * (0.62 + 0.55 * np.clip((y - 20) / 60, 0, 1))[..., None] + beams[..., None] * linear(rgb(IVORY)) * 0.28
    base = lay(base, chalk_l * 0.9, rgb(IVORY))
    base = lay(base, np.maximum.reduce([light_l, name_l, foot, mark]), rgb(IVORY))
    printed = np.maximum.reduce([name_l, foot, mark, light_l])
    return Print(base, 0.8 - 0.5 * printed - 0.2 * chalk_l, 0.45 * name_l + 0.3 * mark + 0.2 * light_l, 1.0)


def rainbow(t):
    """The colours of the club's sports sliding into each other, as on the Élite card."""
    stops = [linear(rgb(c)) for c in (FOOT, "#1c6f86", "#3d4fb0", "#9358e0", "#8a2f6a", "#3d4fb0", FOOT)]
    t = (t % 1) * (len(stops) - 1)
    i = np.clip(t.astype(int), 0, len(stops) - 2)
    f = (t - i)[..., None]
    s = np.stack(stops)
    return s[i] * (1 - f) + s[i + 1] * f


def torn_leaf(g: Grid, rng, edge, side):
    """Gold leaf laid by hand along a weld: its inner side is torn."""
    x, y = np.broadcast_to(g.x, g.shape), np.broadcast_to(g.y, g.shape)
    rag = 2.6 * noise(rng, g.shape, (1, 9), 4) + 0.5 * noise(rng, g.shape, (40, 60), 2)
    return np.clip(((edge - y) * side + rag) * 3 + 0.5, 0, 1)


def elite(g: Grid, rng) -> Print:
    """Black glass and gold leaf, the shells of the Élite card in its colours."""
    x, y = np.broadcast_to(g.x, g.shape), np.broadcast_to(g.y, g.shape)
    base = np.broadcast_to(linear(rgb(OBSIDIAN)) * 0.8, (*g.shape, 3)).copy()
    # Two shells struck from opposite corners, rippling away from their ridge.
    shells = np.zeros(g.shape, np.float32)
    hue = np.zeros(g.shape, np.float32)
    for cx, cy, r, turn in ((112, 14, 62, 0.0), (-14, 118, 50, 0.45)):
        d = np.hypot(x - cx, (y - cy) * 0.92) + 1.6 * np.sin(np.arctan2(y - cy, x - cx) * 7)
        inside = np.clip((r - d) * 4, 0, 1)
        ripple = (0.5 + 0.5 * np.sin(d * 1.75)) ** 1.6
        fade = np.clip(1 - (r - d) / (r * 0.8), 0, 1) ** 1.7
        shells = np.maximum(shells, inside * ripple * fade)
        hue = np.where(inside > 0, d / 44 + np.arctan2(y - cy, x - cx) * 0.55 + turn, hue)
    base += rainbow(hue) * (shells * 1.5)[..., None]
    leaf = Sheet(g)
    leaf.arc(50, 53, 24.5, 0.8).line([(-5, 53), (105, 53)], 0.8)
    hole = Sheet(g).poly(shield(50, 53, 38)).done()
    leaf_l = leaf.done() * (1 - hole)
    base = base * (1 - hole * 0.8)[..., None]
    mark = crest(Sheet(g), 50, 53, 35).done()
    cap = text_cap("ELITE", 76)
    name = Sheet(g).text("ÉLITE", 50, 91.5 + cap, cap).done()
    foot = np.maximum(small_print(g, 5).done(), cut_mark(g))
    bands = np.maximum(torn_leaf(g, rng, CRIMP + 1.4, 1), torn_leaf(g, rng, H - CRIMP - 1.8, -1))
    flecks = np.clip((noise(rng, g.shape, (42, 28), 2) - 1.28 + 0.5 * shells) * 9, 0, 1) * np.clip(shells * 3, 0, 1)
    gold = np.maximum.reduce([leaf_l, mark, name, foot, bands, flecks])
    # Beaten foil: its colour changes with every crease.
    beaten = 1 + 0.2 * noise(rng, g.shape, (46, 32), 3)
    base = base * (1 - gold[..., None]) + (linear(rgb(LEAF)) * 1.25 * beaten[..., None]) * gold[..., None]
    crinkle = 0.05 * noise(rng, g.shape, (60, 42), 2) * bands
    return Print(base, 0.5 + 0.48 * gold, 0.5 * name + 0.4 * mark + 0.2 * leaf_l + 0.12 * bands + crinkle, 1.25)


def bienvenue(g: Grid, rng) -> Print:
    """The green of the house and its crest, as large as the pack allows."""
    x, y = np.broadcast_to(g.x, g.shape), np.broadcast_to(g.y, g.shape)
    base = np.broadcast_to(linear(rgb(HOUSE)) * 1.25, (*g.shape, 3)).copy()
    pin = 0.5 + 0.5 * np.tanh(np.sin((x + y) * 0.72) * 5)
    base *= (0.86 + 0.2 * pin)[..., None]
    mark = crest(Sheet(g), 50, 55, 68)
    mark_l = mark.done()
    cap = text_cap("BIENVENUE", 80)
    ink = Sheet(g).text("BIENVENUE", 50, 97 + cap, cap).rect(10, 97 + cap + 3.4, 90, 97 + cap + 4.2).done()
    foot = np.maximum(small_print(g, 16).done(), cut_mark(g))
    printed = np.maximum.reduce([mark_l, ink, foot])
    base = lay(base, printed, rgb(IVORY))
    return Print(base, 0.72 - 0.45 * printed, 0.45 * mark_l + 0.4 * ink, 1.0)


PACKS = {"gratuit": jour, "classique": classique, "sport": sport, "elite": elite, "bienvenue": bienvenue}
