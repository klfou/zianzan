export const LAST_PUZZLE_KEY = "little-builders.last-puzzle";

export const progressKey = (vehicle) => "little-builders." + vehicle.id + ".v1";

/**
 * Legacy saved-part migrations preserving child progress after part-split revisions.
 * Each rule specifies `any` (at least one old part) or `all` (every old part) plus
 * optional `when(state)` guard, and adds `add` into the saved set.
 */
const LEGACY_MIGRATIONS = {
  "wind-turbine": [
    { any: ["windGenTower", "windGenNacelle"], add: ["windGenSupport"] },
    { any: ["windGenRotor"], add: ["windGenTopBlade", "windGenLeftBlade", "windGenRightBlade"] },
  ],
  "rocket-launch-platform": [
    { any: ["launchPadRocket"], add: ["launchPadCore", "launchPadLeftBooster", "launchPadRightBooster"] },
  ],
  "modular-space-station": [
    { any: ["orbitLabLeftLab"], add: ["orbitLabPortModule", "orbitLabLeftWing"] },
    { any: ["orbitLabRightLab"], add: ["orbitLabStarboardModule", "orbitLabRightWing"] },
  ],
  "front-fork-refuse-truck": [
    { any: ["frontForkCarrier"], add: ["frontForkRear", "frontForkCab", "frontForkArm"] },
  ],
  "water-tower-engine": [
    { any: ["waterTowerBody"], add: ["waterTowerCab", "waterTowerRear"] },
  ],
  "refrigerated-truck": [
    { any: ["coldTruckChassis"], add: ["coldTruckCab", "coldTruckRear"] },
    { any: ["coldTruckBox"], add: ["coldTruckDoor"] },
    { any: ["coldTruckBox", "coldTruckCooler"], add: ["coldTruckCargo"] },
  ],
  "turntable-ladder-engine": [
    { any: ["turnLadderLift"], add: ["turnLadderBoom", "turnLadderBasket"] },
    { any: ["turnLadderCab"], add: ["turnLadderFront"] },
    { any: ["turnLadderBase"], add: ["turnLadderRear"] },
  ],
  "fire-water-tender": [
    { any: ["fireTenderCab", "fireTenderChassis"], add: ["fireTenderFront"] },
    { any: ["fireTenderFrame", "fireTenderChassis"], add: ["fireTenderTank"] },
    { any: ["fireTenderBody"], add: ["fireTenderTank", "fireTenderDoor", "fireTenderPipe", "fireTenderValve"] },
  ],
  "swing-arm-skip-truck": [
    { any: ["swingSkipCarrier"], add: ["swingSkipChassis", "swingSkipArms"] },
  ],
  "reversible-plough": [
    { all: ["revPloughBase", "revPloughCab"], add: ["revPloughTractor"] },
  ],
  "sprinkler-truck": [
    {
      all: ["sprinklerCab", "sprinklerTank", "sprinklerDeck"],
      when: (state) => (state?.partCount ?? 3) === 3,
      add: ["sprinklerJets"],
    },
  ],
  "crawler-dozer": [
    {
      any: ["crawlerDozerBase"],
      when: (state) => !state?.partCount,
      add: ["crawlerDozerEngine"],
    },
  ],
  roller: [
    { all: ["rollerFrame", "rollerTire"], add: ["rollerDrive"] },
  ],
};

export function progressRaw(vehicle) {
  try {
    return localStorage.getItem(progressKey(vehicle));
  } catch {
    return null;
  }
}

export function savedParts(vehicle, raw = progressRaw(vehicle)) {
  try {
    const state = JSON.parse(raw);
    const saved = new Set(Array.isArray(state?.parts) ? state.parts : []);
    for (const rule of LEGACY_MIGRATIONS[vehicle.id] || []) {
      if (rule.when && !rule.when(state)) continue;
      const matched = rule.all
        ? rule.all.every((id) => saved.has(id))
        : rule.any.some((id) => saved.has(id));
      if (matched) {
        for (const id of rule.add) saved.add(id);
      }
    }
    return new Set(vehicle.parts.filter((p) => saved.has(p.id)).map((p) => p.id));
  } catch {
    return new Set();
  }
}

export function readTiming(raw) {
  let saved;
  try {
    saved = JSON.parse(raw)?.timing;
  } catch {}
  const valid = (value) => (Number.isFinite(value) && value >= 0 ? value : null);
  return {
    elapsedMs: valid(saved?.elapsedMs),
    seconds: valid(saved?.seconds),
    previousSeconds: valid(saved?.previousSeconds),
  };
}

export function writeParts(vehicle, parts, clock) {
  const key = progressKey(vehicle);
  const previous = JSON.parse(localStorage.getItem(key)) || {};
  const raw = JSON.stringify({
    ...previous,
    partCount: vehicle.parts.length,
    parts: [...parts],
    timing: clock,
  });
  localStorage.setItem(key, raw);
  return raw;
}

export function getLastPuzzle() {
  try {
    return localStorage.getItem(LAST_PUZZLE_KEY);
  } catch {
    return null;
  }
}

export function setLastPuzzle(id) {
  try {
    localStorage.setItem(LAST_PUZZLE_KEY, id);
  } catch {}
}

export function clearAllProgress(vehicles) {
  for (const vehicle of vehicles) {
    const raw = progressRaw(vehicle);
    const clock = readTiming(raw);
    if (savedParts(vehicle, raw).size || clock.elapsedMs !== null) {
      writeParts(vehicle, [], { ...clock, elapsedMs: null });
    }
  }
  localStorage.removeItem(LAST_PUZZLE_KEY);
}

export const COMPLETE_VOICES = [
  "puzzleComplete",
  "puzzleComplete2",
  "puzzleComplete3",
  "puzzleComplete4",
  "puzzleComplete5",
  "puzzleComplete6",
  "puzzleComplete7",
  "puzzleComplete8",
];

export const FASTER_VOICES = ["puzzleFaster", "puzzleFaster2"];

export function pickPraiseVoice(voices, lastVoice = null, rng = Math.random) {
  if (!Array.isArray(voices) || !voices.length) return "puzzleComplete";
  if (voices.length === 1) return voices[0];
  const pool = lastVoice ? voices.filter((v) => v !== lastVoice) : voices;
  const active = pool.length ? pool : voices;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * active.length);
  return active[idx];
}

export function completionFeedback(timing) {
  const { seconds, previousSeconds } = timing;
  if (seconds === null) return { text: "", voice: "puzzleComplete", voices: COMPLETE_VOICES };
  const text = `用时 ${seconds} 秒`;
  if (previousSeconds === null) return { text, voice: "puzzleComplete", voices: COMPLETE_VOICES };
  const gain = previousSeconds - seconds;
  if (Math.abs(gain) <= 2) return { text: text + " · 和上次差不多", voice: "puzzleSteady", voices: ["puzzleSteady"] };
  if (gain > 0) return { text: text + ` · 快了 ${gain} 秒`, voice: "puzzleFaster", voices: FASTER_VOICES };
  return { text: text + ` · 上次 ${previousSeconds} 秒`, voice: "puzzleCareful", voices: ["puzzleCareful"] };
}
