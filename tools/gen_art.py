"""Generate Emberveil 2D art with the Gemini REST API (stdlib only).

Usage: python tools/gen_art.py [--only id1,id2] [--force] [--workers 4]
Reads GEMINI_API_KEY from the environment. Writes raw PNGs to art-src/ (not served);
tools/optimize_art.py converts them into public/art/.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "art-src"

STYLE = (
    "Painterly high-fantasy tabletop board game card illustration, rich saturated colour, dramatic warm rim lighting, "
    "detailed brushwork, original character design. Absolutely no text, no letters, no watermark, no border, no frame, no UI."
)
PORTRAIT = "Head-and-torso portrait, character facing slightly toward the viewer, centered, dark atmospheric painted background. "
MONSTER = "Full creature visible and centered, menacing pose, readable silhouette, moody painted environment background. "
ICON = (
    "Single centered game icon, bold readable silhouette, painted fantasy style with gold-rimmed circular medallion frame, "
    "on a flat solid pure black background, no text."
)

FLASH = "gemini-3.1-flash-image"
PRO = "gemini-3-pro-image"

ASSETS: list[dict] = [
    {"id": "board", "model": PRO, "ar": "1:1", "res": "2K", "prompt":
        "Top-down orthographic painted fantasy game board terrain map of an original island realm, seen from directly above. "
        "One large island fills most of the image. Centre and south-west: pale misty grey-green moorland, farmland and low hills. "
        "West and north-west: lush deep green forests and meadows with rivers. North-east: golden autumn steppes, ochre canyons "
        "and sandstone mesas. South-east: dark red volcanic ash wastes with glowing lava rivers and black rock. The island is "
        "surrounded by deep teal ocean with a few small rocky islets at the edges. Rich hand-painted tabletop board game style, "
        "soft even lighting, subtle detail. NO roads, NO paths, NO text, NO labels, NO icons, NO border, NO frame, NO compass."},
    {"id": "table", "model": FLASH, "ar": "1:1", "res": "1K", "prompt":
        "Seamless tileable texture of a dark polished walnut wooden table top, straight wood grain running horizontally, "
        "orthographic flat top-down view, even diffuse lighting, no objects, no perspective, no vignette."},
    {"id": "parchment", "model": FLASH, "ar": "1:1", "res": "1K", "prompt":
        "Seamless tileable aged parchment paper texture, warm cream and light tan, subtle fibres and faint stains, "
        "orthographic flat view, even lighting, no text, no border, no burns."},
    {"id": "cardback", "model": FLASH, "ar": "3:4", "res": "1K", "prompt":
        "Ornate fantasy playing card back design, deep crimson and gold filigree around a central glowing ember-flame sigil "
        "inside a stylised veil-shaped emblem, symmetrical, full bleed, painted, no text, no letters."},
    {"id": "keyart", "model": PRO, "ar": "16:9", "res": "2K", "prompt":
        STYLE + " Epic wide key art: four original adventurers on a ridge at dusk — a silver-plated knight with a tower shield, "
        "a robed starcaller mage with a crystal staff, a towering ash-skinned giantkin berserker with a great axe, and a hooded "
        "huntress with a fire-tipped longbow — looking across a painted island realm toward a colossal cinder wyrm rising from a "
        "volcano on the horizon. Leave calm darker sky space in the upper-centre third for a title. Cinematic composition."},
    # Heroes
    {"id": "hero_kaelen", "model": PRO, "ar": "3:4", "res": "1K", "prompt": STYLE + " " + PORTRAIT +
        "Kaelen Thornwarden, a stalwart human knight-warden in his thirties, short dark hair, determined eyes, polished silver "
        "and deep blue plate armour with a golden sunburst emblem, large tower shield and longsword, cool blue lighting accents."},
    {"id": "hero_sera", "model": PRO, "ar": "3:4", "res": "1K", "prompt": STYLE + " " + PORTRAIT +
        "Sera Valemist, a young starcaller mage woman with long silver-white hair and pointed ears, flowing midnight-blue and "
        "white robes embroidered with constellations, holding a crystal-topped staff glowing with pale starlight."},
    {"id": "hero_torvald", "model": PRO, "ar": "3:4", "res": "1K", "prompt": STYLE + " " + PORTRAIT +
        "Torvald Ashbrand, a towering ash-grey-skinned giantkin berserker, braided black beard, glowing ember tattoos across "
        "his arms, dark red leather and iron mail, huge double-bladed great axe on his shoulder, warm fiery lighting."},
    {"id": "hero_nyx", "model": PRO, "ar": "3:4", "res": "1K", "prompt": STYLE + " " + PORTRAIT +
        "Nyx Embermoth, a lithe hooded ashstalker huntress with charcoal-dark skin and glowing amber eyes, crimson hooded cloak, "
        "dark leather armour, longbow with an arrow whose tip burns with fire, drifting embers around her."},
]

MONSTERS = {
    # grey
    "bog_rat": "a swarm of mangy oversized mire rats with glowing eyes boiling out of a muddy bog",
    "thicket_kobold": "a scrappy small dog-faced kobold with a rusty spear and a candle on its helmet in a thorny thicket",
    "marsh_wisp": "an eerie floating will-o-wisp of green-blue ghostlight over a foggy marsh",
    "cutpurse": "a sneering masked roadside cutpurse with twin daggers on a misty country road",
    "gravecrow": "a flock of huge black gravecrows with bony beaks swooping over a crooked graveyard",
    "mudling": "a lumbering humanoid mudling golem dripping with swamp muck and reeds",
    # green
    "greymaw": "a huge snarling grey dire wolf with scarred muzzle in a dark pine forest",
    "sporecap": "a hunched mushroom-capped fungal shaman casting glowing spore magic in a forest glade",
    "briar_troll": "a gangly moss-covered troll wrapped in thorny briars with a tree-trunk club",
    "moss_stalker": "a camouflaged lizard-like moss stalker predator creeping through ferns",
    "blight_archer": "an undead blighted archer with rotting green-tinged armour drawing a black bow in a sick forest",
    "withered_dryad": "a corrupted withered dryad, a woman of cracked dark bark with dying leaves and red eyes, casting thorns",
    # yellow
    "dune_scorpid": "a giant armoured golden sand scorpion with a glowing stinger in a canyon",
    "harpy": "a fierce sunscar harpy with tawny feathered wings and talons diving over golden mesas",
    "jackal_warlord": "a towering jackal-headed gnoll warlord in bronze armour wielding a crescent glaive",
    "dust_elemental": "a whirling dust-storm elemental with a stone core and glowing eyes on golden steppes",
    "canyon_ogre": "a hulking two-headed canyon ogre with a boulder club among ochre cliffs",
    "sand_seer": "a robed sand-seer hexer with a bone mask conjuring a swirling sand vortex",
    # red
    "magma_hound": "a ferocious hound made of cooling black rock with molten lava cracks and a flaming maw",
    "ash_wraith": "a spectral wraith of swirling ash and embers with hollow burning eyes",
    "obsidian_colossus": "a massive obsidian golem colossus with glowing orange runes over a lava field",
    "cinder_cultist": "a fanatical cinder cultist in tattered red robes hurling a ball of fire",
    "flame_drake": "a winged flame drake breathing fire over volcanic black spires",
    "ashen_knight": "a hulking ashen knight in scorched black plate armour with a burning greatsword",
    # board encounters
    "mirefang": "Mirefang, an enormous crocodilian bog lurker boss rising from a misty swamp, jaws wide",
    "gnarlbark": "Old Gnarlbark, an ancient towering walking oak treant boss with a furious face in its bark, glowing amber eyes",
    "khaz": "Sandreaver Khaz, a colossal sand-wurm rider warlord boss in golden armour atop a giant sandworm",
    "vaelthrax": "Vaelthrax the Cinder Wyrm, a colossal ancient black-and-crimson dragon wreathed in fire atop a volcano, final boss",
    "bandit_chief": "Bandit Chief Varro, a scarred bandit leader with an eyepatch, fur mantle and heavy crossbow in a forest camp",
}
for mid, desc in MONSTERS.items():
    ASSETS.append({"id": f"mon_{mid}", "model": FLASH, "ar": "1:1", "res": "1K", "prompt": STYLE + " " + MONSTER + desc + "."})

ICONS = {
    "res_scroll": "a rolled magic scroll with a wax seal and faint blue glow",
    "res_book": "an open ancient spellbook with glowing runes rising from its pages",
    "res_heal_small": "a small round red healing potion flask",
    "res_heal_large": "a large ornate red healing potion bottle with golden fittings",
    "res_discovery": "a red treasure-map arrow marker pointing down onto a map",
    "res_flight": "a swift silver griffin in flight with spread wings",
    "res_market": "a wooden merchant chest overflowing with goods and coins",
    "res_quest": "a bold golden exclamation-mark shaped quest scroll pin",
    "disc_gold": "a stack of shining gold coins",
    "disc_rune": "a smooth grey hearth stone engraved with a glowing blue homeward rune",
    "disc_eye": "a mystical seer's eye amulet on a red cord",
    "disc_boots": "a pair of brass gear-winged boots with small rocket thrusters",
    "disc_peddler": "a wandering peddler's backpack with trinkets",
    "disc_ambush": "a shadowy hooded assassin leaping from bushes",
    "disc_map": "a torn and misleading treasure map with a wrong red X",
    "disc_leech": "a draining purple mana leech creature",
    "disc_blight": "a sickly green-purple blight skull orb",
    "disc_keg": "a black powder keg with a lit sparking fuse",
    "icon_weapon": "a crossed sword and axe",
    "icon_armor": "a steel breastplate",
    "icon_bag": "a leather adventurer's satchel",
    "icon_valor": "a golden laurel medal with a star",
}
# Level-up portraits: edits of the base portrait, same person, visibly stronger at each level.
LEVEL_KEEP = ("Edit this portrait of the same character. Keep the exact same face, species, hair, skin tone, body build, pose and "
              "framing, and the same painted fantasy art style, so they are instantly recognisable. ")
LEVEL_UP = {
    "kaelen": [
        "Green level veteran: dented plate reinforced with mossy green enamel trims, a green cloak, a heater shield bearing a sunburst, faint green glow on the sword.",
        "Yellow level champion: ornate gilded gold-and-blue plate with sunburst engravings, golden laurel pauldrons, crimson cape, the longsword radiates warm golden light, slightly grander heroic stance.",
        "Red level legend: legendary sun-forged plate glowing with molten gold seams, a radiant halo of sunfire behind him, flaming crimson-gold cape, blazing holy greatsword, embers and light rays, epic triumphant aura.",
    ],
    "sera": [
        "Green level adept: robes gain emerald embroidery and a leafy silver circlet, small floating green star motes orbit the staff crystal.",
        "Yellow level archmage: grand gold-and-midnight robes with star-map patterns, a golden crown of crescent moons, the staff crystal is larger and blazes with golden starlight, constellation sigils in the air.",
        "Red level astral legend: robes of living night sky streaked with crimson nebulae, hair floating upward, eyes glowing white, a huge swirling galaxy and falling comets behind her, the staff erupts with cosmic red-gold energy, epic aura.",
    ],
    "torvald": [
        "Green level veteran: heavier iron mail with green-dyed leather straps, a horned iron helm under his arm or on his belt, war paint in green, the axe notched and bigger.",
        "Yellow level warlord: massive gold-trimmed black iron armour with skull trophies, a fur mantle, his ember tattoos glow brightly orange-gold, the great axe has a golden runed blade.",
        "Red level legend: colossal obsidian armour cracked with glowing lava veins, eyes blazing fire, the ember tattoos burn like magma, the huge axe wreathed in roaring flames, volcanic eruption and ash storm behind him, epic aura.",
    ],
    "nyx": [
        "Green level tracker: a forest-green hooded cloak lined with feathers, upgraded leather with green fletching, a quiver of green-glowing arrows.",
        "Yellow level master huntress: ornate gold-trimmed crimson armour, a golden mask-visor, a recurve bow of gold and black wood, the arrow burns golden-white, sparks swirling.",
        "Red level legend: a cloak that turns into living flame and burning moth wings at the edges, glowing molten eyes, a legendary phoenix bow drawn with a blazing arrow, a storm of fire moths behind her, epic aura.",
    ],
}
for hid, lvls in LEVEL_UP.items():
    for i, desc in enumerate(lvls, start=1):
        ASSETS.append({"id": f"hero_{hid}_l{i}", "model": PRO, "ar": "3:4", "res": "1K", "ref": f"hero_{hid}",
                       "prompt": LEVEL_KEEP + "Show the character after levelling up — " + desc +
                       " The change in gear and aura must be obvious at a glance. No text, no frame."})

for iid, desc in ICONS.items():
    ASSETS.append({"id": iid, "model": FLASH, "ar": "1:1", "res": "512px", "prompt": desc.capitalize() + ". " + ICON})


def generate(asset: dict, key: str, force: bool) -> str:
    path = OUT / f"{asset['id']}.png"
    if path.exists() and not force:
        return f"skip {asset['id']}"
    parts_in = [{"text": asset["prompt"]}]
    if asset.get("ref"):
        ref = OUT / f"{asset['ref']}.png"
        parts_in.insert(0, {"inlineData": {"mimeType": "image/png", "data": base64.b64encode(ref.read_bytes()).decode()}})
    body = {
        "contents": [{"parts": parts_in}],
        "generationConfig": {
            "responseModalities": ["TEXT", "IMAGE"],
            "imageConfig": {"aspectRatio": asset["ar"], "imageSize": asset["res"]},
        },
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{asset['model']}:generateContent"
    last = ""
    for attempt in range(3):
        req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                     headers={"Content-Type": "application/json", "x-goog-api-key": key})
        try:
            with urllib.request.urlopen(req, timeout=240) as resp:
                data = json.loads(resp.read())
        except urllib.error.HTTPError as exc:
            last = f"HTTP {exc.code}: {exc.read()[:300]!r}"
            if exc.code in (400, 401, 403):
                break
            continue
        except Exception as exc:  # network/timeouts
            last = repr(exc)
            continue
        parts = (data.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        imgs = [p["inlineData"]["data"] for p in parts if "inlineData" in p]
        if imgs:
            path.write_bytes(base64.b64decode(imgs[-1]))
            return f"ok   {asset['id']}"
        last = "no image: " + json.dumps(data)[:300]
    return f"FAIL {asset['id']}: {last}"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()
    if args.list:
        print("\n".join(a["id"] for a in ASSETS))
        return 0
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        print("GEMINI_API_KEY missing", file=sys.stderr)
        return 1
    OUT.mkdir(exist_ok=True)
    todo = ASSETS
    if args.only:
        wanted = set(args.only.split(","))
        todo = [a for a in ASSETS if a["id"] in wanted]
    with ThreadPoolExecutor(args.workers) as pool:
        for line in pool.map(lambda a: generate(a, key, args.force), todo):
            print(line, flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
