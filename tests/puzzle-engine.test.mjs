import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { GROUPS, groupId, sceneClass } from "../dist/puzzle/modules/config.mjs";
import { filterGarageVehicles, sortVehiclesNewestFirst } from "../dist/puzzle/modules/garage.mjs";
import { computeTargetLayerStates } from "../dist/puzzle/modules/layers.mjs";
import {
  COMPLETE_VOICES,
  FASTER_VOICES,
  completionFeedback,
  pickPraiseVoice,
  readTiming,
  savedParts,
} from "../dist/puzzle/modules/storage.mjs";
import { assertCacheVersionSynced, catalog, loadDist } from "./helpers/puzzle-test-utils.mjs";

test("版本号在 app-version.txt、index.html、sw.js 与 config.mjs 之间完全一致", () => {
  assertCacheVersionSynced();
  const sw = loadDist("sw.js").toString();
  for (const mod of ["config", "voice", "sfx", "storage", "layers", "hit-test", "garage", "workshop"]) {
    assert.ok(sw.includes(`./puzzle/modules/${mod}.mjs`), `sw.js missing module ${mod}`);
  }
});

test("vehicles.json 保持精简，不含运行时无用的 voiceLines 且全部车辆具备合法分组和 model.json", () => {
  const validGroups = new Set(GROUPS.map((g) => g.id));
  assert.equal(catalog.length, 136);
  for (let i = 0; i < catalog.length; i++) {
    const v = catalog[i];
    assert.equal(v.number, i + 1);
    assert.equal(v.voiceLines, undefined, `${v.id} should not ship unused voiceLines in vehicles.json`);
    assert.ok(validGroups.has(groupId(v)), `${v.id} has invalid group ${v.group}`);
    assert.ok(sceneClass(v).startsWith(" scene-"), `${v.id} sceneClass invalid`);
    assert.ok(
      existsSync(new URL(`../dist/puzzle/${v.id}/model.json`, import.meta.url)),
      `${v.id} missing unified model.json`
    );
  }
});

test("foregroundTargets 运行时引擎在前景遮挡件先装时正确抬升被遮挡轮廓到 foreground-target", () => {
  const fgVehicles = catalog.filter((v) => v.foregroundTargets && Object.keys(v.foregroundTargets).length > 0);
  assert.ok(fgVehicles.length >= 22);

  for (const v of fgVehicles) {
    for (const [targetId, blockers] of Object.entries(v.foregroundTargets)) {
      const targetIdx = v.layers.indexOf(targetId);
      for (const blockerId of blockers) {
        const blockerIdx = v.layers.indexOf(blockerId);
        const state = computeTargetLayerStates(v, new Set([blockerId]));
        const flags = state.targets.get(targetId);
        assert.ok(flags, `${v.id}: missing target state for ${targetId}`);
        if (blockerIdx > targetIdx) {
          assert.equal(
            flags.foregroundTarget,
            true,
            `${v.id}: ${targetId} must raise to foreground-target when front blocker ${blockerId} is mounted`
          );
        } else {
          assert.equal(
            flags.layerTarget,
            true,
            `${v.id}: ${targetId} must raise to layer-target when lower blocker ${blockerId} is mounted`
          );
        }
      }
    }
  }
});

test("interiorTargets 容器内部空位在容器装好后才抬升为 interior-target", () => {
  const paper = catalog.find((v) => v.id === "wing-body-paper-recycler");
  const before = computeTargetLayerStates(paper, new Set());
  assert.equal(before.targets.get("paperWingBigBox").interiorTarget, false);

  const after = computeTargetLayerStates(paper, new Set(["paperWingBody"]));
  assert.equal(after.targets.get("paperWingBigBox").interiorTarget, true);
  assert.equal(after.targets.get("paperWingSmallBox").interiorTarget, true);
});

test("特种船舶（破冰船与海底电缆铺设船）的专属图层与电缆显隐逻辑正确", () => {
  const ice = catalog.find((v) => v.id === "polar-icebreaker");
  const ice0 = computeTargetLayerStates(ice, new Set());
  assert.equal(ice0.customClasses["ice-hull-mounted"], false);
  assert.equal(ice0.showFront, false);

  const ice2 = computeTargetLayerStates(ice, new Set(["iceHull", "iceWorkDeck"]));
  assert.equal(ice2.customClasses["ice-hull-mounted"], true);
  assert.equal(ice2.customClasses["ice-deck-mounted"], true);
  assert.equal(ice2.showFront, true);

  const cable = catalog.find((v) => v.id === "cable-laying-vessel");
  assert.equal(computeTargetLayerStates(cable, new Set(["cableShipHull"])).showCableLine, false);
  assert.equal(
    computeTargetLayerStates(cable, new Set(["cableShipHull", "cableShipCarousel", "cableShipStern"])).showCableLine,
    true
  );
});

test("历史旧版零件存档迁移与计时反馈保持兼容", () => {
  const wind = catalog.find((v) => v.id === "wind-turbine");
  const migratedWind = savedParts(wind, JSON.stringify({ parts: ["windGenTower", "windGenRotor"] }));
  for (const id of ["windGenSupport", "windGenTopBlade", "windGenLeftBlade", "windGenRightBlade"]) {
    assert.ok(migratedWind.has(id), `wind-turbine migration missing ${id}`);
  }

  const sprinkler = catalog.find((v) => v.id === "sprinkler-truck");
  const migratedSprinkler = savedParts(
    sprinkler,
    JSON.stringify({ partCount: 3, parts: ["sprinklerCab", "sprinklerTank", "sprinklerDeck"] })
  );
  assert.ok(migratedSprinkler.has("sprinklerJets"));

  const dozer = catalog.find((v) => v.id === "crawler-dozer");
  const migratedDozer = savedParts(dozer, JSON.stringify({ parts: ["crawlerDozerBase"] }));
  assert.ok(migratedDozer.has("crawlerDozerEngine"));

  assert.deepEqual(readTiming(JSON.stringify({ timing: { elapsedMs: 1200, seconds: 15, previousSeconds: 20 } })), {
    elapsedMs: 1200,
    seconds: 15,
    previousSeconds: 20,
  });
  assert.equal(completionFeedback({ seconds: 12, previousSeconds: 18 }).voice, "puzzleFaster");
  assert.equal(completionFeedback({ seconds: 17, previousSeconds: 18 }).voice, "puzzleSteady");
  assert.equal(completionFeedback({ seconds: 25, previousSeconds: 18 }).voice, "puzzleCareful");
});

test("全部12条完成夸奖语音均为 24 kHz 原音色 WAV 且随机轮播避免连续重复", () => {
  const allClips = [...COMPLETE_VOICES, ...FASTER_VOICES, "puzzleSteady", "puzzleCareful"];
  assert.equal(allClips.length, 12);
  for (const clip of allClips) {
    const wav = loadDist(`puzzle/audio/${clip}.wav`);
    assert.equal(wav.subarray(8, 16).toString(), "WAVEfmt ", `${clip}.wav must be WAV`);
    assert.deepEqual(
      [wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34)],
      [1, 1, 24000, 16],
      `${clip}.wav must be 24 kHz 16-bit mono PCM`
    );
  }

  let prev = null;
  for (let i = 0; i < 30; i++) {
    const picked = pickPraiseVoice(COMPLETE_VOICES, prev, () => (i * 0.37) % 1);
    assert.ok(COMPLETE_VOICES.includes(picked));
    assert.notEqual(picked, prev, "must not repeat the same praise clip twice in a row");
    prev = picked;
  }
  assert.equal(pickPraiseVoice(FASTER_VOICES, "puzzleFaster"), "puzzleFaster2");
  assert.equal(pickPraiseVoice(FASTER_VOICES, "puzzleFaster2"), "puzzleFaster");
});

test("图鉴默认全部与各分类统一按最新编号倒序排列，并支持状态筛选与车名/编号搜索", () => {
  const allNewest = sortVehiclesNewestFirst(catalog);
  assert.equal(allNewest.length, catalog.length);
  assert.equal(allNewest[0].number, catalog.length);
  assert.equal(allNewest.at(-1).number, 1);

  const rescueNewest = sortVehiclesNewestFirst(catalog, "rescue");
  assert.equal(rescueNewest[0].id, "heavy-rescue-fire-truck");
  assert.equal(rescueNewest[1].id, "airport-crash-tender");
  assert.equal(rescueNewest.at(-1).id, "fire-water-tender");

  const constructionNewest = sortVehiclesNewestFirst(catalog, "construction");
  assert.equal(constructionNewest[0].id, "cold-milling-machine");
  assert.equal(constructionNewest[1].id, "tower-crane");

  const byNum = filterGarageVehicles(allNewest, { query: "132" });
  assert.equal(byNum.length, 1);
  assert.equal(byNum[0].id, "port-straddle-carrier");

  const byName = filterGarageVehicles(allNewest, { query: "塔式" });
  assert.ok(byName.some((v) => v.id === "tower-crane"));

  const doneIds = new Set(["port-straddle-carrier", "tower-crane"]);
  const countSaved = (v) => (doneIds.has(v.id) ? v.parts.length : 0);
  const doneOnly = filterGarageVehicles(allNewest, { filter: "done", countSaved });
  assert.deepEqual(doneOnly.map((v) => v.id), ["port-straddle-carrier", "tower-crane"]);
  const todoOnly = filterGarageVehicles(allNewest, { filter: "todo", countSaved });
  assert.equal(todoOnly.length, catalog.length - 2);
});
