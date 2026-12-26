# awaited-non-promise

An `await` on a value that isn't a promise. It waits for nothing, so the work it was meant to wait for may still be running, or may fail unseen.

## Flags
Needs Oxlint adopted through the projection, and `oxlint-tsgolint` installed beside it.
- This is Oxlint's type-aware `await-thenable`. It flags `await count` when `count` is a number, `await save` where `save()` was meant.
- It flags `for await` over anything that isn't an async iterable, a list of promises included. Use `Promise.all`, or a plain `for…of` with an `await` inside.
- It flags a plain value among combined promises, such as `count` in `await Promise.all([count, save()])`. Take it out of the list and use it directly.
- It flags `await using` on a value that can only be disposed of synchronously. Write `using`.
- Each file is read with the `tsconfig.json` or `jsconfig.json` that covers it. A file none covers is reported as unmeasured.
- Allowed: an `await` on a promise, on any object with a `then` method, and on a value typed `any` or `unknown`.
- Allowed: an `await` on a type that may be a promise, such as `string | Promise<string>`.
