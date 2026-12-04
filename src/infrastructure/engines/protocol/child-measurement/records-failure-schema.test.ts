import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../../../domain/repository/repo-path-of.ts";
import { recordsFailureSchema } from "./records-failure-schema.ts";

describe("recordsFailureSchema", () => {
  it("reads a records folder failure back with the failure it carries", () => {
    const failure = {
      kind: "records-folder",
      failure: { kind: "git-failed", command: "git ls-tree", detail: "bad object origin/main" },
    };

    const parsed = recordsFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads refused records documents back with each refusal", () => {
    const failure = {
      kind: "records-documents",
      refusals: [
        {
          kind: "unknown-rule-set",
          file: repoPathOf("hone-records/acme/debt/console-output.json"),
          ruleSet: "acme",
        },
      ],
    };

    const parsed = recordsFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a records folder failure that names no path", () => {
    const failure = {
      kind: "records-folder",
      failure: { kind: "records-file-unreadable", detail: "EACCES" },
    };

    const parsed = recordsFailureSchema.safeParse(failure);

    expect(parsed).toMatchObject({ success: false });
  });
});
