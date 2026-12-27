# fixture-imports

An import from a file that is not a test to a file in a declared fixture folder.

## Flags

- Reads `fixtures` in `hone.config.json`. A file sits in a fixture folder when one of its folders has a name its folder's `fixtures` entry lists.
- An import, `import type`, `export ... from`, `import()` or `require(...)` whose relative specifier names a file in a fixture folder, in a production file. Test files are what `testFiles` declares; they and the fixture files themselves may import fixtures.
- Edition 2 adds a package name, a `paths` alias and a `#` subpath import, resolved as TypeScript resolves them under the importing file's governing `tsconfig.json`. A workspace package, one that the root `package.json`'s `workspaces` or `pnpm-workspace.yaml`'s `packages` declares, is found by its name even when nothing resolves it; its import names the tracked file it resolves to, or an untracked file in a fixture folder, or else its `package.json`, so it imports a fixture when that manifest sits in a fixture folder. A package installed under `node_modules` is never judged.
- Selecting the check with no `fixtures` declared, or with none that names a folder, is refused at settings load.

## Example

```ts
import { largeOrder } from "./fixtures/large-order.ts";
```

## Fix

Build the value the production code needs in the production code, and keep the fixture for the tests that read it.
