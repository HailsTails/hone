# fixture-imports

An import from a file that is not a test to a file in a declared fixture folder.

## Flags

- Reads `fixtures` in `hone.config.json`. A file sits in a fixture folder when one of its folders has a declared fixture name.
- An import, `import type`, `export ... from`, `import()` or `require(...)` whose relative specifier names a file in a fixture folder, in a production file. Test files are what `testFiles` declares; they and the fixture files themselves may import fixtures.
- Selecting the check with no `fixtures` declared, or with an empty list, is refused at settings load.

## Example

```ts
import { largeOrder } from "./fixtures/large-order.ts";
```

## Fix

Build the value the production code needs in the production code, and keep the fixture for the tests that read it.
