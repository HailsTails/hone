import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { absoluteRootOf } from "../../../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { readSuppressions } from "./bulk-suppressions.ts";

describe("readSuppressions", () => {
  it("decodes an Oxlint entry with an absent count as zero", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{"src/value.ts":{"max-params":{}}}' });

    const suppressions = readSuppressions({
      repoRoot: absoluteRootOf("C:/repo"),
      fileText: { read, exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present") },
      location: repoPathOf("oxlint-suppressions.json"),
      linted: ["src/value.ts"],
    });

    expect(suppressions).toEqual({
      outcome: "ok",
      value: { "src/value.ts": { "max-params": { count: 0 } } },
    });
  });
});
