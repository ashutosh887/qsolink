// Build step: renders every page with the SSR bundle and writes one HTML file per page, each with its own title and canonical URL.
import { readFile, writeFile, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const SITE = "https://qsolink.vercel.app";
const ssrDir = resolve("dist-ssr");
// The page reads matchMedia during render through useMedia; on the server every query is false.
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const { render, PAGES } = await import(pathToFileURL(resolve(ssrDir, "entry-server.js")).href);
const template = await readFile(resolve("dist/index.html"), "utf8");
const marker = '<div id="root"></div>';
if (!template.includes(marker)) throw new Error("dist/index.html has no empty #root");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
for (const p of PAGES) {
  const url = SITE + p.path;
  const html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`)
    .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*"/g, `$1${esc(p.description)}"`)
    .replace(/(<meta (?:property|name)="(?:og:title|twitter:title)" content=")[^"]*"/g, `$1${esc(p.title)}"`)
    .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${url}"`)
    .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${url}"`)
    .replace(marker, `<div id="root">${render(p.path)}</div>`);
  await writeFile(resolve("dist", p.file), html);
}
await writeFile(resolve("dist/sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map((p) => `  <url><loc>${SITE}${p.path}</loc></url>`).join("\n")}\n</urlset>\n`);
await rm(ssrDir, { recursive: true, force: true });
