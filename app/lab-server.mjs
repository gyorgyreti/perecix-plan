import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
// Serve only the Lab and its module graph. No project API or filesystem browsing.
const paths = [
  'lab.html',
  'lab.css',
  'lab.mjs',
  ...['catalog', 'geometry', 'technical', 'preview'].map((n) => 'src/model/object-catalog/' + n + '.mjs'),
  ...['build/three.module.js', 'build/three.core.js', 'examples/jsm/controls/OrbitControls.js'].map(
    (p) => 'node_modules/three/' + p,
  ),
];
createServer(async (req, res) => {
  const path = req.url.split('?')[0].slice(1) || 'lab.html';
  if (req.method !== 'GET' || !paths.includes(path) || req.headers.host !== '127.0.0.1:14783')
    return res.writeHead(404).end();
  try {
    const body = await readFile(new URL(path, import.meta.url));
    res.writeHead(200, {
      'Content-Type':
        (path.endsWith('.html') ? 'text/html' : path.endsWith('.css') ? 'text/css' : 'text/javascript') +
        '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'self'; connect-src 'none'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(14783, '127.0.0.1', () => console.log('http://127.0.0.1:14783/lab.html'));
