import { describe, expect, it } from "vitest";

import { recordsFailureSchema } from "./records-failure-schema.ts";

describe("recordsFailureSchema", () => {
  it("reads a records folder failure back with the failure it carries", () => {
    const failure = {
      kind: "records-folder",
      failure: {
        kind: "records-file-unreadable",
        file: "hone-records/debt/console-output.json",
        detail: "EACCES",
      },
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
          file: "hone-records/acme/debt/console-output.json",
          ruleSet: "acme",
          settingsFile: "config/hone.config.json",
        },
        { kind: "place-unread", file: "hone-records/debt/claimed-type.json", index: 3 },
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

    expect(parsed.success).toBe(false);
  });
});
