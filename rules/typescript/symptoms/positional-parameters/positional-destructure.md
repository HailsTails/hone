# positional-destructure

An array destructure that pairs more than five entries by position.

## Flags

- An array binding pattern, in a declaration or a parameter, with more than five entries. Each slot that binds something is an entry: a name, a rest, or a nested pattern. A skipped slot is not. A nested pattern's own entries are counted for that pattern alone.
- The maximum of five is Hone's fixed option for this check, as `parameter-count`'s two is.
- Not flagged: five entries or fewer, and object patterns, which read each entry by key.

## Example

```ts
const [root, settings, records, projection, report, outside] = paths;
```

## Fix

```ts
const { root, settings, records, projection, report, outside } = paths;
```
Hand the values over in an object with named fields, so a name can't pair with the wrong entry when one shifts.
