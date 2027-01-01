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

const model = catalog.find((v) => v.id === "cable-roll-off-truck");

test("斜轨拉箱垃圾车是环卫车辆分类中的第136号，紧随双口分流垃圾车之后", () => {
  assert.ok(model, "cable-roll-off-truck missing from catalog");
  assert.equal(model.number, 136);
  assert.equal(catalog.indexOf(model), 135);
  assertGroupFollows("sanitation", "dual-pack-refuse-truck", "cable-roll-off-truck");
  assertCacheVersionSynced();
});

test("斜轨拉箱垃圾车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["三轴重型底盘", "美式长头驾驶室", "倾斜双轨与卷扬架", "敞口大垃圾箱"]
  );
  assert.deepEqual(
    model.layers,
    ["cableRollChassis", "cableRollHoist", "cableRollCab", "cableRollBin"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘与倾斜双轨时敞口大垃圾箱与驾驶室轮廓清晰可见，先装垃圾箱与驾驶室时不遮挡正面已装部件", () => {
  // 先装底盘与倾斜双轨：敞口大垃圾箱与驾驶室轮廓自动抬升清晰可见
  const baseFirst = computeTargetLayerStates(
    model,
    new Set(["cableRollChassis", "cableRollHoist"])
  );
  assert.equal(baseFirst.targets.get("cableRollBin").layerTarget, true);
  assert.equal(baseFirst.targets.get("cableRollCab").layerTarget, true);

  // 先装敞口大垃圾箱与美式长头驾驶室：底盘与倾斜双轨留在后方，不覆盖正面部件
  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["cableRollBin", "cableRollCab"])
  );
  assert.equal(frontFirst.targets.get("cableRollChassis").layerTarget, false);
  assert.equal(frontFirst.targets.get("cableRollChassis").foregroundTarget, false);
  assert.equal(frontFirst.targets.get("cableRollHoist").layerTarget, false);
  assert.equal(frontFirst.targets.get("cableRollHoist").foregroundTarget, false);
});

test("斜轨拉箱垃圾车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
