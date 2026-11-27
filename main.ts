// Dawn Valley Run — the hand-in program (Node 22, standard library only).
// It takes this repository's game/ and screenshots/ folders and hands them
// to the grader: both folders are copied to the output directory and a
// dossier.json is written there with the vendored make.fun library, which
// summarises the game's source and screenshots for the judge.
//
// Run it outside the grader with an output directory of your choice:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Inside the grader MAKEFUN_OUTPUT_DIR is unset and /output is used.
// The program is deterministic: two runs write byte-identical output.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The repository root is the directory this file lives in.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps for this bounty, as the kit states them: at most 4
// screenshots of at most 256 KiB each, at most 993 files and 48 MiB under
// game/, no path under game/ longer than 1000 bytes, and the dossier text
// capped at 160 KiB. Passing them here means buildDossier refuses an entry
// the scorer would refuse, instead of handing in a broken one.
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), {
    recursive: true,
  });
}

writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, dossierCaps));
