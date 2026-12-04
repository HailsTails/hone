# clock-sources

```json
{
  "flagsBeyondTheSymptom": "Clock reads in comments and strings. Edition 1 also flags `new Date(value)`.",
  "misses": "Edition 1 misses `performance.now()`, `process.hrtime` and the timers. Edition 2 misses timers reached through a receiver, such as `globalThis.setTimeout`.",
  "settingsTracedTo": "The edition preserves compatibility for existing selections."
}
```

Reads of and waits on the current time.

## Flags

- `.ts` and `.tsx` files, including tests. Generated folders (`node_modules`, `dist`, `build`, `coverage`, `.git`, root `vendor`) are skipped.
- Any line containing `Date.now()` or `new Date`, one finding per line. Comments and strings are matched too.
- Edition 2 also flags `performance.now()`, `process.hrtime`, `setTimeout`, `setInterval` and `setImmediate`, and no longer flags `new Date(value)`. `Date.parse` and `new Date(value)` are not the clock.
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
