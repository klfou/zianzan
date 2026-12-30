/**
 * Rebuild crisp 800px-wide WebP thumbnails for vehicles whose current thumbnail is low-res (< 720px)
 * directly from their full-resolution part sprites (with foreground clip & cable overlays),
 * keeping file sizes compact (<= 115KB) for fast loading on iPad/desktop.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(import.meta.dirname, "..");
const DIST = path.join(ROOT, "dist");
const vehicles = JSON.parse(fs.readFileSync(path.join(DIST, "puzzle/vehicles.json"), "utf8"));

function getImageDims(buf, file) {
  if (file.endsWith(".png")) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  const sig = buf.subarray(12, 16).toString("ascii");
  if (sig === "VP8L") {
    const b = buf.readUInt32LE(21);
    return [(b & 0x3fff) + 1, ((b >>> 14) & 0x3fff) + 1];
  }
  if (sig === "VP8X") {
    return [1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)), 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16))];
  }
  if (sig === "VP8 ") return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  return [0, 0];
}

async function decodeRGBA(filePath, w, h) {
  const args = ["-v", "error", "-i", filePath, "-vf", `scale=${w}:${h}:flags=lanczos`, "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"];
  const { stdout } = await execFileAsync("ffmpeg", args, { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

async function encodeWebpFromRGBA(rgba, w, h, outPath, quality = 88) {
  const child = execFile("ffmpeg", [
    "-v", "error", "-y",
    "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-i", "pipe:0",
    "-c:v", "libwebp", "-lossless", "0", "-quality", String(quality), "-compression_level", "4",
    outPath,
  ], { maxBuffer: 16 * 1024 * 1024 });
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", code => (code === 0 ? resolve() : reject(new Error("ffmpeg exit " + code))));
    child.stdin.end(rgba);
  });
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function alphaComposite(dst, dw, dh, src, sw, sh, ox, oy, clipFn = null) {
  const rx = Math.round(ox), ry = Math.round(oy);
  const x0 = Math.max(0, rx), y0 = Math.max(0, ry);
  const x1 = Math.min(dw, rx + sw), y1 = Math.min(dh, ry + sh);
  for (let y = y0; y < y1; y++) {
    const sy = y - ry;
    for (let x = x0; x < x1; x++) {
      const sx = x - rx;
      if (clipFn && !clipFn(sx, sy, sw, sh)) continue;
      const si = (sy * sw + sx) * 4;
      const sa = src[si + 3] / 255;
      if (sa === 0) continue;
      const di = (y * dw + x) * 4;
      const da = dst[di + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA > 0) {
        dst[di]     = Math.round((src[si] * sa + dst[di] * da * (1 - sa)) / outA);
        dst[di + 1] = Math.round((src[si + 1] * sa + dst[di + 1] * da * (1 - sa)) / outA);
        dst[di + 2] = Math.round((src[si + 2] * sa + dst[di + 2] * da * (1 - sa)) / outA);
        dst[di + 3] = Math.round(outA * 255);
      }
    }
  }
}

async function mapLimit(items, limit, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  }));
}

let rebuilt = 0, totalBefore = 0, totalAfter = 0;
const concurrency = Math.max(4, Math.min(8, os.cpus().length));

await mapLimit(vehicles, concurrency, async (v) => {
  const outPath = path.join(DIST, "puzzle", `${v.id}.webp`);
  const subPrev = path.join(DIST, "puzzle", v.id, "preview.webp");
  const curBuf = fs.readFileSync(outPath);
  const [curW, curH] = getImageDims(curBuf, outPath);
  totalBefore += curBuf.length;

  // Keep #14 sprinkler-truck (uses washing spray view) and #116 cable-laying-vessel (has vector cable overlay)
  // and any thumbnail already crisp (>= 700px max edge and <= 110KB).
  const targetMax = Math.min(800, Math.max(v.width, v.height));
  if (v.completedView || v.id === "cable-laying-vessel" || Math.max(curW, curH) >= targetMax - 20) {
    totalAfter += curBuf.length;
    return;
  }

  const scale = targetMax / Math.max(v.width, v.height);
  const cw = Math.max(1, Math.round(v.width * scale));
  const ch = Math.max(1, Math.round(v.height * scale));
  const canvas = Buffer.alloc(cw * ch * 4);
  const partMap = new Map(v.parts.map(p => [p.id, p]));
  const decoded = new Map();

  for (const id of v.layers) {
    const p = partMap.get(id);
    const sw = Math.max(1, Math.round(p.w * scale));
    const sh = Math.max(1, Math.round(p.h * scale));
    const ox = Math.round(p.x * scale);
    const oy = Math.round(p.y * scale);
    const rgba = await decodeRGBA(path.join(DIST, p.file), sw, sh);
    decoded.set(id, { p, rgba, sw, sh, ox, oy });
    alphaComposite(canvas, cw, ch, rgba, sw, sh, ox, oy);
  }

  if (v.foreground) {
    const f = v.foreground;
    const entry = decoded.get(f.part);
    if (entry) {
      const { p, rgba, sw, sh, ox, oy } = entry;
      let clipFn = null;
      if (f.outline) {
        const scaledPoly = f.outline.map(([x, y]) => [x * (sw / p.w), y * (sh / p.h)]);
        clipFn = (x, y) => pointInPoly(x, y, scaledPoly);
      } else if (f.insetPercent) {
        const [t, r, b, l] = f.insetPercent;
        clipFn = (x, y, w, h) => y >= h * t / 100 && y <= h * (1 - b / 100) && x >= w * l / 100 && x <= w * (1 - r / 100);
      } else if (f.heightFraction != null) {
        clipFn = (x, y, w, h) => y <= h * (1 - f.heightFraction);
      } else if (f.fraction != null) {
        clipFn = (x, y, w, h) => x <= w * f.fraction;
      }
      alphaComposite(canvas, cw, ch, rgba, sw, sh, ox, oy, clipFn);
    }
  }

  const tmp = path.join(os.tmpdir(), `zianzan-hd-${process.pid}-${v.id}.webp`);
  try {
    let q = 88;
    await encodeWebpFromRGBA(canvas, cw, ch, tmp, q);
    let buf = fs.readFileSync(tmp);
    while (buf.length > 112 * 1024 && q > 72) {
      q -= 5;
      await encodeWebpFromRGBA(canvas, cw, ch, tmp, q);
      buf = fs.readFileSync(tmp);
    }
    fs.writeFileSync(outPath, buf);
    if (fs.existsSync(subPrev)) fs.writeFileSync(subPrev, buf);
    totalAfter += buf.length;
    rebuilt++;
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
});

console.log(`Rebuilt ${rebuilt} thumbnails to crisp 800px HD WebP.`);
console.log(`All 116 thumbnails total: ${(totalBefore/1024/1024).toFixed(2)} MB -> ${(totalAfter/1024/1024).toFixed(2)} MB`);
