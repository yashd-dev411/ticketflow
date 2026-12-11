import { cp, mkdir, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

await mkdir(join(dist, "assets"), { recursive: true });
await cp(join(root, "index.html"), join(dist, "index.html"));

const publicDir = join(root, "public");
if (existsSync(publicDir)) {
  for (const entry of await readdir(publicDir)) {
    await cp(join(publicDir, entry), join(dist, entry));
  }
}

console.log("copied index.html and public assets into dist/");
