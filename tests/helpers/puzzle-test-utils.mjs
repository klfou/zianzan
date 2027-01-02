import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { APP_VERSION, groupId } from "../../dist/puzzle/modules/config.mjs";
import { computeTargetLayerStates, getActiveStepId } from "../../dist/puzzle/modules/layers.mjs";

export const loadDist = (rel) => readFileSync(new URL("../../dist/" + rel, import.meta.url));
export const loadRoot = (rel) => readFileSync(new URL("../../" + rel, import.meta.url));

export const catalog = JSON.parse(loadDist("puzzle/vehicles.json"));
export const voiceLines = JSON.parse(loadRoot("scripts/voice-lines.json"));

export function groupOrder(group) {
  return catalog.filter((v) => groupId(v) === group).map((v) => v.id);
}

export function assertGroupFollows(group, beforeId, afterId) {
  const ids = groupOrder(group);
  const beforeIdx = ids.indexOf(beforeId);
  const afterIdx = ids.indexOf(afterId);
  assert.ok(beforeIdx >= 0, `${beforeId} missing in group ${group}`);
  assert.ok(afterIdx >= 0, `${afterId} missing in group ${group}`);
  assert.equal(afterIdx, beforeIdx + 1, `Expected ${afterId} directly after ${beforeId} in ${group}`);
}

export function assertCacheVersionSynced() {
  const html = loadDist("index.html").toString();
  const sw = loadDist("sw.js").toString();
  const expected = loadRoot("scripts/app-version.txt").toString().trim();
  assert.equal(APP_VERSION, expected);
  assert.equal(html.match(/game\.mjs\?v=([A-Za-z0-9._-]+)/)?.[1], expected);
  assert.equal(html.match(/game\.css\?v=([A-Za-z0-9._-]+)/)?.[1], expected);
  assert.equal(sw.match(/const APP_VERSION = "([A-Za-z0-9._-]+)"/)?.[1], expected);
}

export function assertLosslessWebpParts(model, { checkExactDims = false, checkAlpha = false } = {}) {
  for (const p of model.parts) {
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= model.width && p.y + p.h <= model.height);
    const sprite = loadDist(p.file);
    assert.equal(sprite.subarray(8, 16).toString(), "WEBPVP8L", `${model.id}.${p.id} must be WEBPVP8L`);
    if (checkExactDims || checkAlpha) {
      const bits = sprite.readUInt32LE(21);
      if (checkExactDims) {
        assert.deepEqual([(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1], [p.w, p.h]);
      }
      if (checkAlpha) {
        assert.ok((bits >>> 28) & 1, `${model.id}.${p.id} must have alpha channel`);
      }
    }
  }
}

export function assertProjectVoiceLines(model, { minLength = 1 } = {}) {
  for (const id of [model.intro, ...model.parts.map((p) => p.id)]) {
    assert.equal(typeof voiceLines[id], "string", `Missing script in scripts/voice-lines.json: ${id}`);
    assert.ok(voiceLines[id].length >= minLength, `Script too short for ${id}`);
    const wav = loadDist(`puzzle/audio/${id}.wav`);
    assert.equal(wav.subarray(8, 16).toString(), "WAVEfmt ", `${id}.wav must be WAV`);
    assert.deepEqual(
      [wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34)],
      [1, 1, 24000, 16],
      `${id}.wav must be 24 kHz 16-bit mono PCM`
    );
  }
}

export function assertStepSequenceContract(model) {
  assert.equal(model.foregroundTargets, undefined, `${model.id} must not use legacy foregroundTargets`);
  assert.equal(model.interiorTargets, undefined, `${model.id} must not use legacy interiorTargets`);
  const placed = new Set();
  for (let i = 0; i < model.parts.length; i++) {
    const active = model.parts[i].id;
    assert.equal(getActiveStepId(model, placed), active);
    const state = computeTargetLayerStates(model, placed);
    assert.equal(state.activeStepId, active);
    assert.equal(state.targets.get(active)?.isCurrent, true);
    for (let j = i + 1; j < model.parts.length; j++) {
      assert.equal(state.targets.get(model.parts[j].id)?.isFuture, true);
    }
    if (model.foreground) {
      const expectedFront =
        placed.has(model.foreground.part) && placed.has(model.foreground.withPart);
      assert.equal(state.showFront, expectedFront);
    }
    placed.add(active);
  }
  assert.equal(getActiveStepId(model, placed), null);
  const doneState = computeTargetLayerStates(model, placed);
  assert.equal(doneState.targets.size, 0);
  if (model.foreground) {
    assert.equal(doneState.showFront, true);
  }
}
