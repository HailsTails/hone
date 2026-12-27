import { describe, expect, it } from "vitest";

import { isVersionOneLoadFailure } from "./version-one-load-failure.ts";

describe("isVersionOneLoadFailure", () => {
  it.each([
    {
      name: "a failure of version 1's own run",
      failure: { kind: "unknown-clause", address: "CD-9#gone" },
    },
    {
      name: "a file malformed in a way only version 1's can be",
      failure: {
        kind: "file-malformed",
        path: "disciplines.json",
        detail: { kind: "version-one-settings", faults: [] },
      },
    },
    {
      name: "a rule set invalid in a way only version 1's can be",
      failure: {
        kind: "rule-set-invalid",
        path: "acme",
        fault: { kind: "path-not-in-repository", file: "/elsewhere/names.json" },
      },
    },
  ] as const)("holds for $name", ({ failure }) => {
    const isVersionOne = isVersionOneLoadFailure(failure);

    expect(isVersionOne).toBe(true);
  });

  it.each([
    {
      name: "a file that cannot be read",
      failure: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
    },
    {
      name: "a file malformed in a way version 2's can be",
      failure: {
        kind: "file-malformed",
        path: "hone.config.json",
        detail: { kind: "fields-refused", fields: [] },
      },
    },
    {
      name: "a rule set invalid in a way version 2's can be",
      failure: {
        kind: "rule-set-invalid",
        path: "acme",
        fault: { kind: "fields-refused", fields: [] },
      },
    },
  ] as const)("does not hold for $name", ({ failure }) => {
    const isVersionOne = isVersionOneLoadFailure(failure);

    expect(isVersionOne).toBe(false);
  });
});
