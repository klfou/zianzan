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

const model = catalog.find((v) => v.id === "dual-pack-refuse-truck");

test("双口分流垃圾车是环卫车辆分类中的第135号，紧随侧升槽分拣回收车之后", () => {
  assert.ok(model, "dual-pack-refuse-truck missing from catalog");
  assert.equal(model.number, 135);
  assert.equal(catalog.indexOf(model), 134);
  assertGroupFollows("sanitation", "side-trough-recycling-truck", "dual-pack-refuse-truck");
  assertCacheVersionSynced();
});

test("双口分流垃圾车四个完整机械部件按实物坐标对齐且为无损透明 WebP", () => {
  assert.deepEqual(
    model.parts.map((p) => p.name),
    ["三轴底盘与车轮", "低入口驾驶室", "双仓压缩车厢", "双口分流后斗"]
  );
  assert.deepEqual(
    model.layers,
    ["dualPackChassis", "dualPackCab", "dualPackBody", "dualPackTailgate"]
  );
  assert.equal(model.grounded, true);
  assert.equal(model.uniformTargets, true);
  assertLosslessWebpParts(model, { checkExactDims: true, checkAlpha: true });
});

test("先装底盘与双仓车厢时双口分流后斗轮廓自动抬升可见，先装后斗与车厢时不遮挡正面已装部件", () => {
  // 先装底盘与双仓压缩车厢：双口分流后斗轮廓自动抬升清晰可见
  const baseFirst = computeTargetLayerStates(
    model,
    new Set(["dualPackChassis", "dualPackBody"])
  );
  assert.equal(baseFirst.targets.get("dualPackTailgate").layerTarget, true);

  // 先装双口分流后斗与双仓压缩车厢：三轴底盘与低入口驾驶室留在后方，不覆盖正面部件
  const rearFirst = computeTargetLayerStates(
    model,
    new Set(["dualPackTailgate", "dualPackBody"])
  );
  assert.equal(rearFirst.targets.get("dualPackChassis").layerTarget, false);
  assert.equal(rearFirst.targets.get("dualPackChassis").foregroundTarget, false);
  assert.equal(rearFirst.targets.get("dualPackCab").layerTarget, false);
  assert.equal(rearFirst.targets.get("dualPackCab").foregroundTarget, false);
});

test("双口分流垃圾车整车与四个部件均使用项目原音色 24 kHz 语音", () => {
  assertProjectVoiceLines(model, { minLength: 15 });
});
