---
title: iOS app (native)
last_verified: 2026-11-28
status: draft
---

# iOS app: Swift and SwiftUI

## Tooling

- The current stable Xcode and Swift, with Swift 6 language mode and strict concurrency checking on.
- **The Xcode project is generated** from `project.yml` with XcodeGen, and `*.xcodeproj` is not committed. Project files are hard to merge and hard for agents to edit; a YAML spec is neither.
- Dependencies through Swift Package Manager only.
- SwiftLint and swift-format, run in CI.

## Structure

```
project.yml             XcodeGen spec: targets, schemes, configs
App/                    app entry, root navigation, DI wiring
Packages/<Feature>/     local Swift packages per feature, with their tests
Packages/Core/          networking, persistence, design system, analytics
Config/                 Local.xcconfig, Staging.xcconfig, Production.xcconfig
```

Local packages keep build times down and boundaries honest: a feature can only see what its package depends on.

## Practices

- **UI:** SwiftUI with `NavigationStack` and value-based navigation. Views stay small; logic lives in `@Observable` models.
- **Concurrency:** async/await everywhere. UI models are `@MainActor`; shared mutable state lives in actors; types crossing tasks are `Sendable`. No completion-handler APIs in new code.
- **Networking:** `URLSession` with async APIs and `Codable`, behind a protocol so tests use a fake.
- **Persistence:** SwiftData for simple models, GRDB when you need SQL control.
- **DI:** constructor injection, with protocol-typed dependencies. Avoid singletons outside the composition root.
- **Environments:** three build configurations and schemes (`Local`, `Staging`, `Production`), each with an xcconfig that sets `PRODUCT_BUNDLE_IDENTIFIER` (suffix `.local`, `.staging`) and `API_URL`, read from `Info.plist` at startup. All three install side by side.
- **Accessibility:** Dynamic Type, VoiceOver labels, sufficient contrast. `.accessibilityIdentifier("screen-element")` on anything a flow touches.
- **Secrets:** none in the repo or the binary. Use the Keychain for user tokens.

## Testing

- Swift Testing (`@Test`, `#expect`) for unit tests, in each package's `Tests/` folder; `swift test` runs a package's tests on its own.
- XCUITest only where Maestro can't reach.
- End-to-end: Maestro flows in `engineering/e2e/maestro/`, on a simulator booted headless with `xcrun simctl boot`. This needs macOS.

## Commands

`gourd verify` runs `xcodegen generate` then `xcodebuild` for the `Local` scheme. Set `IOS_SIMULATOR` to the simulator name if the default isn't installed (`xcrun simctl list devices available`).
