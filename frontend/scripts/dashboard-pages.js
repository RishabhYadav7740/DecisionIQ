import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const pages = ["", "data", "analytics", "predictions", "assistant", "knowledge", "decisions"];
const html = await readFile("dist/index.html", "utf8");

// Ship an actual HTML entry for every dashboard route, even when the host has no SPA fallback.
for (const page of pages) {
  const stem = join("dist", "demo", page);
  await mkdir(stem, { recursive: true });
  await writeFile(join(stem, "index.html"), html);
  await writeFile(stem + ".html", html);
}
