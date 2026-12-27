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

  it.each([
    { listed: "", detail: { kind: "oxlint-output-empty", output: "rules" } },
    { listed: "not JSON", detail: { kind: "parser-text", parser: "oxlint", text: "not JSON" } },
    {
      listed: '[{ "scope": "typescript", "value": "await-thenable" }]',
      detail: {
        kind: "oxlint-output-refused",
        output: "rules",
        fields: [{ kind: "field-refused", path: [0, "type_aware"], refusal: { kind: "missing" } }],
      },
    },
  ])("fails as the tool with $detail.kind when Oxlint lists '$listed'", ({ listed, detail }) => {
    vi.spyOn(command, "runOxlintCommand").mockReturnValue({ outcome: "ok", value: listed });

    const rules = readTypeAwareRules({ cli: "/oxlint", folder: FOLDER });

    expect(rules).toEqual({ outcome: "failed", error: { kind: "tool-failed", detail } });
  });

  it("passes on the failure of an Oxlint that cannot list its rules", () => {
    const failed = {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "oxlint-silent-exit", status: 2 },
      },
    } as const;
    vi.spyOn(command, "runOxlintCommand").mockReturnValue(failed);

    const rules = readTypeAwareRules({ cli: "/oxlint", folder: FOLDER });

    expect(rules).toEqual(failed);
  });
});
