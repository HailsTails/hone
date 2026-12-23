# context-directions

An import from a file in one of the declared `contexts` to a file in another context that its `reaches` leaves out.

## Flags

- Reads `contexts` in `hone.config.json`, upstream first. A file belongs to the context of its deepest listed folder. A context reaches itself and exactly the earlier contexts its `reaches` lists.
- An import, `import type`, `export ... from`, `import()`, `import("...")` type, `import x = require(...)` or `require(...)` whose relative specifier names a file in a context the importing file's context does not reach, in TypeScript and JavaScript files.
- Test files are judged like any other file: a test that imports a context its own context does not reach couples the two contexts too.
- A file in no listed context is not judged, as an importer or as a target. A generated file is not judged as an importer.
- Selecting the check with no `contexts` declared is refused at settings load.

## Example

With `catalogue` listed before `ordering`, and `ordering` reaching `catalogue`:

```ts
import { placeOrder } from "../ordering/place-order.ts";
```

in `src/catalogue/price-list.ts`.

## Fix

Move the code that both need into the upstream context, or move the importer into the context whose terms it uses.
