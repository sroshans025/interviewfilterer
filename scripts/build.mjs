// Bundles the React app and stylesheet into static/dist.
import * as esbuild from "esbuild";
import { rmSync, mkdirSync } from "node:fs";

const watch = process.argv.includes("--watch");
const outdir = "static/dist";
rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });

const options = {
  entryPoints: { app: "src/main.jsx", "app-styles": "src/styles/index.css" },
  bundle: true,
  splitting: true,
  format: "esm",
  outdir,
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  target: ["es2020", "chrome100", "firefox100", "safari15"],
  jsx: "automatic",
  loader: { ".woff2": "file", ".woff": "file" },
  assetNames: "assets/[name]-[hash]",
  chunkNames: "chunks/[name]-[hash]",
  define: { "process.env.NODE_ENV": JSON.stringify(watch ? "development" : "production") },
  legalComments: "none",
  logLevel: "info",
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
