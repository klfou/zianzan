/**
 * Lightweight static server for dist/ with HTTP Range support for Safari WAV playback.
 * Usage: node scripts/serve-puzzle.mjs [port] [--bind host]
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const DIST = path.resolve(import.meta.dirname, "../dist");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
};

const args = process.argv.slice(2);
let port = 8021;
let host = "127.0.0.1";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--bind" && args[i + 1]) {
    host = args[++i];
  } else if (/^\d+$/.test(args[i])) {
    port = Number(args[i]);
  }
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end();
    return;
  }
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  let relPath = decodeURIComponent(url.pathname);
  if (relPath.endsWith("/")) relPath += "index.html";
  const filePath = path.resolve(DIST, "." + relPath);
  if (!filePath.startsWith(DIST)) {
    res.writeHead(403);
    res.end();
    return;
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) throw new Error("Not a file");
  } catch {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || "application/octet-stream";
  const rangeHeader = req.headers.range;

  if (ext === ".wav" && rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (match && (match[1] || match[2])) {
      const size = stat.size;
      const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
      const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
      if (start > end || start >= size) {
        res.writeHead(416, { "Content-Range": `bytes */${size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        "Content-Type": contentType,
        "Content-Length": end - start + 1,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Accept-Ranges": "bytes",
        "Last-Modified": stat.mtime.toUTCString(),
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
  }

  const headers = {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Last-Modified": stat.mtime.toUTCString(),
  };
  if ([".html", ".css", ".mjs", ".js", ".json", ".webmanifest"].includes(ext)) {
    headers["Cache-Control"] = "no-store";
  }
  if (ext === ".wav") headers["Accept-Ranges"] = "bytes";
  res.writeHead(200, headers);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, host, () => {
  console.log(`Serving dist/ at http://${host}:${port}/`);
});
