import assert from "node:assert/strict";
import test from "node:test";
import { computeTargetLayerStates } from "../dist/puzzle/modules/layers.mjs";
import {
  assertCacheVersionSynced,
  assertGroupFollows,
  assertLosslessWebpParts,
  assertProjectVoiceLines,
  catalog,
} from "./helpers/puzzle-test-utils.mjs";

const model = catalog.find((v) => v.id === "side-trough-recycling-truck");

test("侧升槽分拣回收车是环卫车辆分类中的第134号，紧随地铁轨道真空垃圾清扫列车之后", () => {
  assert.ok(model, "side-trough-recycling-truck missing from catalog");
  assert.equal(model.number, 134);
  assert.equal(catalog.indexOf(model), 133);
  assertGroupFollows("sanitation", "metro-rail-vacuum-train", "side-trough-recycling-truck");
  assertCacheVersionSynced();
});

test("侧升槽分拣回收车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["底盘与车轮", "斜鼻驾驶室", "多格分拣车厢", "侧升投料槽"]
  );
  assert.deepEqual(
    model.layers,
    ["sideTroughChassis", "sideTroughBody", "sideTroughCab", "sideTroughLift"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装多格分拣车厢时侧升投料槽轮廓清晰浮现，先装侧升投料槽与斜鼻驾驶室时不被后方轮廓遮挡", () => {
  // 先装底盘与多格分拣车厢：侧升投料槽与斜鼻驾驶室的轮廓自动抬升到车厢前清晰可见
  const bodyFirst = computeTargetLayerStates(
    model,
    new Set(["sideTroughChassis", "sideTroughBody"])
  );
  assert.equal(bodyFirst.targets.get("sideTroughLift").layerTarget, true);
  assert.equal(bodyFirst.targets.get("sideTroughCab").layerTarget, true);

  // 先装斜鼻驾驶室与侧升投料槽：底盘与车厢轮廓留在后方，不遮挡正面部件
  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["sideTroughCab", "sideTroughLift"])
  );
  assert.equal(frontFirst.targets.get("sideTroughBody").layerTarget, false);
  assert.equal(frontFirst.targets.get("sideTroughBody").foregroundTarget, false);
  assert.equal(frontFirst.targets.get("sideTroughChassis").layerTarget, false);
  assert.equal(frontFirst.targets.get("sideTroughChassis").foregroundTarget, false);
});

test("侧升槽分拣回收车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
