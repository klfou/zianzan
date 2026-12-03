import { speak, stopVoice, setMuted, isMuted } from "../excavator/audio.mjs?v=cable-laying-85";

const stage = document.querySelector("#stage");
const pageSize = 6;
// Safari also sends gesture events for a pinch on a touchscreen or trackpad.
for (const type of ["gesturestart", "gesturechange"]) {
  document.addEventListener(type, event => event.preventDefault(), {passive:false});
}
for (const type of ["touchstart", "touchmove"]) {
  document.addEventListener(type, event => {
    const shelfMove = type === "touchmove" && event.target.closest?.(".shelf-window");
    if (event.cancelable && (event.touches.length > 1 || shelfMove)) event.preventDefault();
  }, {capture:true, passive:false});
}
document.addEventListener("wheel", event => {
  if (event.ctrlKey || event.metaKey) event.preventDefault();
}, {passive:false});
document.addEventListener("keydown", event => {
  document.documentElement.removeAttribute("data-touch");
  if ((event.ctrlKey || event.metaKey) && ["+", "=", "-"].includes(event.key)) event.preventDefault();
});
const groups = [
  {id:"construction", name:"工程车辆"},
  {id:"farm", name:"农用车辆"},
  {id:"sanitation", name:"环卫车辆"},
  {id:"transport", name:"运输车辆"},
  {id:"special", name:"特种车辆"},
  {id:"rescue", name:"消防救援"},
  {id:"marine", name:"特种船舶", unit:"艘"},
];
const garageName = "我的车库";
const groupMembers = {
  marine:["polar-icebreaker", "cable-laying-vessel"],
  rescue:["fire-water-tender","turntable-ladder-engine","water-tower-engine"],
  farm:["grain-combine","reversible-plough","rice-transplanter","round-baler","high-clearance-sprayer","sugarcane-harvester","hedge-cutter-tractor","post-hole-digger-tractor","snow-blower-tractor","tractor-drawn-scraper","forestry-mulcher-tractor","tree-spade-tractor","rock-picker-tractor","cable-reel-tractor","walking-tractor","steam-tractor","articulated-4wd-tractor","tricycle-row-crop-tractor","rotary-tiller-tractor","chain-trencher-tractor","walking-tractor-potato-digger","orchard-sprayer-tractor","four-row-planter-tractor","wheel-rake-tractor","twin-disc-spreader-tractor","wood-chipper-tractor","ring-roller-tractor","grape-harvester","tractor-square-baler","sugar-beet-harvester","cotton-picker","self-propelled-swather","orchard-picking-platform","self-propelled-forage-harvester","self-propelled-olive-harvester"],
  sanitation:["vacuum-sweeper","sprinkler-truck","sewer-vacuum-truck","plow-truck","rear-load-refuse-truck","hooklift-refuse-truck","sealed-refuse-tipper","integral-side-loader","kitchen-waste-collector","swing-arm-skip-truck","front-fork-refuse-truck","bin-transport-trailer","leaf-vacuum-truck","landfill-compactor","garden-grapple-truck","split-compartment-collector","mesh-cage-tipper","front-broom-maintenance-truck","sanitation-tricycle","tail-lift-bin-truck","crane-bin-collector","refuse-transfer-semitrailer","beach-sand-cleaner","magnetic-road-sweeper","pneumatic-waste-collector","compact-twin-brush-sweeper","underground-bin-collector","wing-body-paper-recycler","guardrail-wash-truck","road-marking-truck","compost-windrow-turner","dual-bin-washer","garden-chipper-truck","scrap-magnet-truck","rear-food-bin-collector","curb-weed-brush","waterjet-line-remover"],
  transport:["tipper","timber-truck","articulated-hauler","mining-truck","lowbed-transporter","refrigerated-truck","double-deck-car-carrier"],
  special:["forklift","truck-crane","bucket-truck","scissor-lift","log-grapple","port-reach-stacker","crewed-lunar-rover", "comms-satellite", "modular-space-station", "space-shuttle", "rocket-launch-platform", "armored-clearance-vehicle"],
};
function groupId(vehicle) {
  return Object.keys(groupMembers).find(key => groupMembers[key].includes(vehicle.id)) || "construction";
}
let currentGroup, shelfVehicles;
let shelfPage = 1, swipe = null;
let tapStart = null, suppressPointerClick = false;
let vehicles, model, ids, names, selected, drag, observer, placed;
const asset = file => new URL("../" + file, import.meta.url).href;
const iconPaths = {
  right:'<path d="m9 5 7 7-7 7"/>', left:'<path d="m15 5-7 7 7 7"/>',
  back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
  reset:'<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  play:'<path d="m8 4 12 8-12 8z" fill="currentColor" stroke="none"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  sound:'<path d="m3 9 4 0 5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  silent:'<path d="m3 9 4 0 5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  parts:'<path d="M3 8h6V5a2 2 0 1 1 4 0v3h6v5h-2a2 2 0 1 0 0 4h2v4H3z"/>',
};
function icon(name) {
  return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;
}
function backLink(href, label) {
  return `<a class="nav-back" href="${href}">${icon("back")}${label}</a>`;
}
function thumb(vehicle) { return asset("puzzle/"+vehicle.id+".webp"); }
const previewSize = 3;
let previewTimer;
let previewRun = 0;
let previewsPaused = matchMedia("(prefers-reduced-motion: reduce)").matches;
try {
  const choice = localStorage.getItem("little-builders.pause-previews");
  if (choice !== null) previewsPaused = choice === "1";
} catch {}
function previewSlots(members) {
  return members.map(v =>
    `<span class="preview-slot"><img src="${thumb(v)}" alt="" draggable="false"></span>`
  ).join("");
}
function stopPreviews() {
  previewRun++;
  clearTimeout(previewTimer);
}
function schedulePreviews() {
  stopPreviews();
  const toggle = stage.querySelector("[data-act=previews]");
  if (!toggle) return;
  const label = previewsPaused ? "播放轮播" : "暂停轮播";
  toggle.innerHTML = icon(previewsPaused ? "play" : "pause") + `<span>${label}</span>`;
  toggle.setAttribute("aria-label",label);
  if (previewsPaused || document.hidden) return;
  const run = previewRun;
  const cards = Array.from(stage.querySelectorAll("a.group-card"), card => {
    const members = vehicles.filter(v => groupId(v) === card.dataset.group);
    const frame = card.querySelector(".category-preview");
    const slots = frame.querySelectorAll(".preview-slot");
    return {members, frame, slots};
  }).filter(({members, slots}) => members.length > slots.length);
  if (!cards.length) return;
  let index = 0;
  function queueNextCard() {
    if (run === previewRun) previewTimer = setTimeout(advance, 2200);
  }
  async function advance() {
    const {members, frame, slots} = cards[index];
    index = (index + 1) % cards.length;
    const swaps = Number(frame.dataset.swaps);
    const slot = slots[swaps % slots.length];
    const next = new Image();
    next.alt = "";
    next.draggable = false;
    next.src = thumb(members[(slots.length+swaps) % members.length]);
    try {
      await next.decode();
    } catch {
      queueNextCard();
      return;
    }
    if (run !== previewRun || !frame.isConnected) return;
    const previous = slot.lastElementChild;
    previous.className = "preview-leaving";
    next.className = "preview-entering";
    next.addEventListener("animationend", () => {
      previous.remove();
      next.classList.remove("preview-entering");
      queueNextCard();
    }, {once:true});
    slot.append(next);
    frame.dataset.swaps = swaps+1;
  }
  queueNextCard();
}

const progressKey = vehicle => "little-builders." + vehicle.id + ".v1";
function progressRaw(vehicle) {
  try { return localStorage.getItem(progressKey(vehicle)); } catch { return null; }
}
function savedParts(vehicle, raw = progressRaw(vehicle)) {
  try {
    const state = JSON.parse(raw);
    const saved = new Set(Array.isArray(state?.parts) ? state.parts : []);
    if (vehicle.id === "wind-turbine") {
      if (saved.has("windGenTower") || saved.has("windGenNacelle")) saved.add("windGenSupport");
      if (saved.has("windGenRotor")) {
        for (const id of ["windGenTopBlade", "windGenLeftBlade", "windGenRightBlade"]) saved.add(id);
      }
    }
    if (vehicle.id === "rocket-launch-platform" && saved.has("launchPadRocket")) {
      for (const id of ["launchPadCore", "launchPadLeftBooster", "launchPadRightBooster"]) saved.add(id);
    }
    if (vehicle.id === "modular-space-station") {
      if (saved.has("orbitLabLeftLab")) {
        saved.add("orbitLabPortModule");
        saved.add("orbitLabLeftWing");
      }
      if (saved.has("orbitLabRightLab")) {
        saved.add("orbitLabStarboardModule");
        saved.add("orbitLabRightWing");
      }
    }
    if (vehicle.id === "front-fork-refuse-truck" && saved.has("frontForkCarrier")) {
      for (const id of ["frontForkRear", "frontForkCab", "frontForkArm"]) saved.add(id);
    }
    if (vehicle.id === "water-tower-engine" && saved.has("waterTowerBody")) {
      saved.add("waterTowerCab");
      saved.add("waterTowerRear");
    }
    if (vehicle.id === "refrigerated-truck") {
      if (saved.has("coldTruckChassis")) {
        saved.add("coldTruckCab");
        saved.add("coldTruckRear");
      }
      if (saved.has("coldTruckBox")) saved.add("coldTruckDoor");
      if (saved.has("coldTruckBox") || saved.has("coldTruckCooler")) saved.add("coldTruckCargo");
    }
    if (vehicle.id === "turntable-ladder-engine" && saved.has("turnLadderLift")) {
      saved.add("turnLadderBoom");
      saved.add("turnLadderBasket");
    }
    if (vehicle.id === "turntable-ladder-engine") {
      if (saved.has("turnLadderCab")) saved.add("turnLadderFront");
      if (saved.has("turnLadderBase")) saved.add("turnLadderRear");
    }
    if (vehicle.id === "fire-water-tender") {
      if (saved.has("fireTenderCab") || saved.has("fireTenderChassis")) saved.add("fireTenderFront");
      if (saved.has("fireTenderFrame") || saved.has("fireTenderChassis")) saved.add("fireTenderTank");
      if (saved.has("fireTenderBody")) {
        for (const id of ["fireTenderTank", "fireTenderDoor", "fireTenderPipe", "fireTenderValve"]) saved.add(id);
      }
    }
    if (vehicle.id === "swing-arm-skip-truck" && saved.has("swingSkipCarrier")) {
      saved.add("swingSkipChassis");
      saved.add("swingSkipArms");
    }
    if (vehicle.id === "reversible-plough" && saved.has("revPloughBase") && saved.has("revPloughCab")) {
      saved.add("revPloughTractor");
    }
    if (vehicle.id === "sprinkler-truck" && (state?.partCount ?? 3) === 3 &&
        ["sprinklerCab", "sprinklerTank", "sprinklerDeck"].every(id => saved.has(id))) {
      saved.add("sprinklerJets");
    }
    if (vehicle.id === "crawler-dozer" && !state.partCount && saved.has("crawlerDozerBase")) {
      // The original power base contained both the undercarriage and engine.
      saved.add("crawlerDozerEngine");
    }
    if (vehicle.id === "roller" && saved.has("rollerFrame") && saved.has("rollerTire")) {
      saved.add("rollerDrive");
    }
    return new Set(vehicle.parts.filter(p => saved.has(p.id)).map(p => p.id));
  } catch { return new Set(); }
}
// Elapsed time belongs to the unfinished puzzle. Completed times survive a replay.
let timing, startedAt = null, storedProgress;
function readTiming(raw) {
  let saved;
  try { saved = JSON.parse(raw)?.timing; } catch {}
  const valid = value => Number.isFinite(value) && value >= 0 ? value : null;
  return {elapsedMs:valid(saved?.elapsedMs), seconds:valid(saved?.seconds), previousSeconds:valid(saved?.previousSeconds)};
}
function restoreRound() {
  startedAt = null;
  storedProgress = progressRaw(model);
  placed = savedParts(model, storedProgress);
  timing = readTiming(storedProgress);
  resumeClock();
}
function resumeClock() {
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
function pauseClock() {
  if (startedAt === null) return;
  checkpointClock();
  startedAt = null;
  try {
    // A background tab must not restore parts after another tab has reset them.
    if (localStorage.getItem(progressKey(model)) === storedProgress) persist();
  } catch {}
}
function completionFeedback() {
  const {seconds, previousSeconds} = timing;
  if (seconds === null) return {text:"", voice:"puzzleComplete"};
  const text = `用时 ${seconds} 秒`;
  if (previousSeconds === null) return {text, voice:"puzzleComplete"};
  const gain = previousSeconds - seconds;
  if (Math.abs(gain) <= 2) return {text:text+" · 和上次差不多", voice:"puzzleSteady"};
  if (gain > 0) return {text:text+` · 快了 ${gain} 秒`, voice:"puzzleFaster"};
  return {text:text+` · 上次 ${previousSeconds} 秒`, voice:"puzzleCareful"};
}
function writeParts(vehicle, parts, clock) {
  const key = progressKey(vehicle);
  const previous = JSON.parse(localStorage.getItem(key)) || {};
  const raw = JSON.stringify({...previous, partCount:vehicle.parts.length, parts:[...parts], timing:clock});
  localStorage.setItem(key, raw);
  return raw;
}
function persist() {
  try {
    storedProgress = writeParts(model, placed, timing);
    if (placed.size && placed.size < model.parts.length) localStorage.setItem("little-builders.last-puzzle", model.id);
  } catch {}
}
function pageOf(vehicle) { return Math.floor(shelfVehicles.indexOf(vehicle)/pageSize)+1; }
function pageLink(page) {
  if (!currentGroup) return "?shelf="+page;
  return "?group="+currentGroup.id+(page > 1 ? "&shelf="+page : "");
}
function vehicleLink(vehicle) {
  return "?vehicle="+vehicle.id+(currentGroup ? "&group="+groupId(vehicle) : "");
}
function navigate(url) {
  history.pushState(null, "", url);
  openRoute();
  stage.focus({preventScroll:true});
}

function groupHome() {
  observer?.disconnect();
  stage.className = "shelf group-home";
  document.title = "车辆拼装乐园 · 小小工程队";
  let hasProgress = false;
  const progressById = new Map(vehicles.map(v => {
    const raw = progressRaw(v);
    const count = savedParts(v, raw).size;
    if (count || (raw && readTiming(raw).elapsedMs !== null)) hasProgress = true;
    return [v.id, count];
  }));
  const unfinished = vehicles.filter(v => progressById.get(v.id) > 0 && progressById.get(v.id) < v.parts.length);
  let recent;
  try { recent = localStorage.getItem("little-builders.last-puzzle"); } catch {}
  const resume = unfinished.find(v => v.id === recent) || unfinished[0];
  const cards = groups.map(group => {
    const members = vehicles.filter(v => groupId(v) === group.id);
    const visible = members.slice(0, Math.max(1, Math.min(previewSize, members.length - 1)));
    const finished = members.filter(v => progressById.get(v.id) === v.parts.length).length;
    const unit = group.unit || "辆";
    const status = members.length ? `${members.length} ${unit} · 已拼 ${finished} ${unit}` : "待开放";
    const content = `<div class="category-caption"><div><strong>${group.name}</strong><small>${status}</small></div>${icon(members.length ? "right" : "lock")}</div>
      <div class="category-preview${visible.length === 2 ? " pair" : ""}" data-swaps="0" aria-hidden="true">${members.length ? previewSlots(visible) : `<img class="upcoming-vehicle" src="${asset("puzzle/categories/rescue.webp")}" alt="">`}</div>`;
    return members.length
      ? `<a class="group-card" data-group="${group.id}" href="?group=${group.id}">${content}</a>`
      : `<div class="group-card upcoming" data-group="${group.id}" aria-disabled="true">${content}</div>`;
  });
  stage.innerHTML = `<header class="home-nav"><div class="brand"><img src="${asset("excavator/art/icon.png")}" alt="">小小工程队</div>
    <details class="home-settings"><summary class="control">设置</summary><div class="settings-panel">
      <button class="control" id="puzzle-mute" type="button"></button><button class="control" data-act="previews" type="button"></button>
      <button class="control" data-act="reset-all" type="button" aria-haspopup="dialog" ${hasProgress ? "" : "disabled"}>${icon("reset")}全部重置</button></div></details></header>
    <section class="home-hero"><div><h1><a class="garage-entry" href="?shelf=1">${garageName}${icon("right")}</a></h1>${resume ? `<a class="resume" href="?vehicle=${resume.id}">${icon("play")}继续拼 · ${resume.name}</a>` : `<p>${vehicles.length} 辆车</p>`}</div><img class="hero-truck" src="${thumb(vehicles[vehicles.length-1])}" alt=""></section>
    <div class="group-cards">${cards.join("")}</div>`;
  displayMute();
  schedulePreviews();
}

function shelfCards(page) {
  return shelfVehicles.slice((page-1)*pageSize, page*pageSize).map(v => {
    const count = savedParts(v).size;
    const note = count === v.parts.length ? "已拼好" : count ? "已拼 "+count+"/"+v.parts.length : v.parts.length+" 块";
    return `<a class="vehicle-card${v.id==="rotary-piling-rig"?" tall-rig":""}" data-group="${groupId(v)}" href="${vehicleLink(v)}"><div class="parking-bay"><span class="vehicle-number" aria-label="${v.number}号">${v.number}</span><img alt="" draggable="false" src="${thumb(v)}"></div><div class="vehicle-label"><strong>${v.name}</strong><small>${icon(count === v.parts.length ? "check" : "parts")}${note}</small></div></a>`;
  }).join("");
}
function shelf(page) {
  observer?.disconnect();
  const pages = Math.ceil(shelfVehicles.length/pageSize);
  page = Math.max(1, Math.min(Number.isSafeInteger(page) ? page : 1, pages));
  shelfPage = page;
  stage.className = "shelf garage";
  stage.innerHTML = `<header class="page-bar">${backLink(location.pathname, "首页")}<h1 class="page-title">${currentGroup?.name || garageName}</h1><small class="garage-count">${shelfVehicles.length} ${currentGroup?.unit || "辆车"}</small></header><div class="shelf-window"><div class="shelf-track"><div class="cards">${shelfCards(page)}</div></div></div>`;
}
const portraitShelf = matchMedia("(orientation: portrait)");
function cancelInteraction() {
  const shelfInMotion = swipe || stage.querySelector(".shelf-track[data-settling]");
  tapStart = null;
  suppressPointerClick = true;
  cleanupDrag();
  if (shelfInMotion) {
    swipe = null;
    shelf(shelfPage);
  }
}
portraitShelf.addEventListener("change", cancelInteraction);
function shelfTranslation(offset) {
  return portraitShelf.matches ? `translateY(${offset})` : `translateX(${offset})`;
}
function shelfLength(track) {
  return portraitShelf.matches ? track.clientHeight : track.clientWidth;
}
function prepareNeighbor(track, direction) {
  const page = shelfPage + direction;
  const neighbor = track.querySelector(".shelf-neighbor");
  if (neighbor?.dataset.shelf === String(page)) return true;
  neighbor?.remove();
  if (page < 1 || page > Math.ceil(shelfVehicles.length / pageSize)) return false;
  const panel = document.createElement("div");
  panel.className = "cards shelf-neighbor";
  panel.dataset.shelf = page;
  panel.inert = true;
  panel.setAttribute("aria-hidden", "true");
  panel.style[portraitShelf.matches ? "top" : "left"] = direction * 100 + "%";
  panel.innerHTML = shelfCards(page);
  track.append(panel);
  return true;
}

function settleShelf(track, page) {
  if (track.dataset.settling) return;
  track.dataset.settling = "true";
  const direction = page - shelfPage;
  const end = shelfTranslation(-direction * 100 + "%");
  function done() {
    if (!track.isConnected) return;
    if (direction) {
      const arrived = track.querySelector(".shelf-neighbor");
      track.firstElementChild.remove();
      arrived.classList.remove("shelf-neighbor");
      arrived.style.removeProperty("top");
      arrived.style.removeProperty("left");
      arrived.inert = false;
      arrived.removeAttribute("aria-hidden");
      delete arrived.dataset.shelf;
      shelfPage = page;
      history.pushState(null, "", pageLink(page));
    }
    track.style.transform = "";
    track.querySelector(".shelf-neighbor")?.remove();
    delete track.dataset.settling;
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { done(); return; }
  const start = track.style.transform || shelfTranslation("0px");
  track.style.transform = end;
  track.animate([{transform:start},{transform:end}], {
    duration: direction ? 250 : 170, easing:"cubic-bezier(.22,.72,.25,1)"
  }).onfinish = done;
}

function turnShelfPage(page) {
  const track = stage.querySelector(".shelf-track");
  if (!track || swipe || track.dataset.settling || Math.abs(page - shelfPage) !== 1) return;
  if (prepareNeighbor(track, page - shelfPage)) settleShelf(track, page);
}
document.addEventListener("keydown", e => {
  if (!stage.classList.contains("garage") || e.altKey || e.ctrlKey || e.metaKey) return;
  const previousKey = portraitShelf.matches ? "ArrowUp" : "ArrowLeft";
  const nextKey = portraitShelf.matches ? "ArrowDown" : "ArrowRight";
  if (e.key === previousKey || e.key === nextKey) {
    e.preventDefault();
    turnShelfPage(shelfPage + (e.key === nextKey ? 1 : -1));
  }
});

stage.addEventListener("pointerdown", e => {
  if (!e.isPrimary || e.button !== 0) return;
  const touch = e.pointerType === "touch" || e.pointerType === "pen";
  document.documentElement.toggleAttribute("data-touch", touch);
  suppressPointerClick = false;
  tapStart = touch ? {id:e.pointerId, x:e.clientX, y:e.clientY, navLink:e.target.closest(".nav-back,.vehicle-nav a")} : null;
  const track = stage.querySelector(".shelf-track");
  if (!track || !track.contains(e.target)) return;
  if (track.dataset.settling) {
    suppressPointerClick = true;
    return;
  }
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, track, offset: 0 };
});
stage.addEventListener("dragstart", e => {
  if (stage.classList.contains("shelf")) e.preventDefault();
});
stage.addEventListener("pointermove", e => {
  if (tapStart?.id === e.pointerId && Math.hypot(e.clientX-tapStart.x,e.clientY-tapStart.y) >= 10) {
    suppressPointerClick = true;
  }
  if (swipe?.id !== e.pointerId) return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  const along = portraitShelf.matches ? dy : dx;
  const across = portraitShelf.matches ? dx : dy;
  if (swipe.paging === false || swipe.track.dataset.settling) return;
  if (Math.abs(across) >= 10 && Math.abs(across) > Math.abs(along)) {
    swipe.paging = false;
    suppressPointerClick = true;
    if (swipe.offset) settleShelf(swipe.track, shelfPage);
    return;
  }
  if (swipe.paging === undefined) {
    if (Math.hypot(dx,dy) < 10) return;
    if (Math.abs(along) < Math.abs(across) * 1.25) return;
    swipe.paging = true;
    suppressPointerClick = true;
    stage.setPointerCapture(e.pointerId);
  }
  const track = swipe.track;
  const direction = along < 0 ? 1 : -1;
  const available = prepareNeighbor(track, direction);
  swipe.offset = available ? Math.min(Math.abs(along), shelfLength(track)) * Math.sign(along)
                           : 0;
  track.style.transform = shelfTranslation(swipe.offset + "px");
});
function releaseShelf(e) {
  if (swipe?.id !== e.pointerId) return;
  const {track, offset, paging, x, y} = swipe;
  swipe = null;
  if (!paging) {
    const card = e.target.closest(".vehicle-card");
    if (card && e.pointerType === "touch" && e.type === "pointerup" && !suppressPointerClick) {
      navigate(card.href);
      // WebKit can send the tap's click to a puzzle piece under the former card.
      suppressPointerClick = true;
    }
    return;
  }
  if (!offset && !track.querySelector(".shelf-neighbor")) return;
  const dx = e.clientX - x, dy = e.clientY - y;
  const along = portraitShelf.matches ? dy : dx;
  const across = portraitShelf.matches ? dx : dy;
  const change = e.type === "pointerup" && along * offset > 0 &&
    Math.abs(along) >= Math.abs(across) * 1.25 &&
    Math.min(Math.abs(along), Math.abs(offset)) >= Math.min(65, shelfLength(track) * .14);
  settleShelf(track, change ? shelfPage - Math.sign(offset) : shelfPage);
}
stage.addEventListener("pointerup", e => {
  if (tapStart?.id === e.pointerId) {
    if (Math.hypot(e.clientX-tapStart.x,e.clientY-tapStart.y) >= 10) suppressPointerClick = true;
    const link = tapStart.navLink;
    if (link && !suppressPointerClick && link.contains(document.elementFromPoint(e.clientX, e.clientY))) {
      navigate(link.href);
      suppressPointerClick = true;
    }
    tapStart = null;
  }
  releaseShelf(e);
});
stage.addEventListener("pointercancel", releaseShelf);
stage.addEventListener("lostpointercapture", e => {
  if (e.target === stage) releaseShelf(e);
});

function silence() {
  stopVoice();
}
function playDescription() {
  if (isMuted()) return;
  speak(selected || model.intro);
}
function displayMute() {
  const mute = stage.querySelector("#puzzle-mute");
  const label = isMuted() ? "开启声音" : "静音";
  mute.innerHTML = icon(isMuted() ? "silent" : "sound") + label;
  mute.setAttribute("aria-label", label);
  mute.title = label;
}
const part = id => model.parts.find(p => p.id===id);
function pos(p) {
  return `left:${100*p.x/model.width}%;top:${100*p.y/model.height}%;width:${100*p.w/model.width}%;height:${100*p.h/model.height}%`;
}
function layoutModel() {
  observer?.disconnect();
  const panel=stage.querySelector(".vehicle-art"), elem=panel.querySelector(".model");
  function resize() {
    const scale=Math.min(panel.clientWidth/model.width,panel.clientHeight/model.height);
    elem.style.width=model.width*scale+"px";
    elem.style.height=model.height*scale+"px";
  }
  resize();
  observer=new ResizeObserver(resize);
  observer.observe(panel);
}
function drawVehicle() {
  const layers=model.layers.map(id=>{
    const p=part(id), src=asset(p.file);
    return `<img draggable="false" class="layer installed" data-mounted="${id}" alt="${names[id]}" style="${pos(p)}" src="${src}" ${placed.has(id)?"":"hidden"}>`+
      (placed.has(id)?"":`<span class="layer ghost-wrap" data-ghost="${id}" style="${pos(p)}"><span class="layer silhouette" style="inset:0;mask-image:url('${src}');-webkit-mask-image:url('${src}')"></span></span>`);
  });
  if(model.foreground){
    const f=model.foreground,p=part(f.part);
    const inset = f.insetPercent ? f.insetPercent.map(n => n + "%").join(" ")
      : f.heightFraction == null ? `0 ${100*(1-f.fraction)}% 0 0` : `0 0 ${100*(1-f.heightFraction)}% 0`;
    const clip = f.outline
      ? "polygon("+f.outline.map(([x,y]) => `${100*x/p.w}% ${100*y/p.h}%`).join(",")+")"
      : `inset(${inset})`;
    layers.push(`<img class="layer installed" data-front alt="" hidden draggable="false" src="${asset(p.file)}" style="${pos(p)};clip-path:${clip}">`);
  }
  if (model.id === "cable-laying-vessel") layers.push(
    `<svg class="cable-line" viewBox="0 0 1240 489" aria-hidden="true" data-cable-line hidden>
       <path d="M849 220 C869 225 879 240 905 241 L970 243 M1198 254 C1216 265 1223 282 1223 310 L1223 371" fill="none" stroke="#2c333b" stroke-width="8" stroke-linecap="round"/>
       <path d="M851 218 C869 223 881 238 905 239 L970 241 M1201 254 C1218 265 1225 282 1225 310 L1225 369" fill="none" stroke="#66717b" stroke-width="1.7" stroke-linecap="round"/>
     </svg>`);
  return '<div class="model-space"><div class="vehicle-art"><div class="model"><span class="model-shadow"></span>'+layers.join("")+'</div></div></div>';
}
function syncModelLayers() {
  if (model.id === "polar-icebreaker") {
    stage.classList.toggle("ice-hull-mounted", placed.has("iceHull"));
    stage.classList.toggle("ice-deck-mounted", placed.has("iceWorkDeck"));
  }
  if (model.id === "cable-laying-vessel") {
    const hasHull = placed.has("cableShipHull");
    stage.classList.toggle("cable-hull-mounted", hasHull);
    stage.querySelector("[data-cable-line]").toggleAttribute("hidden", !(hasHull && placed.has("cableShipCarousel") && placed.has("cableShipStern")));
  }
  if(model.foreground)stage.querySelector("[data-front]").hidden=!(placed.has(model.foreground.part)&&placed.has(model.foreground.withPart));
  for (const [id, host] of Object.entries(model.interiorTargets || {})) {
    // Keep the interior target above its fitted host, below controls and later assembly layers.
    const target = stage.querySelector(`[data-ghost="${id}"]`);
    if (target) target.classList.toggle("interior-target", placed.has(host));
  }
  for (const [id, blockers] of Object.entries(model.foregroundTargets || {})) {
    const target = stage.querySelector(`[data-ghost="${id}"]`);
    if (!target) continue;
    const raised = blockers.some(blocker => placed.has(blocker));
    target.classList.toggle("interior-target", raised && !model.uniformTargets);
    target.classList.toggle("foreground-target", raised);
  }
}
function renderBench(announce = true) {
  selected=null;
  const complete=placed.size===ids.length;
  stage.className="stage workshop"+(model.id==="rotary-piling-rig"?" tall-rig":"")+(complete?" ready finished":"")+(model.uniformTargets?" uniform-targets":"")+(model.grounded?" grounded-workshop":"")+(model.id==="orchard-picking-platform"?" orchard-platform-workshop":"")+(model.id==="self-propelled-forage-harvester"?" forage-harvester-workshop":"")+(model.id==="self-propelled-olive-harvester"?" olive-harvester-workshop":"")+(model.id==="polar-icebreaker"?" icebreaker-workshop":"")+(model.id==="cable-laying-vessel"?" cable-laying-workshop":"");
  const index = vehicles.indexOf(model);
  const previous = vehicles[(index + vehicles.length - 1) % vehicles.length];
  const next = vehicles[(index + 1) % vehicles.length];
  stage.innerHTML=`<header class="page-bar">${backLink(pageLink(pageOf(model)), "选车")}
    <nav class="vehicle-nav" aria-label="切换车辆"><a href="${vehicleLink(previous)}" aria-label="上一辆" title="上一辆">${icon("left")}</a>
      <h1 class="page-title stage-title"></h1>
      <a rel="next" href="${vehicleLink(next)}" aria-label="下一辆" title="下一辆">${icon("right")}</a></nav>
    ${model.guide ? '<button class="model-help" data-act="guide" type="button" aria-label="拼装提示" aria-expanded="false" aria-controls="model-guide">?</button>' : ""}</header>`+drawVehicle();
  if (model.guide) stage.insertAdjacentHTML("beforeend", `<div id="model-guide" class="model-guide" hidden><img src="${asset(model.guide)}" loading="lazy" alt="整船预览与四个拼装部件"><button data-act="guide-close" type="button" aria-label="关闭提示">×</button></div>`);
  stage.querySelector("h1").textContent=model.name;
  stage.insertAdjacentHTML("beforeend",`<section class="parts-dock"><header><strong>${icon("parts")}零件盘 <span class="tray-progress" role="status"></span></strong><small>拖动零件，或点零件再点亮处</small><button type="button" class="tray-reset" data-act="reset">${icon("reset")}重拼</button></header><div class="tray" aria-label="零件盘" style="--count:${ids.length}">`+model.parts.map(p=>`<button type="button" class="part" data-id="${p.id}" aria-label="${p.name}" aria-pressed="false" ${placed.has(p.id)?"disabled":""}><img alt="" draggable="false" src="${asset(p.file)}"></button>`).join("")+"</div></section>");
  if(complete)finish();
  progress();syncModelLayers();layoutModel();
  if (announce) playDescription();
}
function progress() {
  stage.querySelector("[data-act=reset]").disabled = !placed.size && !selected && timing.elapsedMs === null;
  const status = stage.querySelector(".tray-progress");
  status.textContent = placed.size === ids.length ? "拼好啦" : `${placed.size}/${ids.length}`;
  status.setAttribute("aria-label", placed.size === ids.length
    ? ["拼好啦", completionFeedback().text].filter(Boolean).join("，")
    : `已拼 ${placed.size} / ${ids.length}`);
}
function finish() {
  stage.classList.add("ready","finished");
  const note = stage.querySelector(".parts-dock small");
  note.textContent = completionFeedback().text;
  note.hidden = !note.textContent;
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
function choose(id, announce = true) {
  if(placed.has(id))return;
  if (!placed.size && timing.elapsedMs === null) {
    timing.elapsedMs = 0;
    resumeClock();
    persist();
  }
  selected=id;
  stage.querySelector("[data-act=reset]").disabled=false;
  const p=part(id);
  stage.querySelectorAll("[data-id]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.id===id)));
  stage.querySelectorAll("[data-ghost]").forEach(g=>{
    const active=g.dataset.ghost===id;
    g.classList.toggle("chosen",active);
    g.firstElementChild.classList.toggle("chosen",active);
  });
  stage.querySelector(".tap-target")?.remove();
  const button=document.createElement("button");
  button.className="tap-target";button.dataset.act="install";
  button.setAttribute("aria-label","安装"+p.name);button.textContent="＋";
  button.style.left=100*(p.x+p.w/2)/model.width+"%";
  button.style.top=100*(p.y+p.h/2)/model.height+"%";
  stage.querySelector(".model").append(button);
  if (announce) playDescription();
}
function install() {
  if(!selected||placed.has(selected))return;
  const id=selected;
  checkpointClock();
  selected=null;placed.add(id);
  if (placed.size === ids.length && timing.elapsedMs !== null) {
    timing.previousSeconds = timing.seconds;
    timing.seconds = Math.max(1, Math.round(timing.elapsedMs / 1000));
    timing.elapsedMs = null;
    startedAt = null;
  }
  persist();
  stage.querySelector(".tap-target")?.remove();
  stage.querySelector(`[data-ghost="${id}"]`).remove();
  const mounted=stage.querySelector(`[data-mounted="${id}"]`);
  mounted.hidden=false;
  mounted.classList.add("just-mounted");
  const tile=stage.querySelector(`[data-id="${id}"]`);
  tile.disabled=true;tile.setAttribute("aria-pressed","false");
  syncModelLayers();progress();
  if(placed.size===ids.length){
    finish();
    speak(completionFeedback().voice);
    if (!document.documentElement.hasAttribute("data-touch")) stage.querySelector(".vehicle-nav [rel=next]").focus({preventScroll:true});
  }else if (!document.documentElement.hasAttribute("data-touch")){
    stage.querySelector(".part:not(:disabled)")?.focus({preventScroll:true});
  }
}
function cleanupDrag() {
  if(!drag)return;
  const d=drag;drag=null;d.copy?.remove();
  if(d.source.hasPointerCapture(d.pid))d.source.releasePointerCapture(d.pid);
}
// Test the painted silhouette, allowing a small halo for fingers on thin links and arms.
const hitMasks = new WeakMap();
function touchesSelectedPart(x,y) {
  const image = stage.querySelector(`[data-mounted="${selected}"]`);
  if (!image?.naturalWidth) return false;
  const rect = stage.querySelector(`[data-ghost="${selected}"]`).getBoundingClientRect();
  const halo = 8;
  if (x < rect.left-halo || x > rect.right+halo || y < rect.top-halo || y > rect.bottom+halo) return false;
  let mask = hitMasks.get(image);
  if (!mask) {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1,384/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth*scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight*scale));
    const context = canvas.getContext("2d");
    context.drawImage(image,0,0,canvas.width,canvas.height);
    mask = context.getImageData(0,0,canvas.width,canvas.height);
    hitMasks.set(image,mask);
  }
  const sx = mask.width/rect.width, sy = mask.height/rect.height;
  const localX = x-rect.left, localY = y-rect.top;
  for (let row=Math.max(0,Math.floor((localY-halo)*sy));row<Math.min(mask.height,(localY+halo)*sy);row++) {
    for (let col=Math.max(0,Math.floor((localX-halo)*sx));col<Math.min(mask.width,(localX+halo)*sx);col++) {
      if (mask.data[(row*mask.width+col)*4+3]>64) return true;
    }
  }
  return false;
}
function showGuide(open) {
  const guide = stage.querySelector(".model-guide");
  const button = stage.querySelector("[data-act=guide]");
  if (!guide || !button) return;
  guide.hidden = !open;
  button.setAttribute("aria-expanded", String(open));
  (open ? guide.querySelector("button") : button).focus({preventScroll:true});
}
stage.addEventListener("keydown", e => {
  const guide = stage.querySelector(".model-guide:not([hidden])");
  if (e.key === "Escape" && guide) showGuide(false);
});
stage.addEventListener("click",e=>{
  if ((suppressPointerClick && e.detail !== 0) || e.target.closest(".shelf-track[data-settling]")) {
    suppressPointerClick = false;
    e.preventDefault();
    return;
  }
  const settings = stage.querySelector(".home-settings[open]");
  if (settings && !settings.contains(e.target)) settings.open = false;
  const link=e.target.closest("a[href]");
  if(link && e.button===0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey){
    e.preventDefault();
    navigate(link.href);
    return;
  }
  const b=e.target.closest("button");
  if (!b && selected && e.target.closest(".model-space") && touchesSelectedPart(e.clientX,e.clientY)) {
    install();
    return;
  }
  if(!b||b.disabled)return;
  if (b.dataset.act === "guide" || b.dataset.act === "guide-close") {
    showGuide(b.dataset.act === "guide" && b.getAttribute("aria-expanded") !== "true");
    return;
  }

  if (b.dataset.act === "reset-all") {
    if (window.confirm("重置所有车辆？已拼好和拼到一半的车都会从头开始。")) resetAllProgress();
    return;
  }
  if (b.id === "puzzle-mute") {
    setMuted(!isMuted()); displayMute();
    return;
  }
  if (b.dataset.act === "previews") {
    previewsPaused = !previewsPaused;
    try { localStorage.setItem("little-builders.pause-previews",previewsPaused?"1":"0"); } catch {}
    schedulePreviews();
    return;
  }
  if(b.dataset.id&&selected!==b.dataset.id)choose(b.dataset.id);
  if(b.dataset.act==="install")install();
  if (b.dataset.act === "reset") {
    cleanupDrag();
    silence();
    placed.clear();
    startedAt = null;
    timing.elapsedMs = null;
    persist();
    renderBench(false);
    if (!document.documentElement.hasAttribute("data-touch")) stage.querySelector(".part").focus({preventScroll:true});
  }
});
stage.addEventListener("pointerdown", (e) => {
  const b = e.target.closest(".part:not(:disabled)");
  if (!b || drag || !e.isPrimary || e.button !== 0) return;
  choose(b.dataset.id, e.pointerType === "mouse");
  b.setPointerCapture(e.pointerId);
  const im = b.querySelector("img"),
    r = im.getBoundingClientRect(),
    p = part(b.dataset.id),
    s = Math.min(r.width / p.w, r.height / p.h);
  const grip = (point, start, size) =>
    Math.max(0.1, Math.min(0.9, (point - start) / size));
  drag = {
    source: b,
    pid: e.pointerId,
    id: p.id,
    startX: e.clientX,
    startY: e.clientY,
    gx: grip(e.clientX, r.left + (r.width - p.w * s) / 2, p.w * s),
    gy: grip(e.clientY, r.top + (r.height - p.h * s) / 2, p.h * s),
  };
});
stage.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.pid) return;
  if (
    !drag.copy &&
    Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 5
  )
    return;
  const p = part(drag.id),
    r = stage
      .querySelector('[data-ghost="' + drag.id + '"]')
      .getBoundingClientRect();
  if (!drag.copy) {
    drag.copy = new Image();
    drag.copy.src = asset(p.file);
    drag.copy.className = "drag-copy";
    document.body.append(drag.copy);
  }
  Object.assign(drag.copy.style, {
    width: r.width + "px",
    height: r.height + "px",
    left: e.clientX - drag.gx * r.width + "px",
    top: e.clientY - drag.gy * r.height + "px",
  });
});
stage.addEventListener("pointerup", (e) => {
  if (!drag || e.pointerId !== drag.pid) return;
  const d = drag,
    r = stage
      .querySelector('[data-ghost="' + d.id + '"]')
      .getBoundingClientRect();
  const close =
    Math.hypot(
      e.clientX - (r.left + d.gx * r.width),
      e.clientY - (r.top + d.gy * r.height),
    ) <= Math.max(34, Math.min(75, r.width * 0.31));
  if (e.pointerType !== "mouse") playDescription();
  cleanupDrag();
  if (d.copy) {
    suppressPointerClick = true;
    if (close) install();
  }
});
stage.addEventListener("pointercancel", e => {
  if (tapStart?.id === e.pointerId) tapStart = null;
  if (drag?.pid === e.pointerId) cleanupDrag();
});
stage.addEventListener("contextmenu", e => {
  if (e.target.closest(".part,.model-space")) e.preventDefault();
});
stage.addEventListener("lostpointercapture", (e) => {
  if (drag?.pid === e.pointerId) cleanupDrag();
});
document.addEventListener("visibilitychange", () => {
  schedulePreviews();
  if (document.hidden) {
    pauseClock();
    cancelInteraction();
    silence();
  } else resumeClock();
});

function openRoute(){
  pauseClock();
  stopPreviews();
  swipe = null;
  tapStart = null;
  silence();
  cleanupDrag();
  const query=new URLSearchParams(location.search);
  if (query.get("vehicle") === "side-load-refuse-truck") {
    query.set("vehicle", "sealed-refuse-tipper");
    history.replaceState(null, "", "?" + query.toString());
  }
  model=vehicles.find(v=>v.id===query.get("vehicle"));
  if (query.get("group") === "latest") {
    query.delete("group");
    if (!model && !query.has("shelf")) query.set("shelf", "1");
    history.replaceState(null, "", "?" + query.toString());
  }
  currentGroup = groups.find(g => g.id === query.get("group") && (!model || groupId(model) === g.id));
  shelfVehicles = currentGroup ? vehicles.filter(v => groupId(v) === currentGroup.id) : [...vehicles].reverse();
  if(model){
    document.title=model.name+"拼图 · 小小工程队";
    ids=model.parts.map(p=>p.id);
    restoreRound();
    names=Object.fromEntries(model.parts.map(p=>[p.id,p.name]));
    renderBench();
  }else if (!query.has("vehicle") && shelfVehicles.length && (currentGroup || query.has("shelf"))) {
    const requested=Number(query.get("shelf"));
    shelf(requested);
    document.title=(currentGroup?.name || garageName)+" · 小小工程队";
  }else {
    groupHome();
  }
}
function resetAllProgress() {
  try {
    for (const vehicle of vehicles) {
      const raw = progressRaw(vehicle);
      const clock = readTiming(raw);
      if (savedParts(vehicle, raw).size || clock.elapsedMs !== null) writeParts(vehicle, [], {...clock, elapsedMs:null});
    }
    localStorage.removeItem("little-builders.last-puzzle");
  } catch {
    groupHome();
    window.alert("进度未能全部重置，请再试一次。");
    return;
  }
  groupHome();
  stage.focus({preventScroll:true});
}
let storageFrame;
window.addEventListener("storage", event => {
  if (!vehicles || !vehicles.some(v => progressKey(v) === event.key)) return;
  if (model) {
    if (event.key !== progressKey(model)) return;
    if (progressRaw(model) === storedProgress) return;
    cleanupDrag();
    silence();
    restoreRound();
    renderBench(false);
  } else {
    cancelAnimationFrame(storageFrame);
    storageFrame = requestAnimationFrame(() => { if (!model) openRoute(); });
  }
});
window.addEventListener("popstate",()=>{
  if (vehicles) openRoute();
});
window.addEventListener("pagehide",() => { pauseClock(); silence(); });
window.addEventListener("pageshow",event => { if (event.persisted && vehicles) openRoute(); });
async function startGarage() {
  try {
    const response=await fetch(asset("puzzle/vehicles.json?catalog=cable-laying-85"), {cache:"no-store"});
    if(!response.ok)throw Error("catalog");
    vehicles=await response.json();
    if (!vehicles.length || !vehicles.every((vehicle,i)=>vehicle.number===i+1)) {
      throw Error("Invalid numbered catalog");
    }
    openRoute();
  } catch {
    stage.innerHTML='<p class="garage-empty">拼图暂时没打开。<a href="">重新打开</a></p>';
  }
}
startGarage();
