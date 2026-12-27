# parse-or-stringify

`JSON.parse`, `JSON.stringify`, or a `parse` or `stringify` of an outside text library, in a production file outside a layer with the adapters or root role.

## Flags

- Every use, whatever the text is for. A message built with `JSON.stringify` is a finding too.
- A use is a call, a reference passed on, such as `items.map(JSON.parse)`, or the verb taken out by destructuring, such as `const { parse } = JSON`. `JSON["parse"]` and `globalThis.JSON` count. A name in a type, such as `typeof parse`, is not a use.
- An outside text library is any import that does not resolve to a repository file, as edition 4 of `outside-import-past-a-boundary#import-or-require` reads it. Its `parse` or `stringify` is seen through a default, namespace, `default as` or `import x = require(...)` import, or a named import of either verb. No library list is kept.
- Node's built-in modules count too: `path.parse` in a domain file is a finding, beside the import finding, because the fix for each is different.
- Names resolve to their declarations, so our own `JSON` or a parameter that shadows an import is not found.
- Test files are left to [test-body](test-body.md).
- Selecting the check without `layers` is refused.

## Wrappers

A wrapper that only parses, such as one module holding `JSON.parse` for the whole program, passes when it sits in the adapters folders. Its importers in inner layers are held by `inner-layer-imports-outer`, not by this check. Whether a wrapper grouped by kind of operation holds one reason to change is left to review.

## Margin

- Not seen: a library loaded with `const x = require(...)`, a computed member such as `JSON[verb]`, a receiver in brackets or with `!`, such as `(JSON).parse` or `JSON!.parse`, a namespace import's `default`, such as `T.default.parse`, a library's other verbs, such as `load`, `dump` or `parseDocument`, and an outside `parse` that one of our own modules re-exports.

## Example

```ts
export const readOrder = (text: string): unknown => JSON.parse(text);
```
