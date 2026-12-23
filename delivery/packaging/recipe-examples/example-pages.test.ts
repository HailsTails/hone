import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { readExamplePages } from "./example-pages.ts";

describe("readExamplePages", () => {
  it("reads each example's own page, beside the answers it declares", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "# A let\n\n```ts\nlet a = 1;\n```\n" })
      .mockReturnValueOnce({ outcome: "ok", value: "# A var\n\n```ts\nvar a = 1;\n```\n" });
    const check = { name: "test-body", symptom: { ruleSet: "hone", name: "rebinding" } } as const;

    const pages = readExamplePages({
      recipes: [
        { name: "guard-clauses" },
        {
          name: "stub-with-vi-fn",
          examples: [
            { name: "a-let", page: "/repo/a-let.md", answers: [{ check, form: "a-let" }] },
            { name: "a-var", page: "/repo/a-var.md", answers: [{ check, form: "a-var" }] },
          ],
        },
      ],
      fileText: { read },
    });

    expect(pages).toEqual([
      {
        kind: "read",
        recipe: "stub-with-vi-fn",
        example: "a-let",
        answers: [{ check, form: "a-let" }],
        before: "let a = 1;\n",
        after: [],
      },
      {
        kind: "read",
        recipe: "stub-with-vi-fn",
        example: "a-var",
        answers: [{ check, form: "a-var" }],
        before: "var a = 1;\n",
        after: [],
      },
    ]);
    expect(read.mock.calls).toEqual([[{ path: "/repo/a-let.md" }], [{ path: "/repo/a-var.md" }]]);
  });

  it("holds a page it cannot read as unreadable, with the reason", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: "/repo/a-let.md",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const pages = readExamplePages({
      recipes: [
        {
          name: "stub-with-vi-fn",
          examples: [{ name: "a-let", page: "/repo/a-let.md", answers: [] }],
        },
      ],
      fileText: { read },
    });

    expect(pages).toEqual([
      {
        kind: "unreadable",
        recipe: "stub-with-vi-fn",
        example: "a-let",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    ]);
  });
});
