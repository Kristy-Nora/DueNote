// Build the offline snapshot bundled with the app: CCF-A/B/C conferences, latest edition only.
// Usage: node scripts/snapshot.mjs [url-or-file]   (default: the ccfddl allconf.yml)
import { readFile, writeFile } from "node:fs/promises";
import { parse } from "yaml";

const src = process.argv[2] ?? "https://ccfddl.github.io/conference/allconf.yml";
const text = /^https?:/.test(src) ? await (await fetch(src)).text() : await readFile(src, "utf8");
const docs = parse(text, { uniqueKeys: false });
const keep = ["year", "id", "link", "timeline", "timezone", "date", "place"];

const slim = docs
  .filter((d) => d && d.title && d.sub && ["A", "B", "C"].includes(String(d.rank?.ccf ?? "").toUpperCase()))
  .map((d) => {
    const latest = [...(d.confs ?? [])].filter((c) => c && c.year).sort((a, b) => b.year - a.year)[0];
    const ed = latest && Object.fromEntries(keep.filter((k) => latest[k] != null).map((k) => [k, latest[k]]));
    return { title: d.title, description: d.description, sub: d.sub, rank: { ccf: String(d.rank.ccf).toUpperCase() }, confs: ed ? [ed] : [] };
  });

await writeFile(new URL("../src/data/snapshot.json", import.meta.url), JSON.stringify(slim));
const count = (r) => slim.filter((d) => d.rank.ccf === r).length;
console.log(`snapshot: ${slim.length} conferences (A ${count("A")}, B ${count("B")}, C ${count("C")})`);
