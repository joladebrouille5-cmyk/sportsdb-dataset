"""Renders the packs of the store and the stage of their opening into public/img/packs/ (run from the repository's root).

    python3 scripts/packs/build.py [name …]

Everything here is drawn for the game: no photo, no picture from elsewhere. The packs are printed in art.py on the pouch
of pouch.py. For each one: <id>.webp, the pack under the floodlights; <id>-g.webp and <id>-d.webp, the glints its folds
throw when it leans to the left and to the right, laid over it in white. The turf, the beam of light, the inside of a
pack and the light that comes out of it are in stage.py.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import art  # noqa: E402
import pouch  # noqa: E402
import stage  # noqa: E402

OUT = Path("public/img/packs")
WIDTH = 760
"""Width of a pack's picture: 250 CSS pixels at a density of 3."""
OVER = 2


def down(a: np.ndarray) -> np.ndarray:
    """Averages blocks of OVER × OVER pixels."""
    rows, cols = (n // OVER * OVER for n in a.shape[:2])
    a = a[:rows, :cols]
    return a.reshape(rows // OVER, OVER, cols // OVER, OVER, *a.shape[2:]).mean(axis=(1, 3))


def save(name: str, rgb: np.ndarray, alpha: np.ndarray, quality=86) -> None:
    out = np.dstack([np.clip(rgb, 0, 1), np.clip(alpha, 0, 1)])
    img = Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA")
    path = OUT / f"{name}.webp"
    img.save(path, "WEBP", quality=quality, method=6, alpha_quality=min(90, quality + 10))
    print(f"{path}  {img.width}×{img.height}  {path.stat().st_size / 1024:.0f} Ko")


def film(c):
    """Exposure to screen: a soft shoulder, so that a glint burns out gently."""
    c = np.clip(c, 0, None)
    c = c * (1 + c / 8.0) / (1 + c * 0.58)
    return np.clip(c, 0, 1) ** (1 / 2.2)


def pack(name: str) -> None:
    seed = {"gratuit": 11, "classique": 23, "sport": 37, "elite": 41, "bienvenue": 53}[name]
    rng = np.random.default_rng(seed)
    g = pouch.Grid(WIDTH * OVER)
    cover = pouch.outline(g, np.random.default_rng(5))
    h = pouch.relief(g, rng)
    printed = art.PACKS[name](g, rng)
    h = h + pouch.gaussian_filter(printed.raised.astype(np.float32), 0.12 * g.scale)
    rx, ry = pouch.reflections(h, g)
    ground, keys = pouch.stadium(rx, ry)
    metal = printed.metal[..., None]
    # Bare foil shows only what it mirrors; ink shows its own colour, under a varnish.
    facing = np.clip(1 - 0.55 * np.hypot(rx, ry), 0.25, 1)
    diffuse = (0.72 * facing + 0.14 - 0.42 * ry - 0.16 * rx).clip(0.3)[..., None]
    mirror = (ground * 2.2 + keys * 2.1 * printed.gloss)[..., None]
    varnish = (keys * 0.42 * printed.gloss)[..., None]
    lit = printed.colour * (metal * mirror + (1 - metal) * diffuse * 1.35) + varnish * (0.25 + 0.4 * metal)
    # The welds catch less air; the edges turn away from the light.
    x, y = g.x, g.y
    edge = np.minimum(np.minimum(x, pouch.W - x), 4) / 4
    fold = 1 - 0.5 * np.exp(-((np.minimum(np.abs(y - pouch.CRIMP), np.abs(y - pouch.H + pouch.CRIMP)) / 0.7) ** 2))
    lit = lit * ((0.72 + 0.28 * np.clip(edge, 0, 1)) * fold)[..., None]
    save(name, film(down(lit * cover[..., None]) / np.maximum(down(cover), 1e-3)[..., None]), down(cover))
    for side, shift in (("g", 0.34), ("d", -0.34)):
        _, moved = pouch.stadium(rx, ry, shift)
        glint = np.clip(moved * printed.gloss * (0.35 + 0.65 * printed.metal) - 0.16, 0, None) * cover
        save(f"{name}-{side}", np.ones((*down(glint).shape, 3)), 0.72 * (1 - np.exp(-1.15 * down(glint))), 60)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or [*art.PACKS, *stage.PICTURES]:
        if name in art.PACKS:
            pack(name)
        else:
            rgb, alpha, quality = stage.PICTURES[name]()
            save(name, rgb, alpha, quality)


if __name__ == "__main__":
    main()
