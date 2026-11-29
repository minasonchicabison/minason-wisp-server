# Minason Wisp server — Enzonic Deploy

This is a Node.js Wisp v1 relay for Minason Web. It is a persistent Node.js server, not a static website. The free Enzonic Deploy tier may sleep when idle, so it is suitable for testing but uninterrupted availability is not guaranteed.

## Enzonic Deploy

1. Import this GitHub repository using **Import from GitHub**. Do not use the static ZIP upload option.
2. Choose the **Node.js** framework, Node.js 22.x, root directory `./`, install command `npm install`, and no separate build command.
3. The package start script is `npm start` (runs `node server.mjs`). If Enzonic asks for a main file instead, use `server.mjs`.
4. Add the environment variable `WISP_TOKEN` with a random value of at least 32 characters. Keep it private and do not put it in GitHub or the browser app.
5. Optional: set `ALLOWED_ORIGINS` to a comma-separated list of exact HTTPS origins allowed to request browser sessions. By default this server allows:
   - `https://minason.online`
   - `https://www.minason.online`
   - `https://minason-web-v1.slimjimcommenter.workers.dev`
   - `https://minasonchicabison.github.io`
6. Deploy and check `https://YOUR-ENZONIC-HOST/health`. It should return `ok`.

Enzonic supplies the listening port through `PORT` or `SERVER_PORT`; the app binds to `0.0.0.0`.

## Connect Minason Web without publishing the permanent token

The public Minason Web v2 app has a **Settings → Connection → Use Minason Wisp** option. It calls:

```http
POST https://minason-wisp-server.enzonic.dev/session
```

The server checks the request Origin against `ALLOWED_ORIGINS`, applies a basic session-issue rate limit, and returns a random browser ticket valid for five minutes. The browser uses the temporary WebSocket path `/wisp-session/<ticket>/`. The ticket is bound to the same Origin, kept only in browser memory, and refreshed before expiry.

The permanent `WISP_TOKEN` stays in Enzonic's environment variables. The browser source contains only the public server hostname, not the permanent token. A temporary ticket may still be visible in DevTools while a WebSocket is connected; the browser must possess that short-lived ticket to establish the connection. This protects the long-lived server credential, but it does not make a public shared relay private—visitors using Minason Web can use the shared relay subject to the server's limits.

## Private/manual verification

For an owner-side manual test, the server also retains the direct private route:

```text
wss://YOUR-ENZONIC-HOST/wisp/YOUR_WISP_TOKEN/
```

Do not paste this direct URL into a public website. Run the existing verifier from a local checkout:

```sh
npm install
npm run verify -- wss://YOUR-ENZONIC-HOST/wisp/YOUR_WISP_TOKEN/
```

A passing result confirms the Wisp v1 initial CONTINUE frame. Minason Web's managed option uses the temporary `/session` ticket flow instead.

## Relay restrictions

- Wisp v1, compatible with Minason Web's STomp transport.
- Outbound TCP/UDP destination ports are limited to 80 and 443.
- Direct-IP, private-IP, and loopback destinations are disabled.
- Stream limits are 64 total and 8 per host.
- The server uses the Enzonic-assigned port and listens on `0.0.0.0`.
- Use the relay only for destinations and networks where you have permission. Do not use it to bypass school, workplace, or other network rules.
