# adapter-imports

A call, in a `domain` or `application` role layer, of anything imported from a file in an `adapters` role layer it reaches.

## Flags

- Reads `layers` in `hone.config.json`. A file belongs to the layer of its deepest listed folder.
- A call, `new` or tagged template whose callee is a value name, or a property or element of one, through parentheses and `!`, bound by an `import` or `import x = require(...)` whose specifier names a file in an `adapters` role layer: a relative path, a tsconfig alias, or a workspace package of the repository. Only a file in a `domain` or `application` role layer is judged, in TypeScript and JavaScript files.
- An imported name that is never called passes, and so does `import type`. `root` and `adapters` role files pass, and so do files the `testFiles` convention names: an integration test builds real adapters by design, and a unit test that does is `machine-touched-in-a-unit-test`.
- A call of a plain helper that lives in an adapter file is reported too: move the helper out of the adapter. So is a method called on an imported constant, such as `PATH.includes(x)`. A local name that shadows an imported one is read as the import. A call on what an adapter's factory returns, such as `create().write()`, is one finding.
- A file `generated` holds is an outside party's code, so a call of its export passes.
- An import of a layer the importer does not reach is left to `inner-layer-imports-outer#layer-directions`. That check reads aliases and workspace packages only from its edition 2, so on its edition 1 such an import through an alias or a package name is reported by neither.
- Selecting the check with no `layers` declared is refused at settings load.

## Example

With `operations` reaching `adapters`:

```ts
import { createOrdersFile } from "../adapters/orders-file.ts";

export const orders = createOrdersFile();
```

## Fix

```ts
import type { OrdersPort } from "../ports/orders-port.ts";
```
Take the adapter as a port in the unit's argument, and build it in the composition root.
