# unread-outcome

A call whose returned outcome nobody reads. The outcome may say that the work failed, and the caller carries on as if it succeeded.

## Flags
Needs `typescript`, and a `tsconfig.json` or `jsconfig.json` that covers each file. A file none covers is reported as unmeasured.
- It builds one TypeScript program for each config that covers a checked file, so it costs more the more configs there are. In a repository of 60 packages that refer to each other, it more than doubled the time of `hone check`, and it costs more again when their configs set different targets or modules.
- It flags `save(order)` and `await save(order)` as statements when `save` returns a union of objects told apart by a literal field, such as `{ outcome: "ok" } | { outcome: "failed" }` or `{ success: true } | { success: false }`.
- `void save(order)` is flagged too, and so is a call after `&&`, `||` or `??`, or in a branch of a ternary, when the whole statement drops it. As the body of an arrow, `() => void save(order)`, it isn't.
- It goes by the type, not by names, so a union with no failure in it is flagged as well. If no caller needs the value, let the function return nothing.
- A rollback, a delete or a close that can fail is flagged too, even when the work before it has already failed. Carry its failure beside the first one, or report it. If no caller could act on it, let the function return nothing.
- With `exactOptionalPropertyTypes` on, an iterator's `lines.return?.()` or `lines.next()` is flagged too, awaited or not, because its step is such a union. To close one early, leave a `for … of` or `for await … of` loop with `break` instead, which closes the iterator for you.
- Read in production files only.
- Allowed: an outcome that is stored, returned, passed on or tested.
- Allowed: a value that was already in the program, because dropping it loses no new outcome, such as an array's `waiting.pop()` or a generic `dispatch(action)` that returns its argument.
- Not found: an outcome that is a class instance, or that has no literal field in every member, such as `{ data: Order } | { error: Error }`.
- Not found: an outcome stored in a variable nothing reads, which TypeScript's `noUnusedLocals` reports, and one returned to a callback's caller, as in `orders.forEach((order) => save(order))`.
- Edition 2 also flags a dropped array or tuple containing outcomes, such as `await Promise.all([save(a), save(b)])` or `await Promise.allSettled(saves)`. Edition 1 only flags a single outcome.
- Not found: a call followed by `!`, `save(order)!`, and calls in JavaScript files.
- Not found: an outcome a generic function makes in the same type as a value handed to it, as in `orders.reduce(retry, first)`.
- Not found: a call whose type can't be resolved, such as one from a package that isn't installed.
