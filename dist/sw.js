const APP_VERSION = "app-showroom-119";
const SHELL_CACHE = `little-builders-shell-${APP_VERSION}`;
const MEDIA_CACHE = `little-builders-media-${APP_VERSION}`;
const SHELL_URLS = [
  "./",
  "./index.html",
  "./game.webmanifest",
  `./puzzle/game.css?v=${APP_VERSION}`,
  `./puzzle/game.mjs?v=${APP_VERSION}`,
  "./puzzle/modules/config.mjs",
  "./puzzle/modules/voice.mjs",
  "./puzzle/modules/sfx.mjs",
  "./puzzle/modules/storage.mjs",
  "./puzzle/modules/layers.mjs",
  "./puzzle/modules/hit-test.mjs",
  "./puzzle/modules/garage.mjs",
  "./puzzle/modules/workshop.mjs",
  `./puzzle/vehicles.json?catalog=${APP_VERSION}`,
  "./puzzle/icon.png",
  "./puzzle/ui/showroom-studio.webp?v=fullwood",
  "./puzzle/ui/podium.webp",
  "./puzzle/ui/workshop-studio.webp",
  "./puzzle/ui/wood-grain.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const keep = new Set([SHELL_CACHE, MEDIA_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function serveAudioRange(request) {
  const rangeHeader = request.headers.get("range");
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader || "");
  if (!match || (!match[1] && !match[2])) {
    return fetch(request);
  }
  const cache = await caches.open(MEDIA_CACHE);
  const canonical = new Request(request.url, { method: "GET" });
  let full = await cache.match(canonical);
  if (!full) {
    const fresh = await fetch(canonical);
    if (!fresh.ok || fresh.status !== 200) return fresh;
    await cache.put(canonical, fresh.clone());
    full = fresh;
  }
  const buffer = await full.arrayBuffer();
  const size = buffer.byteLength;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const slice = buffer.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": full.headers.get("Content-Type") || "audio/wav",
      "Content-Length": String(slice.byteLength),
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Accept-Ranges": "bytes",
    },
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  const isAudio = /\.(wav|mp3|m4a)$/i.test(url.pathname);
  if (request.headers.has("range")) {
    if (isAudio) {
      event.respondWith(serveAudioRange(request).catch(() => fetch(request)));
    }
    return;
  }

  const isMedia = /\.(webp|png|jpg|jpeg|wav|mp3|m4a)$/i.test(url.pathname);
  if (isMedia) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const fresh = await fetch(request);
        if (fresh.ok && fresh.status === 200) cache.put(request, fresh.clone());
        return fresh;
      })
    );
    return;
  }

  // App shell (HTML/CSS/JS/JSON): network-first when online, SW cache fallback offline.
  event.respondWith(
    fetch(request, { cache: "no-cache" })
      .then((fresh) => {
        if (fresh.ok && fresh.status === 200) {
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, fresh.clone()));
        }
        return fresh;
      })
      .catch(() => caches.match(request, { ignoreSearch: request.mode === "navigate" }))
  );
});
