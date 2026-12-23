import { describe, expect, it } from "vitest";

import type { CommandLineFailure } from "../../../domain/command-line/command-line-failure.ts";
import { mapCommandLineFailureToFields } from "./command-line-failure-fields.ts";

describe("mapCommandLineFailureToFields", () => {
  it.each<{
    readonly name: string;
    readonly failure: CommandLineFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "arguments-invalid",
      failure: { kind: "arguments-invalid", problem: { kind: "command-unknown", given: "lint" } },
      fields: [
        "arguments-invalid",
        'hone has no command "lint"; its commands are check, project, record-debt, prune-debt, authorise, explain, split-records and upgrade; run hone --help for usage',
      ],
    },
    {
      name: "install-root-unresolvable",
      failure: {
        kind: "install-root-unresolvable",
        url: "file:///hone/src/hone.ts",
        cause: { kind: "root-not-absolute", foldersAbove: 2 },
      },
      fields: [
        "install-root-unresolvable",
        "file:///hone/src/hone.ts",
        "the install root, 2 folders above the entry file's own folder, is not an absolute path",
      ],
    },
    {
      name: "not-ready-yet",
      failure: { kind: "not-ready-yet", what: { thing: "command", command: "prune-debt" } },
      fields: [
        "not-ready-yet",
        "prune-debt:",
        "this release runs prune-debt on version 1 files only, and this repository holds hone.config.json",
      ],
    },
    {
      name: "unexpected-error",
      failure: { kind: "unexpected-error", detail: "the measurement child stopped" },
      fields: ["unexpected-error", "the measurement child stopped"],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapCommandLineFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });
});
