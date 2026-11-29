---
name: gourd-mobile-new-component
description: "Use when the Android or KMP app needs a new reusable UI component or a new variant of one in :core:designsystem: a button style, input, card, list item, banner, sheet, dialog, top bar. Decides whether it's an atom, molecule or compound, reuses existing pieces, uses only theme tokens, and adds previews, a screenshot test and the design-system docs entry."
---

# Add a design-system component

Rules and examples are in gourd-mobile-design-system. This is the procedure.

1. **Check it doesn't exist.** Search `core/designsystem` for a component that does the job, possibly with a new variant or slot. Extending an existing component beats adding a near-duplicate.
2. **Choose the level.**
   - Atom: indivisible (a button, a text field, an avatar).
   - Molecule: a few atoms with one job (search bar, list item, labelled switch).
   - Compound: bigger, self-contained, may hold UI-only state (top bar, filter sheet, carousel).
   It may only use levels below it.
3. **Tokens first.** If the design needs a colour, size, radius or type style the theme doesn't have, add a semantic token (`AppTheme.colors.warningContainer`) backed by a raw token. Never a literal in the component.
4. **API.** Required parameters first, then `modifier: Modifier = Modifier`, then optional ones with defaults. Value + `onChange` instead of internal state. Slots for flexible content. Stable parameter types. Content descriptions as parameters.
5. **Write it** in `atom/`, `molecule/` or `compound/` with the project prefix (`AppSearchBar`). No feature, ViewModel, DI or navigation imports.
6. **Accessibility.** 48 dp touch targets, semantics role for custom controls, works at font scale 2.0, contrast meets WCAG AA in both themes, state not shown by colour alone.
7. **Previews** with the project's multipreview annotation: every variant, enabled/disabled/error/loading, light and dark, font scale 1.5, RTL if directional.
8. **Screenshot test** covering those previews; record the images and commit them.
9. **Docs.** Add the component to `docs/wiki/design-system.md`: purpose, when not to use it, variants, a short usage snippet. Then run the humanizer skill over that page.
10. **Use it.** Replace any local copies in features with the new component in the same branch, so there's one version.
11. `.gourd/bin/gourd verify`.
