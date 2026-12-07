---
status: accepted
date: 2026-11-28
---

# 0002. Zero-dependency Node for the wizard and the gourd CLI

## Context

The spec left the wizard's language open: Node + TypeScript with `@clack/prompts`, or a Go binary. ADR 0001 removes dependencies from generated projects, and the `gourd` CLI is copied into every project, so it must run with nothing installed.

## Decision

Both the wizard and `gourd` are plain Node ES modules (`.mjs`) using only the standard library, for Node 18 and later. Prompts are line-based (numbered choices), so they work the same in a terminal and with piped input. YAML is read and written by a small built-in subset parser.

## Consequences

- `npx create-bittergourd` downloads one small package and nothing else; `gourd` runs from `.gourd/bin/` in any clone.
- No build step and no type checker. Shared code lives in `catalog/core/bin/lib/` and is used by both the generator and the copied CLI.
- The prompts are plainer than `@clack/prompts`. A richer TTY renderer can be added later without changing the question flow.
- The YAML subset has limits (no anchors, no multi-line strings); Bittergourd's own files stay inside them.
- Narrowed by ADR 0007: setup, upgrade and `gourd sync` call the pinned skills CLI (`npx skills@1.10.1`) to install skills from other repos. The package itself still has no dependencies.
