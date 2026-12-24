# unhandled-promise

A promise that nobody awaits, returns or handles. If it fails, the caller carries on as if the work succeeded.

## Flags
Needs Oxlint adopted through the projection, and `oxlint-tsgolint` installed beside it.
- This is Oxlint's type-aware `no-floating-promises`. It flags `save()` as a statement when `save` returns a promise, `save().then(show)` with no rejection handler, and `Promise.all(saves)` left on its own.
- Each file is read with the `tsconfig.json` or `jsconfig.json` that covers it. A file none covers is reported as unmeasured.
- Allowed: a promise that is awaited, returned, or given a `.catch(…)` or a second `.then` argument.
- Allowed: `describe`, `it`, `suite` and `test` from `node:test`, and their `skip`, `todo`, `only` and `expectFailure` forms, whose promises the test runner handles. A subtest, `t.test(…)`, is allowed too, because Node fails a test whose subtest is left unfinished.
- Not found: `void save()`, which says the promise is dropped on purpose, and a promise stored in a variable that nothing reads.
- Not found: a value with a `then` method that isn't a `Promise`, such as a `PromiseLike`.
- Not found: a handler that ignores the failure, such as `.catch(() => {})`, which [empty-catch](empty-catch.md) covers.
