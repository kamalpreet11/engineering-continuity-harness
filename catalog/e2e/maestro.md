---
title: Maestro
last_verified: 2026-11-28
status: draft
---

# Maestro (mobile end-to-end)

Flows in `engineering/e2e/maestro/` drive Android and iOS builds the same way.

## Setting up the suite (first UI task only)

1. Install the Maestro CLI if `maestro --version` fails (ask the user; it's a machine-level tool).
2. Create `engineering/e2e/maestro/config.yaml` with `flows: ["flows/**"]`. Once it exists, `gourd verify` runs the suite.
3. Put flows in `flows/<feature>/<goal>.yaml`.

## Writing flows

```yaml
appId: ${APP_ID}
tags:
  - smoke
env:
  API_URL: ${API_URL}
---
- launchApp:
    clearState: true
- tapOn:
    id: "list-create-button"
- inputText: "Groceries"
- assertVisible:
    id: "list-title"
```

- Select by `id` (Compose `testTag` with `testTagsAsResourceId`, SwiftUI `accessibilityIdentifier`), not by text.
- Tag every flow `smoke` or `regression`.
- Pass the target with `-e API_URL=...` and `-e APP_ID=...`; the same flow runs against local and staging builds.
- Each flow starts from `clearState: true` and creates its own data.

## Headless emulator (Android)

- Create a project AVD named `gourd_<slug>` with the system image matching the host: `arm64-v8a` on Apple Silicon, `x86_64` on Intel and CI. Acceleration (Hypervisor.framework on macOS, KVM on Linux) is automatic when available; `emulator -accel-check` confirms it, and `gourd doctor` runs it.
- Boot headless: `emulator -avd gourd_<slug> -no-window -no-audio -no-boot-anim -gpu swiftshader_indirect`. Try `-gpu host` for speed and keep it if it's stable.
- Wait for `adb shell getprop sys.boot_completed` to print `1`, install the `local` debug build, run Maestro, then `adb emu kill`.
- CI runs emulators on Ubuntu x86_64 runners with KVM enabled.

## iOS simulator

`xcrun simctl boot "<device>"` starts a simulator without opening Simulator.app. macOS only.
