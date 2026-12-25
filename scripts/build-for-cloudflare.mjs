import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Runs `next build` for OpenNext Cloudflare Workers and ensures the ESM build of
 * `@opentelemetry/api` is present in standalone output and `.next/server/middleware.js.nft.json`.
 *
 * Next.js 16 Turbopack traces only the CJS entry (`build/src`) from Next's internal
 * `tracer.js`, whereas OpenNext's Node middleware esbuild step resolves the package's
 * `"module"` entry (`build/esm/index.js`) whenever `@opentelemetry/api` is installed
 * (pulled in by `@modelcontextprotocol/server`, #318).
 */
execFileSync("npm", ["run", "build"], { stdio: "inherit" });

const distDir = process.env.NEXT_DIST_DIR || ".next";
const serverDir = path.resolve(distDir, "server");
const nftPath = path.join(serverDir, "middleware.js.nft.json");
const otelEsmDir = path.resolve("node_modules/@opentelemetry/api/build/esm");
const standaloneOtelDir = path.resolve(distDir, "standalone/node_modules/@opentelemetry/api/build");

if (existsSync(nftPath) && existsSync(otelEsmDir)) {
  if (existsSync(standaloneOtelDir)) {
    cpSync(otelEsmDir, path.join(standaloneOtelDir, "esm"), { recursive: true });
  }

  const nft = JSON.parse(readFileSync(nftPath, "utf8"));
  const files = new Set(nft.files ?? []);

  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.name.endsWith(".js")) {
        files.add(path.relative(serverDir, fullPath).split(path.sep).join("/"));
      }
    }
  };
  walk(otelEsmDir);

  nft.files = [...files];
  writeFileSync(nftPath, JSON.stringify(nft));
}
