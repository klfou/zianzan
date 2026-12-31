"""Extract and assemble the 4 independent parts of #120 玉米联合收割机 (corn-combine)."""
from __future__ import annotations

import json
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(r"d:\zianzan")
SRC_DIR = ROOT / "art-source" / "puzzle" / "corn-combine"
DIST_DIR = ROOT / "dist" / "puzzle" / "corn-combine"
SCRATCH_DIR = Path(r"C:\Users\vm\.gemini\antigravity\brain\bfdbf388-4ad6-463c-992a-9f80ece08c19\scratch")

DIST_DIR.mkdir(parents=True, exist_ok=True)
SCRATCH_DIR.mkdir(parents=True, exist_ok=True)


def key_magenta_rgba(rgb_img: Image.Image) -> Image.Image:
    """High-precision pure magenta (#FF00FF) chroma-key matting with clean despill."""
    arr = np.asarray(rgb_img.convert("RGB"), dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    min_rb = np.minimum(r, b)
    m_ex = min_rb - g

    lo = 0.04
    hi = 0.86
    alpha = np.clip(1.0 - (m_ex - lo) / (hi - lo), 0.0, 1.0)

    pure_magenta_halo = (m_ex > 0.50) & (g < 0.14) & (min_rb > 0.65)
    alpha = np.where(pure_magenta_halo, np.clip(alpha * 0.20, 0.0, 1.0), alpha)

    safe_a = np.where(alpha > 0.06, alpha, 1.0)
    fg_g = np.where(alpha > 0.06, np.clip(g / safe_a, 0.0, 1.0), 0.0)
    raw_fg_r = np.where(alpha > 0.06, np.clip((r - (1.0 - alpha)) / safe_a, 0.0, 1.0), 0.0)
    raw_fg_b = np.where(alpha > 0.06, np.clip((b - (1.0 - alpha)) / safe_a, 0.0, 1.0), 0.0)

    spill_mask = m_ex > 0.025
    desp_r = np.where(spill_mask, np.minimum(raw_fg_r, fg_g + np.maximum(0.0, raw_fg_r - raw_fg_b)), raw_fg_r)
    desp_b = np.where(spill_mask, np.minimum(raw_fg_b, fg_g + np.maximum(0.0, raw_fg_b - raw_fg_r)), raw_fg_b)
    # Prevent thin dark charcoal railings from turning greenish after magenta despill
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
        if cx < w * 0.5 and cy < h * 0.52:
            name = "cornHarvBody"
        elif cx >= w * 0.5 and cy < h * 0.52:
            name = "cornHarvCab"
        elif cx < w * 0.5 and cy >= h * 0.52:
            name = "cornHarvHeader"
        else:
            name = "cornHarvAuger"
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


def save_lossless_webp(img: Image.Image, out_webp: Path) -> None:
    img.save(out_webp, "WEBP", lossless=True, quality=100, method=6)


def save_lossy_webp(img: Image.Image, out_webp: Path, max_edge: int = 760, quality: int = 84) -> None:
    w, h = img.size
    scale = min(1.0, max_edge / max(w, h))
    resized = img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
    resized.save(out_webp, "WEBP", lossless=False, quality=quality, method=4)


def main() -> None:
    sheet = Image.open(SRC_DIR / "component-sheet.png").convert("RGB")
    extracted = extract_components(key_magenta_rgba(sheet))
    for pid, im in extracted.items():
        print(f"Extracted {pid:18s}: {im.size}")

    # Scale & position matching whole.png proportions
    specs = {
        "cornHarvBody":   {"scale": 1.35, "x": 195, "y": 0},
        "cornHarvCab":    {"scale": 0.73, "x": 229, "y": 50},
        "cornHarvHeader": {"scale": 1.06, "x": 0,   "y": 272},
        "cornHarvAuger":  {"scale": 0.62, "x": 618, "y": 64},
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

    # Layer order back-to-front:
    # 1) cornHarvBody   (main combine chassis, wheels, hopper, handrails, feederhouse)
    # 2) cornHarvCab    (sits squarely on front-top cab platform in front of engine bulkhead)
    # 3) cornHarvHeader (6-row orange-red corn header mounts cleanly in front of feederhouse)
    # 4) cornHarvAuger  (mounts along upper-right exterior side of grain tank & body)
    layers = ["cornHarvBody", "cornHarvCab", "cornHarvHeader", "cornHarvAuger"]
    tray_order = ["cornHarvBody", "cornHarvCab", "cornHarvHeader", "cornHarvAuger"]

    for pid in tray_order:
        x, y = placements[pid]
        w, h = scaled[pid].size
        print(f"  {pid:18s} x={x:4d} y={y:4d} w={w:4d} h={h:4d}  right={x+w:4d} bottom={y+h:4d}")

    full = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    for pid in layers:
        full.alpha_composite(scaled[pid], placements[pid])

    # QA 1: Light & dark full composite + whole.png reference side-by-side
    whole = Image.open(SRC_DIR / "whole.png").convert("RGB")
    whole_fit = whole.resize((canvas_w, round(whole.height * canvas_w / whole.width)), Image.Resampling.LANCZOS)
    qa = Image.new("RGB", (canvas_w * 2 + 100, canvas_h * 2 + 120), (245, 242, 236))
    d = ImageDraw.Draw(qa)
    d.rectangle([0, canvas_h + 60, canvas_w * 2 + 100, canvas_h * 2 + 120], fill=(32, 42, 56))
    qa.paste(full, (30, 30), full)
    qa.paste(whole_fit, (canvas_w + 60, 30))
    qa.paste(full, (30, canvas_h + 90), full)
    qa.save(SCRATCH_DIR / "cc-qa-assembled.png")

    # QA 2: Zoomed seams on dark background
    dark_full = Image.new("RGBA", (canvas_w, canvas_h), (36, 48, 64, 255))
    dark_full.alpha_composite(full, (0, 0))
    seams = Image.new("RGB", (1200, 620), (36, 48, 64))
    sd = ImageDraw.Draw(seams)
    crops = [
        ("Cab on Platform & Handrails", (160, 20, 620, 310)),
        ("Auger Elbow on Body & Hopper", (560, 20, canvas_w, 260)),
        ("Header on Feederhouse & Tire", (160, 240, 680, 560)),
        ("Header Snouts on Dark BG", (0, 320, 520, canvas_h)),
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
    seams.save(SCRATCH_DIR / "cc-qa-seams.png")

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
    tray_prev.save(SCRATCH_DIR / "cc-qa-parts.png")
    tray_prev.save(SRC_DIR / "parts-preview.jpg", "JPEG", quality=92)

    # Export 4 lossless WebP sprites, HD thumbnail, model.json, and assembly.json
    part_names = {
        "cornHarvBody":   "收割车身",
        "cornHarvCab":    "驾驶室",
        "cornHarvHeader": "玉米割台",
        "cornHarvAuger":  "卸粮筒",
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
            "file": f"puzzle/corn-combine/{pid}.webp",
            "x": x,
            "y": y,
            "w": w,
            "h": h,
        })

    thumb_path = ROOT / "dist" / "puzzle" / "corn-combine.webp"
    save_lossy_webp(full, thumb_path, max_edge=760, quality=84)
    print(f"Thumbnail size: {thumb_path.stat().st_size / 1024:.1f} KB")

    model = {
        "id": "corn-combine",
        "name": "玉米联合收割机",
        "width": canvas_w,
        "height": canvas_h,
        "parts": parts_meta,
        "layers": layers,
        "intro": "cornHarvIntro",
        "uniformTargets": True,
        "grounded": True,
        "group": "farm",
    }
    (DIST_DIR / "model.json").write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (SRC_DIR / "assembly.json").write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Wrote model.json and all 4 lossless WebP sprites.")


if __name__ == "__main__":
    main()
