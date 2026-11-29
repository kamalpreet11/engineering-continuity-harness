---
name: gourd-mobile-design-system
description: "Use for anything in :core:designsystem of the Android or KMP app: theme, colours, typography, spacing, shapes, branding, dark mode, and the atoms, molecules and compounds every screen is built from. Use it when a screen needs a button, text field, card, list item, dialog or any reusable visual element, when a value like a colour, dp or font size is about to be hard-coded, or when the brand changes."
---

# Design system

`:core:designsystem` holds everything visual that more than one screen uses: the theme (tokens and branding) and the components. Features build screens only from these components, so the app looks consistent, a rebrand touches one module, and accessibility is solved once.

Like every core module, it depends on no other internal module.

```
core/designsystem/src/.../designsystem/
  theme/       AppTheme, AppColors, AppTypography, AppSpacing, AppShapes, AppElevation, AppMotion, Brand
  tokens/      raw palette and scales (internal): the only place hex values and raw dp live
  atom/        smallest components: AppButton, AppText, AppIcon, AppTextField, AppCheckbox, AppAvatar, AppDivider
  molecule/    a few atoms with one job: SearchBar, ListItem, LabeledSwitch, EmptyState, ErrorBanner
  compound/    larger self-contained blocks: ProfileHeaderCard, ProductCard, FilterSheet, AppTopBar, ConfirmDialog
  preview/     multipreview annotations and preview helpers
  text/        UiText (string resource or raw text) with @Composable asString()
```

Name components with the project's prefix (`App` above; use the brand short name, for example `AcmeButton`) so they never clash with Material's.

## Tokens and theme

Two levels, so a rebrand changes values in one place:

1. **Raw tokens** (`tokens/`, `internal`): the palette (`Blue600 = Color(0xFF...)`), the spacing scale, type scale, radii. Nothing outside the theme reads them.
2. **Semantic tokens** (`theme/`, public): what a value is for. `AppTheme.colors.primary`, `onPrimary`, `surface`, `surfaceVariant`, `outline`, `error`, `success`; `AppTheme.spacing.small`/`medium`/`large`; `AppTheme.typography.titleLarge`; `AppTheme.shapes.medium`.

`AppTheme { }` provides the semantic tokens through `CompositionLocal`s and also configures `MaterialTheme` from them, so Material components inside atoms pick up the brand. Light and dark schemes are both defined; Android 12+ dynamic colour is a brand decision (record it in an ADR).

Details and code: `references/tokens.md`.

## Branding

Brand-specific things (logo, palette, fonts, illustration style) live in `theme/Brand.kt` and the raw tokens. Swapping brand means editing those files only. Fonts and logo assets are resources of this module.

## Components: atoms, molecules, compounds

| Level | What it is | May use | Examples |
| --- | --- | --- | --- |
| **Atom** | One visual element with no smaller part worth reusing | Tokens, Compose foundation and Material primitives | Button, Text, Icon, TextField, Checkbox, Avatar, Chip, Divider |
| **Molecule** | A few atoms doing one job together | Atoms, layout | SearchBar (TextField + Icon + IconButton), ListItem, LabeledSwitch, EmptyState |
| **Compound** | A larger, self-contained block with more behaviour | Molecules, atoms, local UI state | AppTopBar, ProductCard, FilterSheet, ConfirmDialog, Carousel |

A component only uses levels below its own (a molecule never contains a compound). No component knows about features, ViewModels, DI, navigation, repositories or network. Compounds may hold UI-only state (expanded, selected page) but take data and callbacks as parameters, like screens do.

Rules for every component, with examples, are in `references/components.md`. The short version:
- Only semantic tokens. No hex colours, no literal dp/sp except `0.dp` and hairlines, no hard-coded fonts.
- `modifier: Modifier = Modifier` as the first optional parameter; content slots (`@Composable () -> Unit`) instead of string parameters where callers may need icons or rich text.
- Stateless where possible: value in, change callback out.
- Accessible by default: 48 dp minimum touch target, roles, content descriptions as parameters, works at font scale 2.0.
- Every component has previews (light, dark, font scale 1.5, disabled/error variants) and a screenshot test.
- Document each component in `docs/wiki/design-system.md`: what it's for, when not to use it, its variants.

## Adding a component

Use **gourd-mobile-new-component**: it decides the level, checks nothing similar exists, and adds previews, screenshot test and docs.

## Platform details

- Android native (Material 3, resources, Roborazzi or Compose Preview Screenshot Testing): `references/android.md`
- KMP (Compose Multiplatform resources and fonts, screenshot testing on the host): `references/kmp.md`
