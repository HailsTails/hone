import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { runOxlintProcess } from "./oxlint-diagnostics.ts";
import { createDisableInspection } from "./oxlint-directives.ts";

describe("createSourcesWithoutDisables", () => {
  it("blanks a disable marker in a copy while retaining source positions", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const source = Buffer.from("// oxlint-disable\nconst value = 1;");
    const run = vi.fn<typeof runOxlintProcess>().mockReturnValue({
      outcome: "ok",
      value: [
        {
          filename: "sources/0/value.ts",
          message: "Unused oxlint-disable directive",
          labels: [{ span: { offset: 0, line: 1, length: 17 } }],
        },
      ],
    });
    const inspection = createDisableInspection(run);

    const changed = inspection.createSourcesWithoutDisables({
      cli: "/oxlint",
      folder: repoRoot.value,
      files: ["sources/0/value.ts"],
      config: "/config/disable-inspection.json",
      targets: ["sources/0/value.ts"],
      sources: new Map([["sources/0/value.ts", source]]),
    });

    const sourceText = source.toString();

    expect(changed).toEqual({
      outcome: "ok",
      value: new Map([["sources/0/value.ts", Buffer.from("//               \nconst value = 1;")]]),
    });
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        config: "/config/disable-inspection.json",
        targets: ["sources/0/value.ts"],
        rules: 0,
        purpose: "directive-discovery",
      }),
    );
    expect(sourceText).toBe("// oxlint-disable\nconst value = 1;");
  });
});
