import { GROUPS, formatNum, groupId, icon, thumb } from "./config.mjs";
import { sfx } from "./sfx.mjs";
import { getLastPuzzle, progressRaw, readTiming, savedParts } from "./storage.mjs";
import { playingClip } from "./voice.mjs";

const FILTER_KEY = "little-builders.garage-filter";
const GROUP_MAP = new Map(GROUPS.map((g) => [g.id, g]));

/**
 * Pure helper: sort vehicles newest-first (#N -> #1), optionally filtered to a category group.
 */
export function sortVehiclesNewestFirst(vehicles, group = null) {
  const ordered = [...vehicles].sort((a, b) => (b.number ?? 0) - (a.number ?? 0));
  return group ? ordered.filter((v) => groupId(v) === group) : ordered;
}

/**
 * Pure helper: apply status filter ("all" | "todo" | "done") and keyword/number search query.
 */
export function filterGarageVehicles(
  vehicles,
  { filter = "all", query = "", countSaved = (v) => savedParts(v).size } = {}
) {
  let list = vehicles;
  if (filter === "todo") {
    list = list.filter((v) => countSaved(v) < v.parts.length);
  } else if (filter === "done") {
    list = list.filter((v) => countSaved(v) === v.parts.length);
  }

  const trimmed = String(query || "").trim().toLowerCase();
  if (!trimmed) return list;

  const numMatch = /^#?0*(\d+)$/.exec(trimmed);
  const targetNum = numMatch ? Number(numMatch[1]) : null;
  return list.filter((v) => {
    if (targetNum !== null && v.number === targetNum) return true;
    const numStr = String(v.number);
    const padded = formatNum(v.number);
    const grp = GROUP_MAP.get(groupId(v));
    return (
      v.name.toLowerCase().includes(trimmed) ||
      (v.introText && v.introText.toLowerCase().includes(trimmed)) ||
      (grp && (grp.name.toLowerCase().includes(trimmed) || grp.short.toLowerCase().includes(trimmed))) ||
      numStr.includes(trimmed) ||
      padded.includes(trimmed)
    );
  });
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function readStoredFilter() {
  try {
    const val = sessionStorage.getItem(FILTER_KEY);
    if (val === "all" || val === "todo" || val === "done") return val;
  } catch {}
  return "all";
}

function writeStoredFilter(filter) {
  try {
    sessionStorage.setItem(FILTER_KEY, filter);
  } catch {}
}

export function createGarage({ stage, getState, displayMute }) {
  let statusFilter = readStoredFilter();
  let searchQuery = "";
  let visibleVehicles = [];
  let lastVisitedId = null;
  const scrollByKey = new Map();

  function scrollKey() {
    const { currentGroup } = getState();
    return `${currentGroup?.id || "all"}|${statusFilter}|${searchQuery.trim().toLowerCase()}`;
  }

  function rememberScroll() {
    const scroller = stage.querySelector(".gr-scroll");
    if (scroller) scrollByKey.set(scrollKey(), scroller.scrollTop);
  }

  function setLastVisited(id) {
    lastVisitedId = id || null;
  }

  function applyFilter(progressMap) {
    const { shelfBaseVehicles } = getState();
    const base = shelfBaseVehicles || [];
    const countSaved = progressMap
      ? (v) => progressMap.get(v.id) ?? 0
      : (v) => savedParts(v).size;
    visibleVehicles = filterGarageVehicles(base, {
      filter: statusFilter,
      query: searchQuery,
      countSaved,
    });
    return visibleVehicles;
  }

  function resetFilters(clearSearch = true) {
    statusFilter = "all";
    writeStoredFilter("all");
    if (clearSearch) searchQuery = "";
  }

  function setFilter(filter) {
    if (filter !== "all" && filter !== "todo" && filter !== "done") return;
    if (statusFilter === filter) return;
    rememberScroll();
    statusFilter = filter;
    writeStoredFilter(filter);
    sfx("pick");
    renderGridOnly();
  }

  function setSearch(query) {
    const next = String(query ?? "");
    if (searchQuery === next) return;
    searchQuery = next;
    renderGridOnly();
  }

  function clearSearch() {
    if (!searchQuery) return;
    searchQuery = "";
    sfx("pick");
    renderGridOnly();
    const input = stage.querySelector(".gr-search-input");
    if (input) {
      input.value = "";
      input.focus({ preventScroll: true });
    }
  }

  function backLink() {
    const { currentGroup } = getState();
    return currentGroup ? `?group=${currentGroup.id}` : location.pathname;
  }

  function vehicleLink(vehicle) {
    const { currentGroup } = getState();
    return "?vehicle=" + vehicle.id + (currentGroup ? "&group=" + currentGroup.id : "");
  }

  function getNavigationList(currentModel) {
    const { shelfBaseVehicles, vehicles } = getState();
    applyFilter();
    if (
      currentModel &&
      visibleVehicles.length > 1 &&
      visibleVehicles.some((v) => v.id === currentModel.id)
    ) {
      return visibleVehicles;
    }
    if (
      currentModel &&
      shelfBaseVehicles?.length > 1 &&
      shelfBaseVehicles.some((v) => v.id === currentModel.id)
    ) {
      return shelfBaseVehicles;
    }
    return sortVehiclesNewestFirst(vehicles || []);
  }

  function renderCardsHtml(list, showGroupBadge, progressById, timingById) {
    if (!list.length) {
      const hasQuery = Boolean(searchQuery.trim());
      const msg = hasQuery
        ? `没有找到与「${escapeHtml(searchQuery.trim())}」匹配的车辆`
        : statusFilter === "todo"
          ? "太棒啦！这一类已经全部拼好啦"
          : "这一类还没有拼好的车，挑一辆开始吧";
      return `<div class="gr-empty">
        <strong>${msg}</strong>
        <button type="button" class="gr-empty-btn" data-act="clear-filters">查看全部车辆</button>
      </div>`;
    }

    const activeClip = playingClip();
    return list
      .map((v) => {
        const count = progressById.get(v.id) ?? savedParts(v).size;
        const total = v.parts.length;
        const done = count === total;
        const wip = count > 0 && !done;
        const grp = GROUP_MAP.get(groupId(v)) || GROUPS[0];
        const seconds = timingById?.get(v.id)?.seconds ?? null;
        const statusText = done
          ? seconds !== null
            ? `已拼好 · ${seconds}秒`
            : "已拼好"
          : wip
            ? `已拼 ${count}/${total}`
            : `${total} 块零件`;
        const isSpeaking = activeClip === v.intro;
        const isRecent = lastVisitedId === v.id;
        const isTall = v.id === "rotary-piling-rig" || v.width / v.height < 0.85;

        return `<article class="v-card${done ? " is-done" : wip ? " is-wip" : ""}${isRecent ? " is-recent" : ""}${isTall ? " is-tall" : ""}" data-vid="${v.id}" data-group="${grp.id}">
          <a class="v-card-link" href="${vehicleLink(v)}" aria-label="${v.name}，编号 ${v.number}，${statusText}">
            <div class="v-card-top">
              <span class="v-num">#${formatNum(v.number)}</span>
              ${showGroupBadge ? `<span class="v-cat-tag">${grp.short}</span>` : ""}
              ${done ? `<span class="v-state-badge is-done" aria-label="已拼好">${icon("star")}</span>` : wip ? `<span class="v-state-badge is-wip">${count}/${total}</span>` : ""}
            </div>
            <div class="v-thumb">
              <img src="${thumb(v)}" alt="${v.name}" loading="lazy" decoding="async" draggable="false">
            </div>
            <div class="v-foot">
              <h2 class="v-name">${v.name}</h2>
              <span class="v-meta">${statusText}</span>
            </div>
          </a>
          <button type="button" class="v-speak${isSpeaking ? " is-speaking" : ""}" data-act="preview-listen" data-clip="${v.intro}" aria-label="听${v.name}介绍" aria-pressed="${isSpeaking}" title="听介绍">${icon("sound")}</button>
        </article>`;
      })
      .join("");
  }

  function syncSpeakingButtons(clipId) {
    stage.querySelectorAll(".v-speak").forEach((btn) => {
      const active = Boolean(clipId && btn.dataset.clip === clipId);
      btn.classList.toggle("is-speaking", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function syncTopButton() {
    const scroller = stage.querySelector(".gr-scroll");
    const btn = stage.querySelector(".gr-top-btn");
    if (!scroller || !btn) return;
    btn.hidden = scroller.scrollTop < 420;
  }

  function renderGridOnly() {
    const { currentGroup, shelfBaseVehicles } = getState();
    const progressById = new Map();
    const timingById = new Map();
    for (const v of shelfBaseVehicles || []) {
      const raw = progressRaw(v);
      progressById.set(v.id, savedParts(v, raw).size);
      if (raw) timingById.set(v.id, readTiming(raw));
    }
    applyFilter(progressById);

    const grid = stage.querySelector(".gr-grid");
    if (grid) {
      grid.innerHTML = renderCardsHtml(visibleVehicles, !currentGroup, progressById, timingById);
    }

    stage.querySelectorAll(".gr-filter-btn").forEach((btn) => {
      const active = btn.dataset.filter === statusFilter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const clearBtn = stage.querySelector(".gr-search-clear");
    if (clearBtn) clearBtn.hidden = !searchQuery;

    const countEl = stage.querySelector(".gr-result-count");
    if (countEl) {
      countEl.textContent = searchQuery.trim()
        ? `找到 ${visibleVehicles.length} 辆`
        : `共 ${visibleVehicles.length} 辆`;
    }

    const scroller = stage.querySelector(".gr-scroll");
    if (scroller) {
      scroller.scrollTop = scrollByKey.get(scrollKey()) || 0;
      syncTopButton();
    }
  }

  function render({ scrollToRecent = false } = {}) {
    const { vehicles, currentGroup, shelfBaseVehicles } = getState();
    let hasProgress = false;
    let totalFinished = 0;
    const progressById = new Map();
    const timingById = new Map();
    const groupCounts = new Map(GROUPS.map((g) => [g.id, 0]));

    for (const v of vehicles) {
      const raw = progressRaw(v);
      const count = savedParts(v, raw).size;
      const timing = raw ? readTiming(raw) : { elapsedMs: null, seconds: null, previousSeconds: null };
      if (count || timing.elapsedMs !== null) hasProgress = true;
      if (count === v.parts.length) totalFinished++;
      progressById.set(v.id, count);
      timingById.set(v.id, timing);
      const gid = groupId(v);
      groupCounts.set(gid, (groupCounts.get(gid) || 0) + 1);
    }

    const unfinished = sortVehiclesNewestFirst(vehicles).filter((v) => {
      const c = progressById.get(v.id);
      return c > 0 && c < v.parts.length;
    });
    const recent = getLastPuzzle();
    const resume = unfinished.find((v) => v.id === recent) || unfinished[0];

    const totalBase = shelfBaseVehicles.length;
    const finishedCount = shelfBaseVehicles.filter(
      (v) => progressById.get(v.id) === v.parts.length
    ).length;
    const todoCount = totalBase - finishedCount;

    applyFilter(progressById);

    const catTabs =
      `<a class="gr-cat${!currentGroup ? " is-active" : ""}" href="${location.pathname}" data-cat="all"><span>全部</span><small>${vehicles.length}</small></a>` +
      GROUPS.map((g) => {
        const n = groupCounts.get(g.id) || 0;
        return `<a class="gr-cat${currentGroup?.id === g.id ? " is-active" : ""}" data-group="${g.id}" href="?group=${g.id}"><span>${g.short}</span><small>${n}</small></a>`;
      }).join("");

    stage.className = "shelf garage grid-garage";
    stage.innerHTML = `
      <header class="gr-header">
        <div class="gr-hud">
          <a class="gr-brand" href="${location.pathname}" data-act="go-home">
            <span class="gr-brand-mark">${icon("brand")}</span>
            <span class="gr-brand-text">小小工程队</span>
          </a>
          <nav class="gr-cats cat-bar" aria-label="切换车辆分类">
            <div class="gr-cat-rail">${catTabs}</div>
          </nav>
          <div class="gr-tools">
            ${resume ? `<a class="gr-resume" href="?vehicle=${resume.id}${currentGroup ? `&group=${currentGroup.id}` : ""}" title="继续拼装：${resume.name}">${icon("play")}<span>继续 · ${resume.name}</span></a>` : ""}
            <span class="gr-stars" aria-label="已拼好 ${totalFinished} / ${vehicles.length}">${icon("star")}<span>${totalFinished}/${vehicles.length}</span></span>
            <button class="gr-circle icon-only" id="puzzle-mute" type="button"></button>
            <details class="home-settings">
              <summary class="gr-circle icon-only" aria-label="设置" title="设置">${icon("gear")}</summary>
              <div class="settings-panel">
                <button class="control" data-act="reset-all" type="button" aria-haspopup="dialog" ${hasProgress ? "" : "disabled"}>${icon("reset")}全部重置</button>
              </div>
            </details>
          </div>
        </div>

        <div class="gr-subbar">
          <div class="gr-filters" role="group" aria-label="按拼装状态筛选">
            <button type="button" class="gr-filter-btn${statusFilter === "all" ? " is-active" : ""}" data-filter="all" aria-pressed="${statusFilter === "all"}">全部 ${totalBase}</button>
            <button type="button" class="gr-filter-btn${statusFilter === "todo" ? " is-active" : ""}" data-filter="todo" aria-pressed="${statusFilter === "todo"}">未拼 ${todoCount}</button>
            <button type="button" class="gr-filter-btn${statusFilter === "done" ? " is-active" : ""}" data-filter="done" aria-pressed="${statusFilter === "done"}">已拼 ${finishedCount}</button>
          </div>
          <div class="gr-search-wrap">
            <label class="gr-search" aria-label="搜索车辆名称或编号">
              <span class="gr-search-ico">${icon("search")}</span>
              <input class="gr-search-input" type="search" inputmode="search" autocomplete="off" spellcheck="false" placeholder="搜车名或编号，如 消防 / 132" value="${escapeHtml(searchQuery)}">
              <button type="button" class="gr-search-clear" data-act="clear-search" aria-label="清除搜索" ${searchQuery ? "" : "hidden"}>${icon("close")}</button>
            </label>
            <span class="gr-result-count" aria-live="polite">${searchQuery.trim() ? `找到 ${visibleVehicles.length} 辆` : `共 ${visibleVehicles.length} 辆`}</span>
          </div>
        </div>
      </header>

      <div class="gr-scroll" tabindex="-1">
        <div class="gr-grid" aria-label="车辆图鉴">${renderCardsHtml(visibleVehicles, !currentGroup, progressById, timingById)}</div>
      </div>

      <button type="button" class="gr-top-btn" data-act="scroll-top" aria-label="回到顶部" title="回到顶部" hidden>${icon("up")}<span>顶部</span></button>
    `;

    displayMute();

    const activeTab = stage.querySelector(".gr-cat.is-active");
    activeTab?.scrollIntoView?.({ inline: "center", block: "nearest" });

    const scroller = stage.querySelector(".gr-scroll");
    if (scroller) {
      scroller.addEventListener("scroll", syncTopButton, { passive: true });
      const savedY = scrollByKey.get(scrollKey());
      if (scrollToRecent && lastVisitedId) {
        const card = scroller.querySelector(`.v-card[data-vid="${lastVisitedId}"]`);
        if (card) {
          card.scrollIntoView({ block: "center", behavior: "instant" });
        } else if (savedY) {
          scroller.scrollTop = savedY;
        }
      } else if (savedY) {
        scroller.scrollTop = savedY;
      }
      syncTopButton();
    }
  }

  function scrollToTop() {
    const scroller = stage.querySelector(".gr-scroll");
    if (!scroller) return;
    scroller.scrollTo({
      top: 0,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  function handleWheel(e) {
    if (e.ctrlKey || e.metaKey) return;
    const catBar = e.target.closest?.(".cat-bar");
    if (catBar && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      catBar.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }

  return {
    applyFilter,
    resetFilters,
    setFilter,
    setSearch,
    clearSearch,
    backLink,
    vehicleLink,
    getNavigationList,
    rememberScroll,
    setLastVisited,
    syncSpeakingButtons,
    scrollToTop,
    render,
    handleWheel,
    getFilter: () => statusFilter,
    getSearch: () => searchQuery,
  };
}
