---
status: superseded by 0008
date: 2026-11-28
---

# 0004. Layered skills for Kotlin mobile apps

## Context

Android-native and KMP projects need more than one stack guide. Agents have to follow a specific architecture: modular core / middleware / feature layers with `-api` and impl modules, Orbit MVI, Compose, a single Navigation 3 graph built from per-feature providers, Dagger (Android) or Koin (KMP), coroutines and Turbine. One long guide is too much to load for every task, and nothing enforced the module rules.

## Options

1. **One large skill per platform.** Simple, but every task loads everything, and Android and KMP repeat most of it.
2. **Layered skills shared by both platforms, with platform references.** An entry skill per module kind, topic skills, and workflow skills; each topic skill keeps Android and KMP specifics in `references/android.md` and `references/kmp.md`.

## Decision

Option 2. Level 1 is the module kind's skill (`gourd-mobile-android`, `gourd-mobile-kmp`), which summarises the architecture and routes. Level 2 is eleven topic skills (modules, build logic, Orbit MVI, testing, coroutines, Compose UI, design system, navigation, DI, data, quality). Level 3 is three workflows (new module, new screen, new component). Projects with a `mobile-android` or `mobile-kmp` module get all of them; others get none.

The module rules are enforced, not just described: every convention plugin registers a `unitTests` task, the app module applies modules-graph-assert with the layer rules, and `gourd verify` runs `./gradlew unitTests assertModuleGraph`.

The content was researched on 2026-11-28 against Orbit 12.0.1 (docs and source), Navigation 3 (Android 1.2, Compose Multiplatform 1.1), Koin 4.2, Dagger 2.59 and AGP 9.

## Consequences

- Agents load only the skills a task needs; Android and KMP share one set of topic skills.
- Evals (`test/skill-evals/mobile/`) compare runs with and without the skills: 33/33 assertions with them, 29/33 without, at about 17% more tokens.
- Library versions in the skills go stale; each skill dates its versions, and the stack guides carry `last_verified`.
