/**
 * Optimize puzzle preview thumbnails and part sprites with FFmpeg libwebp (parallel).
 * - Previews (all 116): fit within 640px max edge, lossy WebP q=86 (mirrors preview.webp if present).
 * - Part sprites (#1-#102): keep exact original pixel dimensions, lossy-with-alpha WebP q=88.
 * - Part sprites (#103-#116, locked to WEBPVP8L by unit tests): lossless re-pack (q=100, compression_level=4).
 * - Extra scenes/guides (docks, guides, washing, workshop): lossy WebP q=86.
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

const LOSSLESS_LOCKED = new Set([
  "scrap-magnet-truck",
  "rear-food-bin-collector",
  "curb-weed-brush",
  "waterjet-line-remover",
  "grape-harvester",
  "tractor-square-baler",
  "sugar-beet-harvester",
  "cotton-picker",
  "self-propelled-swather",
  "orchard-picking-platform",
  "self-propelled-forage-harvester",
  "self-propelled-olive-harvester",
  "polar-icebreaker",
  "cable-laying-vessel",
  "fireboat",
  "grain-cart-tractor",
]);

function getWebpDims(buf) {
  const riff = buf.subarray(0, 4).toString("ascii");
  const webp = buf.subarray(8, 12).toString("ascii");
  if (riff !== "RIFF" || webp !== "WEBP") throw new Error("Not a WebP buffer");
  const sig = buf.subarray(12, 16).toString("ascii");
  if (sig === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return { sig, w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (sig === "VP8X") {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { sig, w, h };
  }
  if (sig === "VP8 ") {
    return { sig, w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  }
  throw new Error("Unsupported WebP chunk: " + sig);
}

async function encodeWebp(srcPath, dstPath, { lossless = false, quality = 88, maxEdge = 0, level = 4 } = {}) {
  const args = ["-v", "error", "-y", "-i", srcPath];
  if (maxEdge > 0) {
    args.push("-vf", `scale='min(${maxEdge},iw)':'min(${maxEdge},ih)':force_original_aspect_ratio=decrease:flags=lanczos`);
  }
  args.push(
    "-c:v", "libwebp",
    "-lossless", lossless ? "1" : "0",
    "-quality", String(quality),
    "-compression_level", String(level),
    dstPath
  );
  await execFileAsync("ffmpeg", args, { maxBuffer: 8 * 1024 * 1024 });
}

async function mapLimit(items, limit, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const idx = next++;
      await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

const jobs = [];
const stats = {
  previews: { count: 0, before: 0, after: 0, savedCount: 0 },
  partsLossy: { count: 0, before: 0, after: 0, savedCount: 0 },
  partsLossless: { count: 0, before: 0, after: 0, savedCount: 0 },
  extras: { count: 0, before: 0, after: 0, savedCount: 0 },
};

for (const v of vehicles) {
  const rootPrev = path.join(DIST, "puzzle", `${v.id}.webp`);
  const subPrev = path.join(DIST, "puzzle", v.id, "preview.webp");
  jobs.push({ type: "previews", src: rootPrev, mirror: fs.existsSync(subPrev) ? subPrev : null });
}

for (const v of vehicles) {
  const isLocked = LOSSLESS_LOCKED.has(v.id);
  for (const p of v.parts) {
    if (!p.file.endsWith(".webp")) continue;
    jobs.push({ type: isLocked ? "partsLossless" : "partsLossy", src: path.join(DIST, p.file), isLocked });
  }
}

for (const rel of [
  "puzzle/polar-icebreaker/arctic-dock.webp",
  "puzzle/cable-laying-vessel/coastal-dock.webp",
  "puzzle/cable-laying-vessel/guide.webp",
  "puzzle/sprinkler-truck/washing.webp",
  "excavator/art/workshop.webp",
]) {
  const fp = path.join(DIST, rel);
  if (fs.existsSync(fp)) jobs.push({ type: "extras", src: fp });
}

const concurrency = Math.max(4, Math.min(8, os.cpus().length));
console.log(`Running ${jobs.length} image optimization jobs with concurrency=${concurrency}...`);

await mapLimit(jobs, concurrency, async (job, idx) => {
  const bucket = stats[job.type];
  const origBuf = fs.readFileSync(job.src);
  const origDims = getWebpDims(origBuf);
  const origSize = origBuf.length;
  bucket.count++;
  bucket.before += origSize;

  const tmpFile = path.join(os.tmpdir(), `zianzan-opt-${process.pid}-${idx}.webp`);
  try {
    if (job.type === "previews") {
      const needsWork = Math.max(origDims.w, origDims.h) > 640 || origDims.sig === "VP8L" || origSize > 60 * 1024;
      if (needsWork) {
        await encodeWebp(job.src, tmpFile, { lossless: false, quality: 86, maxEdge: 640, level: 4 });
        const newBuf = fs.readFileSync(tmpFile);
        if (newBuf.length < origSize * 0.96) {
          fs.writeFileSync(job.src, newBuf);
          if (job.mirror) fs.writeFileSync(job.mirror, newBuf);
          bucket.after += newBuf.length;
          bucket.savedCount++;
          return;
        }
      }
    } else if (job.type === "partsLossy") {
      if (origDims.sig === "VP8L") {
        await encodeWebp(job.src, tmpFile, { lossless: false, quality: 88, level: 4 });
        const newBuf = fs.readFileSync(tmpFile);
        const newDims = getWebpDims(newBuf);
        if (newDims.w !== origDims.w || newDims.h !== origDims.h) {
          throw new Error(`Dimension drift on ${job.src}: ${origDims.w}x${origDims.h} -> ${newDims.w}x${newDims.h}`);
        }
        if (newBuf.length < origSize * 0.95) {
          fs.writeFileSync(job.src, newBuf);
          bucket.after += newBuf.length;
          bucket.savedCount++;
          return;
        }
      }
    } else if (job.type === "partsLossless") {
      // Locked to WEBPVP8L by unit tests: only re-pack if lossless output is smaller and keeps exact dims
      await encodeWebp(job.src, tmpFile, { lossless: true, quality: 90, level: 4 });
      const newBuf = fs.readFileSync(tmpFile);
      const newDims = getWebpDims(newBuf);
      if (newDims.sig === "VP8L" && newDims.w === origDims.w && newDims.h === origDims.h && newBuf.length < origSize * 0.98) {
        fs.writeFileSync(job.src, newBuf);
        bucket.after += newBuf.length;
        bucket.savedCount++;
        return;
      }
    } else if (job.type === "extras") {
      if (origDims.sig === "VP8L" || origSize > 180 * 1024) {
        await encodeWebp(job.src, tmpFile, { lossless: false, quality: 86, level: 4 });
        const newBuf = fs.readFileSync(tmpFile);
        if (newBuf.length < origSize * 0.95) {
          fs.writeFileSync(job.src, newBuf);
          bucket.after += newBuf.length;
          bucket.savedCount++;
          return;
        }
      }
    }
    bucket.after += origSize;
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});

const mb = b => (b / 1024 / 1024).toFixed(2) + " MB";
let totalBefore = 0, totalAfter = 0;
for (const [k, s] of Object.entries(stats)) {
  totalBefore += s.before;
  totalAfter += s.after;
  const pct = s.before ? ((1 - s.after / s.before) * 100).toFixed(1) : "0.0";
  console.log(`${k.padEnd(14)}: ${s.savedCount}/${s.count} optimized | ${mb(s.before)} -> ${mb(s.after)} (-${pct}%)`);
}
console.log(`TOTAL (this run): ${mb(totalBefore)} -> ${mb(totalAfter)} (saved ${mb(totalBefore - totalAfter)})`);
