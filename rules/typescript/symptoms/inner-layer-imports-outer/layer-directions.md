# layer-directions

An import from a file in one of the declared `layers` to a file in a layer it does not reach, or to a tracked file in no layer.

## Flags

- Reads `layers` in `hone.config.json`, innermost first. A file belongs to the layer of its deepest listed folder. A layer reaches itself and the earlier layers its `reaches` lists, or every earlier layer when it lists none.
- An import, `import type`, `export ... from`, `import()`, `import("...")` type, `import x = require(...)` or `require(...)` whose relative specifier names a file in a layer the importing file's layer does not reach, in TypeScript and JavaScript files.
- An import of a tracked file in no listed folder, unless `generated` holds it. That includes an excluded file and a file in a folder with its own `hone.config.json`, which the run does not check. A generated file is not judged as an importer.
- Edition 2 adds a package name, a `paths` alias and a `#` subpath import, resolved as TypeScript resolves them under the importing file's governing `tsconfig.json`. A workspace package, one that the root `package.json`'s `workspaces` or `pnpm-workspace.yaml`'s `packages` declares, is found by its name even when nothing resolves it; its import names the tracked file it resolves to, or an untracked file that a layer or `generated` holds, or else its `package.json`, so its layer is the folder holding that manifest. A package installed under `node_modules` is never judged.
- A specifier in `vi.mock`, `vi.importActual` or `jest.requireActual` counts as an import.
- Selecting the check with no `layers` declared is refused at settings load.

## Example

With `domain` listed before `infrastructure`:

```ts
import { readOrders } from "../infrastructure/orders-file.ts";
```

## Fix

```ts
import type { OrdersPort } from "../application/ports/orders-port.ts";
```
Declare a port in the inner layer and take the adapter in the unit's argument.
