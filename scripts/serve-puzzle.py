"""Serve the puzzle and support Safari's byte-range requests for recorded voices."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import re


class PuzzleHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        self.bytes_left = None
        path = Path(self.translate_path(self.path))
        self.is_voice = path.suffix.lower() == ".wav"
        request = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if not self.is_voice or not request or not any(request.groups()):
            return super().send_head()
        try:
            stream = path.open("rb")
        except OSError:
            return super().send_head()
        info = os.fstat(stream.fileno())
        modified = self.date_time_string(info.st_mtime)
        if self.headers.get("If-Range", modified) != modified:
            stream.close()
            return super().send_head()
        size = info.st_size
        first, last = request.groups()
        start = int(first) if first else max(0, size - int(last))
        end = min(int(last), size - 1) if first and last else size - 1
        if start > end:
            stream.close()
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        stream.seek(start)
        self.bytes_left = end - start + 1
        self.send_response(206)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(self.bytes_left))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Last-Modified", modified)
        self.end_headers()
        return stream

    def end_headers(self):
        if getattr(self, "is_voice", False):
            self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    def copyfile(self, source, output):
        if self.bytes_left is None:
            return super().copyfile(source, output)
        while self.bytes_left:
            chunk = source.read(min(65536, self.bytes_left))
            if not chunk:
                break
            output.write(chunk)
            self.bytes_left -= len(chunk)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", nargs="?", type=int, default=8017)
    parser.add_argument("--bind", default="127.0.0.1")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1] / "dist"
    with ThreadingHTTPServer((args.bind, args.port), partial(PuzzleHandler, directory=root)) as server:
        server.serve_forever()
