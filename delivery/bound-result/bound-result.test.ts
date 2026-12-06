import { describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-parse.ts";
import { createParsePort } from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import { createBoundResults, mapCalleeToBoundName } from "./bound-result.ts";

const { default: syntaxApi } = await defaultTypeScriptModules.typescript();

const parsePort = createParsePort({ syntaxApi });

describe("createBoundResults", () => {
  it("binds a create act to the name of what it creates, a blank line before the assertion", () => {
    const text = `it("adds the lines", () => {
  const lines = [2, 3];

  expect(createTotal({ lines })).toBe(5);
});
`;

    const bound = createBoundResults({ parsePort, fileName: "total.test.ts", text });

    expect(bound).toEqual({
      text: `it("adds the lines", () => {
  const lines = [2, 3];

  const total = createTotal({ lines });

  expect(total).toBe(5);
});
`,
      unbound: [],
    });
  });

  it("binds an awaited act and keeps the await on the binding", () => {
    const text = `it("reads the file", async () => {
  await expect(readSettings({ path: "a" })).resolves.toEqual({ outcome: "ok" });
});
`;

    const bound = createBoundResults({ parsePort, fileName: "settings.test.ts", text });

    expect(bound).toEqual({
      text: `it("reads the file", async () => {
  const settings = readSettings({ path: "a" });

  await expect(settings).resolves.toEqual({ outcome: "ok" });
});
`,
      unbound: [],
    });
  });

  it("binds an act passed to expect.soft", () => {
    const text = `it("maps the finding", () => {
  expect.soft(mapFindingToLine(finding)).toBe("a");
});
`;

    const bound = createBoundResults({ parsePort, fileName: "line.test.ts", text });

    expect(bound).toEqual({
      text: `it("maps the finding", () => {
  const line = mapFindingToLine(finding);

  expect.soft(line).toBe("a");
});
`,
      unbound: [],
    });
  });

  it("parts an assertion that follows another with a blank line before the next act", () => {
    const text = `test("creates both", () => {
  expect(createTotal(order)).toBe(5);
  expect(createLabel(order)).toBe("five");
});
`;

    const bound = createBoundResults({ parsePort, fileName: "order.test.ts", text });

    expect(bound).toEqual({
      text: `test("creates both", () => {
  const total = createTotal(order);

  expect(total).toBe(5);

  const label = createLabel(order);

  expect(label).toBe("five");
});
`,
      unbound: [],
    });
  });

  it("leaves a callee it cannot name and says so", () => {
    const text = `it("checks", () => {
  expect(holds(order)).toBe(true);
});
`;

    const bound = createBoundResults({ parsePort, fileName: "holds.test.ts", text });

    expect(bound).toEqual({ text, unbound: [{ line: 2, reason: "unnamed" }] });
  });

  it("leaves an act whose name is already in scope", () => {
    const text = `it("creates", () => {
  const total = 5;

  expect(createTotal(order)).toBe(total);
});
`;

    const bound = createBoundResults({ parsePort, fileName: "taken.test.ts", text });

    expect(bound).toEqual({ text, unbound: [{ line: 4, reason: "name-taken" }] });
  });

  it("leaves the second act that would take the name the first one bound", () => {
    const text = `it("creates twice", () => {
  expect(createTotal(left)).toBe(2);

  expect(createTotal(right)).toBe(3);
});
`;

    const bound = createBoundResults({ parsePort, fileName: "twice.test.ts", text });

    expect(bound).toEqual({
      text: `it("creates twice", () => {
  const total = createTotal(left);

  expect(total).toBe(2);

  expect(createTotal(right)).toBe(3);
});
`,
      unbound: [{ line: 4, reason: "name-taken" }],
    });
  });

  it("leaves an assertion inside a callback in the test body", () => {
    const text = `it("waits", async () => {
  await waitFor(() => {
    expect(createTotal(order)).toBe(5);
  });
});
`;

    const bound = createBoundResults({ parsePort, fileName: "wait.test.ts", text });

    expect(bound).toEqual({ text, unbound: [{ line: 3, reason: "outside-a-test-body" }] });
  });

  it("leaves an assertion that shares its line with other code", () => {
    const text = `it("creates", () => { expect(createTotal(order)).toBe(5); });
`;

    const bound = createBoundResults({ parsePort, fileName: "line.test.ts", text });

    expect(bound).toEqual({ text, unbound: [{ line: 1, reason: "shares-a-line" }] });
  });

  it("leaves an expect handed a name, not a call", () => {
    const text = `it("reads", () => {
  expect(total).toBe(5);
});
`;

    const bound = createBoundResults({ parsePort, fileName: "name.test.ts", text });

    expect(bound).toEqual({ text, unbound: [] });
  });
});

describe("mapCalleeToBoundName", () => {
  it.each([
    { callee: "createTotal", name: "total" },
    { callee: "mapFindingToLine", name: "line" },
    { callee: "readSettings", name: "settings" },
    { callee: "listRecords", name: "records" },
    { callee: "reportOf", name: "report" },
    { callee: "renderedText", name: "text" },
    { callee: "publishedDeclarationText", name: "declarationText" },
    { callee: "parse", name: "parsed" },
    { callee: "safeParse", name: "parsed" },
  ])("names what $callee gives back $name", ({ callee, name }) => {
    const bound = mapCalleeToBoundName({ syntaxApi, callee });

    expect(bound).toBe(name);
  });

  it.each([{ callee: "holds" }, { callee: "run" }, { callee: "createDefault" }])(
    "leaves $callee unnamed",
    ({ callee }) => {
      const bound = mapCalleeToBoundName({ syntaxApi, callee });

      expect(bound).toBeUndefined();
    },
  );
});
