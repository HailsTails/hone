# assigned-any

A value whose type is `any` given to a variable, property or default, whether or not anybody wrote `any`.

## Flags
Needs Oxlint adopted through the projection, and `oxlint-tsgolint` installed beside it.
- This is Oxlint's type-aware `no-unsafe-assignment` with default options. It flags `const user: User = JSON.parse(text)`, `const user: User = await response.json()`, and the same without the annotation.
- Each file is read with the `tsconfig.json` or `jsconfig.json` that covers it. A file none covers is reported as unmeasured.
- Allowed: `const raw: unknown = JSON.parse(text)`, and a value a schema returns.
- Allowed: a test runner's matcher, such as `id: expect.any(String)`, which is typed `any` by design.
- Not found: an `any` returned or passed on with no name of its own, such as `async (): Promise<User> => response.json()`, `(text): User => JSON.parse(text)` and `save(JSON.parse(text))`.
- Not found: an asserted value, `JSON.parse(text) as User`, which [claimed type](../claimed-type.md) covers.
