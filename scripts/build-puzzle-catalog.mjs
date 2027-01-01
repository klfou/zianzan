/**
 * Build the runtime puzzle catalog from unified per-vehicle model.json manifests
 * and synchronize APP_VERSION across index.html, sw.js, and modules/config.mjs.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SCRIPTS = path.join(ROOT, "scripts");
const DIST = path.join(ROOT, "dist");
const PUZZLE = path.join(DIST, "puzzle");
const AUDIO = path.join(PUZZLE, "audio");

const VALID_GROUPS = new Set([
  "construction",
  "farm",
  "sanitation",
  "transport",
  "special",
  "rescue",
  "marine",
]);
const COMPLETION_CLIPS = [
  "puzzleComplete",
  "puzzleComplete2",
  "puzzleComplete3",
  "puzzleComplete4",
  "puzzleComplete5",
  "puzzleComplete6",
  "puzzleComplete7",
  "puzzleComplete8",
  "puzzleFaster",
  "puzzleFaster2",
  "puzzleSteady",
  "puzzleCareful",
];

function syncAppVersion(version) {
  const indexPath = path.join(DIST, "index.html");
  const indexText = fs.readFileSync(indexPath, "utf8");
  const indexNext = indexText.replace(/(game\.(?:css|mjs)\?v=)[A-Za-z0-9._-]+/g, `$1${version}`);
  if (indexNext !== indexText) fs.writeFileSync(indexPath, indexNext, "utf8");

  const swPath = path.join(DIST, "sw.js");
  const swText = fs.readFileSync(swPath, "utf8");
  const swNext = swText.replace(/(const APP_VERSION = ")[A-Za-z0-9._-]+(")/, `$1${version}$2`);
  if (swNext !== swText) fs.writeFileSync(swPath, swNext, "utf8");

  const configPath = path.join(PUZZLE, "modules/config.mjs");
  const configText = fs.readFileSync(configPath, "utf8");
  const configNext = configText.replace(
    /(export const APP_VERSION = ")[A-Za-z0-9._-]+(")/,
    `$1${version}$2`
  );
  if (configNext !== configText) fs.writeFileSync(configPath, configNext, "utf8");
}

function buildCatalog(newVersion) {
  const order = JSON.parse(fs.readFileSync(path.join(SCRIPTS, "catalog-order.json"), "utf8"));
  const voiceLines = JSON.parse(fs.readFileSync(path.join(SCRIPTS, "voice-lines.json"), "utf8"));

  const versionFile = path.join(SCRIPTS, "app-version.txt");
  if (newVersion) fs.writeFileSync(versionFile, newVersion.trim() + "\n", "utf8");
  const version = (newVersion || fs.readFileSync(versionFile, "utf8")).trim();

  for (const clip of COMPLETION_CLIPS) {
    const wav = path.join(AUDIO, `${clip}.wav`);
    if (!fs.existsSync(wav)) throw new Error(`Missing completion clip: ${wav}`);
  }

  const cards = [];
  const seen = new Set();

  for (let i = 0; i < order.length; i++) {
    const id = order[i];
    const number = i + 1;
    if (seen.has(id)) throw new Error(`Duplicate vehicle id in catalog-order.json: ${id}`);
    seen.add(id);

    const manifestPath = path.join(PUZZLE, id, "model.json");
    if (!fs.existsSync(manifestPath)) throw new Error(`Missing model manifest: ${manifestPath}`);

    const card = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (card.id !== id) throw new Error(`Manifest id mismatch in ${manifestPath}: ${card.id} != ${id}`);
    if (!VALID_GROUPS.has(card.group)) throw new Error(`Invalid group for ${id}: ${card.group}`);

    const preview = path.join(PUZZLE, `${id}.webp`);
    if (!fs.existsSync(preview)) throw new Error(`Missing preview thumbnail: ${preview}`);

    for (const part of card.parts) {
      const assetPath = path.join(DIST, part.file);
      if (!fs.existsSync(assetPath)) throw new Error(`Missing part asset for ${id}: ${assetPath}`);
    }

    for (const extraField of ["guide", "completedView"]) {
      if (card[extraField]) {
        const extraPath = path.join(DIST, card[extraField]);
        if (!fs.existsSync(extraPath)) throw new Error(`Missing ${extraField} for ${id}: ${extraPath}`);
      }
    }

    const clips = [card.intro, ...card.parts.map((p) => p.id)];
    for (const clip of clips) {
      const wav = path.join(AUDIO, `${clip}.wav`);
      if (!fs.existsSync(wav)) throw new Error(`Missing audio WAV for ${id}: ${wav}`);
      if (typeof voiceLines[clip] !== "string" || !voiceLines[clip].trim()) {
        throw new Error(`Missing voice line script in voice-lines.json: ${id}.${clip}`);
      }
    }

    delete card.voiceLines;
    card.introText = voiceLines[card.intro].trim();
    card.number = number;
    cards.push(card);
  }

  fs.writeFileSync(path.join(PUZZLE, "vehicles.json"), JSON.stringify(cards), "utf8");
  syncAppVersion(version);
  console.log(`Built ${cards.length} puzzles (version: ${version})`);
}

const versionFlagIdx = process.argv.indexOf("--version");
const versionArg = versionFlagIdx >= 0 ? process.argv[versionFlagIdx + 1] : undefined;
buildCatalog(versionArg);
