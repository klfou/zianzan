import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import test from "node:test";
import {
  assertProjectVoiceLines,
  assertStepSequenceContract,
  catalog,
  loadDist,
} from "./helpers/puzzle-test-utils.mjs";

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

test("全部137辆车的零件坐标、尺寸比例、预计算锚点与图层完全对齐不越界", () => {
  assert.equal(catalog.length, 137);
  assert.equal(new Set(catalog.map((v) => v.id)).size, 137);
  for (const v of catalog) {
    assert.ok(v.parts.length >= 2 && v.parts.length <= 5, `${v.id}: part count must be 2..5`);
    assert.equal(new Set(v.layers).size, v.parts.length, `${v.id}: duplicate layers`);
    for (const p of v.parts) {
      assert.ok(v.layers.includes(p.id), `${v.id}: missing ${p.id} in layers`);
      assert.ok(
        p.x >= -1 && p.y >= -1 && p.x + p.w <= v.width + 1 && p.y + p.h <= v.height + 1,
        `${v.id}.${p.id}: out of vehicle canvas bounds`
      );
      if (p.anchor !== undefined) {
        assert.ok(
          Array.isArray(p.anchor) &&
            p.anchor.length === 2 &&
            p.anchor[0] >= 0 &&
            p.anchor[0] <= 1 &&
            p.anchor[1] >= 0 &&
            p.anchor[1] <= 1,
          `${v.id}.${p.id}: invalid anchor ${JSON.stringify(p.anchor)}`
        );
      }
      const buf = loadDist(p.file);
      const [iw, ih] = imageDims(buf, p.file);
      const arDiff = Math.abs(iw / ih - p.w / p.h) / (p.w / p.h);
      assert.ok(arDiff < 0.015, `${v.id}.${p.id}: aspect ratio drift ${(arDiff * 100).toFixed(2)}%`);
    }
  }
});

test("全部137辆车均通过固定步骤契约验收与 24 kHz 项目原音色语音校验", () => {
  for (const v of catalog) {
    assertStepSequenceContract(v);
    assertProjectVoiceLines(v, { minLength: 5 });
  }
});

test("全部137张车库缩略图与船舶码头背景为有效瘦身 WebP", () => {
  for (const v of catalog) {
    const rel = `puzzle/${v.id}.webp`;
    const buf = loadDist(rel);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${rel} must be WEBP`);
    const sizeKB = statSync(distUrl(rel)).size / 1024;
    assert.ok(sizeKB <= 120, `${rel} is too large: ${sizeKB.toFixed(1)} KB`);
  }
  for (const dock of ["puzzle/polar-icebreaker/arctic-dock.webp", "puzzle/cable-laying-vessel/coastal-dock.webp"]) {
    assert.equal(loadDist(dock).subarray(8, 12).toString("ascii"), "WEBP", `${dock} must be WEBP`);
  }
});

test("方案A固定步骤样式与场景契约完整且无残留特判", () => {
  assert.match(gameCss, /\.ghost-wrap\.ghost-future\s*\{[^}]*z-index:\s*0;/);
  assert.match(gameCss, /\.ghost-wrap\.ghost-current\s*\{[^}]*z-index:\s*1;/);
  assert.match(gameCss, /\.part\.is-current\s*\{/);
  assert.match(gameCss, /\.part\.is-locked\s*\{/);
  assert.match(gameCss, /\.tap-target\s*\{[^}]*z-index:\s*3;/);
  assert.match(gameCss, /\.scene-icebreaker\.craft-workshop/);
  assert.match(gameCss, /\.scene-cable\.craft-workshop/);
  assert.doesNotMatch(gameCss, /foreground-target|interior-target|ice-hull-mounted|cable-hull-mounted|model-guide|completed-vehicle/);
  assert.ok(existsSync(distUrl("sw.js")));
});
