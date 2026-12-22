# Building an expected value from a template

```ts
declare const greetingFor: (name: string) => string;
const name = "Ada";
const greeting = greetingFor(name);
expect(greeting).toBe(`Hello, ${name}`);
```

Write one typed row per case, with the expected text written out:

```ts
declare const greetingFor: (name: string) => string;
type Row = { readonly name: string; readonly expected: string };
it.each<Row>([
  { name: "Ada", expected: "Hello, Ada" },
  { name: "Grace", expected: "Hello, Grace" },
])("greets $name", ({ name, expected }) => {
  const greeting = greetingFor(name);

  expect(greeting).toBe(expected);
});
```
