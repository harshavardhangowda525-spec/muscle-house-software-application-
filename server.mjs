// Infinity Gym OS production server.
// - Serves the built Next.js app on HOST:PORT (HTTP, or HTTPS when cert/key are configured).
// - Refuses any client outside ALLOWED_NETWORKS (private LAN ranges by default),
//   so an accidental router port-forward does not expose customer data.
// - Passes the real socket address to the app for rate limiting (client headers are ignored).
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import next from 'next';

const root = path.dirname(fileURLToPath(import.meta.url));
process.chdir(root);

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  }
}
loadEnv(path.join(root, '.env'));
process.env.NODE_ENV = 'production';
process.env.NEXT_TELEMETRY_DISABLED = '1';

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 3000);
const CERT = process.env.HTTPS_CERT_FILE;
const KEY = process.env.HTTPS_KEY_FILE;
const useHttps = !!(CERT && KEY);
if (useHttps) process.env.GYM_OS_HTTPS = 'true';

// ---- CIDR allowlist
function ipv4ToInt(ip) { return ip.split('.').reduce((a, o) => (a << 8) + Number(o), 0) >>> 0; }
function expandV6(ip) {
  const [head, tail] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail !== undefined && tail ? tail.split(':') : [];
  const fill = tail !== undefined ? Array(8 - h.length - t.length).fill('0') : [];
  return [...h, ...fill, ...t].map((x) => parseInt(x || '0', 16));
}
const rules = (process.env.ALLOWED_NETWORKS || '127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,::1/128,fe80::/10')
  .split(',').map((s) => s.trim()).filter(Boolean).map((cidr) => {
    const [addr, bitsRaw] = cidr.split('/');
    const v6 = addr.includes(':');
    const bits = Number(bitsRaw ?? (v6 ? 128 : 32));
    return { v6, addr, bits };
  });
function allowed(remote) {
  if (!remote) return false;
  let ip = remote.replace(/^::ffff:/, '');
  if (net.isIPv4(ip)) {
    const n = ipv4ToInt(ip);
    return rules.some((r) => !r.v6 && (r.bits === 0 || (n >>> (32 - r.bits)) === (ipv4ToInt(r.addr) >>> (32 - r.bits))));
  }
  if (net.isIPv6(ip)) {
    ip = ip.split('%')[0];
    const a = expandV6(ip);
    return rules.some((r) => {
      if (!r.v6) return false;
      const b = expandV6(r.addr);
      let bits = r.bits;
      for (let i = 0; i < 8 && bits > 0; i++, bits -= 16) {
        const mask = bits >= 16 ? 0xffff : (0xffff << (16 - bits)) & 0xffff;
        if ((a[i] & mask) !== (b[i] & mask)) return false;
      }
      return true;
    });
  }
  return false;
}

const app = next({ dev: false, dir: root, hostname: HOST === '0.0.0.0' ? 'localhost' : HOST, port: PORT });
const handle = app.getRequestHandler();

try {
  await app.prepare();
} catch (e) {
  console.error('\n[Gym OS] ERROR: the application has not been built. Run setup.bat (or "npm run build") first.\n', e?.message ?? e);
  process.exit(1);
}

const onRequest = (req, res) => {
  const remote = req.socket.remoteAddress;
  if (!allowed(remote)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Access denied: this application is only available on the gym\'s local network.');
    return;
  }
  delete req.headers['x-gymos-client-ip'];
  req.headers['x-gymos-client-ip'] = (remote || '').replace(/^::ffff:/, '');
  handle(req, res);
};

const server = useHttps
  ? https.createServer({ cert: fs.readFileSync(CERT), key: fs.readFileSync(KEY) }, onRequest)
  : http.createServer(onRequest);

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`\n[Gym OS] ERROR: port ${PORT} is already in use. Is Gym OS already running? Close it or change PORT in .env.\n`);
  else console.error('\n[Gym OS] ERROR:', e.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const proto = useHttps ? 'https' : 'http';
  console.log(`\n[Gym OS] Running at ${proto}://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log('[Gym OS] Kiosk:  /kiosk     Admin: /admin');
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) for (const n of list ?? []) {
    if (n.family === 'IPv4' && !n.internal) console.log(`[Gym OS] On the tablet open: ${proto}://${n.address}:${PORT}/kiosk`);
  }
  console.log('[Gym OS] Keep this window open (or use the Windows auto-start task). Press Ctrl+C to stop.\n');
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000); });
