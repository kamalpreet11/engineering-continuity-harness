---
name: gourd-module
description: "Use when the project needs a new surface: a web app, backend or mobile app it doesn't have yet, or a second backend. Wraps gourd add and updates the docs."
---

# Add a module

1. Confirm with the user what to add and why. A second instance of a kind needs a name (`payments`).
2. Run `.gourd/bin/gourd add <web|backend|mobile> [name]`. It asks only that component's questions, updates `.gourd/manifest.yaml`, and installs the module's guide, skill and folder.
3. Write an ADR (gourd-adr) for the new module.
4. Update `docs/architecture/overview.md` and its diagram.
5. Create the module's code in a task of its own, following the new `gourd-<kind>` skill.
