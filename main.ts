// main.ts — MYTHIC WARS: LEGENDS COLLIDE hand-in program.
// Copies game/ and screenshots/ into the output directory and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// Node 22 standard library only, no network, no build step.
// Usage: MAKEFUN_OUTPUT_DIR=out node main.ts   (defaults to /output)
import { buildDossier } from './vendor/makefun-game.ts';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname);
const OUT = process.env.MAKEFUN_OUTPUT_DIR || '/output';

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const dir of ['game', 'screenshots']) {
  const src = join(ROOT, dir);
  if (!existsSync(src)) throw new Error(`missing ${dir}/ in repository`);
  cpSync(src, join(OUT, dir), { recursive: true });
}

const dossier = buildDossier(OUT, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(OUT, 'dossier.json'), dossier);
console.log(`wrote ${OUT} (dossier ${dossier.byteLength} bytes)`);
