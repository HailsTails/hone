# schema-use

A schema library import or a `z.infer` type outside a layer with the adapters or root role.

## Flags

- Reads the same imports and declared layers as edition 4 of `outside-import-past-a-boundary#import-or-require`. An import that check reports stays with it. A separate inferred type is its own finding.
- The fixed libraries are zod, valibot, yup, io-ts, ajv and typebox. The `schemaLibraries` list adds package names.
- Selecting the check without `layers` is refused.

## Example

```ts
import { z } from "zod/v4";
type Order = z.infer<typeof orderSchema>;
```
