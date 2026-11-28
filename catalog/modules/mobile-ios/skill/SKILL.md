---
name: gourd-mobile-ios
description: "Use when working in a mobile module of kind mobile-ios, including creating the iOS app when its folder has only a README."
---

# Mobile module: native iOS

Read `.gourd/guides/mobile-ios.md` before writing code here. iOS builds need macOS with Xcode.

## Creating the module (first task only)

In the module folder (path and `app_id` in `.gourd/manifest.yaml`):

1. Check `xcodegen --version`; if it's missing, ask the user to install it (`brew install xcodegen`).
2. Write `project.yml`: one app target with bundle ID from `app_id`, three configurations and schemes (`Local`, `Staging`, `Production`) backed by `Config/*.xcconfig`, a unit test target, Swift 6 mode.
3. Create `App/` with the app entry and a root view, and `Packages/Core` with one tested type.
4. Add `*.xcodeproj` to `.gitignore` in this folder.
5. Check the build and test commands in `.gourd/modules/mobile-ios/module.yaml` pass.
6. Add a first Maestro smoke flow (gourd-e2e).
7. Run `.gourd/bin/gourd verify`, then update `docs/architecture/overview.md` and `docs/wiki/getting-started.md`.

## Every task

Follow gourd-task. Edit `project.yml`, never the generated project; logic in `@Observable` models; accessibility identifiers on anything a flow touches.
