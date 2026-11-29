---
name: gourd-mobile-quality
description: "Use for release readiness and code health in the Android or KMP app: static analysis (detekt, ktlint, Android Lint, Compose rules), performance (startup, baseline profiles, R8, jank, memory leaks), security (secrets, secure storage, network security, exported components, permissions), accessibility audits, crash and error reporting, and app size. Use it before a release, when CI flags a lint issue, or when something is slow."
---

# Quality

These checks keep the app shippable. The fast ones run in `unitTests` or on every PR; the slow ones run before a release.

## Static analysis (every PR)

- **detekt** with the project's config, plus the Compose rules plugin (`io.nlopez.compose.rules:detekt`), which catches modifier misuse, unstable parameters and state-hoisting mistakes.
- **ktlint** (or Spotless with ktlint) for formatting; formatting is never discussed in review.
- **Android Lint** with `warningsAsErrors` for the checks that matter (missing translations, accessibility, security) and a committed baseline for legacy issues.
- Wire them into the convention plugins so every module gets the same config, and into `unitTests` or CI so `gourd verify` and PRs catch them.

## Performance (before release, and when something feels slow)

- **Startup**: no heavy work in `Application.onCreate`; initialise lazily. Measure cold start with Macrobenchmark.
- **Baseline profiles** for the app's critical journeys (startup, main list scroll), generated with the Baseline Profile Gradle plugin.
- **R8** full mode on release builds with `isMinifyEnabled` and `isShrinkResources`. Keep rules live next to the code that needs them. The official Android `r8-analyzer` skill audits keep rules.
- **Compose**: stable state types, `key`s in lazy lists, deferred reads (gourd-mobile-compose-ui). Check with Layout Inspector recomposition counts.
- **Memory**: LeakCanary in debug builds only.
- **iOS (KMP)**: profile with Instruments; watch Kotlin/Native memory on large lists and image-heavy screens.

## Security

- No secrets in the repo or the binary (API keys that grant access, signing keys). Use the CI secret store and per-environment config.
- Tokens in secure storage: Android Keystore-backed encryption (Tink or Keystore directly), iOS Keychain. Never plain DataStore or SharedPreferences.
- Network: HTTPS only. On Android, `network_security_config` with `cleartextTrafficPermitted="false"`; allow cleartext only for the local debug environment if it needs it.
- Exported components: every `<activity>`, `<service>`, `<receiver>` with an intent filter declares `android:exported` deliberately; validate incoming intents and deep-link parameters.
- `PendingIntent`s use `FLAG_IMMUTABLE` unless they must be mutable.
- Ask for permissions in context, the least you need; handle denial.
- Release builds aren't debuggable and don't log personal data.

## Accessibility audit

TalkBack and VoiceOver pass over each new screen, font scale 2.0, dark mode, and the Accessibility Scanner on Android. Fix issues in design-system components first; one fix there fixes every screen.

## Crashes and errors

Crash and error reporting go through the analytics contract (`.gourd/guides/analytics.md`, kind `crashes`), so the destination stays the user's choice. Non-fatal errors that reach `DataError.Unknown` are reported with context, never with personal data.

## Before every release

- [ ] `gourd verify` green; detekt, ktlint and Lint clean.
- [ ] Baseline profile regenerated if critical journeys changed.
- [ ] Release build tested on a low-end device: cold start, main scroll, no ANRs.
- [ ] Accessibility pass on new screens.
- [ ] No new permissions without a product decision; Play data safety / App Store privacy labels updated.
- [ ] Maestro smoke flows green against staging (gourd-e2e).
