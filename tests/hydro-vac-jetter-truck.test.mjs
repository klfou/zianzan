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

const model = catalog.find((v) => v.id === "hydro-vac-jetter-truck");

test("象鼻高压疏通吸污车是环卫车辆分类中的第141号，紧随社区移动回收站车之后", () => {
  assert.ok(model, "hydro-vac-jetter-truck missing from catalog");
  assert.equal(model.number, 141);
  assert.equal(catalog.indexOf(model), 140);
  assertGroupFollows("sanitation", "mobile-eco-point-truck", "hydro-vac-jetter-truck");
  assertCacheVersionSynced();
});

test("象鼻高压疏通吸污车五个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["三轴重型底盘", "作业车头", "前置高压水带盘", "真空集污大圆罐", "车顶大象鼻吸污臂"]
  );
  assert.deepEqual(
    model.layers,
    ["hydroVacChassis", "hydroVacTank", "hydroVacCab", "hydroVacBoom", "hydroVacReel"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘、车头与大圆罐时前置水带盘与大象鼻吸污臂轮廓清晰可见，反之不遮挡正面部件", () => {
  const baseFirst = computeTargetLayerStates(
    model,
    new Set(["hydroVacChassis", "hydroVacTank", "hydroVacCab"])
  );
  assert.equal(baseFirst.targets.get("hydroVacReel").layerTarget, true);
  assert.equal(baseFirst.targets.get("hydroVacBoom").layerTarget, true);

  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["hydroVacReel", "hydroVacBoom"])
  );
  assert.equal(frontFirst.targets.get("hydroVacChassis").layerTarget, false);
  assert.equal(frontFirst.targets.get("hydroVacChassis").foregroundTarget, false);
  assert.equal(frontFirst.targets.get("hydroVacTank").layerTarget, false);
  assert.equal(frontFirst.targets.get("hydroVacTank").foregroundTarget, false);
});

test("象鼻高压疏通吸污车整车与五个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
