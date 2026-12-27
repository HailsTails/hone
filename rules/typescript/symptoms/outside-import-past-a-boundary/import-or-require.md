# import-or-require

Edition 4 checks outside imports without a package list.

## Flags

Edition 4 requires `layers`. A literal import that does not resolve to a tracked repository file is flagged outside layers with the `adapters` or `root` role. This includes type imports, re-exports, side effects, dynamic imports and `require`. Workspace packages, package imports and TypeScript paths can resolve inside the repository. Generated files belong to their outside party.

Tests follow their folder’s layer. A module supplying a test’s `it`, `test`, `describe`, `expect` or `assert` value is its harness. Listed parties require a bound authorised location even in an adapter or root. Use package names such as `zod` for `zod/v4` and `fs` for both `fs` and `node:fs`.

## Editions 1 to 3

- `.ts` and `.tsx` files, including tests and declaration files. Edition 3 adds `.mts`, `.cts`, `.js`, `.jsx`, `.mjs` and `.cjs` files. Generated folders such as `node_modules`, `dist`, `build` and `coverage` are skipped.
- An import or an `export ... from`, type-only included, whose specifier is a package listed in the check's `confinedOutsideDependencies` setting (see [Settings](#settings)) or a subpath of one: `hono` covers `hono` and `hono/cors`, and `@scope/name` covers `@scope/name` and `@scope/name/client`. A longer name is a different package, so `hono` does not cover `honox` or `hono-extra`. With no packages listed, which is the default, no library import is flagged. Text in a string or a comment that reads like an import is not flagged.
- Edition 1 leaves a specifier written on the line after `from`. Edition 2 flags it, and a listed package in a side-effect import, `import("...")`, an `import("...")` type, `import x = require(...)` or `require(...)`.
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

In edition 4, both imports are flagged in a domain file even with an empty list.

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
