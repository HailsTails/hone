# regular-expression-restated

The same regular expression literal written in more than one file.

## Flags

- In production `.ts`, `.tsx`, `.mts` and `.cts` files, a regular expression literal whose pattern and flags, in any order of flags, are also written as a literal in another production file.
- Test files are left out: a test writes out what it needs, so it restates patterns on purpose.
- One finding per file and pattern, at the pattern's first use in the file. It names the pattern as written and the first three other files that write it, in code-unit order, then how many more.
- A pattern written only in one file, however often, is left alone.

## Example
```ts
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/u;
```
written again in `src/import/rows.ts` and `src/export/rows.ts`.

## Fix
```ts
export const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/u;
```
Write the pattern once, in the module that owns the decision, and import it where it is used.
