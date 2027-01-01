"""Build the runtime puzzle catalog from unified per-vehicle model.json manifests and sync cache versions."""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
DIST = ROOT / "dist"
PUZZLE = DIST / "puzzle"
AUDIO = PUZZLE / "audio"

VALID_GROUPS = {"construction", "farm", "sanitation", "transport", "special", "rescue", "marine"}
COMPLETION_CLIPS = (
    "puzzleComplete",
    "puzzleComplete2",
    "puzzleComplete3",
    "puzzleComplete4",
    "puzzleComplete5",
    "puzzleComplete6",
    "puzzleComplete7",
    "puzzleComplete8",
    "puzzleFaster",
    "puzzleFaster2",
    "puzzleSteady",
    "puzzleCareful",
)


def sync_app_version(version: str) -> None:
    """Keep the single APP_VERSION synchronized across HTML, Service Worker, and runtime config."""
    index_path = DIST / "index.html"
    index_text = index_path.read_text("utf8")
    index_next = re.sub(
        r"(game\.(?:css|mjs)\?v=)[A-Za-z0-9._-]+",
        rf"\g<1>{version}",
        index_text,
    )
    if index_next != index_text:
        index_path.write_text(index_next, "utf8")

    sw_path = DIST / "sw.js"
    sw_text = sw_path.read_text("utf8")
    sw_next = re.sub(
        r'(const APP_VERSION = ")[A-Za-z0-9._-]+(")',
        rf"\g<1>{version}\g<2>",
        sw_text,
    )
    if sw_next != sw_text:
        sw_path.write_text(sw_next, "utf8")

    config_path = PUZZLE / "modules/config.mjs"
    config_text = config_path.read_text("utf8")
    config_next = re.sub(
        r'(export const APP_VERSION = ")[A-Za-z0-9._-]+(")',
        rf"\g<1>{version}\g<2>",
        config_text,
    )
    if config_next != config_text:
        config_path.write_text(config_next, "utf8")


def build_catalog(version: str | None = None) -> int:
    order = json.loads((SCRIPTS / "catalog-order.json").read_text("utf8"))
    voice_lines = json.loads((SCRIPTS / "voice-lines.json").read_text("utf8"))

    version_file = SCRIPTS / "app-version.txt"
    if version:
        version_file.write_text(version.strip() + "\n", "utf8")
    resolved_version = (version or version_file.read_text("utf8")).strip()

    for clip in COMPLETION_CLIPS:
        if not (AUDIO / f"{clip}.wav").is_file():
            raise FileNotFoundError(f"Missing completion clip: {clip}.wav")

    cards = []
    seen = set()

    for number, identifier in enumerate(order, start=1):
        if identifier in seen:
            raise ValueError(f"Duplicate vehicle id in catalog-order.json: {identifier}")
        seen.add(identifier)

        manifest = PUZZLE / identifier / "model.json"
        if not manifest.is_file():
            raise FileNotFoundError(f"Missing model manifest: {manifest}")

        card = json.loads(manifest.read_text("utf8"))
        if card.get("id") != identifier:
            raise ValueError(f"Manifest id mismatch in {manifest}: {card.get('id')} != {identifier}")

        group = card.get("group")
        if group not in VALID_GROUPS:
            raise ValueError(f"Invalid group for {identifier}: {group!r}")

        preview = PUZZLE / f"{identifier}.webp"
        if not preview.is_file():
            raise FileNotFoundError(f"Missing preview thumbnail: {preview}")

        for part in card["parts"]:
            asset_path = DIST / part["file"]
            if not asset_path.is_file():
                raise FileNotFoundError(f"Missing part asset for {identifier}: {asset_path}")

        for extra_field in ("guide", "completedView"):
            if card.get(extra_field):
                extra_path = DIST / card[extra_field]
                if not extra_path.is_file():
                    raise FileNotFoundError(f"Missing {extra_field} for {identifier}: {extra_path}")

        clips = [card["intro"], *(part["id"] for part in card["parts"])]
        for clip in clips:
            wav = AUDIO / f"{clip}.wav"
            if not wav.is_file():
                raise FileNotFoundError(f"Missing audio WAV for {identifier}: {wav}")
            if not isinstance(voice_lines.get(clip), str) or not voice_lines[clip].strip():
                raise KeyError(f"Missing voice line script in voice-lines.json: {identifier}.{clip}")

        card.pop("voiceLines", None)
        card["introText"] = voice_lines[card["intro"]].strip()
        card["number"] = number
        cards.append(card)

    (PUZZLE / "vehicles.json").write_text(
        json.dumps(cards, ensure_ascii=False, separators=(",", ":")),
        "utf8",
    )
    sync_app_version(resolved_version)
    print(f"Built {len(cards)} puzzles (version: {resolved_version})")
    return len(cards)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", help="Optional new APP_VERSION to set and synchronize")
    args = parser.parse_args()
    build_catalog(args.version)
