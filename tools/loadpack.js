import { readFileSync } from "node:fs";
/** loadPack("ky") = Kentucky counties; loadPack("ky", "places") or ("ky", "food") for the others. */
export const loadPack = (abbr, kind = "counties") => JSON.parse(readFileSync(new URL(`../docs/packs/${abbr}-${kind}.json`, import.meta.url), "utf8"));
