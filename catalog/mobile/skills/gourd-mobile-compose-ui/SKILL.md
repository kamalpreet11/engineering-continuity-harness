---
name: gourd-mobile-compose-ui
description: "Use whenever you write or change a Compose screen or composable in the Android or KMP app: layout, state hoisting, previews, lists, side-effect APIs (LaunchedEffect, remember), performance and recomposition, accessibility, insets and adaptive layouts. Reusable visual building blocks belong to gourd-mobile-design-system instead; screen logic belongs to gourd-mobile-orbit-mvi."
---

# Compose UI

## Route, screen, content

Each destination has three layers, which is what makes screens previewable and testable:

| Layer | Knows about | Example |
| --- | --- | --- |
| **Route** (`ProfileRoute`) | The ViewModel and navigation callbacks. Collects state and side effects (gourd-mobile-orbit-mvi). | `internal fun ProfileRoute(viewModel, onOpenEdit, onShowMessage)` |
| **Screen** (`ProfileScreen`) | Only `state` and event lambdas. No ViewModel, no DI, no navigation. | `internal fun ProfileScreen(state, onEditClick, onRetryClick, modifier = Modifier)` |
| **Content pieces** | Parts of the screen, private to the file or feature. | `private fun ProfileHeader(name, avatarUrl)` |

Screens are built from design-system components (gourd-mobile-design-system). If you need a component that doesn't exist and it's reusable, add it there; if it's specific to one screen, keep it private in the feature.

## Rules

- **State down, events up.** Composables take values and lambdas. No `remember { mutableStateOf() }` for anything the ViewModel owns; local UI-only state (a dropdown's expanded flag, scroll position) is fine.
- **`modifier: Modifier = Modifier`** is the first optional parameter of every public or internal composable, and is applied to the outermost element only.
- **No business logic in composables**: no formatting rules, no validation, no repository calls. The ViewModel puts display-ready values in state.
- **Strings and assets from resources** (`stringResource`, Compose Multiplatform `Res.string.*`). No hard-coded user-facing text.
- **Previews** for every screen: one per meaningful state (loading, content, empty, error), light and dark, built with fake state values. Use the project's multipreview annotation from `:core:designsystem`.
- **Test tags** on every element a UI test or Maestro flow touches: `Modifier.testTag("profile-edit-button")`, named `screen-element`.

## Messages (snackbars)

One `MessageHost` in `:core:designsystem` (`fun show(message: UiText)`, `val messages: Flow<UiText>`) is provided as a singleton by DI. The app's root scaffold collects `messages` into its `SnackbarHostState`; routes receive `onShowMessage = messageHost::show`. Screens never create their own snackbar hosts.

## Side-effect APIs

- `LaunchedEffect(key)` for work tied to the composition, keyed on what should restart it. Not for loading data; that's the ViewModel's onCreate.
- `rememberUpdatedState` for callbacks captured by long-lived effects.
- `DisposableEffect` for listeners that need cleanup.
- `derivedStateOf` when a value changes less often than its inputs (show "scroll to top" when the first visible index > 0).

## Performance

- State classes are `@Immutable` data classes with `ImmutableList` / `ImmutableMap`; Compose can then skip unchanged children. Strong skipping (on by default with current Kotlin) helps, but stable types are still the reliable path.
- Lazy lists: always pass `key = { it.id }`, and `contentType` when item types differ.
- Read fast-changing state (scroll offset, animation values) as late as possible: in a lambda (`Modifier.offset { }`, `graphicsLayer { }`), not in composition.
- Don't create objects in composition without `remember`. Don't sort or filter lists in composition; the ViewModel does it.
- Check recompositions with Layout Inspector (Android) before optimising further.

## Accessibility

- Every icon-only button has a `contentDescription`; decorative images pass `null`.
- Touch targets at least 48 dp; design-system components enforce it.
- Merge related text with `Modifier.semantics(mergeDescendants = true)`; give custom controls a `Role`.
- Support font scale up to 2.0 without clipping; test with the 1.5 preview.
- Never use colour alone to carry meaning.

## Layout

- Draw edge-to-edge and handle insets with `Modifier.windowInsetsPadding` / `Scaffold` content padding. (The official Android `edge-to-edge` skill covers migration of older screens.)
- Adapt to width with window size classes: compact phones, medium/expanded for foldables and tablets. List-detail screens use Navigation 3 scenes (gourd-mobile-navigation).
