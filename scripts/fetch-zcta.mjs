// Downloads the Census ZIP-to-coordinates file once into data/zcta.tsv (offline lookups after that). Skips the download when the file exists.
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const ZCTA_URL = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip";
if (existsSync("data/zcta.tsv")) {
  console.log("data/zcta.tsv exists, skipping download");
  process.exit(0);
}
mkdirSync("data", { recursive: true });
const res = await fetch(ZCTA_URL, { signal: AbortSignal.timeout(60_000) });
if (!res.ok) throw new Error(`Census download failed: ${res.status}`);
writeFileSync("data/zcta.zip", Buffer.from(await res.arrayBuffer()));
execFileSync("unzip", ["-o", "-q", "-j", "data/zcta.zip", "-d", "data"]);
renameSync("data/2024_Gaz_zcta_national.txt", "data/zcta.tsv");
console.log("wrote data/zcta.tsv");
