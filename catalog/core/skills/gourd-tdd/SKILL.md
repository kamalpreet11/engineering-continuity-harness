---
name: gourd-tdd
description: "Use when implementing any change to module code, UI or not: a backend endpoint, a repository, a use case, a migration, a library function, a bug fix, a refactor, a screen. Red first, then green, then refactor, with gourd verify as the bar for done."
---

# Test-driven implementation

Follow `.gourd/guides/testing.md` and the guide for the module's kind.

Test-first applies to **every** code change, not only UI work. UI work adds an end-to-end flow on top (gourd-e2e); it doesn't replace the tests below it. `gourd verify` fails a change that touches module code without touching any test, unless the plan explains why no test can show it.

## The first test, by kind of change

| Change | Write first |
| --- | --- |
| Business rule, use case, pure function | Unit test of the rule, including the edge and error cases |
| API endpoint | Integration test through the app (`app.inject`, a test client): status, body, validation errors, auth |
| Repository, data source | Test against fakes or an in-memory database / mock HTTP engine: mapping, caching, error translation |
| Database migration | Test that runs the migration on a database with the old schema and checks the data |
| Bug fix | A test that reproduces the bug and fails for the reported reason |
| Refactor | No new behaviour, so the existing tests must cover it: if they don't, add characterization tests first, then refactor with them green throughout |
| Screen or page | The end-to-end flow (gourd-e2e), then unit tests for its ViewModel or logic |
| Build config, rename, docs-only | Usually nothing to test: set `tests: not-affected` and a one-sentence `tests_reason` in the plan |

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
