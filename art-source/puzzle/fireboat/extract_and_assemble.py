"""Extract and assemble the 4 independent parts of #117 消防船 (fireboat) from component-sheet.png."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(r"d:\zianzan")
SRC_DIR = ROOT / "art-source" / "puzzle" / "fireboat"
DIST_DIR = ROOT / "dist" / "puzzle" / "fireboat"
SCRATCH_DIR = Path(r"C:\Users\jucha\.gemini\antigravity\brain\e3072de7-793e-4d3e-b1cc-5d8529816399\scratch")

DIST_DIR.mkdir(parents=True, exist_ok=True)
SCRATCH_DIR.mkdir(parents=True, exist_ok=True)


def key_green_rgba(rgb_img: Image.Image) -> Image.Image:
    """High-precision chroma-key green (#00FF00) matting with neutral-safe spill suppression."""
    arr = np.asarray(rgb_img.convert("RGB"), dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    max_rb = np.maximum(r, b)
    min_rb = np.minimum(r, b)
    # Green excess: ~1.0 on pure #00FF00, <= 0 on red, orange, golden-yellow, blue, white, gray, black
    g_ex = g - max_rb

    # Physically accurate linear alpha estimate for neutral/warm/blue foreground on (0, 1, 0):
    # For neutral white/gray (v, v, v) blended with green (0, 1, 0), g_ex == (1 - alpha) exactly!
    # For saturated red/blue (where fg_g << max_rb), g_ex reaches 0 earlier, so tighten hi on chromatic edges
    # to eliminate any 1px olive fringe on the red bulwark rim.
    lo = 0.035
    is_red_edge = (r > b + 0.18) & (g_ex > 0.02)
    hi = np.where(is_red_edge, 0.52, 0.88)
    alpha = np.clip(1.0 - (g_ex - lo) / (hi - lo), 0.0, 1.0)
    # Cleanly remove residual weak green halo pixels (high green, very low red & blue)
    pure_green_halo = (g_ex > 0.28) & (max_rb < 0.22)
    alpha = np.where(pure_green_halo, np.clip(alpha * 0.30, 0.0, 1.0), alpha)

    # Un-premultiply foreground color on semi-transparent edge pixels
    safe_a = np.where(alpha > 0.06, alpha, 1.0)
    fg_r = np.where(alpha > 0.06, np.clip(r / safe_a, 0.0, 1.0), 0.0)
    fg_b = np.where(alpha > 0.06, np.clip(b / safe_a, 0.0, 1.0), 0.0)

    # Neutral-safe green recovery:
    # Subtract background green contribution (1 - alpha), cap at max(fg_r, fg_b) to remove green spill,
    # AND floor at avg(fg_r, fg_b) on low-chroma / neutral pixels so white/gray masts NEVER turn pink/magenta!
    raw_fg_g = np.where(alpha > 0.06, np.clip((g - (1.0 - alpha)) / safe_a, 0.0, 1.0), 0.0)
    fg_max_rb = np.maximum(fg_r, fg_b)
    fg_min_rb = np.minimum(fg_r, fg_b)
    is_neutral = (fg_max_rb - fg_min_rb) < 0.16

    spill_mask = g_ex > 0.02
    # On neutral edge pixels (white masts, railings, windshield, gray base): match R/B average cleanly
    neutral_g = 0.5 * (fg_r + fg_b)
    # On red edge pixels, cap green tighter (red hull has very low green) so zero olive fringe remains
    red_cap = np.minimum(fg_b + 0.14, fg_max_rb)
    chroma_g = np.where(is_red_edge, np.clip(raw_fg_g, 0.0, red_cap), np.clip(raw_fg_g, 0.0, fg_max_rb))
    edge_g = np.where(is_neutral, neutral_g, chroma_g)

    opaque = alpha >= 0.995
    opaque_neutral = (max_rb - min_rb) < 0.14
    opaque_g = np.where(
        spill_mask,
        np.where(opaque_neutral, 0.5 * (r + b), np.where(is_red_edge, np.minimum(g, b + 0.14), np.minimum(g, max_rb))),
        g,
    )

    out_r = np.where(opaque, r, fg_r)
    out_b = np.where(opaque, b, fg_b)
    out_g = np.where(opaque, opaque_g, np.where(spill_mask, edge_g, raw_fg_g))

    # Zero out near-zero alpha noise
    alpha = np.where(alpha < 0.04, 0.0, alpha)

    rgba = np.stack([out_r, out_g, out_b, alpha], axis=-1)
    rgba_u8 = np.clip(np.round(rgba * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(rgba_u8, "RGBA")


def clean_crop(rgba: Image.Image, min_alpha: int = 12) -> Image.Image:
    """Remove tiny isolated specks (< 20 px) and return tightly cropped RGBA."""
    arr = np.asarray(rgba).copy()
    mask = arr[:, :, 3] >= min_alpha
    # Keep only significant connected components via simple BFS
    h, w = mask.shape
    visited = np.zeros((h, w), dtype=bool)
    keep = np.zeros((h, w), dtype=bool)
    ys, xs = np.where(mask)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if visited[y0, x0]:
            continue
        stack = [(y0, x0)]
        visited[y0, x0] = True
        comp = []
        while stack:
            cy, cx = stack.pop()
            comp.append((cy, cx))
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    stack.append((ny, nx))
        if len(comp) >= 25:
            for cy, cx in comp:
                keep[cy, cx] = True
    # Zero out specks (keep soft alpha within 1px of kept pixels)
    from PIL import ImageFilter
    keep_img = Image.fromarray((keep.astype(np.uint8) * 255), "L").filter(ImageFilter.MaxFilter(3))
    keep_dil = np.asarray(keep_img) > 0
    arr[~keep_dil, 3] = 0
    arr[arr[:, :, 3] == 0, :3] = 0

    nz_y, nz_x = np.where(arr[:, :, 3] > 0)
    y0, y1 = int(nz_y.min()), int(nz_y.max()) + 1
    x0, x1 = int(nz_x.min()), int(nz_x.max()) + 1
    return Image.fromarray(arr[y0:y1, x0:x1], "RGBA")


def save_lossless_webp(img: Image.Image, out_webp: Path) -> None:
    tmp_png = SCRATCH_DIR / (out_webp.stem + "_tmp.png")
    img.save(tmp_png, "PNG")
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y",
            "-i", str(tmp_png),
            "-c:v", "libwebp", "-lossless", "1", "-quality", "100", "-compression_level", "6",
            str(out_webp),
        ],
        check=True,
    )
    tmp_png.unlink(missing_ok=True)


def save_lossy_webp(img: Image.Image, out_webp: Path, max_edge: int = 800, quality: int = 88) -> None:
    w, h = img.size
    scale = min(1.0, max_edge / max(w, h))
    resized = img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
    tmp_png = SCRATCH_DIR / (out_webp.stem + "_thumb_tmp.png")
    resized.save(tmp_png, "PNG")
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y",
            "-i", str(tmp_png),
            "-c:v", "libwebp", "-lossless", "0", "-quality", str(quality), "-compression_level", "4",
            str(out_webp),
        ],
        check=True,
    )
    tmp_png.unlink(missing_ok=True)


def main() -> None:
    sheet = Image.open(SRC_DIR / "component-sheet.png").convert("RGB")
    # Crop each of the 4 regions generously before chroma-keying
    raw_regions = {
        "fireboatHull": sheet.crop((20, 70, 1230, 345)),
        "fireboatBridge": sheet.crop((40, 365, 375, 750)),
        "fireboatTower": sheet.crop((475, 370, 780, 785)),
        "fireboatRescue": sheet.crop((815, 470, 1220, 770)),
    }

    extracted = {}
    for pid, region in raw_regions.items():
        keyed = key_green_rgba(region)
        cleaned = clean_crop(keyed)
        extracted[pid] = cleaned
        print(f"Extracted {pid}: {cleaned.size}")

    # Scale & position onto hull reference frame (hull at scale 1.0 -> ~1181x243)
    # Place hull with top margin so bridge & tower masts fit cleanly with y >= 0
    hull_img = extracted["fireboatHull"]
    hw, hh = hull_img.size

    # Uniform scale factors chosen to match whole.jpg proportions and seat cleanly on the 3 deck pads
    # Bridge: sits cleanly inside the raised foredeck behind the front bollards and before the deck step
    # Tower: sits centered over mid-deck Pad 2 with zero pad corner peeking out
    # Rescue: sits cleanly over aft-deck Pad 3, clear of the deck winch on the left and stern bollards on the right
    specs = {
        "fireboatBridge": {"scale": 0.84, "hull_dx": 224, "hull_bottom_y": 103},
        "fireboatTower":  {"scale": 0.82, "hull_dx": 539, "hull_bottom_y": 113},
        "fireboatRescue": {"scale": 0.74, "hull_dx": 844, "hull_bottom_y": 109},
    }

    scaled = {"fireboatHull": hull_img}
    rel_pos = {"fireboatHull": (0, 0)}

    for pid, sp in specs.items():
        im = extracted[pid]
        nw = round(im.width * sp["scale"])
        nh = round(im.height * sp["scale"])
        rim = im.resize((nw, nh), Image.Resampling.LANCZOS)
        scaled[pid] = rim
        rel_pos[pid] = (sp["hull_dx"], sp["hull_bottom_y"] - nh)

    # Normalize coordinates so min_x = 0, min_y = 0
    min_x = min(x for x, _ in rel_pos.values())
    min_y = min(y for _, y in rel_pos.values())
    placements = {}
    for pid, (rx, ry) in rel_pos.items():
        placements[pid] = (rx - min_x, ry - min_y)

    canvas_w = max(placements[pid][0] + scaled[pid].width for pid in scaled)
    canvas_h = max(placements[pid][1] + scaled[pid].height for pid in scaled)
    print(f"\nAssembled canvas: {canvas_w} x {canvas_h}")

    order = ["fireboatHull", "fireboatBridge", "fireboatTower", "fireboatRescue"]
    for pid in order:
        x, y = placements[pid]
        w, h = scaled[pid].size
        print(f"  {pid:16s} x={x:4d} y={y:4d} w={w:4d} h={h:4d}  right={x+w:4d} bottom={y+h:4d}")

    # Check horizontal gaps among upper 3 modules
    bx, by = placements["fireboatBridge"]; bw, bh = scaled["fireboatBridge"].size
    tx, ty = placements["fireboatTower"];  tw, th = scaled["fireboatTower"].size
    rx, ry = placements["fireboatRescue"]; rw, rh = scaled["fireboatRescue"].size
    print(f"  Gaps: Bridge->Tower = {tx - (bx + bw)} px, Tower->Rescue = {rx - (tx + tw)} px")

    # Composite full assembled ship (RGBA)
    full = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    for pid in order:
        full.alpha_composite(scaled[pid], placements[pid])

    # Save QA previews:
    # 1) Assembled on light neutral background + on dark slate background (to expose any green halo!)
    qa_sheet = Image.new("RGB", (canvas_w + 80, canvas_h * 2 + 120), (245, 242, 236))
    draw = ImageDraw.Draw(qa_sheet)
    draw.rectangle([0, canvas_h + 60, canvas_w + 80, canvas_h * 2 + 120], fill=(32, 42, 56))
    qa_sheet.paste(full, (40, 30), full)
    qa_sheet.paste(full, (40, canvas_h + 90), full)
    qa_sheet.save(SCRATCH_DIR / "qa-assembled.png")

    # 2) Assembled on actual workshop-studio.webp background!
    ws = Image.open(ROOT / "dist" / "puzzle" / "ui" / "workshop-studio.webp").convert("RGBA")
    ws_w, ws_h = ws.size
    fit_s = min((ws_w * 0.78) / canvas_w, (ws_h * 0.62) / canvas_h)
    ship_ws = full.resize((round(canvas_w * fit_s), round(canvas_h * fit_s)), Image.Resampling.LANCZOS)
    ws.alpha_composite(ship_ws, ((ws_w - ship_ws.width) // 2, (ws_h - ship_ws.height) // 2 - 20))
    ws.convert("RGB").save(SCRATCH_DIR / "qa-workshop.png")

    # 3) 2x Zoomed crops of the 3 deck seams & white mast/railings on dark background
    seams = Image.new("RGB", (1200, 620), (36, 48, 64))
    crops = [
        ("Bridge base seam", (bx - 20, by + bh - 120, bx + bw + 30, by + bh + 45)),
        ("Tower base seam",  (tx - 10, ty + th - 120, tx + tw + 30, ty + th + 45)),
        ("Rescue base seam", (rx - 15, ry + rh - 120, rx + rw + 30, ry + rh + 45)),
        ("Bridge mast edge", (bx + 20, max(0, by - 10), bx + bw - 20, by + 170)),
    ]
    dark_full = Image.new("RGBA", (canvas_w, canvas_h), (36, 48, 64, 255))
    dark_full.alpha_composite(full, (0, 0))
    d_draw = ImageDraw.Draw(seams)
    for idx, (label, box) in enumerate(crops):
        x0, y0, x1, y1 = max(0, box[0]), max(0, box[1]), min(canvas_w, box[2]), min(canvas_h, box[3])
        c = dark_full.crop((x0, y0, x1, y1)).convert("RGB")
        # Scale up to fit 560x270 box
        s = min(560 / c.width, 260 / c.height)
        c2 = c.resize((round(c.width * s), round(c.height * s)), Image.Resampling.NEAREST)
        ox = (idx % 2) * 600 + 20
        oy = (idx // 2) * 310 + 30
        d_draw.text((ox, oy - 20), label, fill=(255, 240, 180))
        seams.paste(c2, (ox, oy))
    seams.save(SCRATCH_DIR / "qa-seams.png")

    # 4) Individual parts preview (4 tiles on light cream background)
    tray_prev = Image.new("RGB", (1400, 380), (248, 242, 230))
    t_draw = ImageDraw.Draw(tray_prev)
    for i, pid in enumerate(order):
        im = scaled[pid]
        s = min(310 / im.width, 300 / im.height)
        rim = im.resize((round(im.width * s), round(im.height * s)), Image.Resampling.LANCZOS)
        ox = i * 350 + (350 - rim.width) // 2
        oy = 40 + (320 - rim.height) // 2
        t_draw.rectangle([i * 350 + 10, 10, (i + 1) * 350 - 10, 370], outline=(180, 145, 95), width=2)
        t_draw.text((i * 350 + 20, 18), pid, fill=(70, 48, 24))
        tray_prev.paste(rim, (ox, oy), rim)
    tray_prev.save(SCRATCH_DIR / "qa-parts.png")
    tray_prev.save(SRC_DIR / "parts-preview.jpg", "JPEG", quality=92)

    # Save dist WebP parts, HD thumbnail, and model.json
    part_names = {
        "fireboatHull": "船体与甲板",
        "fireboatBridge": "驾驶台",
        "fireboatTower": "消防水炮塔",
        "fireboatRescue": "救援艇与吊架",
    }
    parts_meta = []
    for pid in order:
        out_webp = DIST_DIR / f"{pid}.webp"
        save_lossless_webp(scaled[pid], out_webp)
        x, y = placements[pid]
        w, h = scaled[pid].size
        parts_meta.append({
            "id": pid,
            "name": part_names[pid],
            "file": f"puzzle/fireboat/{pid}.webp",
            "x": x,
            "y": y,
            "w": w,
            "h": h,
        })

    # HD thumbnail (<= 112 KB, 800px max edge, matching rebuild-hd-thumbnails.mjs)
    thumb_path = ROOT / "dist" / "puzzle" / "fireboat.webp"
    save_lossy_webp(full, thumb_path, max_edge=800, quality=88)
    print(f"Thumbnail size: {thumb_path.stat().st_size / 1024:.1f} KB")

    model = {
        "id": "fireboat",
        "name": "消防船",
        "width": canvas_w,
        "height": canvas_h,
        "parts": parts_meta,
        "layers": order,
        "intro": "fireboatIntro",
        "uniformTargets": True,
        "group": "marine",
    }
    (DIST_DIR / "model.json").write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (SRC_DIR / "assembly.json").write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Wrote model.json and all 4 lossless WebP sprites.")


if __name__ == "__main__":
    main()
