# Server-first Infinite Games engine

The architectural starting point is a Node.js Express engine server installed through npm and started through its CLI. A game project supplies its own bootstrapped rules, generation skills, starter content and browser client. The server owns authoritative simulation, legal actions, saves, multiplayer sessions, generation, validation and publication. Browser code renders the game, collects input and runs bounded local prediction that reconciles to server snapshots. A browser's prediction never commits inventory or shared progression.

The client website may be served by the engine or by a separate static host. HTTP API, WebSocket sessions, hashed resources, generation and community requests all use the configured engine endpoint. The same configuration works for localhost, a reachable LAN host or an HTTPS cloud endpoint. No cloud service, accounts or public registry release is provisioned by this change.

## Install and run

From the workspace, install the engine dependency in a game and run:

```sh
npm start
```

The three new projects' start scripts invoke `infinite-games serve`. A verified project can also be started explicitly:

```sh
npx infinite-games serve --project ./infinite-automation --port 8793
```

Until a registry release is published, install from the local folder or the produced npm tarball:

```sh
npm install ./infinite-games-engine-0.2.0.tgz
npx infinite-games serve --project ./my-game --port 8793
```

`--data` sets the SQLite/job/resource directory. `--public` selects the compiled client directory. `--library` selects the community library. The default binding is loopback. Existing workspace library data stays in `engine/.community`; installed packages use the user's `.infinite-games/community` directory unless configured otherwise. The CLI never runs installation/build code supplied in a request: it loads the trusted local game project's rules entry point and preserves its bootstrap/E2E gate.

## Separate or remote clients

Open **Menu → Engine connection**, enter the server URL and optional server access key, and connect. A URL can also be selected with `?server=https://engine.example.com` or a runtime `window.INFINITE_ENGINE_CONFIG = {url, accessKey}` configuration. Access keys must never be put in query strings or compiled into a distributable client. The settings form keeps a entered key only in session storage, scoped to the selected endpoint. World/reconnect credentials are stored separately for each endpoint.

For a separate website, explicitly allow its exact origin on the server:

```sh
npx infinite-games serve --project ./my-game --host 0.0.0.0 \
  --token-file ./server-access-key.txt \
  --allow-origin https://client.example.com
```

The key file is host configuration, not a game asset. Its key must be at least 24 characters. `INFINITE_SERVER_TOKEN` is an alternative. `INFINITE_CLIENT_ORIGINS` accepts a comma-separated exact-origin list. Network binding without an access key fails. Place a remotely hosted engine behind an HTTPS reverse proxy and use WSS; an HTTPS client rejects an HTTP engine endpoint. When configuring `--trust-proxy`, name only the actual proxy IP/subnet; proxy trust is disabled by default.

Clients send the access key in the HTTP Authorization header and authenticated WebSocket hello payload, never in the WebSocket URL. A world-specific reconnect token remains required as well. Host-only generation/import/settings permissions remain authoritative. Model/harness credentials and private generation context remain server-side.

## Server boundaries

Express applies security headers, exact-origin checks, JSON-only bounded request parsing, API rate limits and access-key checks. WebSocket connections have origin checks, bounded payloads/connections, a five-second authentication deadline, message limits and heartbeats. Resource paths remain hash-restricted and static paths stay inside the client build. `/healthz` exposes readiness without credentials. These are implemented protections, not a claim of a completed security audit or managed multi-tenant cloud service.

Game bootstrap still requires its declared engine acceptance profile. Browser candidate verification runs on an isolated local server and never calls a model provider. Hosting therefore needs the browser verification dependency and Chrome when live candidate acceptance is enabled. The server and CLI shut down sessions and generation jobs cleanly on SIGINT/SIGTERM.
