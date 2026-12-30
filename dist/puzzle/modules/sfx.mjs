import { isMuted } from "./voice.mjs";

let audioCtx;

export function sfx(kind) {
  if (isMuted()) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx ??= new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime;
    const tone = (freq, start, dur, gainVal, type = "triangle", endFreq = freq) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gainVal, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };
    if (kind === "pick") {
      tone(460, t, 0.055, 0.09, "triangle", 640);
    } else if (kind === "snap") {
      tone(523.25, t, 0.08, 0.12, "triangle", 659.25);
      tone(880, t + 0.045, 0.13, 0.10, "sine", 987.77);
    } else if (kind === "celebrate") {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.075, 0.22, 0.11, "triangle"));
    }
  } catch {}
}

export function spawnSparks(stage, model, partObj, anchor) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const host = stage.querySelector(".model");
  if (!host) return;
  const [ax, ay] = anchor;
  const burst = document.createElement("div");
  burst.className = "spark-burst";
  burst.style.left = (100 * (partObj.x + partObj.w * ax)) / model.width + "%";
  burst.style.top = (100 * (partObj.y + partObj.h * ay)) / model.height + "%";
  for (let i = 0; i < 8; i++) {
    const s = document.createElement("i");
    s.style.setProperty("--a", i * 45 + "deg");
    burst.append(s);
  }
  host.append(burst);
  setTimeout(() => burst.remove(), 550);
}

export function spawnConfetti(stage) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  stage.querySelector(".confetti-layer")?.remove();
  const layer = document.createElement("div");
  layer.className = "confetti-layer";
  layer.setAttribute("aria-hidden", "true");
  const colors = ["#ffbe26", "#ff6b57", "#2ec4b6", "#3fa2ff", "#9d7aff", "#4ec968", "#ff85c0"];
  for (let i = 0; i < 28; i++) {
    const piece = document.createElement("i");
    piece.style.setProperty("--x", (6 + Math.random() * 88).toFixed(1) + "%");
    piece.style.setProperty("--dx", (-80 + Math.random() * 160).toFixed(0) + "px");
    piece.style.setProperty("--r", (-260 + Math.random() * 520).toFixed(0) + "deg");
    piece.style.setProperty("--d", (Math.random() * 0.35).toFixed(2) + "s");
    piece.style.setProperty("--t", (1.35 + Math.random() * 0.75).toFixed(2) + "s");
    piece.style.setProperty("--c", colors[i % colors.length]);
    layer.append(piece);
  }
  stage.append(layer);
  setTimeout(() => layer.remove(), 2300);
}
