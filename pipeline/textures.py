"""Generate tileable textures used by the card effects (public/img/tex)."""
import math, os, random
from PIL import Image, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "assets", "tex")
os.makedirs(OUT, exist_ok=True)
rnd = random.Random(7)
S = 256


def glitter():
    im = Image.new("L", (S, S), 0)
    px = im.load()
    for _ in range(1400):
        x, y, v = rnd.randrange(S), rnd.randrange(S), rnd.randint(90, 255)
        px[x, y] = v
        if v > 220:  # little cross for the brightest
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                px[(x + dx) % S, (y + dy) % S] = v // 2
    im.save(os.path.join(OUT, "glitter.png"))


def brushed():
    im = Image.new("L", (S, S))
    px = im.load()
    for y in range(S):
        base = rnd.randint(110, 150)
        for x in range(S):
            px[x, y] = max(0, min(255, base + rnd.randint(-18, 18)))
    im = im.filter(ImageFilter.BoxBlur(0)).resize((S, S))
    im = im.filter(ImageFilter.GaussianBlur((6, 0)) if hasattr(ImageFilter, "GaussianBlur") else None)
    im.save(os.path.join(OUT, "brushed.png"))


def foil():
    """Wavy 'illusion' pattern used under the rainbow on Mythique cards."""
    im = Image.new("L", (S, S))
    px = im.load()
    for y in range(S):
        for x in range(S):
            u, v = x / S * 2 * math.pi, y / S * 2 * math.pi
            val = math.sin(4 * u + 2 * math.sin(2 * v)) * math.cos(3 * v + math.sin(u)) 
            px[x, y] = int(128 + 127 * val)
    im.save(os.path.join(OUT, "foil.png"))


def noise():
    im = Image.new("L", (S, S))
    px = im.load()
    for y in range(S):
        for x in range(S):
            px[x, y] = rnd.randint(0, 255)
    im.save(os.path.join(OUT, "noise.png"))


if __name__ == "__main__":
    glitter(); brushed(); foil(); noise()
    print(sorted(os.listdir(OUT)))
