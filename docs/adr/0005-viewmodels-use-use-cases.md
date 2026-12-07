---
status: superseded by 0008
date: 2026-11-28
---

# 0005. ViewModels use use cases, never repositories

## Context

In the Kotlin mobile architecture (ADR 0004), ViewModels could inject repositories from middleware `-api` modules directly. Business rules then drift into ViewModels, get duplicated between screens, and are harder to test on their own. The rule "a ViewModel never deals with a repository; it always consumes a use case" applies to native Android and KMP alike.

## Options

1. **State the rule in the skills only.** Agents follow it most of the time and nothing catches the rest.
2. **A Gradle-side architecture test** (Konsist, detekt rule). Precise, but only works once the project's build exists and is set up.
3. **A source check in `gourd verify`.** Works from the first ViewModel, on both platforms, with no build.

## Decision

Options 1 and 3. The new `gourd-mobile-domain` skill defines use cases (one action, `operator fun invoke`, feature-local by default, interface in middleware `-api` when shared) and every mobile skill's examples use them. `gourd verify` runs an `architecture` check over Kotlin mobile modules: a class named `*ViewModel` outside test sources fails if its primary constructor takes, or its file imports, a `*Repository`, `*DataSource` or `*Dao`. `gourd architecture-check` runs it alone.

## Consequences

- The rule holds from the first commit, and the failure message names the file, line and fix.
- Pass-through use cases exist on purpose; they keep the rule simple.
- The check is name-based: a data-layer type that doesn't follow the naming convention isn't caught. Projects that want a precise check can add a Konsist test as well.
