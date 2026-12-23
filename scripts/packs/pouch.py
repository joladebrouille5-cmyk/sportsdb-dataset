"""The foil pouch itself: its outline, its relief (crimps, folds, the cards pressing through) and how it takes light.

Lengths are in units of a hundredth of the pack's width; x goes right, y goes down, z comes to the eye.
"""
import numpy as np
from scipy.ndimage import gaussian_filter, zoom

W, H = 100.0, 148.0
MARGIN = 3.0
"""Around the pack in the picture, so that nothing touches its edge."""
CRIMP = 9.5
"""Height of the two welded bands."""
CUT = 14.5
"""Where the pouch is cut open: a notch on each side, a dotted line across. Also in src/ui/pack/foil.ts."""


class Grid:
    """Pixel centres of a picture `px` wide, in units, and lengths back and forth."""

    def __init__(self, px: int):
        self.scale = px / (W + 2 * MARGIN)
        self.shape = (round((H + 2 * MARGIN) * self.scale), px)
        rows, cols = self.shape
        self.x = ((np.arange(cols) + 0.5) / self.scale - MARGIN)[None, :].astype(np.float32)
        self.y = ((np.arange(rows) + 0.5) / self.scale - MARGIN)[:, None].astype(np.float32)


def smooth(lo, hi, v):
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def noise(rng, shape, cells, octaves=3):
    """Soft noise around 0, about ±1, with `cells` bumps down and across the picture."""
    out = np.zeros(shape, np.float32)
    amp = 1.0
    for o in range(octaves):
        n = (max(2, round(cells[0] * 2**o)) + 3, max(2, round(cells[1] * 2**o)) + 3)
        g = rng.standard_normal(n).astype(np.float32)
        big = zoom(g, (shape[0] / (n[0] - 2), shape[1] / (n[1] - 2)), order=3)
        out += amp * big[: shape[0], : shape[1]]
        amp *= 0.5
    return out / out.std() * 0.5


def outline(g: Grid, rng) -> np.ndarray:
    """How much of each pixel the pack covers: straight welds with pinked ends, sides drawn in by what it holds."""
    x, y = g.x, g.y
    body = np.clip((y - CRIMP) / (H - 2 * CRIMP), 0, 1)
    pull = 1.5 * (4 * body * (1 - body)) ** 0.6
    wave = 0.22 * np.sin(y / 9.0 + rng.uniform(0, 6)) + 0.12 * np.sin(y / 3.7 + rng.uniform(0, 6))
    left = pull + wave * smooth(0, 0.1, body) * smooth(1, 0.9, body)
    right = W - pull + wave * 0.8 * smooth(0, 0.1, body) * smooth(1, 0.9, body)
    notch = 1.9 * np.clip(1 - np.abs(y - CUT) / 1.25, 0, 1)
    left, right = left + notch, right - notch
    tooth = 2.5
    zig = np.abs(((x / tooth) % 1) - 0.5) * 2
    top, bottom = 1.25 * zig, H - 1.25 * zig
    aa = 0.6 / g.scale
    inside = np.minimum(np.minimum(x - left, right - x), np.minimum(y - top, bottom - y))
    return np.clip(inside / aa * 0.5 + 0.5, 0, 1).astype(np.float32)


def crease(g: Grid, x0, y0, angle, length, width, height):
    """A fold: a sharp ridge from (x0, y0) along `angle`, dying out at its far end."""
    dx, dy = np.cos(angle), np.sin(angle)
    along = (g.x - x0) * dx + (g.y - y0) * dy
    across = -(g.x - x0) * dy + (g.y - y0) * dx
    fade = np.clip(1 - along / length, 0, 1) ** 1.3 * smooth(-width, width, along)
    spread = width * (0.55 + 0.9 * np.clip(along / length, 0, 1))
    return height * fade * np.exp(-np.sqrt((across / spread) ** 2 + 0.05) + 0.22)


def relief(g: Grid, rng) -> np.ndarray:
    x, y = g.x, g.y
    u = (x - W / 2) / (W / 2)
    v = np.clip((y - H / 2) / (H / 2 - CRIMP), -1, 1)
    in_body = (np.abs(y - H / 2) < H / 2 - CRIMP).astype(np.float32)
    # Air in the pouch, and the flat stack of cards inside it.
    air = np.clip(1 - np.abs(u) ** 2.8, 0, 1) ** 0.55 * np.clip(1 - np.abs(v) ** 3.2, 0, 1) ** 0.6
    stack = smooth(0.0, 9.0, 43.5 - np.abs(x - W / 2)) * smooth(0.0, 9.0, 57.0 - np.abs(y - H / 2 - 2))
    h = 7.0 * air + 1.0 * stack

    folds = np.zeros(g.shape, np.float32)
    for end in (0, 1):
        edge = CRIMP if end == 0 else H - CRIMP
        down = np.pi / 2 if end == 0 else -np.pi / 2
        for _ in range(26):
            x0 = rng.uniform(4, 96)
            # They fan out from the middle of the weld.
            lean = (x0 - 50) / 50 * rng.uniform(-0.05, 0.42) * (-1 if end == 0 else 1)
            folds += crease(g, x0, edge, down + lean + rng.normal(0, 0.06), rng.uniform(7, 30),
                            rng.uniform(0.7, 1.9), rng.choice([1, 1, -0.8]) * rng.uniform(0.25, 0.85))
        for side in (0, 1):
            corner = (2.5 if side == 0 else 97.5)
            inward = 1 if side == 0 else -1
            for a in (0.75, 1.02, 1.28):
                angle = np.arctan2(np.sin(a) * (1 if end == 0 else -1), np.cos(a) * inward)
                folds += crease(g, corner, edge, angle + rng.normal(0, 0.05), rng.uniform(20, 40),
                                rng.uniform(1.4, 2.6), rng.uniform(0.6, 1.25))
    for side in (0, 1):
        for _ in range(13):
            y0 = rng.uniform(CRIMP + 14, H - CRIMP - 14)
            angle = (0 if side == 0 else np.pi) + rng.normal(0, 0.3)
            folds += crease(g, 1.5 if side == 0 else 98.5, y0, angle, rng.uniform(5, 17), rng.uniform(0.7, 1.6),
                            rng.choice([1, -0.8]) * rng.uniform(0.2, 0.6))
    # A few long folds cross the whole face, from one hand to the other.
    for _ in range(5):
        x0, y0 = rng.uniform(-4, 30), rng.uniform(CRIMP + 6, H - CRIMP - 20)
        folds += crease(g, x0, y0, rng.uniform(-0.9, 0.9), rng.uniform(45, 85), rng.uniform(2.2, 4.0),
                        rng.choice([1, -1]) * rng.uniform(0.35, 0.7))
    h += folds * in_body
    # Dents left by the hands and the box, softer over the cards.
    h += in_body * air * (0.75 * noise(rng, g.shape, (5, 3.4), 2) + 0.16 * noise(rng, g.shape, (22, 15), 2) * (1.25 - 0.8 * stack))
    # The welds: pressed flat, ribbed from edge to edge, a hair wavy.
    ribs = 0.2 * np.sin(2 * np.pi * x / 1.45)
    welds = (1 - in_body) * (ribs * smooth(0.6, 1.6, np.minimum(y, H - y)) + 0.35 * noise(rng, g.shape, (2, 7), 1))
    return gaussian_filter((h * in_body + welds).astype(np.float32), 0.16 * g.scale)


def reflections(h: np.ndarray, g: Grid):
    """The direction each pixel mirrors, as (right, down): 0 where the foil faces the eye. The eye is close: a flat
    face mirrors another part of the stadium at each of its ends."""
    dy, dx = np.gradient(h * g.scale)
    k = 1 / np.sqrt(dx**2 + dy**2 + 1)
    nx, ny, nz = -dx * k, -dy * k, k
    return 2 * nz * nx + (g.x - W / 2) / W * 0.42, 2 * nz * ny + (g.y - H / 2) / H * 0.62


def lamp(rx, ry, x, y, sx, sy, power):
    return power * np.exp(-(((rx - x) / sx) ** 2) - ((ry - y) / sy) ** 2)


def stadium(rx, ry, shift=0.0):
    """What the foil mirrors: a dark ground under two rows of floodlights, the lit stand in front, grass below."""
    rx = rx + shift
    # A rippled ground: metal never mirrors one flat grey.
    ground = 0.36 - 0.3 * np.clip(ry, -1, 1) - 0.1 * np.clip(rx, -1, 1) + 0.12 * np.sin(5.5 * rx + 3.4 * ry + 0.6)
    ground = np.maximum(ground, 0.15 + 0.12 * ground)
    keys = (
        lamp(rx, ry, -0.42, -0.5, 0.2, 0.26, 1.7) + lamp(rx, ry, 0.5, -0.38, 0.13, 0.34, 1.15)
        + lamp(rx, ry, -0.8, 0.05, 0.12, 0.5, 0.7) + lamp(rx, ry, 0.85, 0.2, 0.1, 0.5, 0.75)
        + lamp(rx, ry, 0.05, -0.95, 0.5, 0.12, 0.9)
        # The roof of the stand, a long tube on the bias: it draws one clean streak across a flat face.
        + 0.5 * np.exp(-(((rx * 0.78 + ry * 0.62 + 0.13) / 0.045) ** 2)) + 0.2 * np.exp(-(((rx * 0.78 + ry * 0.62 + 0.02) / 0.02) ** 2))
    )
    return ground, keys
