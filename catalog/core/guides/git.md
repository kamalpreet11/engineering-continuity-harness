---
title: Git
last_verified: 2026-11-28
status: verified
---

# Git

## Branches

- `main` is always releasable. Nobody commits on it; the pre-commit hook blocks it.
- One branch per task: `<type>/<slug>`, for example `feat/shared-lists` or `fix/login-timeout`. Its plan is `docs/plans/<slug>.md`.
- `release/X.Y` branches exist only for hotfixes to a shipped version (gourd-release).

## Commits

Conventional Commits, checked by the commit-msg hook:

```
<type>(<optional scope>): <summary in the imperative, 72 characters max>

<optional body: what and why, wrapped at 72>
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. A breaking change adds `!` after the type and a `BREAKING CHANGE:` line in the body.

The person commits. A coding agent prepares the change, runs `gourd verify`, and suggests the message.

## Landing

Branch → PR → checks green (CI when the project has the GitHub workflow, otherwise a full local `gourd verify`) → **Rebase and merge**. History on `main` stays linear. Direct pushes to `main` are blocked by the pre-push hook and by branch protection.

## Hooks

Installed with `core.hooksPath=.gourd/hooks` (run `.gourd/bin/gourd sync` in each fresh clone):

| Hook | Checks |
| --- | --- |
| pre-commit | Not on `main` |
| commit-msg | Conventional Commits |
| pre-push | Not pushing to `main`; `gourd verify --fast` passes |
