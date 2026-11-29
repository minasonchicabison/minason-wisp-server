import WebSocket from 'ws';

const endpoint = process.argv[2];
if (!endpoint) {
  console.error('Usage: npm run verify -- wss://YOUR-HOST/wisp/YOUR_TOKEN/');
  process.exit(2);
}
if (!/^wss:\/\//i.test(endpoint)) {
  console.error('Use the secure WebSocket URL (wss://) shown by your hosting provider.');
  process.exit(2);
}

const ws = new WebSocket(endpoint, { handshakeTimeout: 10000 });
const timeout = setTimeout(() => {
  console.error('Timed out waiting for the Wisp v1 initial frame.');
  ws.terminate();
  process.exit(1);
}, 12000);

autoClose();
function autoClose() {
  ws.once('open', () => console.log('WebSocket upgrade completed; checking Wisp handshake...'));
  ws.once('message', (data, isBinary) => {
    clearTimeout(timeout);
    const frame = Buffer.from(data);
    const ok = isBinary && frame.length >= 5 && frame[0] === 0x03 && frame.readUInt32LE(1) === 0;
    if (ok) {
      console.log('PASS: received Wisp v1 initial CONTINUE frame (type 0x03, stream 0).');
      ws.close();
      process.exit(0);
    }
    console.error('FAIL: received a WebSocket message, but it was not the expected Wisp v1 initial frame.');
    ws.terminate();
    process.exit(1);
  });
  ws.once('unexpected-response', (_req, res) => {
    clearTimeout(timeout);
    console.error(`HTTP upgrade rejected: ${res.statusCode} ${res.statusMessage}`);
    res.resume();
    process.exit(1);
  });
  ws.once('error', (error) => {
    clearTimeout(timeout);
    console.error('Connection failed:', error.message);
    process.exit(1);
  });
  ws.once('close', (code, reason) => {
    if (code !== 1000) {
      clearTimeout(timeout);
      console.error(`Socket closed before verification: ${code} ${reason.toString()}`);
    }
  });
}
