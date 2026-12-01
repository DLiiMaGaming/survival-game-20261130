// main.ts — the entry program for Emberfall Vale.
// Copies game/ and screenshots/ from this repository into /output and
// writes /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// Node 22 standard library only; runs twice and writes identical bytes.
//
// /output is a mount point the grader owns: NEVER remove, rename or chmod
// the directory itself — the program runs as a user that cannot do that,
// and trying exits 1. It starts empty; only clear the entries inside it.
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Clear the CONTENTS of /output without touching the directory itself.
mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  rmSync(join(outDir, entry), { recursive: true, force: true });
}

const gameSrc = join(repoRoot, 'game');
const shotsSrc = join(repoRoot, 'screenshots');
if (!existsSync(gameSrc)) throw new Error('main.ts: game/ is missing from the repository');
if (!existsSync(shotsSrc)) throw new Error('main.ts: screenshots/ is missing from the repository');

cpSync(gameSrc, join(outDir, 'game'), { recursive: true });
cpSync(shotsSrc, join(outDir, 'screenshots'), { recursive: true });

// Files copied out of the read-only repo keep mode 0444. Make the copies
// writable, so a second run of this program can clear them again —
// otherwise the next run dies removing its own read-only output.
function makeWritable(dir) {
  chmodSync(dir, 0o755);
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) {
      makeWritable(p);
    } else {
      chmodSync(p, 0o644);
    }
  }
}
makeWritable(join(outDir, 'game'));
makeWritable(join(outDir, 'screenshots'));

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`Emberfall Vale: wrote ${outDir} (dossier ${dossier.byteLength} bytes)`);
