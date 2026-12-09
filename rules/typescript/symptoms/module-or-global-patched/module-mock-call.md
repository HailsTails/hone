# module-mock-call

```json
{
  "misses": "All editions miss aliased receivers, computed module mock calls, vi.doMock and vitest.mock. Editions 1 and 2 miss Jest module mocks. Edition 1 leaves global patches to review. Editions 2 and 3 miss indirect writes and global vi.spyOn and jest.spyOn calls.",
  "settingsTracedTo": "test files are what `testFiles` declares: the adopter's convention."
}
```

Calls to `vi.mock`. Edition 2 adds `vi.stubGlobal`, `vi.stubEnv` and direct changes to `process.env` in test files, including assignments, deletes, increments and decrements. Edition 3 also flags `jest.mock`, `jest.doMock` and `jest.unstable_mockModule`.

## Flags

- Test files only: the `.ts` and `.tsx` files `testFiles` names. Generated folders such as `node_modules`, `dist`, `build` and `coverage` are skipped.
- Every call spelled `vi.mock(...)`, with or without arguments.
- Edition 3 also flags dot calls spelled `jest.mock(...)`, `jest.doMock(...)` and `jest.unstable_mockModule(...)`. Global `vi.spyOn(...)` and `jest.spyOn(...)` are left to review.

## Example

```ts
vi.mock("./store.ts");
```

## Fix

```ts
const subject = createSubject({ store: storeStub });
```
Pass the collaborator in as a dependency and hand the test a stub.
