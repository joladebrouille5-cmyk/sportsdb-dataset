"""Download and resize card images to WebP (cached)."""
import io, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image


def _get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "multisport-tcg-pipeline"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def save_webp(url, dest, width, quality):
    """Return True if dest exists (downloaded now or earlier)."""
    if os.path.exists(dest):
        return True
    if not url:
        return False
    try:
        im = Image.open(io.BytesIO(_get(url)))
        im = im.convert("RGBA") if im.mode in ("RGBA", "LA", "P") else im.convert("RGB")
        if im.width > width:
            im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        im.save(dest, "WEBP", quality=quality, method=6)
        return True
    except Exception as e:
        print(f"  image KO {url}: {e}")
        return False


def batch(jobs, workers=8):
    """jobs: list of (url, dest, width, quality) -> list[bool]"""
    with ThreadPoolExecutor(workers) as ex:
        return list(ex.map(lambda j: save_webp(*j), jobs))
