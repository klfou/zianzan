import { AUDIO_VERSION } from "./config.mjs";

let player;
let generation = 0;
let silent = false;
let activeClip = null;
const listeners = new Set();

try {
  silent = localStorage.getItem("little-builders.muted") === "1";
} catch {}

function notifyVoiceState() {
  for (const fn of listeners) {
    try {
      fn(activeClip);
    } catch {}
  }
}

export const isMuted = () => silent;
export const playingClip = () => activeClip;

export function onVoiceChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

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
  if (activeClip !== null) {
    activeClip = null;
    notifyVoiceState();
  }
}

export async function speak(id, onUnavailable) {
  stopVoice();
  if (silent || !id) return;
  const ticket = generation;
  // Reuse the element activated by the first tap for reliable playback on iPad Safari.
  if (!player) {
    player = new Audio();
    player.addEventListener("ended", () => {
      if (activeClip !== null) {
        activeClip = null;
        notifyVoiceState();
      }
    });
  }
  player.preload = "auto";
  player.dataset.clip = id;
  activeClip = id;
  notifyVoiceState();
  try {
    if (navigator.audioSession) navigator.audioSession.type = "playback";
  } catch {}
  player.src = new URL(`../audio/${id}.wav?v=${AUDIO_VERSION}`, import.meta.url).href;
  try {
    await player.play();
  } catch (error) {
    if (ticket === generation) {
      activeClip = null;
      notifyVoiceState();
      if (!silent) onUnavailable?.(error);
    }
  }
}
