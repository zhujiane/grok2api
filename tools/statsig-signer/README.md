# grok2api Statsig signer

Current Grok pages may omit `grok-site-verification` and send requests without
`x-statsig-id`. The gateway detects this and skips signing for five minutes
before checking again. This service remains available for legacy pages that
still publish the verification seed. Network and signer errors remain errors.

Local replacement for `https://grok.wodf.de/sign`. grok2api already fetches
`grok-site-verification` itself; this service only returns `x-statsig-id`.

Playwright keeps a grok.com tab alive (through WARP + FlareSolverr) and harvests
the live Statsig fingerprint. Signing itself is local and must stay under the
gateway's 12s signer timeout.

## Compose

```bash
docker compose up -d --build statsig-signer
```

Then in the grok2api admin UI: **Settings → Grok Web**

- x-statsig source: `URL`
- Signer URL: `http://statsig-signer:8788/sign`

Host mapping is `127.0.0.1:8788` so the SSO API is not public.

## SSO

```bash
curl -sS http://127.0.0.1:8788/v1/sso \
  -X PUT -H 'Content-Type: application/json' \
  -d '{"sso":"YOUR_SSO_TOKEN"}'
```

A full cookie header also works:

```bash
curl -sS http://127.0.0.1:8788/v1/sso \
  -X PUT -H 'Content-Type: application/json' \
  -d '{"cookies":"sso=...; sso-rw=...; cf_clearance=..."}'
```

If `STATSIG_SIGNER_TOKEN` is set, send `Authorization: Bearer <token>` on
`/v1/sso` and `/v1/refresh`. `/sign` stays unauthenticated for grok2api.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/sign` | grok2api contract: `{method,path,environment.metaContent}` → `{x-statsig-id}` |
| `PUT`/`POST` | `/v1/sso` | Create or replace login cookies |
| `GET` | `/v1/sso` | Redacted SSO status |
| `DELETE` | `/v1/sso` | Clear stored SSO |
| `POST` | `/v1/refresh` | Reload grok.com and recapture HEX |
| `GET` | `/v1/status` | Browser / HEX / proxy health |
| `GET` | `/healthz` | Liveness |
| GET | `/operationalz` | Docker health. Requires HEX or a loaded Grok homepage without the verification meta tag. |
| `GET` | `/readyz` | Ready once HEX has been captured |

## Environment

| Variable | Default | Meaning |
| --- | --- | --- |
| `LISTEN` | `0.0.0.0:8788` | Bind address |
| `GROK_BASE_URL` | `https://grok.com` | Page used to harvest HEX |
| `PROXY_URL` | `socks5://warp:1080` | Playwright + FlareSolverr egress; `direct` disables the proxy |
| `FLARESOLVERR_URL` | `http://flaresolverr:8191` | Cloudflare clearance |
| `STATSIG_SIGNER_TOKEN` | empty | Bearer token for SSO/refresh |
| `DATA_DIR` | `/data` | Persisted SSO JSON |
| `REFRESH_INTERVAL` | `10m` | Periodic page reload |
| `HEADLESS` | `true` | Playwright headless mode |

## Troubleshooting

If Grok reports that the service is unavailable in your region, use an egress
that Grok supports. For a host with working direct access, set
`STATSIG_PROXY_URL=direct` in the Compose `.env` file and recreate the service:

```bash
docker compose up -d --build statsig-signer
curl -f http://127.0.0.1:8788/readyz
```

Docker health checks use `/readyz`, so a running process without a captured HEX
is unhealthy. Failed refreshes retain the last captured HEX; `/v1/status`
reports the refresh error and the last successful refresh time.
