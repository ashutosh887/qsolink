// Downloads the Census ZIP-to-coordinates file once into data/zcta.tsv (offline lookups after that).
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const URL = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip";
mkdirSync("data", { recursive: true });
const res = await fetch(URL);
if (!res.ok) throw new Error(`Census download failed: ${res.status}`);
writeFileSync("data/zcta.zip", Buffer.from(await res.arrayBuffer()));
execFileSync("unzip", ["-o", "-q", "-j", "data/zcta.zip", "-d", "data"]);
execFileSync("mv", ["data/2024_Gaz_zcta_national.txt", "data/zcta.tsv"]);
console.log("wrote data/zcta.tsv");
