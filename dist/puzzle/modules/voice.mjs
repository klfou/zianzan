import { AUDIO_VERSION } from "./config.mjs";

let player;
let generation = 0;
let silent = false;

try {
  silent = localStorage.getItem("little-builders.muted") === "1";
} catch {}

export const isMuted = () => silent;

export function setMuted(on) {
  silent = Boolean(on);
  try {
    localStorage.setItem("little-builders.muted", silent ? "1" : "0");
  } catch {}
  if (silent) stopVoice();
}

export function stopVoice() {
  generation++;
  player?.pause();
}

export async function speak(id, onUnavailable) {
  stopVoice();
  if (silent || !id) return;
  const ticket = generation;
  // Reuse the element activated by the first tap for reliable playback on iPad Safari.
  if (!player) player = new Audio();
  player.preload = "auto";
  player.dataset.clip = id;
  try {
    if (navigator.audioSession) navigator.audioSession.type = "playback";
  } catch {}
  player.src = new URL(`../audio/${id}.wav?v=${AUDIO_VERSION}`, import.meta.url).href;
  try {
    await player.play();
  } catch (error) {
    if (ticket === generation && !silent) onUnavailable?.(error);
  }
}
