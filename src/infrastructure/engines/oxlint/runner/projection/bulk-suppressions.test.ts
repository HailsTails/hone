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
});
