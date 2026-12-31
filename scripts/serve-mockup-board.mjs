import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const ROOT = process.cwd();
const PORT = Number(process.env.PORT ?? 4173);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".lottie": "application/zip",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  let relPath = decodeURIComponent(reqUrl.pathname);
  if (relPath === "/") {
    res.writeHead(302, { Location: "/docs/design/mascot-mockup-board/" });
    res.end();
    return;
  }
  if (relPath.endsWith("/")) relPath += "index.html";

  const fullPath = path.resolve(ROOT, "." + relPath);
  if (!fullPath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("Forbidden");
    return;
  }

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`\nRelly Mascot Mockup Board running at:`);
  console.log(`  http://localhost:${PORT}/docs/design/mascot-mockup-board/`);
  console.log(`Relly dotLottie Preview running at:`);
  console.log(`  http://localhost:${PORT}/docs/design/mascot-lottie-preview/\n`);
  console.log(`Press Ctrl+C to stop.`);
});
