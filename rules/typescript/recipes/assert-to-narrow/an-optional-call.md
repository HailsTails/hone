# An optional call

```ts
declare const observers: { readonly enter?: (node: string) => string };
expect(observers.enter?.("a")).toBe("entered a");
```

Destructure the function and assert it is defined, then call it:

```ts
declare const observers: { readonly enter?: (node: string) => string };
const { enter } = observers;
assert.isDefined(enter);
const entered = enter("a");

expect(entered).toBe("entered a");
```

A method that reads `this` loses it once taken off its object, so assert it is defined where it is and call it there.
