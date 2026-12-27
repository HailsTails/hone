# clock-sources

Reads of and waits on the current time.

## Flags

- `.ts` and `.tsx` files, including tests. Generated folders (`node_modules`, `dist`, `build`, `coverage`, `.git`, root `vendor`) are skipped.
- Any line containing `Date.now()` or `new Date`, one finding per line. Comments and string contents are ignored. Code inside a template substitution still counts.
- Edition 2 also flags `performance.now()`, `process.hrtime`, `setTimeout`, `setInterval` and `setImmediate`, and skips `new Date(value)` when the argument starts on the same line. If the argument starts on the next line, the opening line still counts. Neither edition flags `Date.parse`.
- Edition 2 leaves a timer name written straight before `:` or `?:`, a member declaration or an object key. Calls, references, shorthand keys, imports and ternary branches are flagged.
- Other generated code can be left out of the check's scope with `exclude` in `hone.config.json`. Hand-written code that reads the time is not out of scope; it needs the clock port.

## Example

```ts
const startedAt = Date.now();
```

## Fix

```ts
const startedAt = clock.now();
```
Accept a clock as a dependency and read time only through it. The one real implementation lives in an adapter.
