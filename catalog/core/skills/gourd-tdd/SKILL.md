---
name: gourd-tdd
description: "Use when implementing any change to module code. Red first, then green, then refactor, with gourd verify as the bar for done."
---

# Test-driven implementation

Follow `.gourd/guides/testing.md` and the guide for the module's kind.

1. **Red.** Write the tests from the plan's test list. Run them with the module's test command (`.gourd/modules/<kind>/module.yaml`, run from the module folder) and confirm they fail, and fail for the reason you expect: an assertion, not a typo or missing import. Paste the failing line into your notes to the user.
2. **Green.** Write the smallest code that makes them pass. No extra features, no speculative options.
3. **Refactor.** With tests green, clean up names and duplication. Run the tests after each change.
4. **Repeat** for the next item on the test list.
5. **Finish** with `.gourd/bin/gourd verify`. It must pass.

## Rules

- Never delete, skip or loosen a test to get green. If a test is wrong, say so to the user and fix it on purpose.
- Test behaviour through public interfaces, not private details.
- A bug fix starts with a test that reproduces the bug.
- Fakes over mocks for code you own. Mock only at the edges: network, clock, randomness.
- Keep unit tests fast and hermetic: no real network, no shared state between tests.
