# Branching with if

```ts
declare const gradeFor: (score: number) => string;
const score = 60;
const grade = gradeFor(score);
if (score >= 50) {
  expect(grade).toBe("pass");
}
```

Write one typed row per case:

```ts
declare const gradeFor: (score: number) => string;
type Row = { readonly score: number; readonly expected: string };
it.each<Row>([
  { score: 60, expected: "pass" },
  { score: 40, expected: "fail" },
])("grades $score as $expected", ({ score, expected }) => {
  const grade = gradeFor(score);

  expect(grade).toBe(expected);
});
```
