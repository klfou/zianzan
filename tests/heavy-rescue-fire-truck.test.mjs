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

const model = catalog.find((v) => v.id === "heavy-rescue-fire-truck");

test("重型抢险救援消防车是消防救援分类中的第130号，紧随机场泡沫消防车之后", () => {
  assert.ok(model, "heavy-rescue-fire-truck missing from catalog");
  assert.equal(model.number, 130);
  assert.equal(catalog.indexOf(model), 129);
  assertGroupFollows("rescue", "airport-crash-tender", "heavy-rescue-fire-truck");
  assertCacheVersionSynced();
});

test("重型抢险救援消防车五个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["底盘与前置绞盘", "双排救援驾驶室", "卷帘器材厢", "升降照明灯塔", "车尾折臂吊机"]
  );
  assert.deepEqual(
    model.layers,
    ["rescueTruckChassis", "rescueTruckBox", "rescueTruckCab", "rescueTruckLight", "rescueTruckCrane"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘或先装上层驾驶室、器材厢、照明灯塔与折臂吊机，未装轮廓均清晰可见且不盖住正面部件", () => {
  // 先装底盘与前置绞盘：驾驶室、器材厢与车尾折臂吊机轮廓自动抬升清晰可见
  const chassisFirst = computeTargetLayerStates(model, new Set(["rescueTruckChassis"]));
  assert.equal(chassisFirst.targets.get("rescueTruckCab").layerTarget, true);
  assert.equal(chassisFirst.targets.get("rescueTruckBox").layerTarget, true);
  assert.equal(chassisFirst.targets.get("rescueTruckCrane").layerTarget, true);

  // 先装上层四个部件：底盘与前置绞盘轮廓留在后方不遮挡正面已装组件
  const upperFirst = computeTargetLayerStates(
    model,
    new Set(["rescueTruckCab", "rescueTruckBox", "rescueTruckLight", "rescueTruckCrane"])
  );
  assert.equal(upperFirst.targets.get("rescueTruckChassis").layerTarget, false);
  assert.equal(upperFirst.targets.get("rescueTruckChassis").foregroundTarget, false);
});

test("重型抢险救援消防车整车与五个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
