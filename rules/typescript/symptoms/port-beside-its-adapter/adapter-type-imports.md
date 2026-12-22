# adapter-type-imports

An `import type`, or a `type` name in an import, in a `domain` or `application` role layer, of a file in an `adapters` role layer it reaches.

## Flags

- Reads `layers` in `hone.config.json`. A file belongs to the layer of its deepest listed folder.
- An `import type`, an `import { type … }` name or an `import type x = require(...)` whose relative specifier names a file in an `adapters` role layer. Only a file in a `domain` or `application` role layer is judged, in TypeScript and JavaScript files.
- Any type taken from an adapter's file is read as its port, so a type that isn't a port is reported too: move it out of the adapter. Value imports pass. `root` and `adapters` role files pass, and so do files the `testFiles` convention names: a test never declares a port, and where a test takes a port from an adapter's file, that port's production importers report it.
- An import of a layer the importer does not reach is left to `inner-layer-imports-outer#layer-directions`, whichever checks are selected.
- Selecting the check with no `layers` declared is refused at settings load.

## Example

With `operations` reaching `adapters`:

```ts
import type { OrdersPort } from "../adapters/orders-file.ts";
```

## Fix

```ts
import type { OrdersPort } from "./orders-port.ts";
```
Declare the port in a module of its own in the inner layer, and have the adapter implement it.
