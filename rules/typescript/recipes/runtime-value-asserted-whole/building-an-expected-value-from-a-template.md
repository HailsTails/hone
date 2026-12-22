# Building an expected value from a template

```ts
declare const folder: string;
declare const readFailureText: (root: string) => string;
const text = readFailureText(folder);
expect(text).toBe(`cannot read ${folder}`);
```

Assert the runtime value as a field of a structure that carries no text:

```ts
declare const folder: string;
declare const readFailure: (root: string) => { readonly kind: "unreadable"; readonly root: string };
const failure = readFailure(folder);
expect(failure).toEqual({ kind: "unreadable", root: folder });
```

Assert the text in the test of the unit that builds it, with the root written out:

```ts
declare const mapFailureToText: (failure: {
  readonly kind: "unreadable";
  readonly root: string;
}) => string;
const text = mapFailureToText({ kind: "unreadable", root: "/repository" });
expect(text).toBe("cannot read /repository");
```
