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

  it.each([
    {
      site: "an awaited call",
      text: `it("reads", async () => {
  expect(await readSettings(path)).toEqual({});
});
`,
      expected: `it("reads", async () => {
  const settings = await readSettings(path);

  expect(settings).toEqual({});
});
`,
    },
    {
      site: "a call through a port",
      text: `it("lists", () => {
  expect(port.listRecords()).toEqual([]);
});
`,
      expected: `it("lists", () => {
  const records = port.listRecords();

  expect(records).toEqual([]);
});
`,
    },
    {
      site: "an it.each body",
      text: `it.each([1])("creates %s", (count) => {
  expect(createTotal(count)).toBe(1);
});
`,
      expected: `it.each([1])("creates %s", (count) => {
  const total = createTotal(count);

  expect(total).toBe(1);
});
`,
    },
    {
      site: "a test naming the bound name only as a property",
      text: `it("creates", () => {
  expect(createTotal({ total: order.total })).toBe(5);
});
`,
      expected: `it("creates", () => {
  const total = createTotal({ total: order.total });

  expect(total).toBe(5);
});
`,
    },
    {
      site: "a test naming the bound name only as a destructured property or a type member",
      text: `it("creates", () => {
  const { total: sum }: { total: number } = order;

  expect(createTotal(sum)).toBe(5);
});
`,
      expected: `it("creates", () => {
  const { total: sum }: { total: number } = order;

  const total = createTotal(sum);

  expect(total).toBe(5);
});
`,
    },
  ])("binds the act in $site", ({ text, expected }) => {
    const bound = createBoundResults({ parsePort, fileName: "site.test.ts", text });

    expect(bound).toEqual({ text: expected, unbound: [] });
  });

  it.each([
    {
      holder: "a parameter of the test",
      text: `it.each([5])("creates", (total) => {
  expect(createTotal(order)).toBe(5);
});
`,
      line: 2,
    },
    {
      holder: "a named import",
      text: `import { total } from "./total.ts";

it("creates", () => {
  expect(createTotal(order)).toBe(5);
});
`,
      line: 4,
    },
    {
      holder: "a default import",
      text: `import total from "./total.ts";

it("creates", () => {
  expect(createTotal(order)).toBe(5);
});
`,
      line: 4,
    },
    {
      holder: "a namespace import",
      text: `import * as total from "./total.ts";

it("creates", () => {
  expect(createTotal(order)).toBe(5);
});
`,
      line: 4,
    },
    {
      holder: "a function",
      text: `function total() {}

it("creates", () => {
  expect(createTotal(order)).toBe(5);
});
`,
      line: 4,
    },
    {
      holder: "a class",
      text: `class total {}

it("creates", () => {
  expect(createTotal(order)).toBe(5);
});
`,
      line: 4,
    },
    {
      holder: "a destructured object",
      text: `const { total } = order;

it("creates", () => {
  expect(createTotal(order)).toBe(5);
});
`,
      line: 4,
    },
    {
      holder: "a destructured array",
      text: `const [, total] = orders;

it("creates", () => {
  expect(createTotal(order)).toBe(5);
});
`,
      line: 4,
    },
    {
      holder: "a later reference in the test body",
      text: `it("creates", () => {
  expect(createTotal(order)).toBe(5);
  log(total);
});
`,
      line: 2,
    },
  ])("leaves an act whose name $holder already holds", ({ text, line }) => {
    const bound = createBoundResults({ parsePort, fileName: "taken.test.ts", text });

    expect(bound).toEqual({ text, unbound: [{ line, reason: "name-taken" }] });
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
