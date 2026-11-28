---
name: gourd-hosting-caddy
description: "Use when deploying, rolling back, checking health or logs, or setting up staging or production on the self-hosted Docker Compose + Caddy target."
---

# Hosting: self-hosted with Caddy

Read `.gourd/guides/hosting-caddy.md` and the contract in `.gourd/providers/hosting/caddy/provider.yaml`.

- **Setting up an environment:** ask the user for the server hostname, SSH user and the domains to use. Write `engineering/infra/<env>/compose.yaml` and `Caddyfile`, and a deploy job in `.github/workflows/` that runs on merge to `main` (staging) or on a release tag (production).
- **Deploying, rolling back, reading logs:** these touch a live server. Show the user the exact commands and run them only with their go-ahead.
- **Secrets** go in the server's `.env` and in CI secrets. Never write a real secret into the repo, a log or a message.
- After any infrastructure change, update `docs/wiki/environments.md` and record significant choices with gourd-adr.
