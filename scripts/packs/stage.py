"""The stage of the packs: the turf they stand on, the floodlight's beam, the light that comes through a pack's seams."""
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates

import pouch
from art import HOUSE, Sheet, crest, lay, linear, rgb, shield

# The grass and the chalk of src/ui/styles/tokens.css.
TURF_1, TURF_2, BLADE, IVORY = "#1f6d3a", "#2b8247", "#b7e08a", "#f4efe4"


def blades(shape, rng, count, length, colour, lean=0.35, wrap=False, rows=None):
    """Grass seen from low down, painted blade by blade from the far end to the near one.

    `length(y)` is a blade's height in pixels at row y, `colour(x, y, rng)` its colours; `wrap` makes the picture repeat
    sideways."""
    h, w = shape
    y = np.sort(rng.uniform(*(rows or (0, h * 1.04)), count))
    x = rng.uniform(0, w, count)
    tall = length(y) * rng.uniform(0.6, 1.25, count)
    tip = rng.normal(0, lean, count) * tall
    c = np.clip(colour(x, y, rng), 0, 1) ** (1 / 2.2) * 255
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for i in range(count):
        ink = (*(int(v) for v in c[i]), 255)
        half = max(0.5, tall[i] * 0.07)
        for off in ((-w, 0, w) if wrap else (0,)):
            a, b = x[i] + off, x[i] + off + tip[i]
            if max(a, b) < -20 or min(a, b) > w + 20:
                continue
            d.polygon([(a - half, y[i]), (a + half, y[i]), (b, y[i] - tall[i])], fill=ink)
    return np.asarray(img, np.float32) / 255


def halve(a):
    h, w = (n // 2 * 2 for n in a.shape[:2])
    a = a[:h, :w]
    return a.reshape(h // 2, 2, w // 2, 2, -1).mean(axis=(1, 3))


def grass_ink(rng, n, band, light):
    """Colours of blades: the two tones of the mower, some of them pale, all of them lit by `light`."""
    base = np.where(band[:, None] > 0, linear(rgb(TURF_2)), linear(rgb(TURF_1)))
    pale = rng.uniform(0, 1, (n, 1)) ** 3 * 0.34
    c = base * (1 - pale) + linear(rgb(BLADE)) * pale
    return c * rng.uniform(0.6, 1.25, (n, 1)) * light[:, None]


def soil(img, ground):
    """The dark of the ground between the blades, instead of a hole."""
    a = img[..., 3:]
    rgb_ = img[..., :3] * a + np.clip(ground, 0, 1) ** (1 / 2.2) * (1 - a)
    return np.dstack([rgb_, np.ones(img.shape[:2], np.float32)])


def floor():
    """The centre circle at night, seen from the pitch: one floodlight on the centre spot, the dark around it."""
    k = 1.5
    w, h = round(2480 * k), round(1120 * k)
    rng = np.random.default_rng(3)
    horizon, spot = -240.0 * k, 470.0 * k
    eye = spot - horizon

    def ground(x, y):
        """Metres on the pitch, from the centre spot: to the right, and away from the eye."""
        z = eye / np.maximum(y - horizon, 1) * 14.0
        return (x - w / 2) / (1180.0 * k) * z, z - 14.0

    def light(gx, gz):
        r = np.hypot(gx, gz * 0.82)
        return 0.05 + 1.35 / (1 + np.exp((r - 6.3) / 0.62)) * (1 - 0.45 * np.clip(r / 6.5, 0, 1) ** 2) + 0.2 * np.exp(-((r / 11) ** 2))

    def colour(x, y, r):
        gx, gz = ground(x, y)
        band = np.sin(gz * np.pi / 4.2 + 0.7)
        c = grass_ink(r, len(x), band, light(gx, gz) * 0.72)
        d = np.hypot(gx, gz)
        chalk = (np.abs(d - 5.4) < 0.13) | (np.abs(gz) < 0.12) | (d < 0.3)
        chalk &= r.uniform(0, 1, len(x)) < 0.86
        white = linear(rgb(IVORY)) * (light(gx, gz) * r.uniform(0.38, 0.72, len(x)))[:, None]
        return np.where(chalk[:, None], white, c)

    size = lambda y: 3.5 + 25.0 * np.clip((y - horizon) / (h - horizon), 0, 1) ** 1.6  # noqa: E731
    img = blades((h, w), rng, 420_000, size, colour, 0.4)
    py, px = np.mgrid[0:h, 0:w].astype(np.float32)
    out = halve(soil(img, linear(rgb(TURF_1)) * (light(*ground(px, py)) * 0.42)[..., None]))
    rows, cols = out.shape[:2]
    y = np.linspace(0, 1, rows)[:, None]
    x = np.linspace(-1, 1, cols)[None, :]
    alpha = pouch.smooth(0.0, 0.3, y) * pouch.smooth(1.0, 0.78, np.abs(x)) * pouch.smooth(1.0, 0.82, y)
    return out[..., :3], out[..., 3] * alpha, 80


TILE = 1440
"""Width of the shelf's turf before it is halved: it repeats every 360 CSS pixels."""


def tile_noise(rng, n, w, waves):
    """A soft noise along x that comes back to itself after `w`."""
    x = np.arange(w) / w * 2 * np.pi
    return sum(rng.normal() / k * np.sin(k * x + rng.uniform(0, 6)) for k in range(1, waves + 1))[np.clip(n.astype(int), 0, w - 1)]


def turf():
    """A slice of the touchline, seen from the bench: the packs stand on the chalk. It repeats sideways."""
    w, h = TILE, 440
    rng = np.random.default_rng(8)
    line = (212.0, 262.0)

    def colour(x, y, r):
        depth = np.clip(y / h, 0, 1)
        lit = 0.12 + 0.72 * pouch.smooth(0.05, 0.55, depth) * (1 - 0.35 * pouch.smooth(0.72, 1.0, depth))
        band = np.sin(x / w * 2 * np.pi * 2)
        c = grass_ink(r, len(x), band, lit * (1 + 0.12 * tile_noise(r, x, w, 7)))
        chalk = (y > line[0]) & (y < line[1]) & (r.uniform(0, 1, len(x)) < 0.9)
        white = linear(rgb(IVORY)) * (lit * 0.86 * r.uniform(0.6, 1.05, len(x)))[:, None]
        return np.where(chalk[:, None], white, c)

    img = blades((h, w), rng, 88_000, lambda y: 7 + 21 * np.clip(y / h, 0, 1) ** 1.4, colour, 0.38, wrap=True)
    under = np.linspace(0.05, 0.4, h)[:, None, None] * linear(rgb(TURF_1))
    out = halve(soil(img, np.broadcast_to(under, (h, w, 3))))
    y = np.linspace(0, 1, out.shape[0])[:, None]
    # The cut edge of the slice: the light stops there.
    shade = 1 - 0.8 * pouch.smooth(0.9, 1.0, y)
    return out[..., :3] * shade[..., None], out[..., 3] * pouch.smooth(0.0, 0.26, y), 80


def front():
    """The blades in front of a pack's foot: it stands in the grass, not on a picture of it. Repeats like the turf."""
    w, h = TILE, 64
    rng = np.random.default_rng(15)

    def colour(x, y, r):
        c = grass_ink(r, len(x), np.sin(x / w * 2 * np.pi * 2), np.full(len(x), 0.8))
        chalk = r.uniform(0, 1, len(x)) < 0.74
        return np.where(chalk[:, None], linear(rgb(IVORY)) * r.uniform(0.34, 0.7, (len(x), 1)), c)

    out = halve(blades((h, w), rng, 2600, lambda y: np.full_like(y, 25.0), colour, 0.42, wrap=True, rows=(h * 0.72, h * 1.02)))
    return out[..., :3] / np.maximum(out[..., 3:], 1e-3), out[..., 3], 78


def beam():
    """One floodlight in the haze, from above the screen down to the centre spot."""
    w, h = 1100, 1800
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    v = y / h
    source = -0.22
    half = 0.052 + (v - source) * 0.33
    u = (x / w - 0.5) / half
    rng = np.random.default_rng(21)
    # Shafts: the beam is split by the lamps, and each one keeps its direction down to the ground.
    fan = gaussian_filter(rng.standard_normal(400), 5)
    fan = fan / fan.std()
    streaks = map_coordinates(fan, [np.clip((u + 1.4) / 2.8 * 399, 0, 399)], order=1)
    haze = pouch.noise(rng, (h, w), (5, 3), 4)
    body = np.exp(-(np.abs(u) ** 2.6) * 1.25)
    a = body * (0.4 + 0.1 * streaks) * (1 + 0.24 * haze) * (0.5 + 0.62 * np.exp(-v * 1.7))
    a *= pouch.smooth(1.0, 0.8, v)
    a += (rng.uniform(0, 1, a.shape) - 0.5) / 200
    colour = np.broadcast_to(np.array([1.0, 0.972, 0.905], np.float32), (h, w, 3))
    return colour, np.clip(a, 0, 1) * 0.8, 90


def seams():
    """The light inside a pack about to give way: it burns along the two welds and escapes by the sides."""
    g = pouch.Grid(570)
    rng = np.random.default_rng(29)
    x, y = np.broadcast_to(g.x, g.shape), np.broadcast_to(g.y, g.shape)
    a = np.zeros(g.shape, np.float32)

    def leak(d, along, width, cells, one_side=0):
        """A gap whose width changes along it; the light spreads from it, towards `one_side` only when given."""
        gap = np.interp(along, np.linspace(-5, 155, cells), rng.uniform(0.0, 1.0, cells) ** 1.3 * 1.1 + 0.12)
        core = np.exp(-((d / (width * (0.5 + gap))) ** 2))
        spill = np.exp(-np.abs(d) / (width * (2 + 9 * gap))) * (np.where(d * one_side >= 0, 1, 0.35) if one_side else 1)
        return gap * (1.3 * core + 0.62 * spill)

    inside = pouch.outline(g, np.random.default_rng(5))
    a += 1.35 * leak(y - pouch.CRIMP, x, 0.75, 30, 1) + 1.35 * leak(y - pouch.H + pouch.CRIMP, x, 0.75, 30, -1)
    a += leak(x - 1.9, y, 0.6, 36) + leak(x - pouch.W + 1.9, y, 0.6, 36)
    # Past the foil the light goes on, fainter, and dies before the edge of the picture.
    rim = np.minimum(np.minimum(x, pouch.W - x), np.minimum(y, pouch.H - y)) + pouch.MARGIN
    a *= (0.4 + 0.6 * inside) * pouch.smooth(0, pouch.MARGIN, rim)
    hot = np.clip(a, 0, 1)[..., None]
    colour = linear(rgb("#ffd88a")) * (1 - hot) + np.array([1.0, 0.98, 0.93], np.float32) * hot
    return np.clip(colour, 0, 1) ** (1 / 2.2), np.clip(a, 0, 1), 80


def shade():
    """The outline all the packs share, in ink: laid over one that stands out of the light."""
    g = pouch.Grid(570)
    cover = pouch.outline(g, np.random.default_rng(5))
    return np.broadcast_to(rgb("#06120f"), (*g.shape, 3)), cover, 60


def back():
    """The back of every card, whatever it is worth: the green of the house, its crest pressed into the chalk circle."""
    g = pouch.Grid(1300)
    # The picture is the card itself, 100 × 146, without the margin of a pack.
    x, y = np.broadcast_to(g.x, g.shape), np.broadcast_to(g.y, g.shape)
    cx, cy = 50.0, 73.0
    r = np.hypot(x - cx, y - cy)
    pin = 0.5 + 0.5 * np.tanh(np.sin((x + y) * 0.9) * 5)
    base = np.broadcast_to(linear(rgb(HOUSE)) * 1.05, (*g.shape, 3)) * (0.8 + 0.22 * pin)[..., None]
    lines = Sheet(g).arc(cx, cy, 31, 0.9).line([(-5, cy), (105, cy)], 0.9).done()
    lines = lines * (1 - Sheet(g).poly(shield(cx, cy, 48)).done())
    mark = crest(Sheet(g), cx, cy, 45).done()
    printed = np.maximum(lines * 0.82, mark)
    base = lay(base, printed, rgb(IVORY))
    h = gaussian_filter((0.55 * mark + 0.3 * lines + 0.1 * pin).astype(np.float32), 0.14 * g.scale)
    rx, ry = pouch.reflections(h, g)
    ground, keys = pouch.stadium(rx, ry)
    lit = base * (0.62 + 0.5 * ground - 0.3 * ry)[..., None] * 1.5 + (keys * 0.16)[..., None]
    lit = lit * (1.06 - 0.5 * np.clip(r / 86, 0, 1) ** 2)[..., None]
    m = round(pouch.MARGIN * g.scale)
    lit = lit[m : m + round(146 * g.scale), m:-m]
    out = np.clip(halve(lit), 0, 1) ** (1 / 2.2)
    return out, np.ones(out.shape[:2], np.float32), 84


PICTURES = {"floor": floor, "turf": turf, "front": front, "beam": beam, "seams": seams, "shade": shade, "back": back}
