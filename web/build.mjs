import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const engineBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/';
const engineFiles = {
  'ffmpeg-core.js': 'b0a7e4885b6f524faf7b193ed04521121dfaeb5f74ff85a981402c52f6b111fca0efe13566de58e61aec53cd3c83c43d',
  'ffmpeg-core.wasm': '5355438643d8accdf04c24f8fef8d2a52b0aa86fd48e58d8ad8088e21052274dacbdb0a4c6e0a2e94eaefe97a0e6fa56',
};
const output = process.argv[2] ?? 'dist';
const assets = Object.entries(engineFiles).map(([name, hash]) => ({
  url: engineBase + name,
  integrity: `sha384-${Buffer.from(hash, 'hex').toString('base64')}`,
}));
const maxBuffer = 64 * 1024 * 1024;
const staging = await mkdtemp(join(tmpdir(), 'slideshow-engine-'));
let binaries;
try {
  const tarballName = execFileSync('npm', [
    'pack', '--ignore-scripts', '--quiet', '@ffmpeg/core@0.12.10',
  ], { cwd: staging, encoding: 'utf8' }).trim();
  binaries = Object.entries(engineFiles).map(([name, hash]) => {
    const bytes = execFileSync('tar', ['-xzOf', join(staging, tarballName), `package/dist/umd/${name}`], { maxBuffer });
    if (createHash('sha384').update(bytes).digest('hex') !== hash) {
      throw new Error(`Unexpected checksum for ${name}`);
    }
    return bytes;
  });
} finally {
  await rm(staging, { recursive: true, force: true });
}
const [page, worker, app] = await Promise.all(
  ['slideshow.html', 'convert.js', 'app.js'].map(name => readFile(new URL(name, import.meta.url), 'utf8')),
);
await mkdir(output, { recursive: true });

for (const offline of [false, true]) {
  const inlineScript = `'use strict';\nconst ENGINE_ASSETS = ${JSON.stringify(offline ? null : assets)};\n${worker}\n${app}`;
  const values = {
    BUILD_MODE_DESCRIPTION: offline ? 'Works offline.' : 'Internet access is needed to download FFmpeg (about 32 MB).',
    BUILD_ENGINE_JS: offline ? binaries[0].toString('base64') : '',
    BUILD_ENGINE_WASM: offline ? binaries[1].toString('base64') : '',
    BUILD_APP: inlineScript.replaceAll(/<\/script/gi, '<\\/script'),
  };
  const html = page.replace(/BUILD_[A-Z_]+/g, placeholder => values[placeholder]);
  await writeFile(join(output, offline ? 'slideshow-offline.html' : 'slideshow-online.html'), html);
}
