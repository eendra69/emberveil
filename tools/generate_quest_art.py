"""Generate quest banner art for 8 Emberveil quest cards.

Spec (sheet "Spesifikasi Ukuran", kategori Quest):
  prefix quest_, rasio 16:9, model gemini-3.1-flash-image, resolusi 1K
  generate 1344x768 -> art-src/quest_<id>.png
  runtime  640x360 WebP q84 -> public/art/quest_<id>.webp

Run from the Emberveil project root:
  pip install pillow
  set GEMINI_API_KEY in the environment
  python tools/generate_quest_art.py            # all 8
  python tools/generate_quest_art.py eq_wyrm    # just one (re-roll)

If the API rejects the model name, set GEMINI_IMAGE_MODEL to the exact id
your account uses (e.g. gemini-3.1-flash-image-preview).
"""
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image

# Plain REST via urllib: the google-genai SDK's httpx2/truststore stack hits a
# RecursionError on this machine, and the stdlib call works everywhere.
API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

MODEL = os.environ.get("GEMINI_IMAGE_MODEL", "gemini-3.1-flash-image")
SRC_DIR = Path("art-src")
OUT_DIR = Path("public/art")
RUNTIME_SIZE = (640, 360)

STYLE = (
    "Painterly dark-fantasy card game illustration, rich hand-painted brushwork "
    "with crisp readable silhouettes, warm ember-orange highlights against deep "
    "shadow, cinematic lighting, cohesive with a set of moody fantasy monster "
    "portraits. Wide 16:9 banner composition with the focal point slightly "
    "right of center and calmer, darker space on the left third so a title "
    "can be overlaid in the game UI. The main subject must stay readable when "
    "the banner is shown small (640x360)."
)
CONSTRAINTS = "No text, no letters, no title, no watermark, no logos, no border, no frame."

QUESTS = {
    "eq_duel": (
        "Rivalry",
        "Two lone fantasy heroes face each other for a formal duel on a "
        "windswept stone bridge at dusk: on the left a knight in battered "
        "steel plate with a longsword raised, on the right a hooded "
        "ranger-duelist with a curved blade. Their blades almost touch at the "
        "center of the frame, sparks catching the light. Sunset glow behind "
        "them, banners snapping in the wind, a tense standoff mood.",
    ),
    "eq_obsidian": (
        "Heart of Obsidian",
        "A jagged shard of black volcanic glass, glowing from within with a "
        "pulsing molten-red heart, rests on a basalt pedestal in a vast "
        "wasteland of black glass dunes and cracked lava plains. Thin rivers "
        "of lava light the cracks; smoke drifts across a dim crimson sky. "
        "Medium-wide shot, the shard is the brightest point in the image.",
    ),
    "eq_ash": (
        "Ashen Purge",
        "A scorched battlefield after a fierce fight: a cloaked hero stands "
        "silhouetted against roaring wildfire, sword lowered, while defeated "
        "red-skinned fire imps and burning cultist banners lie in the ash "
        "around them. Falling embers and grey ash fill the air, the sky "
        "glowing red-orange. Low-angle wide shot, grim and triumphant.",
    ),
    "eq_citadel": (
        "Storm Blackspire",
        "A towering black citadel of needle-sharp spires on a cliff, seen from "
        "a winding mountain road below, under a violent thunderstorm. Forked "
        "lightning strikes the tallest spire, rain sheets across the frame, "
        "and a few warm torch-lit windows glow in the dark stone. A small "
        "group of travelers with lanterns on the road gives scale. Epic, "
        "foreboding atmosphere.",
    ),
    "eq_wyrm": (
        "Wyrmslayer",
        "Vaelthrax, the Cinder Wyrm: an immense serpentine dragon with "
        "charcoal-black scales split by glowing ember cracks, coiled over a "
        "volcanic crater and roaring a plume of fire. A single tiny armored "
        "hero with a raised shield stands on a rock ledge in the foreground, "
        "dwarfed by the beast. Dramatic heat haze, sparks, and a boiling "
        "orange sky. The climactic final-boss quest.",
    ),
    "eq_silver": (
        "Silverbrook Errand",
        "A peaceful riverside watermill at Silverbrook on a bright misty "
        "morning: a timber-and-stone mill with a turning waterwheel beside a "
        "clear silver stream, a small wrapped parcel tied with twine waiting "
        "on a wooden crate by the mill door. Soft golden sunlight, wildflowers, "
        "a calm and gentle mood — a light errand quest, still in the same "
        "painterly fantasy style. The left side of the scene is naturally "
        "darker in the cool shade of overhanging willow trees; it is one "
        "continuous painting with no split, panel, overlay or vertical seam.",
    ),
    "eq_gulch": (
        "Bones of the Gulch",
        "A narrow desert canyon called Rattling Gulch: red sandstone walls, "
        "giant bleached bones of ancient beasts half buried in the sand, a "
        "huge ribcage arching over the dusty trail, and old bone wind chimes "
        "hanging from a dead tree. Late-afternoon sun casts long shadows deep "
        "into the canyon; heat shimmer and drifting dust give an eerie, "
        "lonely mood.",
    ),
    "eq_veteran": (
        "Seasoned Veteran",
        "A grizzled, battle-scarred adventurer resting on a rock beside a "
        "campfire at night, a notched sword planted in the ground and a "
        "dented shield leaning against it. Trophies from past fights hang "
        "nearby — a broken horn, a tusk, a tattered enemy pennant. Warm "
        "firelight on a weathered face, starry sky and dark forest behind. "
        "Medium shot, quiet earned confidence.",
    ),
}


def build_prompt(name: str, scene: str) -> str:
    return f"Quest card banner art for the quest \"{name}\". {scene}\n\n{STYLE}\n\n{CONSTRAINTS}"


def request_image(key: str, prompt: str) -> bytes:
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {"aspectRatio": "16:9", "imageSize": "1K"},
        },
    }
    last = ""
    for attempt in range(3):
        req = urllib.request.Request(
            API_URL.format(model=MODEL), data=json.dumps(body).encode(), method="POST",
            headers={"Content-Type": "application/json", "x-goog-api-key": key})
        try:
            with urllib.request.urlopen(req, timeout=240) as resp:
                data = json.loads(resp.read())
        except urllib.error.HTTPError as exc:
            last = f"HTTP {exc.code}: {exc.read()[:300]!r}"
            if exc.code in (400, 401, 403, 404):
                break
            time.sleep(5 * (attempt + 1))
            continue
        except Exception as exc:  # network / timeout
            last = repr(exc)
            continue
        parts = (data.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        imgs = [p["inlineData"]["data"] for p in parts if "inlineData" in p]
        if imgs:
            return base64.b64decode(imgs[-1])
        last = "no image: " + json.dumps(data)[:300]
    raise RuntimeError(last)


def generate(key: str, quest_id: str) -> None:
    name, scene = QUESTS[quest_id]
    img = Image.open(BytesIO(request_image(key, build_prompt(name, scene))))

    src = SRC_DIR / f"quest_{quest_id}.png"
    img.save(src)
    runtime = img.convert("RGB").resize(RUNTIME_SIZE, Image.LANCZOS)
    out = OUT_DIR / f"quest_{quest_id}.webp"
    runtime.save(out, "WEBP", quality=84, method=6)
    print(f"{quest_id:12s} {name:20s} {img.size[0]}x{img.size[1]} -> {src}, {out}")


def main() -> None:
    SRC_DIR.mkdir(exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        sys.exit("GEMINI_API_KEY is not set")
    ids = sys.argv[1:] or list(QUESTS)
    failed = []
    for qid in ids:
        if qid not in QUESTS:
            sys.exit(f"Unknown quest id: {qid}. Known: {', '.join(QUESTS)}")
        try:
            generate(key, qid)
        except Exception as exc:
            failed.append(qid)
            print(f"{qid:12s} FAILED: {exc}")
    if failed:
        sys.exit("re-run: python tools/generate_quest_art.py " + " ".join(failed))


if __name__ == "__main__":
    main()
