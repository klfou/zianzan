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

const model = catalog.find((v) => v.id === "irrigation-reel-tractor");

test("喷灌卷盘拖拉机是农用车辆分类中的第123号，紧随前装抱草拖拉机之后", () => {
  assert.ok(model, "irrigation-reel-tractor missing from catalog");
  assert.equal(model.number, 123);
  assert.equal(catalog.indexOf(model), 122);
  assertGroupFollows("farm", "bale-loader-tractor", "irrigation-reel-tractor");
  assertCacheVersionSynced();
});

test("喷灌卷盘拖拉机四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["拖拉机", "卷盘拖车架", "大水带卷盘", "喷水枪车"]
  );
  assert.deepEqual(
    model.layers,
    ["waterReelTrailer", "waterReelDrum", "waterReelTractor", "waterReelGun"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("卷盘拖车架近侧 A 形立柱前景遮罩仅在拖车架与大水带卷盘均装上时生效，正反顺序轮廓清晰", () => {
  // 先装卷盘拖车架：前景遮罩尚未激活，大水带卷盘、拖拉机与喷水枪车轮廓均自动抬升清晰可见
  const trailerFirst = computeTargetLayerStates(model, new Set(["waterReelTrailer"]));
  assert.equal(trailerFirst.showFront, false);
  assert.equal(trailerFirst.targets.get("waterReelDrum").layerTarget, true);
  assert.equal(trailerFirst.targets.get("waterReelTractor").layerTarget, true);
  assert.equal(trailerFirst.targets.get("waterReelGun").layerTarget, true);

  // 卷盘拖车架 + 大水带卷盘均已装上：激活近侧 A 形立柱前景遮罩，喷水枪车轮廓仍在最前方清晰可见
  const trailerAndDrum = computeTargetLayerStates(
    model,
    new Set(["waterReelTrailer", "waterReelDrum"])
  );
  assert.equal(trailerAndDrum.showFront, true);
  assert.equal(trailerAndDrum.targets.get("waterReelGun").layerTarget, true);

  // 先装大水带卷盘、拖拉机与喷水枪车：卷盘拖车架轮廓留在后方不遮挡正面部件
  const frontFirst = computeTargetLayerStates(
    model,
    new Set(["waterReelDrum", "waterReelTractor", "waterReelGun"])
  );
  assert.equal(frontFirst.showFront, false);
  assert.equal(frontFirst.targets.get("waterReelTrailer").layerTarget, false);
  assert.equal(frontFirst.targets.get("waterReelTrailer").foregroundTarget, false);
});

test("喷灌卷盘拖拉机整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
