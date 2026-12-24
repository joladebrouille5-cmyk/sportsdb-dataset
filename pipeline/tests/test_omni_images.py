"""Images of the football catalog: crop rules (synthetic pictures) and the generated files (read, never downloaded)."""
import json, os, sys
import pytest
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from omni import images

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
PUBLIC = os.path.join(ROOT, "public")
NEW_FOLDERS = ("cards", "cards-hd", "clubs", "leagues", "stades", "sections")
SECTIONS = ("basket", "tennis", "cyclisme", "f1", "combat", "catch")


def folder_mb(path):
    return sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(path) for f in fs) / 1e6


@pytest.fixture(scope="module")
def catalog():
    with open(os.path.join(PUBLIC, "data", "foot.json"), encoding="utf-8") as f:
        return json.load(f)


def test_crop_alpha_box_with_top_margin():
    im = Image.new("RGBA", (400, 600), (0, 0, 0, 0))
    im.paste((200, 30, 30, 255), (100, 200, 300, 500))  # box 200 x 300
    out = images.crop_cutout(im)
    assert out.size == (200, 312)  # 4 % of the 300 px box height kept above, nothing around the rest
    assert out.getpixel((100, 100))[3] == 255 and out.getpixel((100, 5))[3] == 0


def test_crop_margin_stops_at_the_picture_edge():
    im = Image.new("RGBA", (100, 100), (0, 0, 0, 0))
    im.paste((1, 2, 3, 255), (10, 1, 90, 100))
    assert images.crop_cutout(im).size == (80, 100)


def test_fit_never_upscales():
    small = Image.new("RGBA", (120, 200), (9, 9, 9, 255))
    assert images.fit(small, 360).size == (120, 200)
    big = Image.new("RGBA", (1000, 2000), (9, 9, 9, 255))
    assert images.fit(big, 360).size == (180, 360)


def test_export_formats(tmp_path):
    im = Image.new("RGBA", (800, 1000), (0, 0, 0, 0))
    im.paste((20, 120, 60, 255), (100, 100, 700, 900))
    images.save(images.fit(images.crop_cutout(im), 360), str(tmp_path / "a.webp"), 78)
    images.save(images.fit(images.crop_cutout(im), 720), str(tmp_path / "a.avif"), 55)
    assert Image.open(tmp_path / "a.webp").mode == "RGBA" and max(Image.open(tmp_path / "a.webp").size) == 360
    assert Image.open(tmp_path / "a.avif").format == "AVIF" and max(Image.open(tmp_path / "a.avif").size) == 720


def test_strip_png_metadata_keeps_the_pixels():
    import io, struct, zlib
    im = Image.new("RGBA", (6, 4), (10, 20, 30, 255))
    buf = io.BytesIO()
    im.save(buf, "PNG")
    raw = buf.getvalue()
    junk = b"zTXt" + b"x" * 20  # a metadata chunk with a wrong CRC: Pillow refuses such a file
    chunk = struct.pack(">I", 20) + junk + struct.pack(">I", 0)
    damaged = raw[:33] + chunk + raw[33:]  # right after IHDR
    with pytest.raises(Exception):
        Image.open(io.BytesIO(damaged)).load()
    fixed = Image.open(io.BytesIO(images.strip_png_metadata(damaged)))
    assert fixed.size == (6, 4) and fixed.convert("RGBA").getpixel((0, 0)) == (10, 20, 30, 255)


def test_images(catalog):
    for c in catalog["cards"]:
        im = Image.open(os.path.join(PUBLIC, c["img"]))
        assert im.mode == "RGBA" and max(im.size) <= 360
        if c["rarity"] >= 2:
            assert max(Image.open(os.path.join(PUBLIC, c["imgHi"])).size) <= 720
        else:
            assert c["imgHi"] is None
    assert len(catalog["backdrops"]) == 12 and all(os.path.exists(os.path.join(PUBLIC, b)) for b in catalog["backdrops"])
    for k in catalog["clubs"].values():
        assert max(Image.open(os.path.join(PUBLIC, k["badge"])).size) <= 160
    for lg in catalog["leagues"].values():
        assert max(Image.open(os.path.join(PUBLIC, lg["logo"])).size) <= 160
    for b in catalog["backdrops"]:
        assert Image.open(os.path.join(PUBLIC, b)).width == 1280
    for s in SECTIONS:
        assert max(Image.open(os.path.join(PUBLIC, "img", "sections", s + ".webp")).size) <= 720
    total = sum(folder_mb(os.path.join(PUBLIC, "img", d)) for d in NEW_FOLDERS)
    assert total < 120  # R5: the old folders b, f, p, v go in Task 4


def test_backdrops_json_matches_the_catalog(catalog):
    with open(os.path.join(ROOT, "pipeline", "omni", "backdrops.json"), encoding="utf-8") as f:
        picks = json.load(f)
    assert [f"img/stades/{k}.webp" for k in range(1, 13)] == catalog["backdrops"]
    assert len(picks) == 12 and all(p["reason"] and p["source"].startswith("https://") for p in picks)


def test_report_lists_only_the_cases_that_matter():
    from omni import report
    sizes = {"cards": (3, 1.0), "cards-hd": (2, 1.0), "sections": (1, 0.1)}
    small = [("cards/1.webp", (257, 300), 360), ("cards-hd/2.avif", (400, 500), 720), ("cards-hd/3.avif", (400, 500), 720),
             ("sections/f1.webp", (346, 500), 720)]
    text = "\n".join(report.render_images(sizes, small))
    assert "`cards/1.webp`" in text and "`sections/f1.webp`" in text
    assert "cards-hd/2.avif" not in text and "cards-hd/3.avif" not in text
    assert "cards-hd : 2" in text and "700 px" in text and "--force" in text
