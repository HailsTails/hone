# always-one-way

A condition whose type means it always goes the same way, so one branch never runs, or a check that looks like protection and isn't.

## Flags
Needs Oxlint adopted through the projection, `oxlint-tsgolint` installed beside it, and `strictNullChecks` and `noUncheckedIndexedAccess` on in the `tsconfig.json` or `jsconfig.json` that covers the file. `strict` turns on the first and not the second.
- This is Oxlint's type-aware `no-unnecessary-condition`. It flags `if (user)`, `user?.name` and `user ?? guest` when `user` can't be `null` or `undefined`, and a comparison between two literals whose types already settle it.
- A file whose config leaves either option off is reported as unmeasured, with the config and the option named. Without them TypeScript leaves `undefined` out of the type, and the check would call a needed guard pointless.
- Turning on `noUncheckedIndexedAccess` adds `undefined` to the type of every `list[index]` and `record[key]`, so expect type errors to work through first.
- Findings come only from `hone check`. Your own Oxlint can't leave out the files whose config lacks an option, so `hone.oxlint.json` doesn't turn the rule on.
- It also flags a condition that can go both ways when a call, an `await` or a callback changed the value, because TypeScript keeps the type it had before. Examples are `signal.aborted` checked again after `await step()`, and `let found = false` set to `true` inside a `forEach`.
- Allowed: a loop over a literal, `while (true)`. A constant that holds `true` or `false` is flagged, as in `while (FOREVER)` or a feature flag, `if (SHOW_PRICES)`.
- Allowed: a guard on `list[0]` or `record[key]`, which may be missing.
- Not found: a condition on a value typed `any` or `unknown`, and a call to a type predicate whose answer is already settled.

## Fix
1. Ask whether the value can change across a call, an `await` or a callback. If it can, the condition is needed, so don't delete it. Rewrite it so the type says so: read the value through a function, `isStopped(signal)`, or return the answer, `counts.some(isOdd)`.
2. Ask whether the type is right. If the value can be missing, such as one read from outside, say so in its type, and the condition stays. For a library's type, read the value through a function that returns the wider type; a wider type on the variable alone doesn't hold.
3. If the condition ends a chain that proves every kind is handled, write the chain as a `switch`.
4. Only if none of these holds, delete the condition and the branch that never runs.
