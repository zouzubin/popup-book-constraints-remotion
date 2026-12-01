// render.mjs — bundle + serve + render without the CLI's port probe.
// Some sandboxes hang when probing '::'/'0.0.0.0' ports, which makes the
// Remotion CLI report "No available ports found". Here we serve the bundle
// ourselves on 127.0.0.1 and hand the renderer a ready serveUrl.
//
// usage:
//   node scripts/render.mjs still <frame> <out.png>
//   node scripts/render.mjs render <out.mp4>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

// Sandbox workaround: in this VM a transparent egress proxy ACCEPTS connects
// to '::' and '0.0.0.0' on any port, so Remotion's "is this port free?" probe
// (connect must fail) reports every port as taken. Normalising those two
// unspecified addresses to loopback for client connects restores the probe.
// Must be installed before @remotion/renderer is imported (dynamic imports below).
const origConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  if (typeof args[0] === 'number' && (args[1] === '::' || args[1] === '0.0.0.0')) {
    args[1] = '127.0.0.1';
  } else if (args[0] && typeof args[0] === 'object' && (args[0].host === '::' || args[0].host === '0.0.0.0')) {
    args[0] = { ...args[0], host: '127.0.0.1' };
  }
  return origConnect.apply(this, args);
};

const { bundle } = await import('@remotion/bundler');
const { selectComposition, renderStill, renderMedia, renderFrames } = await import('@remotion/renderer');

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DEFAULT_BROWSER = '/home/hatch/.cache/hyperframes/chrome/chrome-headless-shell/linux-158.0.8127.36/chrome-headless-shell-linux64/chrome-headless-shell';
const BROWSER = process.env.BROWSER_EXECUTABLE || (fs.existsSync(DEFAULT_BROWSER) ? DEFAULT_BROWSER : undefined);
const PORT = 8899;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

function serve(dir) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/') p = '/index.html';
      const file = path.join(dir, p);
      if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('nf'); return;
      }
      const size = fs.statSync(file).size;
      const type = MIME[path.extname(file)] || 'application/octet-stream';
      const range = req.headers.range;
      if (range) {
        const m = /bytes=(\d+)-(\d*)/.exec(range);
        if (m) {
          const start = Number(m[1]); const end = m[2] ? Number(m[2]) : size - 1;
          res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
          fs.createReadStream(file, { start, end }).pipe(res); return;
        }
      }
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(PORT, '127.0.0.1', () => resolve(srv));
  });
}

const [, , mode, arg1, arg2] = process.argv;
const bundled = await bundle({ entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public') });
const srv = await serve(bundled);
const serveUrl = `http://127.0.0.1:${PORT}`;
try {
  const composition = await selectComposition({ serveUrl, id: 'PopupBook', browserExecutable: BROWSER });
  if (mode === 'frames') {
    // frames <start> <end> <dir> — render a frame range as PNGs (restart-safe chunks)
    const start = Number(arg1), end = Number(arg2);
    const dir = path.resolve(process.argv[5]);
    fs.mkdirSync(dir, { recursive: true });
    await renderFrames({
      composition, serveUrl, frameRange: [start, end],
      browserExecutable: BROWSER, concurrency: 2, imageFormat: 'png',
      timeoutInMilliseconds: 240000,
      onFrameBuffer: (buffer, frame) => {
        fs.writeFileSync(path.join(dir, `f${String(frame).padStart(4, '0')}.png`), buffer);
      },
      onFrameUpdate: (frame) => { if (frame % 50 === 0) console.log('frame', frame); },
    });
    console.log('frames ok', start, end);
  } else if (mode === 'still') {
    await renderStill({ composition, serveUrl, frame: Number(arg1), output: path.resolve(arg2), browserExecutable: BROWSER });
    console.log('still ok', arg2);
  } else if (mode === 'render') {
    await renderMedia({
      composition, serveUrl, codec: 'h264', outputLocation: path.resolve(arg1),
      browserExecutable: BROWSER, concurrency: 2,
      onProgress: ({ progress }) => process.stdout.write(`\r${Math.round(progress * 100)}%`),
    });
    console.log('\nrender ok', arg1);
  } else {
    console.error('mode must be still|render'); process.exitCode = 2;
  }
} finally {
  srv.close();
}
