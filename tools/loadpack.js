import { readFileSync } from "node:fs";
export const loadPack = (abbr) => JSON.parse(readFileSync(new URL(`../docs/packs/${abbr}-counties.json`, import.meta.url), "utf8"));
