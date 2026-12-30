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

const model = catalog.find((v) => v.id === "grain-cart-tractor");

test("运粮卸粮拖拉机是农用车辆分类中的第118号，紧随自走式橄榄采收机之后", () => {
  assert.ok(model, "grain-cart-tractor missing from catalog");
  assert.equal(model.number, 118);
  assert.equal(catalog.indexOf(model), 117);
  assertGroupFollows("farm", "self-propelled-olive-harvester", "grain-cart-tractor");
  assertCacheVersionSynced();
});

test("运粮卸粮拖拉机四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["拖拉机", "拖车底盘", "大粮斗", "卸粮长管"]
  );
  assert.deepEqual(
    model.layers,
    ["grainCartChassis", "grainCartHopper", "grainCartTractor", "grainCartAuger"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("拖车底盘近侧车轮前景遮罩仅在底盘与大粮斗均已装上时生效，正反拼装顺序轮廓清晰", () => {
  // 仅装拖车底盘：尚未激活前景遮罩，大粮斗、拖拉机、卸粮长管轮廓自动抬升清晰可见
  const chassisOnly = computeTargetLayerStates(model, new Set(["grainCartChassis"]));
  assert.equal(chassisOnly.showFront, false);
  assert.equal(chassisOnly.targets.get("grainCartHopper").layerTarget, true);
  assert.equal(chassisOnly.targets.get("grainCartTractor").layerTarget, true);
  assert.equal(chassisOnly.targets.get("grainCartAuger").layerTarget, true);

  // 拖车底盘 + 大粮斗均已装上：激活近侧大轮前景遮罩，卸粮长管轮廓仍在最上方清晰可见
  const chassisAndHopper = computeTargetLayerStates(
    model,
    new Set(["grainCartChassis", "grainCartHopper"])
  );
  assert.equal(chassisAndHopper.showFront, true);
  assert.equal(chassisAndHopper.targets.get("grainCartAuger").layerTarget, true);

  // 先装大粮斗、卸粮长管、拖拉机：拖车底盘轮廓保持在已装前景件下方，不盖住正面车体
  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["grainCartHopper", "grainCartAuger", "grainCartTractor"])
  );
  assert.equal(frontFirst.showFront, false);
  assert.equal(frontFirst.targets.get("grainCartChassis").layerTarget, false);
  assert.equal(frontFirst.targets.get("grainCartChassis").foregroundTarget, false);
});

test("运粮卸粮拖拉机整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
