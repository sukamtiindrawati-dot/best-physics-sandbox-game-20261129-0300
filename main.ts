// Bricks & Bounce — the hand-in program for the physics sandbox entry.
//
// The game itself is plain static files under game/ (index.html plus its own
// modules under game/src/, no libraries, nothing fetched from the network),
// and the screenshots live under screenshots/ with the cover first by name.
// This program's only job is to hand those two folders in: it copies them
// into the output directory and writes dossier.json there, the summary the
// judge reads, using the vendored make.fun library. Node 22, stdlib only.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// In the grader the output directory is /output (or MAKEFUN_OUTPUT_DIR).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// Where this file sits is the repository root; the grader runs it from there.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces on what we hand in: the dossier text budget,
// at most four screenshots of at most 256 KiB each, and game/ within 993
// entries, 48 MiB of files and 1000-byte paths.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

handIn();

function handIn(): void {
  fs.mkdirSync(targetDir, { recursive: true });
  copyFolder(path.join(repoRoot, 'game'), path.join(targetDir, 'game'));
  fs.mkdirSync(path.join(targetDir, 'screenshots'), { recursive: true });
  const shots = path.join(repoRoot, 'screenshots');
  if (fs.existsSync(shots)) copyFolder(shots, path.join(targetDir, 'screenshots'));
  // Fail loudly here, before the dossier step, if the copy did not land:
  // a missing index.html in the output means the entry has no game at all.
  if (!fs.existsSync(path.join(targetDir, 'game', 'index.html'))) {
    console.error('main.ts: game/index.html did not reach the output directory; nothing to hand in');
    process.exitCode = 1;
    return;
  }

  try {
    fs.writeFileSync(
      path.join(targetDir, 'dossier.json'),
      buildDossier(targetDir, limits),
    );
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier stops at the first thing it refuses; list every problem
    // we can find ourselves so a local run shows them all at once.
    console.error(refusalText(targetDir, err));
    process.exitCode = 1;
  }
}

function copyFolder(from: string, to: string): void {
  fs.cpSync(from, to, { recursive: true });
}

// ---- diagnostics: every refusal buildDossier could make, in our own words ----

function refusalText(dir: string, err: Error): string {
  let problems: string[] = [];
  try {
    problems = findProblems(dir);
  } catch {
    // A file vanished mid-walk; buildDossier's own message below still says
    // what it refused, so keep going with whatever we already found.
  }
  if (problems.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const head = `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length} ${problems.length === 1 ? 'reason' : 'reasons'}):`;
  return [head, ...problems.map((p) => `  ${p}`), `(buildDossier stopped at the first it met: ${err.message})`].join('\n');
}

function findProblems(dir: string): string[] {
  const problems: string[] = [];
  const pretty = (v: number): string => v.toLocaleString('en-US');
  const gameDir = path.join(dir, 'game');
  const shotsDir = path.join(dir, 'screenshots');

  // Walk game/ the way buildDossier does: count every entry, sum file sizes,
  // flag over-long paths and anything that is not a plain file or directory.
  if (!isDir(gameDir)) {
    problems.push('dossier: game/ is missing or not a directory (it holds the static game, index.html at its root)');
  } else {
    let entries = 0;
    let totalBytes = 0;
    let biggest: { rel: string; bytes: number }[] = [];
    let longPaths = 0;
    const index = { present: false, bytes: 0, isDir: false };
    const pending: string[] = [''];
    while (pending.length > 0) {
      const rel = pending.pop()!;
      const abs = rel === '' ? gameDir : path.join(gameDir, rel);
      let kids: fs.Dirent[];
      try {
        kids = fs.readdirSync(abs, { withFileTypes: true });
      } catch {
        problems.push(`dossier: game/${rel === '' ? '' : rel + '/'} cannot be read`);
        continue;
      }
      for (const kid of kids) {
        const relPath = rel === '' ? kid.name : `${rel}/${kid.name}`;
        if (Buffer.byteLength(relPath) > GAME_PATH_MAX_BYTES) {
          if (longPaths < 5) problems.push(`dossier cap: game/${relPath} is a path of ${pretty(Buffer.byteLength(relPath))} bytes (max ${pretty(GAME_PATH_MAX_BYTES)})`);
          longPaths++;
        }
        entries++;
        const kidAbs = path.join(gameDir, relPath);
        if (kid.isDirectory()) {
          pending.push(relPath);
          if (relPath === 'index.html') index.isDir = true;
        } else if (kid.isFile()) {
          const size = fs.lstatSync(kidAbs).size;
          totalBytes += size;
          biggest.push({ rel: relPath, bytes: size });
          if (relPath === 'index.html') {
            index.present = true;
            index.bytes = size;
          }
        } else {
          problems.push(`dossier: game/${relPath} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
      }
    }
    if (longPaths > 5) problems.push(`dossier cap: ... and ${pretty(longPaths - 5)} more paths under game/ over ${pretty(GAME_PATH_MAX_BYTES)} bytes`);
    if (entries > limits.game_max_files!) problems.push(`dossier cap: game/ has ${pretty(entries)} files and directories (max ${pretty(limits.game_max_files!)})`);
    if (totalBytes > limits.game_max_bytes!) {
      const top = biggest.sort((a, b) => b.bytes - a.bytes).slice(0, 3)
        .map((f) => `game/${f.rel} (${pretty(f.bytes)} bytes)`).join(', ');
      problems.push(`dossier cap: game/'s files come to ${pretty(totalBytes)} bytes (max ${pretty(limits.game_max_bytes!)}); the largest: ${top}`);
    }
    if (index.isDir) problems.push('dossier: game/index.html is a directory, not the page');
    else if (!index.present) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) problems.push(`dossier cap: game/index.html is ${pretty(index.bytes)} bytes (max ${pretty(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: plain image files, names not starting with '.', in order.
  const maxShots = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(limits.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    let names: string[];
    try {
      names = fs.readdirSync(shotsDir, { withFileTypes: true })
        .filter((e) => e.isFile() && !e.name.startsWith('.'))
        .map((e) => e.name)
        .sort();
    } catch {
      names = [];
      problems.push('dossier: screenshots/ cannot be read');
    }
    if (names.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (names.length > maxShots) problems.push(`dossier cap: screenshots/ has ${pretty(names.length)} files (max ${pretty(maxShots)}): ${names.join(', ')}`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const shotPath = path.join(shotsDir, name);
      const size = fs.lstatSync(shotPath).size;
      if (size > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is ${pretty(size)} bytes (max ${pretty(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = fs.openSync(shotPath, 'r');
      try {
        fs.readSync(fd, head, 0, 8, 0);
      } finally {
        fs.closeSync(fd);
      }
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }
  return problems;
}

function isDir(p: string): boolean {
  try {
    return fs.lstatSync(p).isDirectory();
  } catch {
    return false;
  }
}
