# machine-module-or-global

Imports of the file system, subprocesses, the network, sockets or the OS in a unit test, and calls of the network globals.

## Flags

- Test files that are not integration tests: a test is an integration test when its last name part, after one test suffix, is in the `integrationSuffixes` of its folder's `testFiles` entry (`order.integration.test.ts` by default).
- A value import, `import x = require`, `require` or `import()` of `fs`, `fs/promises`, `child_process`, `cluster`, `net`, `tls`, `dgram`, `http`, `https`, `http2`, `dns`, `dns/promises` or `os`, with or without `node:`, of `node:sqlite`, or of a package in `machinePackages` or a subpath of one.
- A call of `fetch`, `WebSocket`, `EventSource` or `XMLHttpRequest`, directly or through `globalThis`, `window` or `self`, when the file does not declare it.
- Not flagged: type-only imports, re-exports (held by `export-from-a-test`), a module the file passes to `vi.mock`, as a string or an `import()`, with or without `node:`, and a global the file names as text to `vi.stubGlobal` (both held by `module-or-global-patched`). A mock or stub anywhere in the file covers every test in it. A subpath of a mocked module is still flagged: `vi.mock("pg")` does not replace `pg/lib`.

## Settings

```jsonc
"checkSettings": {
  "machine-touched-in-a-unit-test#machine-module-or-global": { "machinePackages": ["pg", "execa"] }
}
```

## Example

```ts
import { readFileSync } from "node:fs";
```

## Fix

```ts
const subject = createSubject({ files: { read: () => "text" } });
```
Hand the unit a stub port, or name the file `order.integration.test.ts` when touching the machine is what it tests.
