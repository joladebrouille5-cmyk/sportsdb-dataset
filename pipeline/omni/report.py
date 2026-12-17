"""Review of the football ratings -> pipeline/omni/report.md (in French, like everything the user reads).

    python3 pipeline/omni/report.py [--data ../sportsdb-dataset1/data]

For each league its 30 best players (note, position, stats, facts), the rarity shares and the 20 widest gaps
between the record (L) and the current level (C): where the formula hesitates, the overrides are most needed.
"""
import argparse, os, sys
from collections import Counter
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from omni import foot, images

DATA = os.path.join(foot.ROOT, "..", "sportsdb-dataset1", "data")
OUT = os.path.join(HERE, "report.md")
RARITIES = ("Bronze", "Argent", "Or", "Élite")


TARGETS = {"cards": images.CARD, "cards-hd": images.CARD_HD, "clubs": images.ICON, "leagues": images.ICON,
           "sections": images.SECTION, "stades": images.STADIUM}  # px: the longest side, the width for stades


def image_sizes(img_dir=foot.IMG):
    """({folder: (files, MB)}, [(file, size)] of the pictures smaller than their target): read from the exports."""
    sizes, small = {}, []
    for folder, target in TARGETS.items():
        path, total, names = os.path.join(img_dir, folder), 0, []
        if os.path.isdir(path):
            names = sorted(os.listdir(path))
        for name in names:
            total += os.path.getsize(os.path.join(path, name))
            with Image.open(os.path.join(path, name)) as im:
                if (im.width if folder == "stades" else max(im.size)) < target:
                    small.append((f"{folder}/{name}", im.size, target))
        sizes[folder] = (len(names), total / 1e6)
    return sizes, small


def render_images(sizes, small):
    out = ["", "## Images", "", "| Dossier | Fichiers | Taille |", "|---|---|---|"]
    out += [f"| {folder} | {n} | {mb:.1f} Mo |" for folder, (n, mb) in sizes.items()]
    out += [f"| Total | {sum(n for n, _ in sizes.values())} | {sum(mb for _, mb in sizes.values()):.1f} Mo |", "",
            "Sources plus petites que leur cible (jamais agrandies ; les sources font au plus 700 px de haut) :", ""]
    by_folder = Counter(name.split("/")[0] for name, _, _ in small)
    out += [f"- {folder} : {by_folder[folder]} sur {n}" for folder, (n, _) in sizes.items() if by_folder[folder]]
    out += ["", "Cas isolés (cartes hors HD et sections) :", ""]
    out += [f"- `{name}` : {w}×{h} px pour {target} px" for name, (w, h), target in small
            if name.split("/")[0] in ("cards", "sections")]
    out += ["", "Relancer avec `--force` après une mise à jour des données ou un changement des réglages d'export "
            "(sans lui, un fichier déjà exporté est gardé tel quel)."]
    return out


def render(catalog, rows, overrides):
    clubs, n = catalog["clubs"], len(rows)
    out = [f"# Notes du foot : revue du {catalog['version']}", "",
           f"{n} joueurs des 5 grands championnats. `*` : note, poste ou nom fixé à la main dans `overrides.json`.", "",
           "## Raretés", "", "| Rareté | Cartes | Part | Notes |", "|---|---|---|---|"]
    count = Counter(r["rarity"] for r in rows)
    for k, name in enumerate(RARITIES):
        notes = [r["note"] for r in rows if r["rarity"] == k]
        out.append(f"| {name} | {count[k]} | {100 * count[k] / n:.1f} % | {min(notes)}–{max(notes)} |")
    for lid, league in catalog["leagues"].items():
        out += ["", f"## {league['short']} : les 30 meilleurs", "",
                "| # | Note | Joueur | Club | Poste | ATT CRE DEF | Faits |", "|---|---|---|---|---|---|---|"]
        for k, r in enumerate([r for r in rows if r["league"] == lid][:30], 1):
            mark = " *" if r["pid"] in overrides else ""
            out.append(f"| {k} | {r['note']}{mark} | {r['name']} | {clubs[r['club']]['name']} | {r['pos']} | "
                       f"{' '.join(map(str, r['stats']))} | {' · '.join(r['facts'])} |")
    out += ["", "## Les 20 plus gros écarts entre palmarès (L) et niveau actuel (C)", "",
            "| Joueur | Club | Âge | L | C | Note |", "|---|---|---|---|---|---|"]
    for r in sorted(rows, key=lambda r: -abs(r["L"] - r["C"]))[:20]:
        mark = " *" if r["pid"] in overrides else ""
        out.append(f"| {r['name']} | {clubs[r['club']]['name']} | {r['age']} | {r['L']:.2f} | {r['C']:.2f} | "
                   f"{r['note']}{mark} |")
    out += render_images(*image_sizes())
    return "\n".join(out) + "\n"


def main(data_dir):
    players = foot.extract(data_dir)
    catalog, rows = foot.build(data_dir, players)
    text = render(catalog, rows, foot.load_overrides(players))
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    print(f"{len(rows)} joueurs -> {os.path.relpath(OUT, foot.ROOT)}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=DATA)
    main(ap.parse_args().data)
