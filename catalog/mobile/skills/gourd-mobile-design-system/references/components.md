# Component rules and examples

## Atom

```kotlin
@Composable
fun AppButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: AppButtonVariant = AppButtonVariant.Primary,
    enabled: Boolean = true,
    loading: Boolean = false,
    leadingIcon: ImageVector? = null,
) {
    val colors = when (variant) {
        AppButtonVariant.Primary -> ButtonDefaults.buttonColors(containerColor = AppTheme.colors.primary, contentColor = AppTheme.colors.onPrimary)
        AppButtonVariant.Secondary -> ButtonDefaults.outlinedButtonColors(contentColor = AppTheme.colors.primary)
    }
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        colors = colors,
        shape = AppTheme.shapes.medium,
        contentPadding = PaddingValues(horizontal = AppTheme.spacing.large, vertical = AppTheme.spacing.small),
        modifier = modifier.defaultMinSize(minHeight = 48.dp),     // touch target; the one allowed literal size
    ) {
        if (loading) AppProgressIndicator(size = AppProgressSize.Small)
        else {
            if (leadingIcon != null) { AppIcon(leadingIcon, contentDescription = null); Spacer(Modifier.width(AppTheme.spacing.small)) }
            AppText(text, style = AppTheme.typography.labelLarge)
        }
    }
}

enum class AppButtonVariant { Primary, Secondary }
```

## Molecule (built from atoms)

```kotlin
@Composable
fun SearchBar(
    query: String,
    onQueryChange: (String) -> Unit,
    onClear: () -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
) {
    AppTextField(
        value = query,
        onValueChange = onQueryChange,
        placeholder = placeholder,
        leading = { AppIcon(AppIcons.Search, contentDescription = null) },
        trailing = { if (query.isNotEmpty()) AppIconButton(AppIcons.Clear, contentDescription = stringResource(R.string.ds_clear_search), onClick = onClear) },
        modifier = modifier.fillMaxWidth(),
    )
}
```

## Compound (molecules + atoms + local UI state)

```kotlin
@Composable
fun FilterSheet(
    filters: ImmutableList<FilterOption>,
    selected: ImmutableSet<String>,
    onToggle: (String) -> Unit,
    onApply: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var showAll by rememberSaveable { mutableStateOf(false) }     // UI-only state is fine here
    Column(modifier.padding(AppTheme.spacing.medium)) {
        val visible = if (showAll) filters else filters.take(5)
        visible.forEach { option -> LabeledCheckbox(option.label, checked = option.id in selected, onCheckedChange = { onToggle(option.id) }) }
        if (filters.size > 5) AppTextButton(text = if (showAll) "Show less" else "Show all", onClick = { showAll = !showAll })
        AppButton(text = "Apply", onClick = onApply, modifier = Modifier.fillMaxWidth())
    }
}
```

(Real code takes the button labels from string resources; inline strings keep this example short.)

## Checklist for every component

- [ ] Right level; uses only lower levels and tokens.
- [ ] No hex colours, no literal dp/sp beyond touch-target minimums and hairlines, no hard-coded fonts.
- [ ] `modifier` first optional parameter, applied to the root.
- [ ] Stateless, or UI-only state with `rememberSaveable` where it should survive rotation.
- [ ] Parameters are stable types (`ImmutableList`, `@Immutable` models, enums).
- [ ] Content descriptions are parameters, not baked-in strings; roles set for custom controls; 48 dp targets.
- [ ] Previews: default, each variant, disabled/error/loading, dark, font scale 1.5, RTL where layout is directional.
- [ ] Screenshot test covering the previews.
- [ ] Entry in `docs/wiki/design-system.md`.
