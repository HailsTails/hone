# A Math call

```ts
declare const roundedOf: (amount: number) => number;
expect(roundedOf(2.5)).toBe(Math.round(2.5));
```

Write the number out:

```ts
declare const roundedOf: (amount: number) => number;
const rounded = roundedOf(2.5);

expect(rounded).toEqual(3);
```
