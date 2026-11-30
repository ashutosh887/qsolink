// Build step: renders every page with the SSR bundle and writes one HTML file per page with its own title, canonical URL and JSON-LD, plus sitemap.xml.
import { readFile, writeFile, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";

const SITE = "https://qsolink.vercel.app";
const ssrDir = resolve("dist-ssr");
// The page reads matchMedia during render through useMedia; on the server every query is false.
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const { render, PAGES, FAQ_ITEMS } = await import(pathToFileURL(resolve(ssrDir, "entry-server.js")).href);
const template = await readFile(resolve("dist/index.html"), "utf8");
const marker = '<div id="root"></div>';
if (!template.includes(marker)) throw new Error("dist/index.html has no empty #root");

if (!Array.isArray(FAQ_ITEMS)) throw new Error("entry-server.tsx must export FAQ_ITEMS from @/pages");

// The static JSON-LD in index.html holds the SoftwareApplication and VideoObject nodes; every page replaces that block with its own graph.
const LD_BLOCK = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/;
const ldMatch = template.match(LD_BLOCK);
if (!ldMatch) throw new Error("dist/index.html has no JSON-LD block");
const staticGraph = JSON.parse(ldMatch[1])["@graph"];
const app = staticGraph.find((n) => n["@type"] === "SoftwareApplication");
const video = staticGraph.find((n) => n["@type"] === "VideoObject");
// A page changed when its source file last changed in git, not when the site was built.
const lastCommit = (file) => {
  try { return execFileSync("git", ["log", "-1", "--format=%cs", "--", file], { encoding: "utf8" }).trim() || null; } catch { return null; }
};
const SRC = { "/": "src/pages/home.tsx", "/demo": "src/pages/demo.tsx", "/how": "src/pages/how.tsx", "/results": "src/pages/results.tsx", "/kiro": "src/pages/kiro.tsx", "/crew": "src/pages/crew.tsx" };
const modifiedOf = (p) => (SRC[p.path] && lastCommit(SRC[p.path])) || lastCommit("src/pages.ts");
const home = PAGES.find((p) => p.path === "/");

function graphFor(p) {
  const url = SITE + p.path;
  const page = {
    "@type": p.kind,
    "@id": `${url}#page`,
    url,
    name: p.title,
    ...(p.kind === "TechArticle" ? { headline: p.title } : {}),
    description: p.description,
    inLanguage: "en",
    ...(modifiedOf(p) ? { dateModified: modifiedOf(p) } : {}),
    isPartOf: { "@type": "WebSite", name: "QSOLink", url: SITE + "/" },
    author: { "@type": "Person", name: "ashutosh887", url: "https://github.com/ashutosh887" },
  };
  if (p.path === "/") {
    return [
      app,
      ...(video ? [video] : []),
      page,
      { "@type": "FAQPage", mainEntity: FAQ_ITEMS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ];
  }
  return [
    page,
    {
      "@type": "BreadcrumbList",
      itemListElement: [home, p].map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.label, item: SITE + x.path })),
    },
  ];
}
// "<" is escaped so no value, such as "WX:<ZIP>", can close the script tag.
const ld = (p) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graphFor(p) }).replace(/</g, "\\u003c")}</script>`;

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
for (const p of PAGES) {
  const url = SITE + p.path;
  const html = template
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(p.title)}</title>`)
    .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*"/g, (_, a) => `${a}${esc(p.description)}"`)
    .replace(/(<meta (?:property|name)="(?:og:title|twitter:title)" content=")[^"]*"/g, (_, a) => `${a}${esc(p.title)}"`)
    .replace(/(<link rel="canonical" href=")[^"]*"/, (_, a) => `${a}${url}"`)
    .replace(/(<meta property="og:url" content=")[^"]*"/, (_, a) => `${a}${url}"`)
    .replace(LD_BLOCK, () => ld(p))
    .replace(marker, () => `<div id="root">${render(p.path)}</div>`);
  await writeFile(resolve("dist", p.file), html);
}
await writeFile(resolve("dist/sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map((p) => `  <url><loc>${SITE}${p.path}</loc>${modifiedOf(p) ? `<lastmod>${modifiedOf(p)}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
await rm(ssrDir, { recursive: true, force: true });
