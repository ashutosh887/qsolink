// Build step: renders the page with the SSR bundle and injects the HTML into dist/index.html.
import { readFile, writeFile, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const ssrDir = resolve("dist-ssr");
// The page reads matchMedia during render through useMedia; on the server every query is false.
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const { render } = await import(pathToFileURL(resolve(ssrDir, "entry-server.js")).href);
const indexPath = resolve("dist/index.html");
const template = await readFile(indexPath, "utf8");
const marker = '<div id="root"></div>';
if (!template.includes(marker)) throw new Error("dist/index.html has no empty #root");
await writeFile(indexPath, template.replace(marker, `<div id="root">${render()}</div>`));
await rm(ssrDir, { recursive: true, force: true });
