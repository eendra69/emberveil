"""Convert art-src/*.png into web-ready files under public/art/."""
from pathlib import Path
from PIL import Image, ImageOps
ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "art-src", ROOT / "public" / "art"
OUT.mkdir(parents=True, exist_ok=True)
for f in sorted(SRC.glob("*.png")):
    im = Image.open(f).convert("RGB")
    n = f.stem
    if n == "board":   im = im.resize((2048, 2048), Image.LANCZOS); im.save(OUT / "board.jpg", quality=86)
    elif n == "keyart": im.thumbnail((1920, 1920), Image.LANCZOS); im.save(OUT / "keyart.jpg", quality=84)
    elif n in ("table", "parchment"): im.thumbnail((1024, 1024), Image.LANCZOS); im.save(OUT / f"{n}.jpg", quality=84)
    elif n.startswith("evt_"): im = ImageOps.fit(im, (640, 480), Image.LANCZOS); im.save(OUT / f"{n}.webp", quality=84, method=6)
    elif n.startswith("abil_"): im = ImageOps.fit(im, (480, 360), Image.LANCZOS); im.save(OUT / f"{n}.webp", quality=82, method=6)
    elif n.startswith("quest_"): im = ImageOps.fit(im, (640, 360), Image.LANCZOS); im.save(OUT / f"{n}.webp", quality=84, method=6)
    elif n.startswith("hero_"): im.thumbnail((600, 800), Image.LANCZOS); im.save(OUT / f"{n}.webp", quality=84)
    else: im.thumbnail((512, 683), Image.LANCZOS); im.save(OUT / f"{n}.webp", quality=82)
    print(n, im.size)

import json
names = sorted(p.stem for p in OUT.iterdir() if p.suffix in (".webp", ".jpg"))
(ROOT / "src" / "render" / "art-manifest.json").write_text(json.dumps(names, indent=0))
print("manifest:", len(names))
