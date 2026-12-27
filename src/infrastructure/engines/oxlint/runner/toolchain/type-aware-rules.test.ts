import { afterEach, assert, describe, expect, it, vi } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import * as command from "./oxlint-command.ts";
import { readTypeAwareRules } from "./type-aware-rules.ts";

afterEach(() => vi.restoreAllMocks());

const FOLDER = absolutePathSchema.parse(import.meta.dirname);

describe("readTypeAwareRules", () => {
  it("lists the rules the installed Oxlint marks as reading types, and no others", () => {
    const cli = `${import.meta.dirname}/../../../../../../node_modules/oxlint/bin/oxlint`;

    const rules = readTypeAwareRules({ cli, folder: FOLDER });

    assert(rules.outcome === "ok");
    expect(rules.value).toContain("typescript/no-floating-promises");
    expect(rules.value).toContain("typescript/no-unsafe-assignment");
    expect(rules.value).not.toContain("typescript/no-explicit-any");
  });

  it.each(["not JSON", '[{ "scope": "typescript", "value": "await-thenable" }]'])(
    "fails as the tool when Oxlint lists %s",
    (listed) => {
      vi.spyOn(command, "runOxlintCommand").mockReturnValue({ outcome: "ok", value: listed });

      const rules = readTypeAwareRules({ cli: "/oxlint", folder: FOLDER });

      expect(rules).toEqual({
        outcome: "failed",
        error: { kind: "tool-failed", detail: { kind: "unconverted", text: expect.any(String) } },
      });
    },
  );

  it("passes on the failure of an Oxlint that cannot list its rules", () => {
    const failed = {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "unconverted", text: "Oxlint exited with status 2" },
      },
    } as const;
    vi.spyOn(command, "runOxlintCommand").mockReturnValue(failed);

    const rules = readTypeAwareRules({ cli: "/oxlint", folder: FOLDER });

    expect(rules).toEqual(failed);
  });
});
