# vocabulary-imports

An import of `neverthrow`, `ts-pattern`, `fp-ts`, `type-fest` or `lodash`.

## Flags

- Every script file, tests included. Generated folders such as `node_modules`, `dist`, `build` and `coverage` are skipped.
- One of those packages or a subpath of it, such as `fp-ts/Option`, in an import, `import type`, `export ... from`, `import()`, an `import()` type, `import x = require(...)`, `require(...)` or a module mock: `mock`, `doMock`, `unmock`, `importActual`, `importMock` or `requireActual` on `vi` or `jest`.
- Allowed: a name that leads to your own code: a relative path, a `#` import, a package in the repository, or a `paths` or `baseUrl` alias in its `tsconfig.json` (an alias kept only in `jsconfig.json` isn't read).
- No record makes an import correct. Existing imports can be recorded as [debt](../../../records.md#debt).

## Example

```ts
import { match } from "ts-pattern";

const label = match(status)
  .with("open", () => "Open")
  .with("paid", () => "Paid")
  .exhaustive();
```

## Fix

```ts
const LABELS = { open: "Open", paid: "Paid" } satisfies Record<Status, string>;

const label = LABELS[status];
```

Write the logic in the language itself: a keyed table or a `switch` for matching, a union told apart by a literal field for a result, and the built-in array and object methods for collections.
