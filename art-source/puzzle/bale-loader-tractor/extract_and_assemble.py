"""Extract and assemble the 4 independent parts of #122 前装抱草拖拉机 (bale-loader-tractor)."""
from __future__ import annotations

import json
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(r"d:\zianzan")
SRC_DIR = ROOT / "art-source" / "puzzle" / "bale-loader-tractor"
DIST_DIR = ROOT / "dist" / "puzzle" / "bale-loader-tractor"
SCRATCH_DIR = Path(r"C:\Users\vm\.gemini\antigravity\brain\bfdbf388-4ad6-463c-992a-9f80ece08c19\scratch")

DIST_DIR.mkdir(parents=True, exist_ok=True)
SCRATCH_DIR.mkdir(parents=True, exist_ok=True)


def key_magenta_rgba(rgb_img: Image.Image) -> Image.Image:
    """High-precision pure magenta (#FF00FF) chroma-key matting with clean neutral/yellow/blue despill."""
    arr = np.asarray(rgb_img.convert("RGB"), dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    min_rb = np.minimum(r, b)
    m_ex = min_rb - g

    lo = 0.04
    hi = 0.86
    alpha = np.clip(1.0 - (m_ex - lo) / (hi - lo), 0.0, 1.0)

    # Suppress only bright pure-magenta halos, keeping dark charcoal edges 100% solid
    pure_magenta_halo = (m_ex > 0.50) & (g < 0.14) & (min_rb > 0.65)
    alpha = np.where(pure_magenta_halo, np.clip(alpha * 0.20, 0.0, 1.0), alpha)

    safe_a = np.where(alpha > 0.06, alpha, 1.0)
    fg_g = np.where(alpha > 0.06, np.clip(g / safe_a, 0.0, 1.0), 0.0)
    raw_fg_r = np.where(alpha > 0.06, np.clip((r - (1.0 - alpha)) / safe_a, 0.0, 1.0), 0.0)
    raw_fg_b = np.where(alpha > 0.06, np.clip((b - (1.0 - alpha)) / safe_a, 0.0, 1.0), 0.0)

    spill_mask = m_ex > 0.025
    desp_r = np.where(spill_mask, np.minimum(raw_fg_r, fg_g + np.maximum(0.0, raw_fg_r - raw_fg_b)), raw_fg_r)
    desp_b = np.where(spill_mask, np.minimum(raw_fg_b, fg_g + np.maximum(0.0, raw_fg_b - raw_fg_r)), raw_fg_b)
    neutral_spill = spill_mask & (np.abs(desp_r - desp_b) < 0.10) & (fg_g > 0.5 * (desp_r + desp_b) + 0.02)
    desp_g = np.where(neutral_spill, 0.5 * (desp_r + desp_b), fg_g)

    opaque = alpha >= 0.995
    op_r = np.where(spill_mask, np.minimum(r, g + np.maximum(0.0, r - b)), r)
    op_b = np.where(spill_mask, np.minimum(b, g + np.maximum(0.0, b - r)), b)

    out_r = np.where(opaque, op_r, desp_r)
    out_g = np.where(opaque, g, desp_g)
    out_b = np.where(opaque, op_b, desp_b)
    alpha = np.where(alpha < 0.04, 0.0, alpha)

    rgba = np.stack([out_r, out_g, out_b, alpha], axis=-1)
    rgba_u8 = np.clip(np.round(rgba * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(rgba_u8, "RGBA")


def extract_components(rgba: Image.Image) -> dict[str, Image.Image]:
    """Extract the 4 isolated 2x2 components from component-sheet.png."""
    arr = np.asarray(rgba)
    mask = arr[:, :, 3] >= 12
    h, w = mask.shape
    visited = np.zeros((h, w), dtype=bool)
    comps: list[tuple[float, float, list[tuple[int, int]]]] = []
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not visited[y, x]:
                q = deque([(y, x)])
                visited[y, x] = True
                pts = []
                while q:
                    cy, cx = q.popleft()
                    pts.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                if len(pts) >= 500:
                    ys, xs = zip(*pts)
                    comps.append((float(np.mean(xs)), float(np.mean(ys)), pts))

    assert len(comps) == 4, f"Expected 4 components, got {len(comps)}"
    out: dict[str, Image.Image] = {}
    for cx, cy, pts in comps:
        if cx < w * 0.55 and cy < h * 0.54:
            name = "baleLoadBase"
        elif cx >= w * 0.55 and cy < h * 0.54:
            name = "baleLoadCab"
        elif cx < w * 0.55 and cy >= h * 0.54:
            name = "baleLoadArm"
        else:
            name = "baleLoadBale"
        cmask = np.zeros((h, w), dtype=np.uint8)
        ys, xs = zip(*pts)
        cmask[ys, xs] = 255
        cmask_dil = np.asarray(Image.fromarray(cmask, "L").filter(ImageFilter.MaxFilter(3))) > 0
        sub = arr.copy()
        sub[~cmask_dil, 3] = 0
        sub[sub[:, :, 3] == 0, :3] = 0
        nz_y, nz_x = np.where(sub[:, :, 3] > 0)
        y0, y1 = int(nz_y.min()), int(nz_y.max()) + 1
        x0, x1 = int(nz_x.min()), int(nz_x.max()) + 1
        out[name] = Image.fromarray(sub[y0:y1, x0:x1], "RGBA")
    return out


def point_in_poly_mask(w: int, h: int, poly: list[list[int]]) -> np.ndarray:
    mask_img = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask_img).polygon([tuple(pt) for pt in poly], fill=255)
    return np.asarray(mask_img) > 0


def save_lossless_webp(img: Image.Image, out_webp: Path) -> None:
    img.save(out_webp, "WEBP", lossless=True, quality=100, method=6)


def save_lossy_webp(img: Image.Image, out_webp: Path, max_edge: int = 760, quality: int = 84) -> None:
    w, h = img.size
    scale = min(1.0, max_edge / max(w, h))
    resized = img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
    resized.save(out_webp, "WEBP", lossless=False, quality=quality, method=4)


def clean_hay_edges(rgba: Image.Image) -> Image.Image:
    """Remove subtle pinkish magenta contamination on fine golden hay-bale straw tips."""
    arr = np.asarray(rgba, dtype=np.float32) / 255.0
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    # Pinkish straw tips have elevated R & B relative to G on semi-transparent or warm-edge pixels
    pink_straw = (a > 0.0) & (r > g + 0.11) & (b > g * 0.50) & ((a < 0.99) | ((r - g) > 0.16))
    # Suppress very faint wispy magenta-tinted fringe pixels
    wispy_pink = pink_straw & (a < 0.42) & (b > g * 0.62)
    a = np.where(wispy_pink, a * 0.25, a)
    a = np.where(a < 0.05, 0.0, a)
    # Restore warm golden straw chromaticity on remaining edge pixels
    new_b = np.where(pink_straw, np.minimum(b, g * 0.46), b)
    new_r = np.where(pink_straw, np.minimum(r, g * 1.24 + 0.03), r)
    out = np.stack([new_r, g, new_b, a], axis=-1)
    out[a == 0.0, :3] = 0.0
    return Image.fromarray(np.clip(np.round(out * 255.0), 0, 255).astype(np.uint8), "RGBA")


def main() -> None:
    sheet = Image.open(SRC_DIR / "component-sheet.png").convert("RGB")
    extracted = extract_components(key_magenta_rgba(sheet))
    extracted["baleLoadBale"] = clean_hay_edges(extracted["baleLoadBale"])
    for pid, im in extracted.items():
        print(f"Extracted {pid:18s}: {im.size}")

    # Calibrated placement matching whole.png proportions
    specs = {
        "baleLoadBase": {"scale": 1.32, "x": 270, "y": 46},
        "baleLoadCab":  {"scale": 0.90, "x": 588, "y": 0},
        "baleLoadArm":  {"scale": 0.90, "x": 165, "y": 56},
        "baleLoadBale": {"scale": 0.80, "x": 0,   "y": 90},
    }

    scaled: dict[str, Image.Image] = {}
    placements: dict[str, tuple[int, int]] = {}
    for pid, sp in specs.items():
        im = extracted[pid]
        nw = round(im.width * sp["scale"])
        nh = round(im.height * sp["scale"])
        scaled[pid] = im.resize((nw, nh), Image.Resampling.LANCZOS) if sp["scale"] != 1.0 else im
        placements[pid] = (sp["x"], sp["y"])

    min_x = min(x for x, _ in placements.values())
    min_y = min(y for _, y in placements.values())
    placements = {pid: (x - min_x, y - min_y) for pid, (x, y) in placements.items()}

    canvas_w = max(placements[pid][0] + scaled[pid].width for pid in scaled)
    canvas_h = max(placements[pid][1] + scaled[pid].height for pid in scaled)
    print(f"\nAssembled canvas: {canvas_w} x {canvas_h}")

    layers = ["baleLoadCab", "baleLoadBase", "baleLoadArm", "baleLoadBale"]
    tray_order = ["baleLoadBase", "baleLoadCab", "baleLoadArm", "baleLoadBale"]

    for pid in tray_order:
        x, y = placements[pid]
        w, h = scaled[pid].size
        print(f"  {pid:18s} x={x:4d} y={y:4d} w={w:4d} h={h:4d}  right={x+w:4d} bottom={y+h:4d}")

    # Foreground clip in baleLoadBase local coordinates covering ONLY the sapphire-blue hood
    # section in front of the far-side loader bracket, staying strictly below the near-side hydraulic cylinder!
    bw, bh = scaled["baleLoadBase"].size
    fg_outline = [
        [175, 152],
        [245, 140],
        [274, 156],
        [274, 222],
        [175, 222],
    ]

    full = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    for pid in layers:
        full.alpha_composite(scaled[pid], placements[pid])

    # Apply foreground hood clip over far-side loader arm bracket
    base_arr = np.asarray(scaled["baleLoadBase"]).copy()
    fg_mask = point_in_poly_mask(bw, bh, fg_outline)
    base_arr[~fg_mask, 3] = 0
    full.alpha_composite(Image.fromarray(base_arr, "RGBA"), placements["baleLoadBase"])

    # QA 1: Light & dark composite + whole.png side-by-side
    whole = Image.open(SRC_DIR / "whole.png").convert("RGB")
    whole_fit = whole.resize((canvas_w, round(whole.height * canvas_w / whole.width)), Image.Resampling.LANCZOS)
    qa = Image.new("RGB", (canvas_w * 2 + 100, canvas_h * 2 + 120), (245, 242, 236))
    d = ImageDraw.Draw(qa)
    d.rectangle([0, canvas_h + 60, canvas_w * 2 + 100, canvas_h * 2 + 120], fill=(32, 42, 56))
    qa.paste(full, (30, 30), full)
    qa.paste(whole_fit, (canvas_w + 60, 30))
    qa.paste(full, (30, canvas_h + 90), full)
    qa.save(SCRATCH_DIR / "bl-qa-assembled.png")

    # QA 2: Zoomed seams on dark background
    dark_full = Image.new("RGBA", (canvas_w, canvas_h), (36, 48, 64, 255))
    dark_full.alpha_composite(full, (0, 0))
    seams = Image.new("RGB", (1200, 620), (36, 48, 64))
    sd = ImageDraw.Draw(seams)
    crops = [
        ("Loader Arm Mount on Hood & Chassis", (310, 80, 740, 380)),
        ("Bale Grabber on Loader Front Coupler", (80, 90, 500, 380)),
        ("Cab on Hood & Rear Fender", (520, 0, 980, 350)),
        ("Hay Bale Outline on Dark BG", (0, 80, 360, 370)),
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
    seams.save(SCRATCH_DIR / "bl-qa-seams.png")

    # QA 3: 4 individual parts preview
    tray_prev = Image.new("RGB", (1400, 380), (248, 242, 230))
    td = ImageDraw.Draw(tray_prev)
    for i, pid in enumerate(tray_order):
        im = scaled[pid]
        s = min(310 / im.width, 300 / im.height)
        rim = im.resize((round(im.width * s), round(im.height * s)), Image.Resampling.LANCZOS)
        ox = i * 350 + (350 - rim.width) // 2
        oy = 40 + (320 - rim.height) // 2
        td.rectangle([i * 350 + 10, 10, (i + 1) * 350 - 10, 370], outline=(180, 145, 95), width=2)
        td.text((i * 350 + 20, 18), f"{pid} ({im.width}x{im.height})", fill=(70, 48, 24))
        tray_prev.paste(rim, (ox, oy), rim)
    tray_prev.save(SCRATCH_DIR / "bl-qa-parts.png")
    tray_prev.save(SRC_DIR / "parts-preview.jpg", "JPEG", quality=92)

    # Export 4 lossless WebP sprites, HD thumbnail, model.json, and assembly.json
    part_names = {
        "baleLoadBase": "拖拉机底盘",
        "baleLoadCab":  "驾驶室",
        "baleLoadArm":  "前装载臂",
        "baleLoadBale": "抱草爪和圆草捆",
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
            "file": f"puzzle/bale-loader-tractor/{pid}.webp",
            "x": x,
            "y": y,
            "w": w,
            "h": h,
        })

    thumb_path = ROOT / "dist" / "puzzle" / "bale-loader-tractor.webp"
    save_lossy_webp(full, thumb_path, max_edge=760, quality=84)
    print(f"Thumbnail size: {thumb_path.stat().st_size / 1024:.1f} KB")

    model = {
        "id": "bale-loader-tractor",
        "name": "前装抱草拖拉机",
        "width": canvas_w,
        "height": canvas_h,
        "parts": parts_meta,
        "layers": layers,
        "foreground": {
            "part": "baleLoadBase",
            "withPart": "baleLoadArm",
            "outline": fg_outline,
        },
        "intro": "baleLoadIntro",
        "uniformTargets": True,
        "grounded": True,
        "group": "farm",
    }
    (DIST_DIR / "model.json").write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (SRC_DIR / "assembly.json").write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Wrote model.json and all 4 lossless WebP sprites.")


if __name__ == "__main__":
    main()
