"""Images of the football catalog: cutouts cropped on their alpha box, badges, stadium backdrops, section visuals.

Originals are downloaded once into pipeline/.cache/img (git-ignored); the exports go to public/img. A source smaller
than its target keeps its size (never upscaled) and is listed by the report.
"""
import hashlib, io, os, sys, time
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, UnidentifiedImageError

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import images as legacy  # pipeline/images.py: the shared downloader

ROOT = os.path.dirname(os.path.dirname(HERE))
PUBLIC = os.path.join(ROOT, "public")
CACHE = os.path.join(os.path.dirname(HERE), ".cache", "img")
TOP_MARGIN = 0.04  # of the alpha box height, kept above the head
ALPHA_MIN = 8  # alpha under this counts as empty when looking for the box
CARD, CARD_HD, ICON, STADIUM, SECTION = 360, 720, 160, 1280, 720  # px
Q_CARD, Q_HD, Q_ICON, Q_STADIUM, Q_SECTION = 78, 55, 80, 72, 78
MIN_RARITY_HD = 2  # Or and Elite get a 720 px AVIF


def download(url, retries=3):
    """The original bytes of url, from the cache when already fetched."""
    ext = os.path.splitext(url.split("?")[0])[1] or ".img"
    path = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest()[:16] + ext)
    if os.path.exists(path):
        with open(path, "rb") as f:
            return f.read()
    for k in range(retries):
        try:
            data = legacy._get(url)
            break
        except Exception:
            if k == retries - 1:
                raise
            time.sleep(1 + k)
    os.makedirs(CACHE, exist_ok=True)
    with open(path + ".part", "wb") as f:
        f.write(data)
    os.replace(path + ".part", path)
    return data


def strip_png_metadata(data):
    """The PNG without its ancillary chunks (text, profiles): a few TheSportsDB files carry metadata Pillow refuses."""
    keep, pos, out = {b"IHDR", b"PLTE", b"tRNS", b"IDAT", b"IEND"}, 8, [data[:8]]
    while pos + 8 <= len(data):
        size = int.from_bytes(data[pos:pos + 4], "big")
        if data[pos + 4:pos + 8] in keep:
            out.append(data[pos:pos + 12 + size])
        pos += 12 + size
    return b"".join(out)


def load(url):
    data = download(url)
    try:
        return Image.open(io.BytesIO(data))
    except UnidentifiedImageError:
        return Image.open(io.BytesIO(strip_png_metadata(data)))


def crop_cutout(im):
    """Crop on the alpha box, keeping 4 % of its height above (the picture edge limits it)."""
    im = im.convert("RGBA")
    box = im.getchannel("A").point(lambda a: 255 if a >= ALPHA_MIN else 0).getbbox()
    if box is None:
        return im
    left, top, right, bottom = box
    top = max(0, top - round(TOP_MARGIN * (bottom - top)))
    return im.crop((left, top, right, bottom))


def fit(im, long_side=None, width=None):
    """Shrink so the longest side (or the width) is at most the target; never enlarge."""
    scale = min(1.0, width / im.width) if width else min(1.0, long_side / max(im.size))
    if scale == 1.0:
        return im
    return im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)


def save(im, dest, quality):
    """WebP or AVIF by extension; the folder is created."""
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if dest.endswith(".webp"):
        im.save(dest, "WEBP", quality=quality, method=6)
    elif dest.endswith(".avif"):
        im.save(dest, "AVIF", quality=quality, speed=6)
    else:
        raise ValueError(dest)


def _job(spec):
    """spec: (kind, url, dests: [(dest, quality)], targets, force) -> (url, dests, source size or None, error)."""
    kind, url, dests, target, force = spec
    try:
        # Resume is keyed on file existence only: a changed source URL or changed crop/quality/size constants do
        # not refresh an export. Re-run with force (--force) after a data update or a settings change.
        if not force and all(os.path.exists(d) for d, _ in dests):
            return url, dests, None, None
        im = load(url)
        size = im.size
        if kind == "cutout":
            im = crop_cutout(im)
            size = im.size
        elif kind == "icon":
            im = im.convert("RGBA")
        else:
            im = im.convert("RGB")
        for (dest, quality), t in zip(dests, target):
            save(fit(im, width=t) if kind == "stadium" else fit(im, t), dest, quality)
        return url, dests, size, None
    except Exception as e:  # one broken picture must not stop the run
        return url, dests, None, repr(e)


def run(specs, workers=8, force=False):
    """Process the specs (kind, url, [(dest, quality)], targets) in parallel -> [(url, dests, source size, error)].
    A spec whose files all exist is skipped unless force."""
    with ThreadPoolExecutor(workers) as ex:
        return list(ex.map(_job, [(*s, force) for s in specs]))
