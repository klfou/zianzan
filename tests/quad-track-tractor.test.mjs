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

const model = catalog.find((v) => v.id === "quad-track-tractor");

test("四履带重型拖拉机是农用车辆分类中的第121号，紧随玉米联合收割机之后", () => {
  assert.ok(model, "quad-track-tractor missing from catalog");
  assert.equal(model.number, 121);
  assert.equal(catalog.indexOf(model), 120);
  assertGroupFollows("farm", "corn-combine", "quad-track-tractor");
  assertCacheVersionSynced();
});

test("四履带重型拖拉机四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["车身底盘", "驾驶室", "前三角履带", "后三角履带"]
  );
  assert.deepEqual(
    model.layers,
    ["quadTrackCab", "quadTrackBody", "quadTrackFront", "quadTrackRear"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("登车梯与红后挡泥板前景遮罩仅在底盘与后三角履带均装上时生效，正反拼装顺序轮廓清晰", () => {
  // 先装车身底盘：前/后两只三角履带轮廓均自动抬升清晰可见，前景遮罩尚未激活
  const bodyFirst = computeTargetLayerStates(model, new Set(["quadTrackBody"]));
  assert.equal(bodyFirst.showFront, false);
  assert.equal(bodyFirst.targets.get("quadTrackFront").layerTarget, true);
  assert.equal(bodyFirst.targets.get("quadTrackRear").layerTarget, true);
  assert.equal(bodyFirst.targets.get("quadTrackCab").layerTarget, false);

  // 底盘 + 后三角履带装上后：激活登车梯与后挡泥板前景遮罩，前三角履带轮廓仍在最前方清晰可见
  const bodyAndRear = computeTargetLayerStates(
    model,
    new Set(["quadTrackBody", "quadTrackRear"])
  );
  assert.equal(bodyAndRear.showFront, true);
  assert.equal(bodyAndRear.targets.get("quadTrackFront").layerTarget, true);

  // 先装前、后两只三角履带与驾驶室：车身底盘轮廓留在两只三角履带下方，不遮挡正面履带
  const tracksFirst = computeTargetLayerStates(
    model,
    new Set(["quadTrackFront", "quadTrackRear", "quadTrackCab"])
  );
  assert.equal(tracksFirst.showFront, false);
  assert.equal(tracksFirst.targets.get("quadTrackBody").layerTarget, true);
  assert.equal(tracksFirst.targets.get("quadTrackBody").foregroundTarget, false);
});

test("四履带重型拖拉机整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
