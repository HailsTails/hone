# module-mock-call

Calls to `vi.mock`. Edition 2 adds `vi.stubGlobal`, `vi.stubEnv` and direct changes to `process.env` in test files, including assignments, deletes, increments and decrements. Edition 3 also flags `jest.mock`, `jest.doMock` and `jest.unstable_mockModule`. Edition 4 reads through a type or non-null assertion on the write target, receiver or call.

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
