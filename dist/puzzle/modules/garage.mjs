import { GROUPS, PAGE_SIZE, asset, formatNum, groupId, icon, thumb } from "./config.mjs";
import { sfx } from "./sfx.mjs";
import { getLastPuzzle, progressRaw, readTiming, savedParts } from "./storage.mjs";

export function createGarage({ stage, portraitQuery, getState, navigate, displayMute, onSuppressClick }) {
  let shelfPage = 1;
  let shelfFilter = "all";
  let shelfVehicles = [];
  let featuredId = null;
  let swipe = null;
  let wheelCooldown = 0;

  function applyFilter() {
    const { shelfBaseVehicles } = getState();
    const base = shelfBaseVehicles || [];
    if (shelfFilter === "todo") {
      shelfVehicles = base.filter((v) => savedParts(v).size < v.parts.length);
    } else if (shelfFilter === "done") {
      shelfVehicles = base.filter((v) => savedParts(v).size === v.parts.length);
    } else {
      shelfVehicles = base;
    }
  }

  function resetFilter() {
    shelfFilter = "all";
    applyFilter();
  }

  function setFilter(filter) {
    shelfFilter = filter;
    featuredId = null;
    sfx("pick");
    render(1);
  }

  function pageOf(vehicle) {
    const idx = shelfVehicles.indexOf(vehicle);
    return idx >= 0 ? Math.floor(idx / PAGE_SIZE) + 1 : 1;
  }

  function pageLink(page) {
    const { currentGroup } = getState();
    if (!currentGroup) return page > 1 ? "?shelf=" + page : location.pathname;
    return "?group=" + currentGroup.id + (page > 1 ? "&shelf=" + page : "");
  }

  function vehicleLink(vehicle) {
    const { currentGroup } = getState();
    return "?vehicle=" + vehicle.id + (currentGroup ? "&group=" + groupId(vehicle) : "");
  }

  function resolveFeatured(page) {
    const slice = shelfVehicles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    if (!slice.length) return null;
    const hit = slice.find((v) => v.id === featuredId);
    const chosen = hit || slice[0];
    featuredId = chosen.id;
    return chosen;
  }

  function renderHeroStage(v) {
    if (!v) {
      const msg =
        shelfFilter === "todo"
          ? "太棒啦！这一类已经全部拼好啦"
          : "这一类还没有拼好的车，挑一辆开始吧";
      return `<div class="sr-empty">
        <strong>${msg}</strong>
        <button type="button" class="sr-cta" data-filter="all">查看全部车辆</button>
      </div>`;
    }

    const grp = GROUPS.find((g) => g.id === groupId(v)) || GROUPS[0];
    const fitted = savedParts(v);
    const done = fitted.size === v.parts.length;
    const wip = fitted.size > 0 && !done;
    const ctaLabel = done ? "再拼一次" : wip ? `继续拼装 · ${fitted.size}/${v.parts.length}` : "开始拼装";
    const blurb = v.introText || `包含 ${v.parts.length} 个独立机械组件，点击开始拼装。`;
    const isTall = v.id === "rotary-piling-rig" || v.width / v.height < 0.85;

    return `
      <div class="sr-info">
        <span class="sr-kicker">NO.${formatNum(v.number)} · ${grp.name}</span>
        <h1 class="sr-name">${v.name}</h1>
        <p class="sr-desc">${blurb}</p>
        <div class="sr-parts-row" aria-label="零件预览">
          ${v.parts
            .map((p) => {
              const has = fitted.has(p.id);
              return `<span class="sr-part-tile${has ? " is-fitted" : ""}" title="${p.name}">
                <span class="sr-part-well"><img src="${asset(p.file)}" alt="${p.name}" draggable="false"></span>
                ${has ? `<i class="mini-check">${icon("check")}</i>` : ""}
              </span>`;
            })
            .join("")}
        </div>
        <div class="sr-actions">
          <a class="sr-cta" href="${vehicleLink(v)}">${icon("parts")}<span>${ctaLabel}</span></a>
          <button type="button" class="sr-listen" data-act="preview-listen" data-clip="${v.intro}">${icon("sound")}<span>听介绍</span></button>
        </div>
      </div>

      <div class="sr-showcase${isTall ? " is-tall" : ""}">
        <span class="sr-watermark" aria-hidden="true">${v.number}</span>
        <div class="sr-turntable">
          <img class="sr-podium" src="${asset("puzzle/ui/podium.webp")}" alt="" draggable="false" aria-hidden="true">
          <a class="sr-hero-link" href="${vehicleLink(v)}" aria-label="进入拼装：${v.name}">
            <img class="sr-hero-img" src="${thumb(v)}" alt="${v.name}" draggable="false">
          </a>
        </div>
      </div>
    `;
  }

  function shelfCards(page) {
    const slice = shelfVehicles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    if (!slice.length) return "";
    return slice
      .map((v) => {
        const count = savedParts(v).size;
        const done = count === v.parts.length;
        const wip = count > 0 && !done;
        const isFeatured = v.id === featuredId;
        return `<a class="vehicle-card${done ? " card-done" : wip ? " card-wip" : ""}${isFeatured ? " is-featured" : ""}" data-group="${groupId(v)}" data-vid="${v.id}" href="${vehicleLink(v)}">
          <div class="parking-bay">
            <img alt="" draggable="false" src="${thumb(v)}">
            ${done ? `<span class="rail-star" aria-label="已拼好">${icon("star")}</span>` : wip ? `<span class="rail-wip">${count}/${v.parts.length}</span>` : ""}
          </div>
          <div class="vehicle-label"><strong>${v.name}</strong></div>
        </a>`;
      })
      .join("");
  }

  function renderPager(page, pages) {
    if (pages <= 1) return "";
    return `<span class="sr-dock-sep" aria-hidden="true"></span>
      <div class="sr-dock-pager" aria-label="翻页">
        <button type="button" class="sr-rail-arrow prev" data-act="page-prev" ${page <= 1 ? "disabled" : ""} aria-label="上一页">${icon("left")}</button>
        <span class="sr-page-ind" aria-label="第 ${page} / ${pages} 页">${page}/${pages}</span>
        <button type="button" class="sr-rail-arrow next" data-act="page-next" ${page >= pages ? "disabled" : ""} aria-label="下一页">${icon("right")}</button>
      </div>`;
  }

  function syncPager() {
    const bar = stage.querySelector(".sr-rail-bar");
    if (!bar) return;
    const pages = Math.max(1, Math.ceil(shelfVehicles.length / PAGE_SIZE));
    const prevBtn = bar.querySelector('[data-act="page-prev"]');
    const nextBtn = bar.querySelector('[data-act="page-next"]');
    const ind = bar.querySelector(".sr-page-ind");
    if (prevBtn) prevBtn.disabled = shelfPage <= 1;
    if (nextBtn) nextBtn.disabled = shelfPage >= pages;
    if (ind) ind.textContent = `${shelfPage}/${pages}`;
  }

  function syncHero(page = shelfPage) {
    const heroEl = stage.querySelector(".sr-hero");
    if (!heroEl) return;
    const featured = resolveFeatured(page);
    heroEl.innerHTML = renderHeroStage(featured);
    heroEl.classList.remove("is-fresh");
    void heroEl.offsetWidth;
    heroEl.classList.add("is-fresh");
    stage.querySelectorAll(".vehicle-card").forEach((card) => {
      card.classList.toggle("is-featured", card.dataset.vid === featuredId);
    });
  }

  function selectSpecimen(id) {
    if (!id) return false;
    if (featuredId === id) return false; // Second click enters workshop immediately
    featuredId = id;
    sfx("pick");
    syncHero(shelfPage);
    return true;
  }

  function stepHero(delta) {
    if (shelfVehicles.length <= 1) return;
    const curIdx = shelfVehicles.findIndex((v) => v.id === featuredId);
    const nextIdx = ((curIdx < 0 ? 0 : curIdx) + delta + shelfVehicles.length) % shelfVehicles.length;
    const nextVehicle = shelfVehicles[nextIdx];
    const targetPage = Math.floor(nextIdx / PAGE_SIZE) + 1;
    featuredId = nextVehicle.id;
    sfx("pick");
    if (targetPage === shelfPage) {
      syncHero(shelfPage);
    } else if (Math.abs(targetPage - shelfPage) === 1) {
      turnPage(targetPage, nextVehicle.id);
    } else {
      shelfPage = targetPage;
      history.pushState(null, "", pageLink(targetPage));
      render(targetPage);
    }
  }

  function render(page) {
    const { vehicles, currentGroup, shelfBaseVehicles } = getState();
    applyFilter();
    const pages = Math.max(1, Math.ceil(shelfVehicles.length / PAGE_SIZE));
    page = Math.max(1, Math.min(Number.isSafeInteger(page) ? page : 1, pages));
    shelfPage = page;
    const featured = resolveFeatured(page);

    let hasProgress = false;
    let totalFinished = 0;
    const progressById = new Map(
      vehicles.map((v) => {
        const raw = progressRaw(v);
        const count = savedParts(v, raw).size;
        if (count || (raw && readTiming(raw).elapsedMs !== null)) hasProgress = true;
        if (count === v.parts.length) totalFinished++;
        return [v.id, count];
      })
    );
    const unfinished = vehicles.filter(
      (v) => progressById.get(v.id) > 0 && progressById.get(v.id) < v.parts.length
    );
    const recent = getLastPuzzle();
    const resume = unfinished.find((v) => v.id === recent) || unfinished[0];

    const totalBase = shelfBaseVehicles.length;
    const finishedCount = shelfBaseVehicles.filter(
      (v) => progressById.get(v.id) === v.parts.length
    ).length;
    const todoCount = totalBase - finishedCount;

    const catTabs =
      `<a class="sr-cat${!currentGroup ? " is-active" : ""}" href="${location.pathname}">全部</a>` +
      GROUPS.map(
        (g) =>
          `<a class="sr-cat${currentGroup?.id === g.id ? " is-active" : ""}" data-group="${g.id}" href="?group=${g.id}">${g.short}</a>`
      ).join("");

    const filters = `<div class="settings-section"><span class="settings-label">显示车辆</span><div class="filter-pills" role="group" aria-label="按拼装状态筛选">
      <button type="button" class="filter-btn${shelfFilter === "all" ? " is-active" : ""}" data-filter="all">全部 ${totalBase}</button>
      <button type="button" class="filter-btn${shelfFilter === "todo" ? " is-active" : ""}" data-filter="todo">未拼 ${todoCount}</button>
      <button type="button" class="filter-btn${shelfFilter === "done" ? " is-active" : ""}" data-filter="done">已拼 ${finishedCount}</button>
    </div></div>`;

    stage.className = "shelf garage showroom-world" + (pages > 1 ? " has-pager" : "");
    stage.innerHTML = `
      <header class="sr-hud">
        <a class="sr-brand" href="${location.pathname}">
          <span class="sr-brand-mark">${icon("brand")}</span>
          <span>小小工程队</span>
        </a>
        <nav class="sr-cats cat-bar" aria-label="切换车辆分类">
          <div class="sr-cat-rail">${catTabs}</div>
        </nav>
        <div class="sr-tools">
          <span class="sr-stars" aria-label="已拼好 ${totalFinished} / ${vehicles.length}">${icon("star")}<span>${totalFinished}/${vehicles.length}</span></span>
          <button class="sr-circle icon-only" id="puzzle-mute" type="button"></button>
          <details class="home-settings${shelfFilter !== "all" ? " has-filter" : ""}">
            <summary class="sr-circle icon-only" aria-label="设置" title="设置">${icon("gear")}</summary>
            <div class="settings-panel">
              ${resume ? `<a class="control control-resume" href="?vehicle=${resume.id}${currentGroup ? `&group=${groupId(resume)}` : ""}">${icon("play")}<span>继续 · ${resume.name}</span></a>` : ""}
              ${filters}
              <button class="control" data-act="reset-all" type="button" aria-haspopup="dialog" ${hasProgress ? "" : "disabled"}>${icon("reset")}全部重置</button>
            </div>
          </details>
        </div>
      </header>

      <section class="sr-hero" aria-label="当前展台主角">
        ${renderHeroStage(featured)}
      </section>

      <footer class="sr-rail-bar" aria-label="车辆陈列 Dock">
        <div class="sr-dock">
          <div class="shelf-window"><div class="shelf-track"><div class="cards">${shelfCards(page)}</div></div></div>
          ${renderPager(page, pages)}
        </div>
      </footer>
    `;
    displayMute();
  }

  function translation(offset) {
    return `translateX(${offset})`;
  }

  function trackLength(track) {
    return track.clientWidth;
  }

  function prepareNeighbor(track, direction) {
    const page = shelfPage + direction;
    const neighbor = track.querySelector(".shelf-neighbor");
    if (neighbor?.dataset.shelf === String(page)) return true;
    neighbor?.remove();
    if (page < 1 || page > Math.ceil(shelfVehicles.length / PAGE_SIZE)) return false;
    const panel = document.createElement("div");
    panel.className = "cards shelf-neighbor";
    panel.dataset.shelf = page;
    panel.inert = true;
    panel.setAttribute("aria-hidden", "true");
    panel.style.left = direction * 100 + "%";
    panel.innerHTML = shelfCards(page);
    track.append(panel);
    return true;
  }

  function settleShelf(track, page, preserveFeaturedId = null) {
    if (track.dataset.settling) return;
    track.dataset.settling = "true";
    const direction = page - shelfPage;
    const end = translation(-direction * 100 + "%");
    function done() {
      if (!track.isConnected) return;
      if (direction) {
        const arrived = track.querySelector(".shelf-neighbor");
        track.firstElementChild.remove();
        arrived.classList.remove("shelf-neighbor");
        arrived.style.removeProperty("left");
        arrived.inert = false;
        arrived.removeAttribute("aria-hidden");
        delete arrived.dataset.shelf;
        shelfPage = page;
        featuredId = preserveFeaturedId;
        history.pushState(null, "", pageLink(page));
        syncPager();
        syncHero(page);
      }
      track.style.transform = "";
      track.querySelector(".shelf-neighbor")?.remove();
      delete track.dataset.settling;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done();
      return;
    }
    const start = track.style.transform || translation("0px");
    track.style.transform = end;
    track.animate([{ transform: start }, { transform: end }], {
      duration: direction ? 250 : 170,
      easing: "cubic-bezier(.22,.72,.25,1)",
    }).onfinish = done;
  }

  function turnPage(page, preserveFeaturedId = null) {
    const track = stage.querySelector(".shelf-track");
    if (!track || swipe || track.dataset.settling) return;
    const pages = Math.ceil(shelfVehicles.length / PAGE_SIZE);
    if (page < 1 || page > pages || page === shelfPage) return;
    if (Math.abs(page - shelfPage) === 1) {
      if (prepareNeighbor(track, page - shelfPage)) settleShelf(track, page, preserveFeaturedId);
    } else {
      featuredId = preserveFeaturedId;
      navigate(pageLink(page));
    }
  }

  function handleWheel(e) {
    if (e.ctrlKey || e.metaKey) return;
    const catBar = e.target.closest?.(".cat-bar");
    if (catBar) {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        catBar.scrollLeft += e.deltaY;
        e.preventDefault();
      }
      return;
    }
    if (!stage.classList.contains("garage")) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 18) return;
    e.preventDefault();
    const now = performance.now();
    if (now < wheelCooldown) return;
    wheelCooldown = now + 320;
    turnPage(shelfPage + (delta > 0 ? 1 : -1));
  }

  function handleKeyDown(e) {
    if (!stage.classList.contains("garage")) return false;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      stepHero(e.key === "ArrowRight" ? 1 : -1);
      return true;
    }
    return false;
  }

  function clearPressing() {
    stage.querySelectorAll(".vehicle-card.is-pressing").forEach((el) => el.classList.remove("is-pressing"));
  }

  function handlePointerDown(e) {
    const track = stage.querySelector(".shelf-track");
    if (track && track.contains(e.target)) {
      if (track.dataset.settling) {
        onSuppressClick(true);
        return;
      }
      clearPressing();
      const pressedCard = e.target.closest(".vehicle-card");
      if (pressedCard) pressedCard.classList.add("is-pressing");
      swipe = { mode: "dock", id: e.pointerId, x: e.clientX, y: e.clientY, track, offset: 0, pressedCard };
      return;
    }
    const showcase = e.target.closest?.(".sr-showcase");
    if (showcase && stage.classList.contains("garage")) {
      swipe = { mode: "hero", id: e.pointerId, x: e.clientX, y: e.clientY, showcase, dx: 0, moved: false };
    }
  }

  function handlePointerMove(e) {
    if (swipe?.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;

    if (swipe.mode === "hero") {
      if (!swipe.moved) {
        if (Math.hypot(dx, dy) < 12) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.25) {
          swipe = null;
          return;
        }
        swipe.moved = true;
        onSuppressClick(true);
      }
      swipe.dx = dx;
      const heroImg = swipe.showcase.querySelector(".sr-hero-img");
      if (heroImg) {
        heroImg.style.transition = "none";
        heroImg.style.transform = `translateX(${Math.max(-90, Math.min(90, dx * 0.42))}px)`;
      }
      return;
    }

    if (swipe.paging === false || swipe.track.dataset.settling) return;
    if (Math.abs(dy) >= 10 && Math.abs(dy) > Math.abs(dx)) {
      swipe.pressedCard?.classList.remove("is-pressing");
      swipe.paging = false;
      onSuppressClick(true);
      if (swipe.offset) settleShelf(swipe.track, shelfPage);
      return;
    }
    if (swipe.paging === undefined) {
      if (Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.25) return;
      swipe.pressedCard?.classList.remove("is-pressing");
      swipe.paging = true;
      onSuppressClick(true);
      stage.setPointerCapture(e.pointerId);
    }
    const track = swipe.track;
    const direction = dx < 0 ? 1 : -1;
    const available = prepareNeighbor(track, direction);
    swipe.offset = available
      ? Math.min(Math.abs(dx), trackLength(track)) * Math.sign(dx)
      : 0;
    track.style.transform = translation(swipe.offset + "px");
  }

  function handlePointerRelease(e, isSuppressed) {
    if (swipe?.id !== e.pointerId) return;
    const active = swipe;
    swipe = null;

    if (active.mode === "hero") {
      const heroImg = active.showcase.querySelector(".sr-hero-img");
      if (heroImg) {
        heroImg.style.removeProperty("transition");
        heroImg.style.removeProperty("transform");
      }
      if (active.moved && e.type === "pointerup" && Math.abs(active.dx) >= 48) {
        stepHero(active.dx < 0 ? 1 : -1);
      }
      return;
    }

    const { track, offset, paging, x, y, pressedCard } = active;
    pressedCard?.classList.remove("is-pressing");
    if (!paging) {
      const card = e.target.closest(".vehicle-card");
      if (card && e.pointerType === "touch" && e.type === "pointerup" && !isSuppressed()) {
        if (!selectSpecimen(card.dataset.vid)) {
          navigate(card.href);
        }
        onSuppressClick(true);
      }
      return;
    }
    if (!offset && !track.querySelector(".shelf-neighbor")) return;
    const dx = e.clientX - x;
    const dy = e.clientY - y;
    const change =
      e.type === "pointerup" &&
      dx * offset > 0 &&
      Math.abs(dx) >= Math.abs(dy) * 1.25 &&
      Math.min(Math.abs(dx), Math.abs(offset)) >= Math.min(65, trackLength(track) * 0.14);
    settleShelf(track, change ? shelfPage - Math.sign(offset) : shelfPage);
  }

  function cancelSwipe(rerenderIfActive = false) {
    const inMotion = Boolean(swipe?.mode === "dock" || stage.querySelector(".shelf-track[data-settling]"));
    clearPressing();
    if (swipe?.mode === "hero") {
      const heroImg = swipe.showcase?.querySelector(".sr-hero-img");
      heroImg?.style.removeProperty("transition");
      heroImg?.style.removeProperty("transform");
    }
    swipe = null;
    if (rerenderIfActive && inMotion) render(shelfPage);
  }

  return {
    applyFilter,
    resetFilter,
    setFilter,
    selectSpecimen,
    stepHero,
    pageOf,
    pageLink,
    vehicleLink,
    render,
    turnPage,
    getPage: () => shelfPage,
    handleWheel,
    handleKeyDown,
    handlePointerDown,
    handlePointerMove,
    handlePointerRelease,
    cancelSwipe,
  };
}
