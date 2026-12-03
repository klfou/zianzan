"""Build the selection pictures and fitted puzzle pieces from the registered vehicle art."""
import json
import math
from pathlib import Path
import subprocess
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
OUT = DIST / "puzzle"
OUT.mkdir(exist_ok=True)
# Only the approved reference and individually repainted vehicles belong on the shelf.
query = """
import {fleet} from './dist/excavator/chapter.mjs';
import {lines} from './dist/excavator/audio.mjs';
console.log(JSON.stringify([fleet.excavator, lines]));
"""
reference, lines = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", query], cwd=ROOT))
art = DIST / "excavator/art"
model = json.loads((art / reference["file"]).read_text("utf8"))
canvas = Image.new("RGBA", (model["width"], model["height"]))
by_id = {part["id"]: part for part in model["parts"]}
for identifier in model["layers"]:
    part = by_id[identifier]
    bitmap = Image.open(art/part["file"]).convert("RGBA")
    bitmap = bitmap.resize((round(part["w"]),round(part["h"])),Image.Resampling.LANCZOS)
    canvas.alpha_composite(bitmap,(round(part["x"]),round(part["y"])))
    part["file"] = "excavator/art/"+part["file"]
    part["name"] = reference["names"][identifier]
    part.pop("pivot",None)
canvas.thumbnail((420,230),Image.Resampling.LANCZOS)
canvas.save(OUT/"excavator.webp",quality=88)
model.update(id="excavator",name=reference["name"],intro="intro",number=1)
cards=[model]
# Append newly released puzzles here to preserve children's familiar numbers.
for number, identifier in enumerate(["wheel-trencher", "tipper", "mixer", "roller", "loader", "bucket-truck", "crawler-dozer", "forklift", "truck-crane", "vacuum-sweeper", "pump-truck", "timber-truck", "sprinkler-truck", "log-grapple", "paving-machine", "sewer-vacuum-truck", "plow-truck", "scissor-lift", "motor-grader", "skid-steer", "backhoe-loader", "rotary-piling-rig", "twin-drill-jumbo", "port-reach-stacker", "articulated-hauler", "mining-truck", "grain-combine", "reversible-plough", "rice-transplanter", "round-baler", "rear-load-refuse-truck", "hooklift-refuse-truck", "sealed-refuse-tipper", "integral-side-loader", "kitchen-waste-collector", "swing-arm-skip-truck", "front-fork-refuse-truck", "fire-water-tender", "turntable-ladder-engine", "water-tower-engine", "lowbed-transporter", "refrigerated-truck", "double-deck-car-carrier", "asphalt-distributor", "tracked-mobile-crusher", "sugarcane-harvester", "demolition-robot", "wrecking-ball-crane", "crawler-roadheader", "hydraulic-pile-breaker", "crewed-lunar-rover", "comms-satellite", "wind-turbine", "surface-miner", "modular-space-station", "space-shuttle", "rocket-launch-platform", "armored-clearance-vehicle", "bin-transport-trailer", "leaf-vacuum-truck", "landfill-compactor", "garden-grapple-truck", "split-compartment-collector", "mesh-cage-tipper", "front-broom-maintenance-truck", "sanitation-tricycle", "tail-lift-bin-truck", "crane-bin-collector", "refuse-transfer-semitrailer", "beach-sand-cleaner", "magnetic-road-sweeper", "pneumatic-waste-collector", "compact-twin-brush-sweeper", "hedge-cutter-tractor", "post-hole-digger-tractor", "snow-blower-tractor", "tractor-drawn-scraper", "forestry-mulcher-tractor", "tree-spade-tractor", "rock-picker-tractor", "cable-reel-tractor", "walking-tractor", "steam-tractor", "articulated-4wd-tractor", "tricycle-row-crop-tractor", "rotary-tiller-tractor", "chain-trencher-tractor", "walking-tractor-potato-digger", "orchard-sprayer-tractor", "four-row-planter-tractor", "wheel-rake-tractor", "twin-disc-spreader-tractor", "wood-chipper-tractor", "ring-roller-tractor"], start=2):
    manifest = OUT / identifier / "model.json"
    card=json.loads(manifest.read_text("utf8"))
    assert card["id"] == manifest.parent.name
    card["number"] = number
    cards.append(card)
    (OUT/(card["id"]+".webp")).write_bytes((manifest.parent/"preview.webp").read_bytes())
# Released 2.5D puzzles added on the live site after entry 95. Their preview
# artwork is already rendered; don't regenerate it or silently truncate the shelf.
additions = json.loads((Path(__file__).with_name("puzzle-catalog-additions.json")).read_text("utf8"))
registered = {card["id"] for card in cards}
for card in additions:
    if card["number"] != len(cards) + 1 or card["id"] in registered:
        raise ValueError(f"Invalid release order or duplicate puzzle: {card['id']}")
    for asset in [OUT / (card["id"] + ".webp"), *(DIST / p["file"] for p in card["parts"])]:
        if not asset.is_file():
            raise FileNotFoundError(asset)
    if card.get("guide") and not (DIST / card["guide"]).is_file():
        raise FileNotFoundError(card["guide"])
    registered.add(card["id"])
    cards.append(card)
for card in cards:
    clips = [card["intro"], *(part["id"] for part in card["parts"])]
    for clip in clips:
        if not (DIST / "excavator/audio" / (clip + ".wav")).is_file():
            raise FileNotFoundError(f"{card['id']}: {clip}.wav")
    card["voiceLines"] = {clip: lines[clip] for clip in clips}
(OUT/"vehicles.json").write_text(json.dumps(cards,ensure_ascii=False,separators=(",",":")),"utf8")
print(len(cards),"puzzles")
