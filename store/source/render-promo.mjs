// Renders store/source/promo-video.html to store/promo-video.mp4 (1920x1080, 30 fps).
// Usage: node store/source/render-promo.mjs [--stills t1,t2,...]   (run from the repo root, needs build/node_modules)
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
const puppeteer = createRequire(resolve('build/package.json'))('puppeteer-core');
const root = resolve('.');
const types = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.js': 'text/javascript' };
const server = createServer(async (request, response) => {
  try { const body = await readFile(join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname))); response.writeHead(200, { 'content-type': types[extname(request.url.split('?')[0])] || 'application/octet-stream' }); response.end(body); }
  catch { response.writeHead(404); response.end(); }
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--mute-audio', '--font-render-hinting=none'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1.5 });
await page.goto(`http://127.0.0.1:${port}/store/source/promo-video.html`, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
const stillsArgument = process.argv.indexOf('--stills');
const frames = resolve(process.env.FRAMES_DIR || 'store/.frames');
rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
if (stillsArgument > 0) {
  for (const time of process.argv[stillsArgument + 1].split(',').map(Number)) {
    await page.evaluate((value) => window.render(value), time);
    await page.screenshot({ path: join(frames, `still-${String(time).padStart(5, '0')}.png`) });
  }
} else {
  const duration = await page.evaluate(() => window.DURATION);
  const total = Math.round(duration * 30);
  for (let frame = 0; frame < total; frame++) {
    await page.evaluate((value) => window.render(value), frame / 30);
    await page.screenshot({ path: join(frames, `${String(frame).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95 });
  }
  const clickTimes = await page.evaluate(() => window.CLICK_TIMES.join(','));
  const audio = join(frames, 'audio.wav');
  execFileSync('python3', [resolve('store/source/promo-audio.py'), audio, clickTimes]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(frames, '%04d.jpg'), '-i', audio, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', resolve('store/promo-video.mp4')]);
  rmSync(frames, { recursive: true, force: true });
  console.log(`rendered ${total} frames -> store/promo-video.mp4`);
}
await browser.close(); server.close();
