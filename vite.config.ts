import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import { dirname, resolve } from "node:path";
import { readFileSync } from "node:fs";

// BreadcrumbList JSON-LD for every entry page and its live piece, so a new entry gets it
// without hand-writing it. The entry's name is the part of its og:title before the dash.
// There is no /projects/ page, so the trail goes straight from the home page to the entry.
function breadcrumbs(): Plugin {
  return {
    name: "jarvising-breadcrumbs",
    transformIndexHtml(_html, ctx) {
      const m = ctx.filename.replace(/\\/g, "/").match(/\/projects\/([^/]+)\/(live\/)?index\.html$/);
      if (!m) return;
      const [, slug, live] = m;
      const entry = readFileSync(resolve(dirname(ctx.filename), live ? ".." : ".", "index.html"), "utf8");
      const name = entry.match(/<meta property="og:title" content="(.+?) — /)?.[1];
      if (!name) throw new Error(`breadcrumbs: projects/${slug} needs an og:title of the form "Name — entry NNN"`);
      const trail = [
        ["Jarvising", "https://jarvising.com/"],
        [name, `https://jarvising.com/projects/${slug}/`],
        ...(live ? [["Live", `https://jarvising.com/projects/${slug}/live/`]] : []),
      ];
      const data = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: trail.map(([label, item], i) => ({ "@type": "ListItem", position: i + 1, name: label, item })),
      };
      return [{ tag: "script", attrs: { type: "application/ld+json" }, children: JSON.stringify(data).replace(/</g, "\\u003c"), injectTo: "head" }];
    },
  };
}

// Multi-page build. The holding page and the entry pages are hand-written HTML
// that reads fully without JS (small vanilla modules add motion on top); only
// the live pieces mount a React/three bundle. public/ is copied
// through untouched (fonts, og images, _headers, robots, sitemap, llms.txt).
export default defineConfig({
  plugins: [react(), breadcrumbs()],
  resolve: {
    // entry 002: keep three's WebGPU build out of the bundle (src/cortex/webgpu-stub.ts)
    // and ngraph's eval-built layout out of it too (src/cortex/ngraph-stub.ts: CSP has no unsafe-eval)
    alias: [
      { find: /^three\/webgpu$/, replacement: resolve(__dirname, "src/cortex/webgpu-stub.ts") },
      { find: /^ngraph\.forcelayout$/, replacement: resolve(__dirname, "src/cortex/ngraph-stub.ts") },
    ],
  },
  build: {
    target: "es2020",
    // Never inline assets as data: URIs — _headers ships `font-src 'self'`, and
    // Vite's default (<4 kB → base64) turned three small font subsets into
    // CSP violations on the live page (found on prod 2026-09-07).
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 650, // three.js alone is ~610 kB minified (entry 003 pulls in more of the core); it is its own cached chunk
    rollupOptions: {
      input: {
        home: resolve(__dirname, "index.html"),
        mcpServer: resolve(__dirname, "mcp-server/index.html"),
        whoWeAre: resolve(__dirname, "who-we-are/index.html"),
        enigma: resolve(__dirname, "projects/enigma/index.html"),
        enigmaLive: resolve(__dirname, "projects/enigma/live/index.html"),
        cortex: resolve(__dirname, "projects/cortex/index.html"),
        cortexLive: resolve(__dirname, "projects/cortex/live/index.html"),
        rig: resolve(__dirname, "projects/rig/index.html"),
        rigLive: resolve(__dirname, "projects/rig/live/index.html"),
        submarine: resolve(__dirname, "projects/submarine/index.html"),
        submarineLive: resolve(__dirname, "projects/submarine/live/index.html"),
      },
      output: {
        manualChunks: {
          // entry 002's named three re-export (lib/three-subset.ts) rides in the same chunk, so importing them
          // lazily never drags an extra chunk (or the modulepreload polyfill) into a page
          three: ["three", "./src/cortex/lib/three-subset.ts"],
          react: ["react", "react-dom"],
        },
      },
    },
  },
  server: { port: 4187 },
  preview: { port: 4187 },
});
