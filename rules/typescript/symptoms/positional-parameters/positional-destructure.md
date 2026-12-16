# positional-destructure

An array destructure that names more than five entries by position.

## Flags

- An array binding pattern, in a declaration or a parameter, with more than five names. A rest name counts; a skipped slot does not. A nested pattern counts its own names only.
- Not flagged: five names or fewer, and object patterns, which read each entry by key.

## Example

```ts
const [root, settings, records, projection, report, outside] = paths;
```

## Fix

```ts
const { root, settings, records, projection, report, outside } = paths;
```
Hand the values over in an object with named fields, so a name can't pair with the wrong entry when one shifts.
