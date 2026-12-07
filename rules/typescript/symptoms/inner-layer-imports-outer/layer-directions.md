# layer-directions

```json
{
  "misses": "Imports through a package name, a `paths` alias, a `#` subpath import or a computed specifier; an import of a file in no listed folder; files in no listed folder."
}
```

An import from a file in one of the declared `layers` to a file in a layer it does not reach.

## Flags

- Reads `layers` in `hone.config.json`, innermost first. A file belongs to the layer of its deepest listed folder. A layer reaches itself and the earlier layers its `reaches` lists, or every earlier layer when it lists none.
- An import, `import type`, `export ... from`, `import()`, `import("...")` type, `import x = require(...)` or `require(...)` whose relative specifier names a file in a layer the importing file's layer does not reach, in TypeScript and JavaScript files.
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
