"""Extract and assemble the 4 independent parts of #118 运粮卸粮拖拉机 (grain-cart-tractor)."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(r"d:\zianzan")
SRC_DIR = ROOT / "art-source" / "puzzle" / "grain-cart-tractor"
DIST_DIR = ROOT / "dist" / "puzzle" / "grain-cart-tractor"
SCRATCH_DIR = Path(r"C:\Users\jucha\.gemini\antigravity\brain\e3072de7-793e-4d3e-b1cc-5d8529816399\scratch")

DIST_DIR.mkdir(parents=True, exist_ok=True)
SCRATCH_DIR.mkdir(parents=True, exist_ok=True)


def key_green_rgba(rgb_img: Image.Image) -> Image.Image:
    """High-precision chroma-key green (#00FF00) matting with neutral-safe & red-safe despill."""
    arr = np.asarray(rgb_img.convert("RGB"), dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    max_rb = np.maximum(r, b)
    min_rb = np.minimum(r, b)
    g_ex = g - max_rb

    lo = 0.035
    is_red_edge = (r > b + 0.18) & (g_ex > 0.02)
    hi = np.where(is_red_edge, 0.52, 0.88)
    alpha = np.clip(1.0 - (g_ex - lo) / (hi - lo), 0.0, 1.0)

    # Remove residual weak pure-green fringe
    pure_green_halo = (g_ex > 0.28) & (max_rb < 0.22)
    alpha = np.where(pure_green_halo, np.clip(alpha * 0.30, 0.0, 1.0), alpha)

    safe_a = np.where(alpha > 0.06, alpha, 1.0)
    fg_r = np.where(alpha > 0.06, np.clip(r / safe_a, 0.0, 1.0), 0.0)
    fg_b = np.where(alpha > 0.06, np.clip(b / safe_a, 0.0, 1.0), 0.0)

    raw_fg_g = np.where(alpha > 0.06, np.clip((g - (1.0 - alpha)) / safe_a, 0.0, 1.0), 0.0)
    fg_max_rb = np.maximum(fg_r, fg_b)
    fg_min_rb = np.minimum(fg_r, fg_b)
    is_neutral = (fg_max_rb - fg_min_rb) < 0.16

    spill_mask = g_ex > 0.02
    neutral_g = 0.5 * (fg_r + fg_b)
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

    alpha = np.where(alpha < 0.04, 0.0, alpha)

    rgba = np.stack([out_r, out_g, out_b, alpha], axis=-1)
    rgba_u8 = np.clip(np.round(rgba * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(rgba_u8, "RGBA")


def clean_crop(rgba: Image.Image, min_alpha: int = 12) -> Image.Image:
    """Remove tiny isolated specks (< 25 px) and return tightly cropped RGBA."""
    arr = np.asarray(rgba).copy()
    mask = arr[:, :, 3] >= min_alpha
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
    keep_img = Image.fromarray((keep.astype(np.uint8) * 255), "L").filter(ImageFilter.MaxFilter(3))
    keep_dil = np.asarray(keep_img) > 0
    arr[~keep_dil, 3] = 0
    arr[arr[:, :, 3] == 0, :3] = 0

    nz_y, nz_x = np.where(arr[:, :, 3] > 0)
    y0, y1 = int(nz_y.min()), int(nz_y.max()) + 1
    x0, x1 = int(nz_x.min()), int(nz_x.max()) + 1
    return Image.fromarray(arr[y0:y1, x0:x1], "RGBA")


def point_in_poly_mask(w: int, h: int, poly: list[list[int]]) -> np.ndarray:
    mask_img = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask_img).polygon([tuple(pt) for pt in poly], fill=255)
    return np.asarray(mask_img) > 0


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
    raw_regions = {
        "grainCartTractor": sheet.crop((25, 25, 645, 480)),
        "grainCartHopper":  sheet.crop((655, 25, 1225, 380)),
        "grainCartChassis": sheet.crop((25, 595, 650, 800)),
        "grainCartAuger":   sheet.crop((735, 395, 1095, 815)),
    }

    extracted = {}
    for pid, region in raw_regions.items():
        cleaned = clean_crop(key_green_rgba(region))
        extracted[pid] = cleaned
        print(f"Extracted {pid:18s}: {cleaned.size}")

    # Scale & position matching whole.jpg proportions at sharp ~1:1 native pixel resolution
    specs = {
        "grainCartTractor": {"scale": 1.00, "x": 0,   "y": 124},
        "grainCartChassis": {"scale": 1.00, "x": 556, "y": 328},
        "grainCartHopper":  {"scale": 0.99, "x": 624, "y": 91},
        "grainCartAuger":   {"scale": 1.00, "x": 484, "y": 0},
    }

    scaled = {}
    placements = {}
    for pid, sp in specs.items():
        im = extracted[pid]
        nw = round(im.width * sp["scale"])
        nh = round(im.height * sp["scale"])
        scaled[pid] = im.resize((nw, nh), Image.Resampling.LANCZOS) if sp["scale"] != 1.0 else im
        placements[pid] = (sp["x"], sp["y"])

    # Normalize so min_x=0, min_y=0
    min_x = min(x for x, _ in placements.values())
    min_y = min(y for _, y in placements.values())
    placements = {pid: (x - min_x, y - min_y) for pid, (x, y) in placements.items()}

    canvas_w = max(placements[pid][0] + scaled[pid].width for pid in scaled)
    canvas_h = max(placements[pid][1] + scaled[pid].height for pid in scaled)
    print(f"\nAssembled canvas: {canvas_w} x {canvas_h}")

    # Layer order back-to-front:
    # 1) grainCartChassis (far tire & far steel beam sit BEHIND hopper)
    # 2) grainCartHopper  (sits inside trailer bed, covering top of far tire)
    # 3) grainCartTractor (near rear tire cleanly covers tip of drawbar)
    # 4) grainCartAuger   (red boot & tube mount cleanly on front-left of hopper)
    # Plus foreground clip of grainCartChassis (near side beam + near right big wheel) on top of Hopper!
    layers = ["grainCartChassis", "grainCartHopper", "grainCartTractor", "grainCartAuger"]
    tray_order = ["grainCartTractor", "grainCartChassis", "grainCartHopper", "grainCartAuger"]

    for pid in tray_order:
        x, y = placements[pid]
        w, h = scaled[pid].size
        print(f"  {pid:18s} x={x:4d} y={y:4d} w={w:4d} h={h:4d}  right={x+w:4d} bottom={y+h:4d}")

    # Foreground polygon in grainCartChassis local coordinates (w x h) covering ONLY
    # the near steel side beam (right of auger boot) + near right big tire + rear bumper
    cw_ch, ch_ch = scaled["grainCartChassis"].size
    fg_outline = [
        [252, 49],
        [378, 39],
        [385, 0],
        [cw_ch, 0],
        [cw_ch, ch_ch],
        [375, ch_ch],
        [375, 102],
        [252, 96],
    ]

    # Composite full assembled vehicle WITH foreground clip
    full = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    for pid in layers:
        full.alpha_composite(scaled[pid], placements[pid])

    # Apply foreground clip of grainCartChassis over grainCartHopper
    ch_arr = np.asarray(scaled["grainCartChassis"]).copy()
    fg_mask = point_in_poly_mask(cw_ch, ch_ch, fg_outline)
    ch_arr[~fg_mask, 3] = 0
    fg_layer = Image.fromarray(ch_arr, "RGBA")
    full.alpha_composite(fg_layer, placements["grainCartChassis"])

    # QA 1: Light & dark full composite
    qa = Image.new("RGB", (canvas_w + 80, canvas_h * 2 + 120), (245, 242, 236))
    d = ImageDraw.Draw(qa)
    d.rectangle([0, canvas_h + 60, canvas_w + 80, canvas_h * 2 + 120], fill=(32, 42, 56))
    qa.paste(full, (40, 30), full)
    qa.paste(full, (40, canvas_h + 90), full)
    qa.save(SCRATCH_DIR / "gc-qa-assembled.png")

    # QA 2: Workshop preview
    ws = Image.open(ROOT / "dist" / "puzzle" / "ui" / "workshop-studio.webp").convert("RGBA")
    ws_w, ws_h = ws.size
    fit_s = min((ws_w * 0.78) / canvas_w, (ws_h * 0.62) / canvas_h)
    veh_ws = full.resize((round(canvas_w * fit_s), round(canvas_h * fit_s)), Image.Resampling.LANCZOS)
    ws.alpha_composite(veh_ws, ((ws_w - veh_ws.width) // 2, (ws_h - veh_ws.height) // 2 - 20))
    ws.convert("RGB").save(SCRATCH_DIR / "gc-qa-workshop.png")

    # QA 3: Zoomed seams (Hitch/PTO, Auger-on-Hopper, Near Wheel-over-Hopper, Cab glass on dark bg)
    dark_full = Image.new("RGBA", (canvas_w, canvas_h), (36, 48, 64, 255))
    dark_full.alpha_composite(full, (0, 0))
    seams = Image.new("RGB", (1200, 620), (36, 48, 64))
    sd = ImageDraw.Draw(seams)
    crops = [
        ("Tractor-Hitch & PTO seam", (490, 310, 770, 500)),
        ("Auger boot & strut on Hopper", (580, 150, 860, 420)),
        ("Near wheel & beam over Hopper", (760, 300, 1150, 505)),
        ("Cab glass & hood on dark bg", (100, 115, 520, 360)),
    ]
    for idx, (label, box) in enumerate(crops):
        x0, y0, x1, y1 = max(0, box[0]), max(0, box[1]), min(canvas_w, box[2]), min(canvas_h, box[3])
        c = dark_full.crop((x0, y0, x1, y1)).convert("RGB")
        s = min(560 / c.width, 260 / c.height)
        c2 = c.resize((round(c.width * s), round(c.height * s)), Image.Resampling.NEAREST)
        ox = (idx % 2) * 600 + 20
        oy = (idx // 2) * 310 + 30
        sd.text((ox, oy - 20), label, fill=(255, 240, 180))
        seams.paste(c2, (ox, oy))
    seams.save(SCRATCH_DIR / "gc-qa-seams.png")

    # QA 4: 4 individual parts preview
    tray_prev = Image.new("RGB", (1400, 380), (248, 242, 230))
    td = ImageDraw.Draw(tray_prev)
    for i, pid in enumerate(tray_order):
        im = scaled[pid]
        s = min(310 / im.width, 300 / im.height)
        rim = im.resize((round(im.width * s), round(im.height * s)), Image.Resampling.LANCZOS)
        ox = i * 350 + (350 - rim.width) // 2
        oy = 40 + (320 - rim.height) // 2
        td.rectangle([i * 350 + 10, 10, (i + 1) * 350 - 10, 370], outline=(180, 145, 95), width=2)
        td.text((i * 350 + 20, 18), pid, fill=(70, 48, 24))
        tray_prev.paste(rim, (ox, oy), rim)
    tray_prev.save(SCRATCH_DIR / "gc-qa-parts.png")
    tray_prev.save(SRC_DIR / "parts-preview.jpg", "JPEG", quality=92)

    # Save dist WebP parts, HD thumbnail, and model.json
    part_names = {
        "grainCartTractor": "拖拉机",
        "grainCartChassis": "拖车底盘",
        "grainCartHopper":  "大粮斗",
        "grainCartAuger":   "卸粮长管",
    }
    parts_meta = []
    for pid in tray_order:
        out_webp = DIST_DIR / f"{pid}.webp"
        save_lossless_webp(scaled[pid], out_webp)
        x, y = placements[pid]
        w, h = scaled[pid].size
        parts_meta.append({
            "id": pid,
            "name": part_names[pid],
            "file": f"puzzle/grain-cart-tractor/{pid}.webp",
            "x": x,
            "y": y,
            "w": w,
            "h": h,
        })

    thumb_path = ROOT / "dist" / "puzzle" / "grain-cart-tractor.webp"
    save_lossy_webp(full, thumb_path, max_edge=800, quality=88)
    print(f"Thumbnail size: {thumb_path.stat().st_size / 1024:.1f} KB")

    model = {
        "id": "grain-cart-tractor",
        "name": "运粮卸粮拖拉机",
        "width": canvas_w,
        "height": canvas_h,
        "parts": parts_meta,
        "layers": layers,
        "foreground": {
            "part": "grainCartChassis",
            "withPart": "grainCartHopper",
            "outline": fg_outline,
        },
        "intro": "grainCartIntro",
        "uniformTargets": True,
        "grounded": True,
        "group": "farm",
    }
    (DIST_DIR / "model.json").write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (SRC_DIR / "assembly.json").write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Wrote model.json and all 4 lossless WebP sprites.")


if __name__ == "__main__":
    main()
