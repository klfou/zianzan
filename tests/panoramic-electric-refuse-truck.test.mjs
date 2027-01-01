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

const model = catalog.find((v) => v.id === "panoramic-electric-refuse-truck");

test("低入口电动垃圾车是环卫车辆分类中的第142号，紧随象鼻高压疏通吸污车之后", () => {
  assert.ok(model, "panoramic-electric-refuse-truck missing from catalog");
  assert.equal(model.number, 142);
  assert.equal(catalog.indexOf(model), 141);
  assertGroupFollows("sanitation", "hydro-vac-jetter-truck", "panoramic-electric-refuse-truck");
  assertCacheVersionSynced();
});

test("低入口电动垃圾车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["电动底盘与电池包", "全景玻璃门低舱车头", "流线压缩主车厢", "现代后装压实斗"]
  );
  assert.deepEqual(
    model.layers,
    ["eRefuseTailgate", "eRefuseChassis", "eRefuseBody", "eRefuseCab"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装电动底盘与车尾压实斗，或先装流线主车厢与全景低舱车头，未装轮廓均清晰可见且不遮挡正面部件", () => {
  const rearFirst = computeTargetLayerStates(
    model,
    new Set(["eRefuseChassis", "eRefuseTailgate"])
  );
  assert.equal(rearFirst.targets.get("eRefuseBody").layerTarget, true);
  assert.equal(rearFirst.targets.get("eRefuseCab").layerTarget, true);

  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["eRefuseCab", "eRefuseBody"])
  );
  assert.equal(frontFirst.targets.get("eRefuseChassis").layerTarget, false);
  assert.equal(frontFirst.targets.get("eRefuseChassis").foregroundTarget, false);
  assert.equal(frontFirst.targets.get("eRefuseTailgate").layerTarget, false);
  assert.equal(frontFirst.targets.get("eRefuseTailgate").foregroundTarget, false);
});

test("低入口电动垃圾车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
