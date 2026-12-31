import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import test from "node:test";
import { computeTargetLayerStates } from "../dist/puzzle/modules/layers.mjs";
import { catalog, loadDist } from "./helpers/puzzle-test-utils.mjs";

const distUrl = (rel) => new URL("../dist/" + rel, import.meta.url);
const gameCss = loadDist("puzzle/game.css").toString();

function imageDims(buf, file) {
  if (file.endsWith(".png")) {
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  }
  assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${file} must be WEBP`);
  const sig = buf.subarray(12, 16).toString("ascii");
  if (sig === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }
  if (sig === "VP8X") {
    return [
      1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
      1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)),
    ];
  }
  if (sig === "VP8 ") {
    return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  }
  assert.fail(`Unknown WebP chunk ${sig} in ${file}`);
}

test("全部122辆车的零件坐标、尺寸比例与图层完全对齐不越界", () => {
  assert.equal(catalog.length, 122);
  for (const v of catalog) {
    assert.equal(new Set(v.layers).size, v.parts.length, `${v.id}: duplicate layers`);
    for (const p of v.parts) {
      assert.ok(v.layers.includes(p.id), `${v.id}: missing ${p.id} in layers`);
      assert.ok(
        p.x >= -1 && p.y >= -1 && p.x + p.w <= v.width + 1 && p.y + p.h <= v.height + 1,
        `${v.id}.${p.id}: out of vehicle canvas bounds`
      );
      const buf = loadDist(p.file);
      const [iw, ih] = imageDims(buf, p.file);
      const arDiff = Math.abs(iw / ih - p.w / p.h) / (p.w / p.h);
      assert.ok(arDiff < 0.015, `${v.id}.${p.id}: aspect ratio drift ${(arDiff * 100).toFixed(2)}%`);
    }
  }
});

test("全部122张车库缩略图已瘦身且为有效 WebP", () => {
  for (const v of catalog) {
    const rel = `puzzle/${v.id}.webp`;
    const buf = loadDist(rel);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${rel} must be WEBP`);
    const sizeKB = statSync(distUrl(rel)).size / 1024;
    assert.ok(sizeKB <= 120, `${rel} is too large: ${sizeKB.toFixed(1)} KB`);
  }
});

test("重度遮挡车辆与前端引擎具备防遮挡提升、实心锚点与高瘦车自适应", () => {
  const mustHaveFg = [
    ["surface-miner", "surfaceMineYoke", "surfaceMineDrum"],
    ["space-shuttle", "shuttleOrbTank", "shuttleOrbOrbiter"],
    ["bin-transport-trailer", "binRigBins", "binRigTrailer"],
    ["orchard-sprayer-tractor", "orchMistDeck", "orchMistBase"],
    ["wheel-rake-tractor", "hayRakeDeck", "hayRakeBase"],
    ["dual-bin-washer", "binWashChassis", "binWashModule"],
  ];
  for (const [id, partId, blockerId] of mustHaveFg) {
    const v = catalog.find((x) => x.id === id);
    assert.equal(v.uniformTargets, true, `${id} should keep uniform target tone`);
    assert.ok(v.foregroundTargets?.[partId]?.includes(blockerId), `${id}.${partId} needs foregroundTargets`);
    const state = computeTargetLayerStates(v, new Set([blockerId]));
    assert.equal(
      state.targets.get(partId).foregroundTarget,
      true,
      `${id}.${partId} must elevate above ${blockerId}`
    );
  }
  assert.match(gameCss, /\.ghost-wrap\.layer-target\s*\{\s*z-index:\s*1;\s*\}/);
  assert.match(gameCss, /\.ghost-wrap\.foreground-target\s*\{\s*z-index:\s*2;\s*\}/);
  assert.match(gameCss, /\.tap-target\s*\{[^}]*z-index:\s*3;/);
  assert.ok(existsSync(distUrl("sw.js")));
});
