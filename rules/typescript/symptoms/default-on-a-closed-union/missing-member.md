# missing-member

A `switch` over a closed union that leaves out a member and has no `default:` arm, so that member does nothing and nobody is told.

## Flags
Needs Oxlint adopted through the projection, and `oxlint-tsgolint` installed beside it.
- This is Oxlint's type-aware `switch-exhaustiveness-check`. It flags `switch (event.kind)` when the union has a kind with no `case`. Enums and `boolean` count as closed unions.
- Each file is read with the `tsconfig.json` or `jsconfig.json` that covers it. A file none covers is reported as unmeasured.
- A `// no default` comment doesn't excuse the switch.
- Allowed: a switch over an open set alone, such as a `string` or a `number`. An open set joined with a closed member is flagged when that member has no `case`, such as `undefined` in `string | undefined`.
- `switch (true)` is flagged for having no `case false`. Write the conditions as guards that return.
- Not found: a missing member behind a `default:` arm, which [default-arm](default-arm.md) covers. List both checks, with default-arm at edition 2: edition 1 misses a `default:` arm after a case in braces, so neither check would report it.
- Not found: a member missed by a chain of `if` statements or a lookup table.

## Fix
Add a `case` for each missing member. Where nothing should happen for it, say so with a `case` that returns.
