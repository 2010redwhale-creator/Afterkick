import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const types = {
  'index.html': 'text/html; charset=utf-8',
  'style.css': 'text/css; charset=utf-8',
  'touch.js': 'text/javascript; charset=utf-8',
  'network.js': 'text/javascript; charset=utf-8',
  'replay.js': 'text/javascript; charset=utf-8',
  'peer.js': 'text/javascript; charset=utf-8',
  'app.js': 'text/javascript; charset=utf-8',
  'view.js': 'text/javascript; charset=utf-8',
  'three.js': 'text/javascript; charset=utf-8',
  'engine.js': 'text/javascript; charset=utf-8',
  'goal.mp3': 'audio/mpeg',
  'stadium.webp': 'image/webp'
};

const assets = {};
for (const [file, mime] of Object.entries(types)) {
  const content = await readFile(new URL('public/' + file, import.meta.url), !mime.startsWith('text/') ? 'base64' : 'utf8');
  assets[file === 'index.html' ? '/' : '/' + file] = [mime, content];
}

const source = await Promise.all(['public/engine.js', 'server/rooms.js', 'server/worker.js']
  .map(file => readFile(new URL(file, import.meta.url), 'utf8')));
const engine = source[0];
const rooms = source[1].replace(/^import .*\n/, '');
const worker = source[2].replace(/^import .*\n/gm, '');
const router = 'const assets = ' + JSON.stringify(assets) + ';\n';

// The deployable Worker is a single ES module with its browser assets embedded.
await rm('dist', { recursive: true, force: true });
await mkdir('dist/server', { recursive: true });
await cp('drizzle', 'dist/drizzle', { recursive: true });
await writeFile('dist/server/index.js', [router, engine, rooms, worker].join('\n'));
