# cases-over-bindings

An integration test file with more test cases than operations of our own code it calls.

## Flags

- Reads TypeScript integration test files only, as `testFiles` names them. The finding sits on the file.
- A case is each `it` or `test` call given a function, and each row of an `it.each` or `it.for` table. `describe.each` adds none, so running one suite on several versions costs nothing.
- An operation is a function of ours the file calls, a component of ours it renders, or a member it calls on a value one returned. Calling `createStore()`, `store.read()` and `store.write()` is three, however often each is called and whatever name it is imported under. `api.users.list()` and `api.orders.list()` are two. A member counts once, whichever item of a list or link of a chain it is called on. When a value may come from several functions of ours, its member counts once for each. Code imported from a test file is not counted, and neither is a `test` or `expect` of your own.
- A value is followed through the test file's own variables, objects, lists, helper functions and `Promise.all`, through either side of `??`, `||` or a condition, and through what a hook sets on the test context.
- One case that calls nothing of ours is found too: it wires none of our code together.

## Example

```ts
it.each([
  ["one", 1],
  ["two", 2],
  ["three", 3],
])("reads %s", (text, expected) => {
  const order = readOrder(text);
  expect(order).toBe(expected);
});
```

## Fix

Keep one case for each binding, to show the units are wired together. Move the rest to the test beside the unit whose logic they exercise.
