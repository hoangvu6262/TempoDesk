# TempoDesk Web

Requires Node.js 22.12 or newer. The repository `.nvmrc` selects Node 22.22.0; run `nvm use` from anywhere inside the repository before installing dependencies or starting Vite. The app uses React, strict TypeScript, Vite and React Router in declarative mode.

```sh
nvm use
npm ci
cp .env.example .env.local
npm run dev
npm run lint
npm run build
npm run format:check
```

Run commands from `client/web`. Vite serves http://localhost:3000. The landing page checks `/health/ready`; start the API at http://localhost:5023 or use Docker Compose from the repository root.

## Configuration

`VITE_API_BASE_URL` defaults to `/`. `VITE_SIGNALR_BASE_URL` defaults to `/hubs`. Both accept HTTP(S) URLs or safe root-relative paths. Configuration is validated before rendering the landing page. Values in `VITE_*` are public build-time configuration.

For host development, the server-only `API_PROXY_TARGET` defaults to `http://localhost:5023`. Vite forwards `/api`, `/health` and `/hubs` with their paths intact.

The Dockerfile builds from the repository root and serves static files using non-root nginx on port 8080. Nginx forwards `/api/`, `/health/` and `/hubs` to `http://api:8080` with their paths intact. Client URLs are compiled into the image and changing them requires rebuilding. Nginx returns the application shell for client routes, including the not-found page.

## Sprint 3 browser tests

Run from the repository root. The stack uses a separate Compose project,
PostgreSQL volume and Mailpit instance on dedicated local ports.

```sh
npm --prefix client/web ci
npm --prefix client/web exec -- playwright install chromium
docker compose --env-file client/web/e2e/compose.env -p tempodesk-e2e up --build -d --wait web
npm --prefix client/web run test:e2e
docker compose --env-file client/web/e2e/compose.env -p tempodesk-e2e down --volumes
```

## Boundaries and checks

`src/app` owns shell infrastructure, `src/config` validates public environment values and `src/lib/api-client.ts` is the only HTTP boundary. Create business modules under `src/features` when their implementation starts. Feature code must use the API client; ESLint rejects direct `fetch` calls. The request-header callback reserves future token injection without implementing authentication.

API requests support JSON, empty responses, caller abort and a 10-second default timeout. `ApiError` preserves status, safe Problem Details detail, trace ID and validation fields, with a `kind` discriminator for HTTP, network, cancellation, timeout and malformed JSON failures. Treat API response types as untrusted: the readiness query validates its response before displaying health. No automatic retries are performed.

Accessibility includes semantic landmarks, a skip link, keyboard focus and a live health status.

Toolchain references: [Vite requirements](https://vite.dev/guide/) and [React Router declarative routing](https://reactrouter.com/start/declarative/routing).
