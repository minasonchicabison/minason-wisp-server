import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { server as wisp, logging } from '@mercuryworkshop/wisp-js/server';

const port = Number(process.env.SERVER_PORT || process.env.PORT || 3000);
const token = process.env.WISP_TOKEN || '';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('SERVER_PORT/PORT must be a valid TCP port.');
}
if (!/^[A-Za-z0-9_-]{32,}$/.test(token)) {
  throw new Error('Set WISP_TOKEN in the Enzonic environment settings to a random value of at least 32 characters.');
}

// The permanent WISP_TOKEN remains on this server. The public browser app receives
// only short-lived, origin-bound session tickets from POST /session.
const DEFAULT_ORIGINS = [
  'https://minason.online',
  'https://www.minason.online',
  'https://minason-web-v1.slimjimcommenter.workers.dev',
  'https://minasonchicabison.github.io',
];
const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(','))
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
);
const SESSION_TTL_MS = 5 * 60 * 1000;
const SESSION_REFRESH_MS = 90 * 1000;
const sessionTickets = new Map();
const rateLimits = new Map();

function corsHeaders(origin) {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '600',
    'cache-control': 'no-store',
    vary: 'Origin',
  };
}

function sessionRateLimited(req) {
  const forwarded = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'];
  const address = String(forwarded || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  let bucket = rateLimits.get(address);
  if (!bucket || now - bucket.startedAt >= 60_000) {
    bucket = { startedAt: now, count: 0 };
    rateLimits.set(address, bucket);
  }
  if (bucket.count >= 20) return true;
  bucket.count++;
  return false;
}

// Minason's legacy transport expects Wisp v1.
wisp.options.wisp_version = 1;

// Basic safeguards for the shared relay.
wisp.options.port_whitelist = [80, 443];
wisp.options.allow_direct_ip = false;
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;
wisp.options.allow_tcp_streams = true;
wisp.options.allow_udp_streams = true;
wisp.options.stream_limit_total = 64;
wisp.options.stream_limit_per_host = 8;

logging.set_level(logging.WARN);

const expectedPath = `/wisp/${token}/`;
const server = http.createServer((req, res) => {
  const requestPath = (req.url || '').split('?', 1)[0];

  if (requestPath === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end('ok');
    return;
  }

  if (requestPath === '/session') {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (!allowedOrigins.has(origin)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      res.end('Origin not allowed');
      return;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders(origin));
      res.end();
      return;
    }
    if (req.method !== 'POST') {
      res.writeHead(405, { ...corsHeaders(origin), allow: 'POST, OPTIONS', 'content-type': 'text/plain; charset=utf-8' });
      res.end('Method not allowed');
      return;
    }
    if (sessionRateLimited(req)) {
      res.writeHead(429, { ...corsHeaders(origin), 'content-type': 'text/plain; charset=utf-8', 'retry-after': '60' });
      res.end('Too many session requests');
      return;
    }

    const now = Date.now();
    for (const [ticket, record] of sessionTickets) {
      if (record.expiresAt <= now) sessionTickets.delete(ticket);
    }

    const ticket = randomBytes(32).toString('base64url');
    const expiresAt = now + SESSION_TTL_MS;
    sessionTickets.set(ticket, { expiresAt, origin });

    res.writeHead(201, { ...corsHeaders(origin), 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      path: `/wisp-session/${ticket}/`,
      expiresIn: SESSION_TTL_MS / 1000,
      refreshAfter: (SESSION_TTL_MS - SESSION_REFRESH_MS) / 1000,
    }));
    return;
  }

  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  res.end('Not found');
});

server.on('upgrade', (req, socket, head) => {
  const requestPath = (req.url || '').split('?', 1)[0];
  const supplied = Buffer.from(requestPath);
  const expected = Buffer.from(expectedPath);
  const directValid = supplied.length === expected.length && timingSafeEqual(supplied, expected);

  const match = /^\/wisp-session\/([A-Za-z0-9_-]{40,})\/$/.exec(requestPath);
  const record = match ? sessionTickets.get(match[1]) : null;
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const sessionValid = !!record
    && record.expiresAt > Date.now()
    && record.origin === origin
    && allowedOrigins.has(origin);
  if (record && record.expiresAt <= Date.now()) sessionTickets.delete(match[1]);

  if (!directValid && !sessionValid) {
    socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    return;
  }

  // Never pass either the permanent token or the temporary ticket to Wisp logs.
  req.url = '/wisp/';
  try {
    wisp.routeRequest(req, socket, head);
  } catch (error) {
    console.error('Wisp upgrade failed:', error?.message || error);
    socket.destroy();
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Minason Wisp server listening on 0.0.0.0:${port}`);
  console.log('Health check: /health');
  console.log('Short-lived browser sessions: POST /session');
  console.log('Legacy private route: /wisp/[configured token]/');
});

server.on('error', (error) => {
  console.error('HTTP server error:', error);
  process.exitCode = 1;
});
