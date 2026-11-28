---
title: Hosting (self-hosted, Caddy)
last_verified: 2026-11-28
status: draft
---

# Hosting: Docker Compose behind Caddy

Each environment is a set of Docker Compose services on a Linux server, with Caddy in front handling routing and TLS. Staging and production can share a server under different hostnames, or use separate servers; the user decides.

## Layout on the server

```
/srv/<slug>/<env>/
  compose.yaml        services for this environment, images pinned by tag
  .env                secrets, chmod 600, owned by the deploy user
  releases.log        one line per deploy: date, git SHA, image tags
/etc/caddy/Caddyfile  one site block per hostname
```

## Caddy

```
api.staging.example.com {
    reverse_proxy localhost:3001
    encode zstd gzip
    header -Server
}
```

- Caddy gets and renews certificates automatically; open ports 80 and 443 only.
- One site block per environment and service. Keep the Caddyfile in `engineering/infra/<env>/Caddyfile` and copy it on deploy.
- Static web builds can be served by Caddy directly with `file_server` and `try_files {path} /index.html` for SPA routing.

## The contract

| Operation | How |
| --- | --- |
| `deploy <env>` | CI builds images tagged with the git SHA and pushes them to the registry. The deploy job copies `compose.yaml` and the Caddyfile over SSH, sets the tags, runs `docker compose pull && docker compose up -d`, reloads Caddy, then checks health. |
| `rollback <env>` | Deploy the previous line of `releases.log`. |
| `health <env>` | `curl -fsS https://<host>/healthz` for each service. A deploy that fails health rolls back. |
| `logs <env>` | `docker compose logs --since 1h <service>` over SSH. |
| `secrets` | `.env` on the server per environment; the SSH deploy key and registry token in CI secrets. |
| `local` | `engineering/infra/local/compose.yaml`, without Caddy. |

## Server basics

- A non-root deploy user in the `docker` group; SSH keys only, password login off.
- Firewall allowing 22, 80 and 443.
- Unattended security updates.
- Container logs rotated (`json-file` with `max-size`), and disk usage alerted on.
- Database backups as in `.gourd/guides/postgres.md`, copied off the server.

Promote builds; don't rebuild. Production runs the exact image tags that passed staging.
