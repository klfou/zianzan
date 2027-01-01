import { APP_VERSION, GROUPS, VEHICLE_REDIRECTS, asset, groupId, icon } from "./modules/config.mjs";
import { createGarage, sortVehiclesNewestFirst } from "./modules/garage.mjs";
import { clearAllProgress, progressKey } from "./modules/storage.mjs";
import { isMuted, onVoiceChange, playingClip, setMuted, speak, stopVoice } from "./modules/voice.mjs";
import { createWorkshop } from "./modules/workshop.mjs";

const stage = document.querySelector("#stage");
const portraitQuery = matchMedia("(orientation: portrait)");

// Block accidental Safari pinch-zoom globally; allow smooth native scroll inside garage grid & category bar.
for (const type of ["gesturestart", "gesturechange"]) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
for (const type of ["touchstart", "touchmove"]) {
  document.addEventListener(
    type,
    (event) => {
      if (!event.cancelable) return;
      if (event.touches.length > 1) {
        event.preventDefault();
        return;
      }
      if (type === "touchmove" && stage.classList.contains("workshop")) {
        event.preventDefault();
      }
    },
    { capture: true, passive: false }
  );
}
document.addEventListener(
  "wheel",
  (event) => {
    if (event.ctrlKey || event.metaKey) event.preventDefault();
  },
  { passive: false }
);
document.addEventListener("keydown", (event) => {
  document.documentElement.removeAttribute("data-touch");
  if ((event.ctrlKey || event.metaKey) && ["+", "=", "-"].includes(event.key)) {
    event.preventDefault();
  }
});

let vehicles = null;
let model = null;
let currentGroup = null;
let shelfBaseVehicles = [];
let tapStart = null;
let suppressPointerClick = false;
let storageFrame = 0;

function displayMute() {
  const mute = stage.querySelector("#puzzle-mute");
  if (!mute) return;
  const label = isMuted() ? "开启声音" : "静音";
  mute.innerHTML =
    icon(isMuted() ? "silent" : "sound") + (mute.classList.contains("icon-only") ? "" : `<span>${label}</span>`);
  mute.setAttribute("aria-label", label);
  mute.title = label;
  mute.setAttribute("aria-pressed", String(isMuted()));
}

const getState = () => ({ vehicles, model, currentGroup, shelfBaseVehicles });
const onSuppressClick = (flag) => {
  suppressPointerClick = flag;
};

const garage = createGarage({
  stage,
  getState,
  displayMute,
});

const workshop = createWorkshop({
  stage,
  getState,
  garage,
  displayMute,
  onSuppressClick,
});

onVoiceChange((clipId) => garage.syncSpeakingButtons(clipId));

function navigate(url) {
  if (!model) garage.rememberScroll();
  history.pushState(null, "", url);
  openRoute();
  stage.focus({ preventScroll: true });
}

function cancelInteraction() {
  tapStart = null;
  suppressPointerClick = true;
  workshop.cleanupDrag();
}

portraitQuery.addEventListener("change", cancelInteraction);

stage.addEventListener("wheel", (e) => garage.handleWheel(e), { passive: false });

document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest?.("input, textarea")) {
    if (e.key === "Escape") {
      e.target.blur();
      garage.clearSearch();
    }
    return;
  }
  if (stage.classList.contains("workshop") && !stage.querySelector(".model-guide:not([hidden])")) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const target = stage.querySelector(
        e.key === "ArrowRight" ? ".vehicle-nav [rel=next]" : ".vehicle-nav .nav-prev"
      );
      if (target) {
        e.preventDefault();
        navigate(target.href);
      }
    }
  }
});

stage.addEventListener("keydown", (e) => {
  const guide = stage.querySelector(".model-guide:not([hidden])");
  if (e.key === "Escape" && guide) workshop.showGuide(false);
});

stage.addEventListener("input", (e) => {
  if (e.target.classList?.contains("gr-search-input")) {
    garage.setSearch(e.target.value);
  }
});

stage.addEventListener("dragstart", (e) => {
  if (stage.classList.contains("shelf")) e.preventDefault();
});

stage.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  const touch = e.pointerType === "touch" || e.pointerType === "pen";
  document.documentElement.toggleAttribute("data-touch", touch);
  suppressPointerClick = false;
  tapStart = touch
    ? { id: e.pointerId, x: e.clientX, y: e.clientY, navLink: e.target.closest(".nav-back,.vehicle-nav a") }
    : null;
  workshop.handlePointerDown(e);
});

stage.addEventListener("pointermove", (e) => {
  if (tapStart?.id === e.pointerId && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) >= 10) {
    suppressPointerClick = true;
  }
  workshop.handlePointerMove(e);
});

stage.addEventListener("pointerup", (e) => {
  if (tapStart?.id === e.pointerId) {
    if (Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) >= 10) suppressPointerClick = true;
    const link = tapStart.navLink;
    if (link && !suppressPointerClick && link.contains(document.elementFromPoint(e.clientX, e.clientY))) {
      navigate(link.href);
      suppressPointerClick = true;
    }
    tapStart = null;
  }
  workshop.handlePointerUp(e);
});

stage.addEventListener("pointercancel", (e) => {
  if (tapStart?.id === e.pointerId) tapStart = null;
  workshop.handlePointerCancel(e);
});

stage.addEventListener("lostpointercapture", (e) => {
  workshop.handlePointerCancel(e);
});

stage.addEventListener("contextmenu", (e) => {
  if (e.target.closest(".part,.model-space")) e.preventDefault();
});

stage.addEventListener("click", (e) => {
  if (suppressPointerClick && e.detail !== 0) {
    suppressPointerClick = false;
    e.preventDefault();
    return;
  }
  const settings = stage.querySelector(".home-settings[open]");
  if (settings && !settings.contains(e.target)) settings.open = false;

  const b = e.target.closest("button");
  if (b && !b.disabled) {
    if (b.dataset.filter) {
      garage.setFilter(b.dataset.filter);
      return;
    }
    if (b.dataset.act === "clear-search") {
      garage.clearSearch();
      return;
    }
    if (b.dataset.act === "clear-filters") {
      garage.resetFilters(true);
      garage.render();
      return;
    }
    if (b.dataset.act === "scroll-top") {
      garage.scrollToTop();
      return;
    }
    if (b.dataset.act === "preview-listen") {
      e.preventDefault();
      e.stopPropagation();
      const clip = b.dataset.clip;
      if (playingClip() === clip) {
        stopVoice();
        return;
      }
      if (isMuted()) {
        setMuted(false);
        displayMute();
      }
      speak(clip);
      return;
    }
    if (b.dataset.act === "listen") {
      if (isMuted()) {
        setMuted(false);
        displayMute();
      }
      workshop.playDescription();
      return;
    }
    if (b.dataset.act === "guide" || b.dataset.act === "guide-close") {
      workshop.showGuide(b.dataset.act === "guide" && b.getAttribute("aria-expanded") !== "true");
      return;
    }
    if (b.dataset.act === "reset-all") {
      if (window.confirm("重置所有车辆？已拼好和拼到一半的车都会从头开始。")) resetAllProgress();
      return;
    }
    if (b.id === "puzzle-mute") {
      setMuted(!isMuted());
      displayMute();
      if (isMuted()) stopVoice();
      return;
    }
    if (b.dataset.id) {
      workshop.choose(b.dataset.id, true);
      return;
    }
    if (b.dataset.act === "install") {
      workshop.install();
      return;
    }
    if (b.dataset.act === "reset") {
      workshop.resetBench();
      return;
    }
  }

  const link = e.target.closest("a[href]");
  if (link && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    if (link.dataset.act === "go-home") {
      garage.resetFilters(true);
      garage.setLastVisited(null);
    }
    navigate(link.href);
    return;
  }

  if (!b && workshop.tryTapCanvasInstall(e)) return;
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    workshop.pauseClock();
    cancelInteraction();
    stopVoice();
  } else {
    workshop.resumeClock();
  }
});

function resetAllProgress() {
  try {
    clearAllProgress(vehicles);
  } catch {
    garage.render();
    window.alert("进度未能全部重置，请再试一次。");
    return;
  }
  garage.setLastVisited(null);
  garage.render();
  stage.focus({ preventScroll: true });
}

function openRoute() {
  const wasInWorkshop = Boolean(model);
  workshop.pauseClock();
  tapStart = null;
  stopVoice();
  workshop.cleanupDrag();

  const query = new URLSearchParams(location.search);
  const redirect = VEHICLE_REDIRECTS[query.get("vehicle")];
  if (redirect) {
    query.set("vehicle", redirect);
    history.replaceState(null, "", "?" + query.toString());
  }

  model = vehicles.find((v) => v.id === query.get("vehicle")) || null;

  if (query.get("group") === "latest" || query.has("shelf")) {
    if (query.get("group") === "latest") query.delete("group");
    if (!model) query.delete("shelf");
    const nextSearch = query.toString();
    history.replaceState(null, "", nextSearch ? "?" + nextSearch : location.pathname);
  }

  currentGroup =
    GROUPS.find((g) => g.id === query.get("group") && (!model || groupId(model) === g.id)) || null;
  shelfBaseVehicles = sortVehiclesNewestFirst(vehicles, currentGroup?.id || null);

  if (model) {
    garage.applyFilter();
    document.title = model.name + "拼图 · 小小工程队";
    workshop.restoreRound();
    workshop.render();
  } else {
    workshop.disconnectObserver();
    garage.render({ scrollToRecent: wasInWorkshop });
    document.title = (currentGroup?.name || "小小工程队") + " · 工程车图鉴";
  }
}

window.addEventListener("storage", (event) => {
  if (!vehicles || !vehicles.some((v) => progressKey(v) === event.key)) return;
  if (model) {
    if (event.key === progressKey(model)) workshop.handleStorageUpdate();
  } else {
    cancelAnimationFrame(storageFrame);
    storageFrame = requestAnimationFrame(() => {
      if (!model) openRoute();
    });
  }
});

window.addEventListener("popstate", () => {
  if (vehicles) openRoute();
});
window.addEventListener("pagehide", () => {
  workshop.pauseClock();
  stopVoice();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted && vehicles) openRoute();
});

async function startGarage() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register(asset("sw.js"), { updateViaCache: "none" }).catch(() => {});
  }
  try {
    const response = await fetch(asset(`puzzle/vehicles.json?catalog=${APP_VERSION}`), {
      cache: "no-store",
    });
    if (!response.ok) throw Error("catalog");
    vehicles = await response.json();
    if (!vehicles.length || !vehicles.every((vehicle, i) => vehicle.number === i + 1)) {
      throw Error("Invalid numbered catalog");
    }
    openRoute();
  } catch {
    stage.innerHTML = '<p class="garage-empty">拼图暂时没打开。<a href="">重新打开</a></p>';
  }
}

startGarage();
