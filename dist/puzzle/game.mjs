import { APP_VERSION, GROUPS, VEHICLE_REDIRECTS, asset, groupId, icon } from "./modules/config.mjs";
import { createGarage } from "./modules/garage.mjs";
import { clearAllProgress, progressKey } from "./modules/storage.mjs";
import { isMuted, setMuted, speak, stopVoice } from "./modules/voice.mjs";
import { createWorkshop } from "./modules/workshop.mjs";

const stage = document.querySelector("#stage");
const portraitQuery = matchMedia("(orientation: portrait)");

// Block accidental Safari pinch-zoom and overscroll gestures on touchscreens.
for (const type of ["gesturestart", "gesturechange"]) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
for (const type of ["touchstart", "touchmove"]) {
  document.addEventListener(
    type,
    (event) => {
      const shelfMove = type === "touchmove" && event.target.closest?.(".shelf-window");
      const allowScroll = event.target.closest?.(".cat-bar");
      if (event.cancelable && (event.touches.length > 1 || (shelfMove && !allowScroll))) {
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
  portraitQuery,
  getState,
  navigate,
  displayMute,
  onSuppressClick,
});

const workshop = createWorkshop({
  stage,
  getState,
  garage,
  displayMute,
  onSuppressClick,
});

function navigate(url) {
  history.pushState(null, "", url);
  openRoute();
  stage.focus({ preventScroll: true });
}

function cancelInteraction() {
  tapStart = null;
  suppressPointerClick = true;
  workshop.cleanupDrag();
  garage.cancelSwipe(true);
}

portraitQuery.addEventListener("change", cancelInteraction);

stage.addEventListener("wheel", (e) => garage.handleWheel(e), { passive: false });

document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (garage.handleKeyDown(e)) return;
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
  garage.handlePointerDown(e);
  workshop.handlePointerDown(e);
});

stage.addEventListener("pointermove", (e) => {
  if (tapStart?.id === e.pointerId && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) >= 10) {
    suppressPointerClick = true;
  }
  garage.handlePointerMove(e);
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
  garage.handlePointerRelease(e, () => suppressPointerClick);
  workshop.handlePointerUp(e);
});

stage.addEventListener("pointercancel", (e) => {
  if (tapStart?.id === e.pointerId) tapStart = null;
  garage.handlePointerRelease(e, () => suppressPointerClick);
  workshop.handlePointerCancel(e);
});

stage.addEventListener("lostpointercapture", (e) => {
  if (e.target === stage) garage.handlePointerRelease(e, () => suppressPointerClick);
  workshop.handlePointerCancel(e);
});

stage.addEventListener("contextmenu", (e) => {
  if (e.target.closest(".part,.model-space")) e.preventDefault();
});

stage.addEventListener("click", (e) => {
  if ((suppressPointerClick && e.detail !== 0) || e.target.closest(".shelf-track[data-settling]")) {
    suppressPointerClick = false;
    e.preventDefault();
    return;
  }
  const settings = stage.querySelector(".home-settings[open]");
  if (settings && !settings.contains(e.target)) settings.open = false;

  const link = e.target.closest("a[href]");
  if (link && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    if (link.classList.contains("vehicle-card") && garage.selectSpecimen(link.dataset.vid)) {
      return;
    }
    navigate(link.href);
    return;
  }

  const b = e.target.closest("button");
  if (!b && workshop.tryTapCanvasInstall(e)) return;
  if (!b || b.disabled) return;

  if (b.dataset.filter) {
    garage.setFilter(b.dataset.filter);
    return;
  }
  if (b.dataset.act === "hero-prev") {
    garage.stepHero(-1);
    return;
  }
  if (b.dataset.act === "hero-next") {
    garage.stepHero(1);
    return;
  }
  if (b.dataset.act === "page-prev") {
    garage.turnPage(garage.getPage() - 1);
    return;
  }
  if (b.dataset.act === "page-next") {
    garage.turnPage(garage.getPage() + 1);
    return;
  }
  if (b.dataset.page) {
    garage.turnPage(Number(b.dataset.page));
    return;
  }
  if (b.dataset.act === "preview-listen") {
    if (isMuted()) {
      setMuted(false);
      displayMute();
    }
    speak(b.dataset.clip);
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
  if (b.dataset.id && workshop.getSelected() !== b.dataset.id) {
    workshop.choose(b.dataset.id);
    return;
  }
  if (b.dataset.act === "install") {
    workshop.install();
    return;
  }
  if (b.dataset.act === "reset") {
    workshop.resetBench();
  }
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
    garage.render(1);
    window.alert("进度未能全部重置，请再试一次。");
    return;
  }
  garage.render(1);
  stage.focus({ preventScroll: true });
}

function openRoute() {
  workshop.pauseClock();
  garage.cancelSwipe(false);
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

  if (query.get("group") === "latest") {
    query.delete("group");
    if (!model && !query.has("shelf")) query.set("shelf", "1");
    history.replaceState(null, "", "?" + query.toString());
  }

  currentGroup =
    GROUPS.find((g) => g.id === query.get("group") && (!model || groupId(model) === g.id)) || null;
  shelfBaseVehicles = currentGroup
    ? vehicles.filter((v) => groupId(v) === currentGroup.id)
    : [...vehicles].reverse();

  if (model) {
    garage.applyFilter();
    document.title = model.name + "拼图 · 小小工程队";
    workshop.restoreRound();
    workshop.render();
  } else {
    workshop.disconnectObserver();
    garage.resetFilter();
    const requested = Number(query.get("shelf")) || 1;
    garage.render(requested);
    document.title = (currentGroup?.name || "小小工程队") + " · 阳光车辆展厅";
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
