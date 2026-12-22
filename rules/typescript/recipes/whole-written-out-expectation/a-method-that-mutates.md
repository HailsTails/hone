# A method that mutates

```ts
declare const namesOf: (team: string) => readonly string[];
const expected = ["Ada"];
expected.push("Grace");
expect(namesOf("core")).toEqual(expected);
```

Write the finished array out:

```ts
declare const namesOf: (team: string) => readonly string[];
const names = namesOf("core");

expect(names).toEqual(["Ada", "Grace"]);
```
