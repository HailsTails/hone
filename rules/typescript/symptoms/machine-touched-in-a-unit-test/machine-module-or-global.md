# machine-module-or-global

```json
{
  "misses": "A unit test that reaches the machine through a module of ours, a machine global used without being called or reached by element access (`globalThis[\"fetch\"]`), and a `require` made with `createRequire`.",
  "settingsTracedTo": "Test files and integration tests are what `testFiles` declares: the adopter's convention. `machinePackages`, empty by default, adds outside packages to the machine set; it can only widen it."
}
```

Imports of the file system, subprocesses, the network, sockets or the OS in a unit test, and calls of the network globals.

## Flags

- Test files that are not integration tests: a test is an integration test when its last name part, after one test suffix, is in `testFiles.integrationSuffixes` (`order.integration.test.ts` by default).
- A value import, `import x = require`, `require` or `import()` of `fs`, `fs/promises`, `child_process`, `cluster`, `net`, `tls`, `dgram`, `http`, `https`, `http2`, `dns`, `dns/promises` or `os`, with or without `node:`, of `node:sqlite`, or of a package in `machinePackages` or a subpath of one.
- A call of `fetch`, `WebSocket`, `EventSource` or `XMLHttpRequest`, directly or through `globalThis`, `window` or `self`, when the file does not declare it.
- Not flagged: type-only imports, re-exports (held by `export-from-a-test`) and a module the file passes to `vi.mock`, as a string or an `import()`, with or without `node:` (held by `module-or-global-patched`).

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
