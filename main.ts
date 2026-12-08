// Kampung Kick — the hand-in program (Node 22, standard library only).
// It copies game/ and screenshots/ from beside this file to /output and
// writes /output/dossier.json with buildDossier from the vendored make.fun
// library, then validates the hand-in against the scorer's caps and prints
// a one-line summary. Outside the grader's container, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

let dossier;
try {
  dossier = buildDossier(out, caps);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`Kampung Kick hand-in refused: ${err.message}`);
  process.exitCode = 1;
}

if (dossier !== undefined) {
  writeFileSync(join(out, 'dossier.json'), dossier);
  const validation = validateHandIn(out);
  console.log(`Kampung Kick hand-in: ${validation.gameFiles} game entries, ${validation.shots} screenshots, dossier.json written — ${validation.ok ? 'OK' : 'CHECK FAILED'}`);
  if (!validation.ok) {
    for (const problem of validation.problems) console.error(`  hand-in: ${problem}`);
    process.exitCode = 1;
  }
}

// ---- hand-in validation: the caps the scorer enforces, checked locally ----

/** Count the files the scorer counts, and name every cap the hand-in breaks. */
function validateHandIn(outDir: string): { gameFiles: number; shots: number; ok: boolean; problems: string[] } {
  const problems: string[] = [];
  let gameFiles = 0;
  let gameBytes = 0;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      gameFiles++;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) gameBytes += statSync(path).size;
      else problems.push(`game/${path} is not a plain file`);
    }
  };
  walk(join(outDir, 'game'));
  if (gameFiles > 993) problems.push(`game/ has ${gameFiles} entries (max 993)`);
  if (gameBytes > 50331648) problems.push(`game/ is ${gameBytes} bytes (max 48 MiB)`);
  if (!existsSync(join(outDir, 'game', 'index.html'))) problems.push('game/index.html is missing');

  const shotsDir = join(outDir, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((n) => !n.startsWith('.'))
    : [];
  if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ has ${shots.length} images (need 3 or 4)`);
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > DOSSIER_MAX_BYTES / 6) problems.push(`screenshots/${name} is ${bytes} bytes (max 256 KiB)`);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`screenshots/${name}: bad name`);
  }
  const dossierBytes = statSync(join(outDir, 'dossier.json')).size;
  if (dossierBytes > 1572864) problems.push(`dossier.json is ${dossierBytes} bytes (max 1.5 MiB)`);
  void DOSSIER_MAX_IMAGES;
  return { gameFiles, shots: shots.length, ok: problems.length === 0, problems };
}
