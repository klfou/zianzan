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

const model = catalog.find((v) => v.id === "transparent-packer-truck");

test("透明观察窗垃圾车是环卫车辆分类中的第137号，紧随斜轨拉箱垃圾车之后", () => {
  assert.ok(model, "transparent-packer-truck missing from catalog");
  assert.equal(model.number, 137);
  assert.equal(catalog.indexOf(model), 136);
  assertGroupFollows("sanitation", "cable-roll-off-truck", "transparent-packer-truck");
  assertCacheVersionSynced();
});

test("透明观察窗垃圾车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["底盘与车轮", "日式平头驾驶室", "透明观察窗车厢", "车尾压实投料斗"]
  );
  assert.deepEqual(
    model.layers,
    ["transPackChassis", "transPackTail", "transPackBody", "transPackCab"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘与车尾压实斗，或先装透明车厢与驾驶室，未装轮廓均清晰可见且不遮挡正面部件", () => {
  const rearFirst = computeTargetLayerStates(
    model,
    new Set(["transPackChassis", "transPackTail"])
  );
  assert.equal(rearFirst.targets.get("transPackBody").layerTarget, true);
  assert.equal(rearFirst.targets.get("transPackCab").layerTarget, true);

  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["transPackCab", "transPackBody"])
  );
  assert.equal(frontFirst.targets.get("transPackChassis").layerTarget, false);
  assert.equal(frontFirst.targets.get("transPackChassis").foregroundTarget, false);
  assert.equal(frontFirst.targets.get("transPackTail").layerTarget, false);
  assert.equal(frontFirst.targets.get("transPackTail").foregroundTarget, false);
});

test("透明观察窗垃圾车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
