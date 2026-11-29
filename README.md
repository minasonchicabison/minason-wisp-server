# Minason Wisp server — Enzonic Node.js Hosting

This version is packaged for Enzonic's **Node.js Hosting / node.js generic** service. It is not the Docker/VPS version.

## 1. Create the Enzonic server

1. Open https://www.enzonic.com/nodejs and choose **Deploy free**.
2. In the Enzonic panel, create a **Node.js** server. If asked for a runtime/template, choose **node.js generic**.
3. Choose the Free plan (availability may vary) and a region. Do not choose the separate serverless **Enzonic Deploy** product.
4. Once the server exists, open its **Files** or web file manager.

Enzonic's Node.js hosting instructions say the application should listen on the assigned `SERVER_PORT`, bind to `0.0.0.0`, and can be uploaded through its file manager/SFTP or connected to a Git repository.

## 2. Upload the project

1. Extract this ZIP on your computer.
2. Upload the **contents** of the `minason-wisp-enzonic` folder to the server's application/root folder. `package.json`, `server.mjs`, and `verify.mjs` should be directly in that folder, not nested inside another folder.
3. In the server's startup settings, set the start command to:

   ```sh
   npm start
   ```

4. If the panel has an install/dependency command, use:

   ```sh
   npm install
   ```

   The package manager must install the dependencies from `package.json`.

## 3. Set the private token

In the server's **Environment Variables** settings, add:

- Name: `WISP_TOKEN`
- Value: a randomly generated string of at least 32 characters (letters, numbers, `_` and `-` only)

On Windows PowerShell, you can generate one with:

```powershell
([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
```

Copy the generated value into the `WISP_TOKEN` environment variable. Do not publish it in a public repository or share it. The token is part of the Wisp URL and anyone who has it can use the service.

Enzonic supplies `SERVER_PORT`; the application reads it automatically. Do not hard-code your own port.

## 4. Start and get the URL

1. Save the settings and start/restart the server.
2. Check the console logs. It should say `Minason Wisp server listening...`.
3. Open the server's public subdomain over HTTPS and add `/health`. It should return `ok`.
4. The Wisp endpoint path is `/wisp/<your-token>/`.

Use the secure WebSocket form if Enzonic gives your server an HTTPS-enabled public hostname:

```text
wss://YOUR-ENZONIC-HOST/wisp/YOUR_TOKEN/
```

Replace the hostname and token with the values from your Enzonic panel. Do not use the `http://` health-check URL as the Wisp endpoint.

## 5. Verify the actual Wisp handshake

A successful HTTP 101 response by itself is not enough. After dependencies are installed, run this from a Node.js command line on your own computer (or the host console, if it supports commands):

```sh
npm run verify -- wss://YOUR-ENZONIC-HOST/wisp/YOUR_TOKEN/
```

It should print `PASS` after receiving the Wisp v1 initial frame. Then enter the WSS URL into Minason's Wisp setting.

## Notes

- The server is configured for Wisp v1, matching Minason's legacy `_t77` transport.
- It requires the private token and only allows outbound destination ports 80 and 443. Private/loopback IP destinations and direct-IP destinations are disabled.
- The application uses the port assigned by Enzonic and binds to `0.0.0.0`.
- Enzonic's free Node.js service is advertised as always-on, with 512 MB RAM, 50% CPU and 10 GB storage, subject to availability. Confirm that the public hostname supports secure WebSocket (`wss://`) upgrades before relying on it.
- Use this only on networks and for destinations where you have permission. Do not use it to bypass school, workplace, or other network rules.
