// Renders a handful of still frames for checking: node stills.mjs 2.5 6 12 ...
import { bundle } from "@remotion/bundler";
import { selectComposition, renderStill } from "@remotion/renderer";
import path from "node:path";
const browserExecutable = process.env.REMOTION_BROWSER || (process.platform === "win32" ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" : undefined);
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Story", browserExecutable });
const out = process.env.STILLS_DIR || "out";
for (const s of process.argv.slice(2)) {
  const frame = Math.round(Number(s) * composition.fps);
  await renderStill({ serveUrl, composition, frame, output: path.join(out, `still_${s}.png`), browserExecutable, scale: 0.5 });
  console.log("still", s);
}
