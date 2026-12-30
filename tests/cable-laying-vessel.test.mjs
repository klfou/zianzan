import assert from "node:assert/strict";
import test from "node:test";
import { computeTargetLayerStates } from "../dist/puzzle/modules/layers.mjs";
import {
  assertCacheVersionSynced,
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
  loadDist,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "cable-laying-vessel");

test("海底电缆铺设船是特种船舶分类中第116号，帮助图可打开", () => {
  assert.equal(model.number, 116);
  assert.equal(catalog.indexOf(model), 115);
  assertGroupFollows("marine", "polar-icebreaker", "cable-laying-vessel");
  assertCacheVersionSynced();
  assert.equal(loadDist(model.guide).subarray(8, 12).toString(), "WEBP");
  assert.equal(loadDist("puzzle/cable-laying-vessel/coastal-dock.webp").subarray(8, 12).toString(), "WEBP");
});

test("四个完整部件按真实安装点等比定位，甲板上三件互不遮挡", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["船体与甲板", "驾驶台", "电缆转盘", "船尾布缆装置"]
  );
  assert.deepEqual(
    model.layers,
    model.parts.map((p) => p.id)
  );
  assert.equal(model.completedView, undefined);
  const [, bridge, carousel, stern] = model.parts;
  assert.ok(bridge.x + bridge.w < carousel.x && carousel.x + carousel.w < stern.x);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("裸甲板上保留原色提示，装上的设备在提示上方", () => {
  assert.equal(model.uniformTargets, true);
  const css = loadDist("puzzle/game.css").toString();
  assert.match(css, /cable-hull-mounted \[data-ghost\]:not\(\[data-ghost="cableShipHull"\]\) \{ z-index: 2; \}/);
  assert.match(css, /cable-laying-workshop \.installed:not\(\[data-mounted="cableShipHull"\]\) \{ z-index: 4; \}/);
  assert.equal(computeTargetLayerStates(model, new Set(["cableShipHull"])).showCableLine, false);
  assert.equal(
    computeTargetLayerStates(model, new Set(["cableShipHull", "cableShipCarousel", "cableShipStern"])).showCableLine,
    true
  );
});

test("整船和四个部件播放项目固定音色的24 kHz语音", () => {
  assertProjectVoiceLines(model, { minLength: 11 });
});
