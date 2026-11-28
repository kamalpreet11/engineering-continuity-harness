---
name: gourd-release
description: "Use when shipping: tagging a release, promoting staging to production, writing release notes, running the mobile release train, or patching a shipped version."
---

# Release

Trunk-based: releases are tags on `main`. A release branch exists only for a hotfix. (This process is a proposal in Bittergourd v0; confirm with the user before the first release.)

## Web and backend

1. Every merge to `main` deploys to staging and runs the end-to-end suites there.
2. To release, tag the commit that passed staging: `git tag <surface>/vX.Y.Z` (`web/v1.2.0`, `backend/v2.3.0`) and push the tag. The tag promotes the same build to production; production never gets a fresh build.
3. Version with SemVer: breaking API change → major, feature → minor, fix → patch.

## Mobile

- A release train every two weeks or so: tag `mobile/vX.Y.Z`, staging builds go to TestFlight and the Play internal track, production uses a staged rollout.
- Keep APIs backward compatible; old app versions stay installed for months.

## Release notes

Generate from Conventional Commits since the last tag for that surface (`git log <last-tag>..HEAD -- engineering/src/<module>`), grouped by feat, fix and breaking changes. Write them for users, using `.gourd/guides/writing.md`, and run the **humanizer** skill over them before publishing.

## Hotfix

Only when a shipped version needs a patch and `main` has moved on: `git switch -c release/X.Y <surface>/vX.Y.Z`, fix with a test, tag `vX.Y.(Z+1)`, then bring the fix to `main` through a normal PR.

Feature flags separate deploying from releasing: ship dark, turn on when ready.
