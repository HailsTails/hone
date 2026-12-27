import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { UNLINKED } from "../installation/package-link.ts";
import { mapUpgradeLoadFailureToShown } from "./shown-upgrade-failure.ts";

const WINDOWS = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\work" });

const REPO_ROOT = "C:\\work\\my repo";

describe("mapUpgradeLoadFailureToShown", () => {
  it.each([
    {
      failure: {
        kind: "records-unsplittable",
        path: "C:\\work\\my repo\\hone-records\\exceptions.json",
        fault: { kind: "keys-without-place", keys: ["loops"] },
      },
      shown: {
        kind: "records-unsplittable",
        path: "hone-records/exceptions.json",
        fault: { kind: "keys-without-place", keys: ["loops"] },
      },
    },
    {
      failure: {
        kind: "records-in-both-layouts",
        path: "C:\\work\\my repo\\hone-records\\exceptions.json",
        folder: "C:\\work\\my repo\\hone-records\\debt",
      },
      shown: {
        kind: "records-in-both-layouts",
        path: "hone-records/exceptions.json",
        folder: "hone-records/debt",
      },
    },
    {
      failure: {
        kind: "file-malformed",
        path: "C:\\work\\my repo\\disciplines.json",
        detail: { kind: "version-one-settings", faults: [] },
      },
      shown: {
        kind: "file-malformed",
        path: "disciplines.json",
        detail: { kind: "version-one-settings", faults: [] },
      },
    },
    {
      failure: {
        kind: "rule-set-invalid",
        path: "C:\\work\\my repo\\team\\rules\\TM-1\\discipline.json",
        fault: { kind: "path-not-in-repository", file: "x" },
      },
      shown: {
        kind: "rule-set-invalid",
        path: "team/rules/TM-1/discipline.json",
        fault: { kind: "path-not-in-repository", file: "x" },
      },
    },
    {
      failure: { kind: "runner-missing", mechanism: "eslint" },
      shown: { kind: "runner-missing", mechanism: "eslint" },
    },
    {
      failure: {
        kind: "file-unreadable",
        path: "C:\\work\\my repo\\hone.config.json",
        detail: "EACCES",
      },
      shown: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
    },
  ] as const)(
    "shows the paths of a $failure.kind failure as the report shows paths",
    ({ failure, shown }) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");

      const shownFailure = mapUpgradeLoadFailureToShown({
        failure,
        path: WINDOWS,
        repoRoot: repoRoot.value,
        link: UNLINKED,
      });

      expect(shownFailure).toEqual(shown);
    },
  );

  it("shows the paths every failure of a runner failure names", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const shownFailure = mapUpgradeLoadFailureToShown({
      failure: {
        kind: "runner-failed",
        mechanism: "eslint",
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          {
            kind: "toolchain-shadowed",
            packageName: "eslint",
            location: "C:\\work\\my repo\\node_modules\\@hailstails\\hone\\node_modules\\eslint",
            installRoot: "C:\\work\\my repo\\node_modules\\@hailstails\\hone",
          },
        ],
      },
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
    });

    expect(shownFailure).toEqual({
      kind: "runner-failed",
      mechanism: "eslint",
      failures: [
        { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
        {
          kind: "toolchain-shadowed",
          packageName: "eslint",
          location: "node_modules/@hailstails/hone/node_modules/eslint",
          installRoot: "node_modules/@hailstails/hone",
        },
      ],
    });
  });
});
