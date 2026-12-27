# parse-or-stringify

`JSON.parse`, `JSON.stringify`, or a `parse` or `stringify` call on an outside text library, in a production file outside a layer with the adapters or root role.

## Flags

- Every call, whatever the text is for. A message built with `JSON.stringify` is a finding too.
- An outside text library is any import that does not resolve to a repository file, as edition 4 of `outside-import-past-a-boundary#import-or-require` reads it. Its `parse` or `stringify` is seen through a default or namespace import, or a named import of either name. No library list is kept.
- Test files are left to [test-body](test-body.md).
- Selecting the check without `layers` is refused.

## Wrappers

A wrapper that only parses, such as one module holding `JSON.parse` for the whole program, passes when it sits in the adapters folders. Its importers in inner layers are held by `inner-layer-imports-outer`, not by this check. Whether a wrapper grouped by kind of operation holds one reason to change is left to review.

## Margin

- Not seen: `JSON` reached through `globalThis`, a library loaded with `require`, and a library's other verbs, such as `load` and `dump`.

## Example

```ts
export const readOrder = (text: string): unknown => JSON.parse(text);
```
