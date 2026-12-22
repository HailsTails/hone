# A call repeated with the same arguments

```ts
declare const createPath: (text: string) => string;
declare const join: (first: string, second: string) => string;
it("joins a path to itself", () => {
  const joined = join(createPath("src/a.ts"), createPath("src/a.ts"));

  expect(joined).toBe("src/a.tssrc/a.ts");
});
```

Build the input once, bind it to a name and pass that name:

```ts
declare const createPath: (text: string) => string;
declare const join: (first: string, second: string) => string;
it("joins a path to itself", () => {
  const path = createPath("src/a.ts");

  const joined = join(path, path);

  expect(joined).toBe("src/a.tssrc/a.ts");
});
```
