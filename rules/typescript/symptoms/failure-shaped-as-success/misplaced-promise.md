# misplaced-promise

A promise given where nothing waits for it, so its failure never reaches the code that asked for the work.

## Flags
Needs Oxlint adopted through the projection, and `oxlint-tsgolint` installed beside it.
- This is Oxlint's type-aware `no-misused-promises` with default options. It flags `if (isReady())` when `isReady` returns a promise, an async function given where the type expects one that returns nothing, such as `names.forEach(async (name) => …)`, and `{ ...load() }` when `load` returns a promise.
- Each file is read with the `tsconfig.json` or `jsconfig.json` that covers it. A file none covers is reported as unmeasured.
- An async event handler counts, such as `process.on("SIGTERM", async () => …)`: the emitter ignores the promise.
- Allowed: an async function given where the type accepts a promise, such as `names.map(async (name) => …)`.
- Not found: an async function given where the type is `() => unknown`, which says nothing about whether the result is used.
