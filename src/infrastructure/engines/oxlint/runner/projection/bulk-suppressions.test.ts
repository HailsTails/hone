import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { readSuppressions } from "./bulk-suppressions.ts";

describe("readSuppressions", () => {
  it("decodes an Oxlint entry with an absent count as zero", () => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const location = createRepoPath("oxlint-suppressions.json");
    assert(location.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{"src/value.ts":{"max-params":{}}}' });

    const suppressions = readSuppressions({
      repoRoot: repoRoot.value,
      fileText: { read, exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present") },
      location: location.value,
      linted: ["src/value.ts"],
    });

    expect(suppressions).toEqual({
      outcome: "ok",
      value: { "src/value.ts": { "max-params": { count: 0 } } },
    });
  });

  it.each([
    {
      name: "text that is not JSON",
      contents: "{",
      fault: {
        kind: "suppressions-unparseable",
        detail: { kind: "parser-text", parser: "json", text: expect.stringMatching(/\S/u) },
      },
    },
    {
      name: "a count that is not a number",
      contents: '{"src/value.ts":{"max-params":{"count":"two"}}}',
      fault: {
        kind: "suppressions-refused",
        fields: [
          {
            kind: "field-refused",
            path: ["src/value.ts", "max-params", "count"],
            refusal: { kind: "wrong-type", type: "number" },
          },
        ],
      },
    },
  ])("fails as the tool, naming the suppressions file, on $name", ({ contents, fault }) => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const location = createRepoPath("app/oxlint-suppressions.json");
    assert(location.outcome === "ok");

    const suppressions = readSuppressions({
      repoRoot: repoRoot.value,
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: contents }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      },
      location: location.value,
      linted: ["src/value.ts"],
    });

    expect(suppressions).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { ...fault, location: "app/oxlint-suppressions.json" },
      },
    });
  });
});
