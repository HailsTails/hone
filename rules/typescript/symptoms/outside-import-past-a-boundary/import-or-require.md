# import-or-require

Imports of the packages the repository confines, and any `node:` import.

## Flags

- `.ts` and `.tsx` files, including tests and declaration files; generated folders such as `node_modules`, `dist`, `build` and `coverage` are skipped.
- A line with `from "<specifier>"` where the specifier is a package listed in the check's `confinedOutsideDependencies` setting (see [Settings](#settings)) or a subpath of one: `hono` covers `hono` and `hono/cors`, and `@scope/name` covers `@scope/name` and `@scope/name/client`. A longer name is a different package, so `hono` does not cover `honox` or `hono-extra`. With no packages listed, which is the default, no library import is flagged. At edition 1, type-only imports and matches inside strings and comments are flagged too.
- Edition 2 reads the import itself rather than the line: a listed package in an import, `export ... from`, `import(...)`, `import type` or `require(...)` is flagged where its specifier is written, a specifier on the line after `from` included. Text in a string or a comment that reads like an import is not flagged.
- A `node:` specifier in an import, `export ... from`, `import("node:...")`, `import type`, `import x = require(...)` or `require("node:...")`. Unprefixed `fs` is not detected.
- The source rule covers every third-party dependency; the check covers only the listed packages. The rest is left to review.

## Settings

Your team owns `confinedOutsideDependencies` in `hone.config.json`. To confine a package to an adapter, list the package and record an [authorised location](../../../records.md#authorised-location) for the adapter file and outside party. To ban a package, list it and give it no authorised location. Existing imports can be recorded as [debt](../../../records.md#debt).

```jsonc
"checkSettings": {
  "outside-import-past-a-boundary#import-or-require": { "confinedOutsideDependencies": ["lodash"] }
}
```

## Example

With `"confinedOutsideDependencies": ["uuid"]`, both lines are flagged; with the default, only the first.

```ts
import { readFileSync } from "node:fs";
import { v4 } from "uuid";
```

## Fix

```ts
import type { FileReader } from "./file-reader.ts";
import type { IdGenerator } from "./id-generator.ts";
```
Import your own port and take it in the unit's argument. Only the adapter for that outside party imports the library.
