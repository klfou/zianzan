import { GROUPS, asset, formatNum, groupId, icon, sceneClass } from "./config.mjs";
import { isNearTarget, partAnchor, touchesSelectedPart } from "./hit-test.mjs";
import { syncModelLayers } from "./layers.mjs";
import { sfx, spawnConfetti, spawnSparks } from "./sfx.mjs";
import * as storageMod from "./storage.mjs";
import {
  completionFeedback,
  progressKey,
  progressRaw,
  readTiming,
  savedParts,
  setLastPuzzle,
  writeParts,
} from "./storage.mjs";
import { isMuted, speak, stopVoice } from "./voice.mjs";

const CABLE_LINE_SVG = `<svg class="cable-line" viewBox="0 0 1240 489" aria-hidden="true" data-cable-line hidden>
  <path d="M849 220 C869 225 879 240 905 241 L970 243 M1198 254 C1216 265 1223 282 1223 310 L1223 371" fill="none" stroke="#2c333b" stroke-width="8" stroke-linecap="round"/>
  <path d="M851 218 C869 223 881 238 905 239 L970 241 M1201 254 C1218 265 1225 282 1225 310 L1225 369" fill="none" stroke="#66717b" stroke-width="1.7" stroke-linecap="round"/>
</svg>`;

const BRASS_SVG = (pos) => `<svg class="brass-corner ${pos}" viewBox="0 0 34 34" aria-hidden="true">
  <defs><linearGradient id="bg-${pos}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8e099"/><stop offset="48%" stop-color="#dfa842"/><stop offset="100%" stop-color="#a8721d"/></linearGradient></defs>
  <path d="M2 31 V14 Q2 2 14 2 H31 Q33 2 33 5 V9 Q33 11 30 11 H15 Q11 11 11 15 V30 Q11 33 9 33 H5 Q2 33 2 31 Z" fill="url(#bg-${pos})" stroke="#8e5e15" stroke-width="1.2"/>
  <circle cx="8" cy="8" r="2.1" fill="#8b5c14"/><circle cx="7.6" cy="7.5" r="0.9" fill="#fff0bd"/>
  <circle cx="24" cy="6.8" r="1.8" fill="#8b5c14"/><circle cx="23.6" cy="6.3" r="0.7" fill="#fff0bd"/>
  <circle cx="6.8" cy="24" r="1.8" fill="#8b5c14"/><circle cx="6.3" cy="23.5" r="0.7" fill="#fff0bd"/>
</svg>`;
const BRASS_CORNERS = BRASS_SVG("tl") + BRASS_SVG("tr") + BRASS_SVG("bl") + BRASS_SVG("br");

export function createWorkshop({ stage, getState, garage, displayMute, onSuppressClick }) {
  let ids = [];
  let names = {};
  let selected = null;
  let drag = null;
  let observer = null;
  let placed = new Set();
  let timing = { elapsedMs: null, seconds: null, previousSeconds: null };
  let startedAt = null;
  let storedProgress = null;

  const getModel = () => getState().model;
  const part = (id) => getModel().parts.find((p) => p.id === id);

  function pos(p) {
    const model = getModel();
    return `left:${(100 * p.x) / model.width}%;top:${(100 * p.y) / model.height}%;width:${(100 * p.w) / model.width}%;height:${(100 * p.h) / model.height}%`;
  }

  function disconnectObserver() {
    observer?.disconnect();
    observer = null;
  }

  function resumeClock() {
    const model = getModel();
    if (model && timing.elapsedMs !== null && startedAt === null && !document.hidden && placed.size < ids.length) {
      startedAt = performance.now();
    }
  }

  function checkpointClock() {
    if (startedAt === null) return;
    const now = performance.now();
    timing.elapsedMs += now - startedAt;
    startedAt = now;
  }

  function persist() {
    const model = getModel();
    try {
      storedProgress = writeParts(model, placed, timing);
      if (placed.size && placed.size < model.parts.length) setLastPuzzle(model.id);
    } catch {}
  }

  function pauseClock() {
    if (startedAt === null) return;
    checkpointClock();
    startedAt = null;
    try {
      const model = getModel();
      // A background tab must not restore parts after another tab has reset them.
      if (model && localStorage.getItem(progressKey(model)) === storedProgress) persist();
    } catch {}
  }

  function restoreRound() {
    const model = getModel();
    ids = model.parts.map((p) => p.id);
    names = Object.fromEntries(model.parts.map((p) => [p.id, p.name]));
    startedAt = null;
    storedProgress = progressRaw(model);
    placed = savedParts(model, storedProgress);
    timing = readTiming(storedProgress);
    resumeClock();
  }

  function playDescription() {
    const model = getModel();
    if (isMuted() || !model) return;
    speak(selected || model.intro);
  }

  function layoutModel() {
    disconnectObserver();
    const model = getModel();
    const panel = stage.querySelector(".vehicle-art");
    const elem = panel?.querySelector(".model");
    if (!panel || !elem) return;
    function resize() {
      const scale = Math.min(panel.clientWidth / model.width, panel.clientHeight / model.height);
      elem.style.width = model.width * scale + "px";
      elem.style.height = model.height * scale + "px";
    }
    resize();
    observer = new ResizeObserver(resize);
    observer.observe(panel);
  }

  function drawVehicle() {
    const model = getModel();
    const layers = model.layers.map((id) => {
      const p = part(id);
      const src = asset(p.file);
      return (
        `<img draggable="false" class="layer installed" data-mounted="${id}" alt="${names[id]}" style="${pos(p)}" src="${src}" ${placed.has(id) ? "" : "hidden"}>` +
        (placed.has(id)
          ? ""
          : `<span class="layer ghost-wrap" data-ghost="${id}" style="${pos(p)}"><span class="layer silhouette" style="inset:0;mask-image:url('${src}');-webkit-mask-image:url('${src}')"></span></span>`)
      );
    });
    if (model.foreground) {
      const f = model.foreground;
      const p = part(f.part);
      const inset = f.insetPercent
        ? f.insetPercent.map((n) => n + "%").join(" ")
        : f.heightFraction == null
          ? `0 ${100 * (1 - f.fraction)}% 0 0`
          : `0 0 ${100 * (1 - f.heightFraction)}% 0`;
      const clip = f.outline
        ? "polygon(" + f.outline.map(([x, y]) => `${(100 * x) / p.w}% ${(100 * y) / p.h}%`).join(",") + ")"
        : `inset(${inset})`;
      layers.push(
        `<img class="layer installed" data-front alt="" hidden draggable="false" src="${asset(p.file)}" style="${pos(p)};clip-path:${clip}">`
      );
    }
    if (model.id === "cable-laying-vessel") layers.push(CABLE_LINE_SVG);
    return '<div class="model-space"><div class="vehicle-art"><div class="model"><span class="model-floor-shadow" aria-hidden="true"></span>' + layers.join("") + "</div></div></div>";
  }

  function updateCelebrateText() {
    if (placed.size === ids.length) {
      const fb = stage.querySelector(".celebrate-time");
      if (fb) fb.textContent = completionFeedback(timing).text || "拼好啦！";
    }
  }

  function updateProgress() {
    stage.querySelector("[data-act=reset]").disabled =
      !placed.size && !selected && timing.elapsedMs === null;
    const status = stage.querySelector(".tray-progress");
    status.textContent = placed.size === ids.length ? "★" : `${placed.size}/${ids.length}`;
    status.setAttribute(
      "aria-label",
      placed.size === ids.length
        ? ["拼好啦", completionFeedback(timing).text].filter(Boolean).join("，")
        : `已拼 ${placed.size} / ${ids.length}`
    );
  }

  function finish(celebrate = true) {
    const model = getModel();
    stage.classList.add("ready", "finished");
    const cel = stage.querySelector(".celebrate-banner");
    if (cel) cel.hidden = false;
    updateCelebrateText();
    if (celebrate) {
      sfx("celebrate");
      spawnConfetti(stage);
      stage.querySelector(".model")?.classList.add("model-celebrate");
    }
    if (model.completedView) {
      const dry = stage.querySelector(".model");
      const image = new Image();
      image.className = "completed-vehicle";
      image.alt = model.name;
      image.draggable = false;
      image.onload = () => {
        dry.hidden = true;
        dry.after(image);
      };
      image.src = asset(model.completedView);
    }
  }

  function render(announce = true) {
    const { model } = getState();
    selected = null;
    garage.setLastVisited(model.id);
    const complete = placed.size === ids.length;
    const isTall = model.id === "rotary-piling-rig" || model.width / model.height < 0.85;
    const workshopMod =
      model.id === "polar-icebreaker"
        ? " icebreaker-workshop"
        : model.id === "cable-laying-vessel"
          ? " cable-laying-workshop"
          : "";
    stage.className =
      "stage workshop craft-workshop" +
      sceneClass(model) +
      (isTall ? " tall-rig" : "") +
      (complete ? " ready finished" : "") +
      (model.uniformTargets ? " uniform-targets" : "") +
      (model.grounded ? " grounded-workshop" : "") +
      workshopMod;

    // Step Prev/Next in the exact same order as the active garage list (newest-first).
    const navList = garage.getNavigationList(model);
    const index = Math.max(0, navList.findIndex((v) => v.id === model.id));
    const previous = navList[(index + navList.length - 1) % navList.length];
    const next = navList[(index + 1) % navList.length];
    const backHref = garage.backLink();

    const grp = GROUPS.find((g) => g.id === groupId(model)) || GROUPS[0];
    stage.innerHTML =
      `<header class="app-hud bench-hud">
        <a class="hud-pill nav-back" href="${backHref}" aria-label="返回选车" title="返回选车">${icon("back")}<span>选车</span></a>
        <nav class="vehicle-nav" aria-label="切换车辆">
          <a class="hud-circle nav-step nav-prev" href="${garage.vehicleLink(previous)}" aria-label="上一辆：${previous.name}" title="上一辆：${previous.name}">${icon("left")}</a>
          <h1 class="hud-title stage-title"><span class="title-cat-ico">${icon(grp.icon)}</span><span class="title-num">#${formatNum(model.number)}</span><span class="title-name"></span><span class="tray-progress" role="status"></span></h1>
          <a class="hud-circle nav-step nav-next" rel="next" href="${garage.vehicleLink(next)}" aria-label="下一辆：${next.name}" title="下一辆：${next.name}">${icon("right")}</a>
        </nav>
        <div class="bench-tools">
          <button class="hud-pill listen-btn" data-act="listen" type="button" aria-label="听介绍" title="听介绍">${icon("sound")}<span>听介绍</span></button>
          <button class="hud-circle icon-only" id="puzzle-mute" type="button"></button>
          ${model.guide ? '<button class="hud-circle model-help" data-act="guide" type="button" aria-label="拼装提示" aria-expanded="false" aria-controls="model-guide">?</button>' : ""}
        </div>
      </header>` + drawVehicle();

    if (model.guide) {
      stage.insertAdjacentHTML(
        "beforeend",
        `<div id="model-guide" class="model-guide" hidden><img src="${asset(model.guide)}" loading="lazy" alt="整船预览与四个拼装部件"><button data-act="guide-close" type="button" aria-label="关闭提示">×</button></div>`
      );
    }
    stage.querySelector(".title-name").textContent = model.name;
    stage.insertAdjacentHTML(
      "beforeend",
      `<section class="parts-dock" aria-label="零件盘">
        <div class="celebrate-banner" hidden>
          <div class="celebrate-pill">
            <span class="celebrate-star">${icon("star")}</span>
            <span class="celebrate-time"></span>
            <a class="dock-next" href="${garage.vehicleLink(next)}"><span>下一辆 · ${next.name}</span>${icon("right")}</a>
          </div>
        </div>
        <div class="dock-shell">
          ${BRASS_CORNERS}
          <div class="tray" aria-label="零件盘" style="--count:${ids.length}">${model.parts
            .map(
              (p) =>
                `<button type="button" class="part" data-id="${p.id}" aria-label="${p.name}" aria-pressed="false" ${placed.has(p.id) ? "disabled" : ""}><span class="part-img-box"><img alt="" draggable="false" src="${asset(p.file)}"></span><span class="part-name">${p.name}</span></button>`
            )
            .join("")}</div>
          <button type="button" class="tray-reset" data-act="reset" aria-label="重拼" title="重拼">${icon("reset")}<span>重拼</span></button>
        </div>
      </section>`
    );

    if (complete) finish(false);
    updateProgress();
    updateCelebrateText();
    syncModelLayers(stage, model, placed);
    layoutModel();
    displayMute();
    if (announce) playDescription();
  }

  function choose(id, announce = true) {
    if (placed.has(id)) return;
    const model = getModel();
    const alreadySelected = selected === id;
    sfx("pick");
    if (!placed.size && timing.elapsedMs === null) {
      timing.elapsedMs = 0;
      resumeClock();
      persist();
    }
    selected = id;
    stage.querySelector("[data-act=reset]").disabled = false;
    if (!alreadySelected) {
      const p = part(id);
      stage.querySelectorAll("[data-id]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
      stage.querySelectorAll("[data-ghost]").forEach((g) => {
        const active = g.dataset.ghost === id;
        g.classList.toggle("chosen", active);
        g.firstElementChild.classList.toggle("chosen", active);
      });
      stage.querySelector(".tap-target")?.remove();
      const button = document.createElement("button");
      button.className = "tap-target";
      button.dataset.act = "install";
      button.setAttribute("aria-label", "安装" + p.name);
      button.textContent = "＋";
      const placeTapButton = () => {
        const [ax, ay] = partAnchor(stage, model, placed, id);
        button.style.left = (100 * (p.x + p.w * ax)) / model.width + "%";
        button.style.top = (100 * (p.y + p.h * ay)) / model.height + "%";
      };
      placeTapButton();
      const mountedImg = stage.querySelector(`[data-mounted="${id}"]`);
      if (mountedImg && !mountedImg.complete) {
        mountedImg.addEventListener(
          "load",
          () => {
            if (button.isConnected) placeTapButton();
          },
          { once: true }
        );
      }
      stage.querySelector(".model").append(button);
    }
    if (announce) playDescription();
  }

  function install() {
    if (!selected || placed.has(selected)) return;
    const model = getModel();
    const id = selected;
    const pObj = part(id);
    const anchor = partAnchor(stage, model, placed, id);
    checkpointClock();
    selected = null;
    placed.add(id);
    if (placed.size === ids.length && timing.elapsedMs !== null) {
      timing.previousSeconds = timing.seconds;
      timing.seconds = Math.max(1, Math.round(timing.elapsedMs / 1000));
      timing.elapsedMs = null;
      startedAt = null;
    }
    persist();
    stage.querySelector(".tap-target")?.remove();
    stage.querySelector(`[data-ghost="${id}"]`)?.remove();
    const mounted = stage.querySelector(`[data-mounted="${id}"]`);
    mounted.hidden = false;
    mounted.classList.add("just-mounted");
    const tile = stage.querySelector(`[data-id="${id}"]`);
    tile.disabled = true;
    tile.setAttribute("aria-pressed", "false");
    syncModelLayers(stage, model, placed);
    updateProgress();
    updateCelebrateText();
    spawnSparks(stage, model, pObj, anchor);
    if (placed.size === ids.length) {
      finish(true);
      const fb = completionFeedback(timing);
      let lastPraise = null;
      try {
        lastPraise = sessionStorage.getItem("little-builders.last-praise");
      } catch {}
      const clip =
        typeof storageMod.pickPraiseVoice === "function"
          ? storageMod.pickPraiseVoice(fb.voices, lastPraise)
          : fb.voice || "puzzleComplete";
      try {
        sessionStorage.setItem("little-builders.last-praise", clip);
      } catch {}
      speak(clip);
      if (!document.documentElement.hasAttribute("data-touch")) {
        stage.querySelector(".vehicle-nav [rel=next]")?.focus({ preventScroll: true });
      }
    } else {
      sfx("snap");
      if (!document.documentElement.hasAttribute("data-touch")) {
        stage.querySelector(".part:not(:disabled)")?.focus({ preventScroll: true });
      }
    }
  }

  function cleanupDrag(springBack = false) {
    if (!drag) return;
    const d = drag;
    drag = null;
    stage.querySelector(`[data-ghost="${d.id}"]`)?.classList.remove("snap-ready");
    if (d.source.hasPointerCapture(d.pid)) d.source.releasePointerCapture(d.pid);
    if (d.copy) {
      const copy = d.copy;
      copy.classList.remove("snap-ready");
      if (springBack && d.source.isConnected && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const target = d.source.querySelector("img")?.getBoundingClientRect() || d.source.getBoundingClientRect();
        const from = copy.getBoundingClientRect();
        const dx = target.left + target.width / 2 - (from.left + from.width / 2);
        const dy = target.top + target.height / 2 - (from.top + from.height / 2);
        const sx = Math.max(0.2, Math.min(1, target.width / Math.max(1, from.width)));
        const sy = Math.max(0.2, Math.min(1, target.height / Math.max(1, from.height)));
        const s = Math.min(sx, sy);
        copy.animate(
          [
            { transform: "translate(0,0) scale(1)", opacity: 1 },
            { transform: `translate(${dx}px,${dy}px) scale(${s})`, opacity: 0.35 },
          ],
          { duration: 180, easing: "cubic-bezier(.22,.72,.25,1)" }
        ).onfinish = () => copy.remove();
      } else {
        copy.remove();
      }
    }
  }

  function showGuide(open) {
    const guide = stage.querySelector(".model-guide");
    const button = stage.querySelector("[data-act=guide]");
    if (!guide || !button) return;
    guide.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    (open ? guide.querySelector("button") : button).focus({ preventScroll: true });
  }

  function resetBench() {
    cleanupDrag();
    stopVoice();
    placed.clear();
    startedAt = null;
    timing.elapsedMs = null;
    persist();
    render(false);
    if (!document.documentElement.hasAttribute("data-touch")) {
      stage.querySelector(".part")?.focus({ preventScroll: true });
    }
  }

  function handlePointerDown(e) {
    const b = e.target.closest(".part:not(:disabled)");
    if (!b || drag || !e.isPrimary || e.button !== 0) return;
    // Speak immediately on press for both touch and mouse so iPad feels instant and responsive.
    choose(b.dataset.id, true);
    b.setPointerCapture(e.pointerId);
    const im = b.querySelector("img");
    const r = im.getBoundingClientRect();
    const p = part(b.dataset.id);
    const s = Math.min(r.width / p.w, r.height / p.h);
    const grip = (point, start, size) => Math.max(0.1, Math.min(0.9, (point - start) / size));
    drag = {
      source: b,
      pid: e.pointerId,
      id: p.id,
      startX: e.clientX,
      startY: e.clientY,
      gx: grip(e.clientX, r.left + (r.width - p.w * s) / 2, p.w * s),
      gy: grip(e.clientY, r.top + (r.height - p.h * s) / 2, p.h * s),
    };
  }

  function handlePointerMove(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.copy && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 5) return;
    const p = part(drag.id);
    const ghost = stage.querySelector(`[data-ghost="${drag.id}"]`);
    if (!ghost) return;
    const r = ghost.getBoundingClientRect();
    if (!drag.copy) {
      drag.copy = new Image();
      drag.copy.src = asset(p.file);
      drag.copy.className = "drag-copy";
      document.body.append(drag.copy);
    }
    const near = isNearTarget(e.clientX, e.clientY, drag, r);
    drag.copy.classList.toggle("snap-ready", near);
    ghost.classList.toggle("snap-ready", near);
    Object.assign(drag.copy.style, {
      width: r.width + "px",
      height: r.height + "px",
      left: e.clientX - drag.gx * r.width + "px",
      top: e.clientY - drag.gy * r.height + "px",
    });
  }

  function handlePointerUp(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag;
    const ghost = stage.querySelector(`[data-ghost="${d.id}"]`);
    const r = ghost?.getBoundingClientRect();
    const close = Boolean(r && isNearTarget(e.clientX, e.clientY, d, r));
    cleanupDrag(Boolean(d.copy && !close));
    if (d.copy) {
      onSuppressClick(true);
      if (close) install();
    } else {
      // Suppress the synthetic click right after pointerdown already handled choose().
      onSuppressClick(true);
    }
  }

  function handlePointerCancel(e) {
    if (drag?.pid === e.pointerId) cleanupDrag();
  }

  function tryTapCanvasInstall(e) {
    if (selected && e.target.closest(".model-space") && touchesSelectedPart(stage, selected, e.clientX, e.clientY)) {
      install();
      return true;
    }
    return false;
  }

  function handleStorageUpdate() {
    const model = getModel();
    if (!model || progressRaw(model) === storedProgress) return;
    cleanupDrag();
    stopVoice();
    restoreRound();
    render(false);
  }

  return {
    restoreRound,
    render,
    choose,
    install,
    cleanupDrag,
    resetBench,
    showGuide,
    playDescription,
    pauseClock,
    resumeClock,
    disconnectObserver,
    tryTapCanvasInstall,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handleStorageUpdate,
    getSelected: () => selected,
  };
}
