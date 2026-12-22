# Stub with vi.fn

- **Method:** Each collaborator is a `vi.fn()` in Vitest or a `jest.fn()` in Jest, declared as a const inside the test that uses it. Shared boilerplate or a mock builder is allowed where it hides none of three things: a wide interface, an assumption a test rests on, or coupling between tests. A shared double is therefore a symptom, suspect by default, not a breach. Its answer is `mockReturnValue` or `mockResolvedValue` with a written-out value. Each call is checked with `toHaveBeenCalledWith` and a written-out argument.
- **You can tell because:** No double has a body, a branch or a table. Every call the unit makes is asserted.
- **Industry name:** stub and spy; Test Stub (Meszaros, *xUnit Test Patterns*).

A fake is not a recipe. It is a [deviation record](../../record-kinds/deviation.md), and the bar it must meet is: "Moving a fake is only allowed if the test cannot be done with deterministic stubs or hardcoded things."

A Jest stub uses `jest.fn()` with the same written-out value.

```ts
const now = jest.fn().mockReturnValue(1);
```
