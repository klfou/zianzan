export const APP_VERSION = "app-showroom-134";
export const AUDIO_VERSION = "natural-ref1-range";
export const PAGE_SIZE = 6;

export const GROUPS = [
  { id: "construction", name: "工程车辆", short: "工程", slogan: "挖土修路大力士", icon: "catBuild", tabColor: "#dba35a", tabInk: "#432c16" },
  { id: "farm", name: "农用车辆", short: "农用", slogan: "丰收田野好帮手", icon: "catFarm", tabColor: "#a8be80", tabInk: "#36421f" },
  { id: "sanitation", name: "环卫车辆", short: "环卫", slogan: "城市洁净小卫士", icon: "catClean", tabColor: "#74ada0", tabInk: "#1d4039" },
  { id: "transport", name: "运输车辆", short: "运输", slogan: "翻山越岭运货忙", icon: "catTruck", tabColor: "#e6c667", tabInk: "#4a3712" },
  { id: "special", name: "特种车辆", short: "特种", slogan: "上天入地本领大", icon: "catRocket", tabColor: "#a58eb8", tabInk: "#362547" },
  { id: "rescue", name: "消防救援", short: "消防", slogan: "英勇出动守平安", icon: "catFlame", tabColor: "#d57b6e", tabInk: "#4d1e18" },
  { id: "marine", name: "特种船舶", unit: "艘", short: "船舶", slogan: "乘风破浪探深海", icon: "catShip", tabColor: "#2d6f8e", tabInk: "#fffdf8" },
];

export const VEHICLE_REDIRECTS = {
  "side-load-refuse-truck": "sealed-refuse-tipper",
};

const GROUP_SCENES = {
  farm: " scene-farm",
  sanitation: " scene-city",
  transport: " scene-road",
  rescue: " scene-rescue",
  construction: " scene-site",
};

export function groupId(vehicle) {
  return vehicle?.group || "construction";
}

export function sceneClass(vehicle) {
  if (vehicle?.scene) return " scene-" + vehicle.scene;
  return GROUP_SCENES[groupId(vehicle)] || " scene-sky";
}

export const asset = (file) => new URL("../../" + file, import.meta.url).href;
export const thumb = (vehicle) => asset("puzzle/" + vehicle.id + ".webp");
export const formatNum = (n) => String(n).padStart(3, "0");

const ICON_PATHS = {
  right: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  reset: '<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>',
  play: '<path d="m8 4 12 8-12 8z" fill="currentColor" stroke="none"/>',
  sound: '<path d="M4.5 9.5h3.2l4.8-4.1c.6-.5 1.5-.1 1.5.7v11.8c0 .8-.9 1.2-1.5.7l-4.8-4.1H4.5A1.5 1.5 0 0 1 3 13v-2a1.5 1.5 0 0 1 1.5-1.5z" fill="currentColor" stroke="none"/><path d="M16.8 8.8a4.6 4.6 0 0 1 0 6.4m2.6-9a8.2 8.2 0 0 1 0 11.6" stroke-width="2.2"/>',
  silent: '<path d="M4.5 9.5h3.2l4.8-4.1c.6-.5 1.5-.1 1.5.7v11.8c0 .8-.9 1.2-1.5.7l-4.8-4.1H4.5A1.5 1.5 0 0 1 3 13v-2a1.5 1.5 0 0 1 1.5-1.5z" fill="currentColor" stroke="none"/><path d="m16.5 9.5 5 5m0-5-5 5" stroke-width="2.2"/>',
  brand: '<path d="M10.8 3.6h2.4l.5 1.8a5.6 5.6 0 0 1 1.5.6l1.6-1 1.7 1.7-1 1.6c.3.5.5 1 .6 1.5l1.8.5v2.4l-1.8.5c-.1.5-.3 1-.6 1.5l1 1.6-1.7 1.7-1.6-1a5.6 5.6 0 0 1-1.5.6l-.5 1.8h-2.4l-.5-1.8a5.6 5.6 0 0 1-1.5-.6l-1.6 1-1.7-1.7 1-1.6a5.6 5.6 0 0 1-.6-1.5l-1.8-.5v-2.4l1.8-.5c.1-.5.3-1 .6-1.5l-1-1.6 1.7-1.7 1.6 1c.5-.3 1-.5 1.5-.6l.5-1.8z" fill="currentColor" stroke="none" opacity=".24"/><path d="M5 17.5h14a1.5 1.5 0 0 1 0 3H5a1.5 1.5 0 0 1 0-3zm2.2-1.5 1.4-4.2h4.2l1.2 4.2M13 11.8l3.2-3.8 2.2 1.8-1.4 3.2" fill="currentColor" stroke="currentColor" stroke-width="1.3"/><circle cx="7.5" cy="19" r="1.2" fill="#fbf4e6" stroke="none"/><circle cx="12" cy="19" r="1.2" fill="#fbf4e6" stroke="none"/><circle cx="16.5" cy="19" r="1.2" fill="#fbf4e6" stroke="none"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.2 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z" fill="currentColor" stroke="none"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  up: '<path d="m5 15 7-7 7 7"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  parts: '<path d="M19.4 13a2 2 0 0 1 0 4h-1.4v3a1 1 0 0 1-1 1h-3.6v-1.2a2.2 2.2 0 1 0-4.4 0V21H5a1 1 0 0 1-1-1v-3.6h1.2a2.2 2.2 0 1 0 0-4.4H4V8a1 1 0 0 1 1-1h3.6V5.8a2.2 2.2 0 1 1 4.4 0V7H17a1 1 0 0 1 1 1v3h1.4a2 2 0 0 1 0 2z" fill="currentColor" stroke="none"/>',
  catBuild: '<path d="M3 17h12v3H3zm2-3 2-5h5l2 5M14 11l4-5 3 2-2 4"/>',
  catFarm: '<path d="M5 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm13 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 15h8v-4l-4-2H7v3m5-3V5h4"/>',
  catClean: '<path d="M12 3s6 6.2 6 11a6 6 0 0 1-12 0c0-4.8 6-11 6-11z"/>',
  catTruck: '<path d="M2 7h12v9H2zm12 3h5l3 3v3h-8M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm12 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>',
  catRocket: '<path d="M12 2c3.5 2.5 5 6.5 5 11l-5 3-5-3c0-4.5 1.5-8.5 5-11zm-5 11-3 3 3 1m10-4 3 3-3 1m-5 2v3"/>',
  catFlame: '<path d="M12 3c2 3 5 5.5 5 9.5a5 5 0 0 1-10 0c0-2 1-4 2-5.5.5 1.5 1.5 2 2 2 0-2.5 0-4.5 1-6z"/>',
  catShip: '<path d="M3 16l2 4h14l2-4-9-2-9 2zm4-1V9h10v6M10 9V5h4v4"/>',
};

export function icon(name) {
  return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
}
