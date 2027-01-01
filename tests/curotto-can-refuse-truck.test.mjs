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

const model = catalog.find((v) => v.id === "curotto-can-refuse-truck");

test("袋鼠前斗垃圾车是环卫车辆分类中的第138号，紧随透明观察窗垃圾车之后", () => {
  assert.ok(model, "curotto-can-refuse-truck missing from catalog");
  assert.equal(model.number, 138);
  assert.equal(catalog.indexOf(model), 137);
  assertGroupFollows("sanitation", "transparent-packer-truck", "curotto-can-refuse-truck");
  assertCacheVersionSynced();
});

test("袋鼠前斗垃圾车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["三轴底盘与车轮", "前装平头驾驶室", "大型压实车厢", "袋鼠前斗与抓桶臂"]
  );
  assert.deepEqual(
    model.layers,
    ["curottoChassis", "curottoBody", "curottoCab", "curottoCan"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装车厢与驾驶室时袋鼠前斗轮廓清晰浮现，先装袋鼠前斗时不遮挡正面已装部件", () => {
  const baseFirst = computeTargetLayerStates(
    model,
    new Set(["curottoChassis", "curottoBody", "curottoCab"])
  );
  assert.equal(baseFirst.targets.get("curottoCan").layerTarget, true);

  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["curottoCan", "curottoCab"])
  );
  assert.equal(frontFirst.targets.get("curottoChassis").layerTarget, false);
  assert.equal(frontFirst.targets.get("curottoChassis").foregroundTarget, false);
  assert.equal(frontFirst.targets.get("curottoBody").layerTarget, false);
  assert.equal(frontFirst.targets.get("curottoBody").foregroundTarget, false);
});

test("袋鼠前斗垃圾车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
