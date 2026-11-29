import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { server as wisp, logging } from '@mercuryworkshop/wisp-js/server';

const port = Number(process.env.SERVER_PORT || process.env.PORT || 3000);
const token = process.env.WISP_TOKEN || '';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('SERVER_PORT/PORT must be a valid TCP port.');
}
if (!/^[A-Za-z0-9_-]{32,}$/.test(token)) {
  throw new Error('Set WISP_TOKEN in the Enzonic environment settings to a random value of at least 32 characters.');
}

// Minason's legacy transport expects Wisp v1.
wisp.options.wisp_version = 1;

// Basic safeguards for a private, authenticated relay.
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
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end('ok');
    return;
  }

  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.on('upgrade', (req, socket, head) => {
  const requestPath = (req.url || '').split('?', 1)[0];
  const supplied = Buffer.from(requestPath);
  const expected = Buffer.from(expectedPath);
  const valid = supplied.length === expected.length && timingSafeEqual(supplied, expected);

  if (!valid) {
    socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    return;
  }

  // Do not pass the bearer token to the Wisp library or its logs.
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
  console.log('Wisp route: /wisp/[configured token]/');
});

server.on('error', (error) => {
  console.error('HTTP server error:', error);
  process.exitCode = 1;
});
